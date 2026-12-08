import { describe, expect, it } from 'vitest';
import { ChunkedUploader, type ChunkTransport, type UploadSnapshot } from '../chunkedUploader';
import type { CompleteUploadInput, CompleteUploadResult, InitUploadInput, PutPartResult, UploadSession } from '../../../api/types';

interface Harness {
  transport: ChunkTransport;
  putOrder: number[];
  putCounts: Record<number, number>;
  initCalls: number;
  completeCalls: number;
  lastComplete: CompleteUploadInput | null;
  failUntil: Record<number, number>;
}

function createHarness(options: { chunkSize?: number; totalChunks: number; uploadedParts?: number[]; failUntil?: Record<number, number> }): Harness {
  const chunkSize = options.chunkSize ?? 4;
  const state: Harness = {
    putOrder: [],
    putCounts: {},
    initCalls: 0,
    completeCalls: 0,
    lastComplete: null,
    failUntil: { ...(options.failUntil ?? {}) },
    transport: {
      async init(_input: InitUploadInput): Promise<UploadSession> {
        state.initCalls += 1;
        return {
          uploadId: 'upload-1',
          chunkSize,
          totalChunks: options.totalChunks,
          uploadedParts: options.uploadedParts ?? [],
        };
      },
      async putPart(_uploadId: string, partNumber: number): Promise<PutPartResult> {
        state.putOrder.push(partNumber);
        state.putCounts[partNumber] = (state.putCounts[partNumber] ?? 0) + 1;
        const remainingFailures = state.failUntil[partNumber] ?? 0;
        if (remainingFailures > 0) {
          state.failUntil[partNumber] = remainingFailures - 1;
          throw { status: 500, code: 'CHUNK_WRITE_FAILED', message: '分片写入失败' };
        }
        return { partNumber, etag: 'etag-' + partNumber };
      },
      async complete(_uploadId: string, payload: CompleteUploadInput): Promise<CompleteUploadResult> {
        state.completeCalls += 1;
        state.lastComplete = payload;
        return { fileId: 'file-1', durationSeconds: 12 };
      },
    },
  };
  return state;
}

const makeFile = (bytes: number) => new Blob([new Uint8Array(bytes)], { type: 'audio/wav' });

describe('分片上传状态机（AC3）', () => {
  it('暂停后继续：已完成分片不重复上传', async () => {
    const harness = createHarness({ totalChunks: 6 });
    const snapshots: UploadSnapshot[] = [];
    let pausedOnce = false;
    const uploader = new ChunkedUploader(harness.transport, {
      retryDelayMs: 0,
      sleep: async () => undefined,
      onSnapshot: (snapshot) => {
        snapshots.push(snapshot);
        if (!pausedOnce && snapshot.uploadedChunks === 2 && snapshot.phase === 'uploading') {
          pausedOnce = true;
          uploader.pause();
        }
      },
    });

    await uploader.start({ projectId: 'project-1', file: makeFile(24), fileName: 'recording.wav' });

    const paused = uploader.getSnapshot();
    expect(paused.phase).toBe('paused');
    expect(paused.uploadedChunks).toBe(2);
    expect(paused.percent).toBe(33);
    expect(harness.putOrder).toEqual([1, 2]);

    await uploader.resume();

    const done = uploader.getSnapshot();
    expect(done.phase).toBe('completed');
    expect(done.uploadedChunks).toBe(6);
    expect(done.percent).toBe(100);
    // 每个分片只被 PUT 一次，暂停期间不会重传已完成分片。
    expect(harness.putOrder).toEqual([1, 2, 3, 4, 5, 6]);
    expect(harness.putCounts).toEqual({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 });
    expect(harness.completeCalls).toBe(1);
    expect(harness.lastComplete?.totalChunks).toBe(6);
    expect(harness.lastComplete?.fileName).toBe('recording.wav');
    expect(snapshots.some((snapshot) => snapshot.phase === 'paused')).toBe(true);
  });

  it('失败分片自动重试 3 次后成功', async () => {
    const harness = createHarness({ totalChunks: 3, failUntil: { 2: 3 } });
    const retries: Array<{ partNumber: number; attempt: number }> = [];
    const uploader = new ChunkedUploader(harness.transport, {
      retryDelayMs: 0,
      sleep: async () => undefined,
      onRetry: (info) => retries.push({ partNumber: info.partNumber, attempt: info.attempt }),
    });

    await uploader.start({ projectId: 'project-1', file: makeFile(12), fileName: 'recording.wav' });

    expect(uploader.getSnapshot().phase).toBe('completed');
    expect(harness.putCounts[2]).toBe(4); // 1 次原始 + 3 次重试
    expect(retries).toEqual([
      { partNumber: 2, attempt: 1 },
      { partNumber: 2, attempt: 2 },
      { partNumber: 2, attempt: 3 },
    ]);
    expect(uploader.getSnapshot().retryCount).toBe(3);
  });

  it('重试 3 次仍失败则整体失败并指明分片', async () => {
    const harness = createHarness({ totalChunks: 3, failUntil: { 2: 99 } });
    const uploader = new ChunkedUploader(harness.transport, {
      retryDelayMs: 0,
      sleep: async () => undefined,
    });

    await uploader.start({ projectId: 'project-1', file: makeFile(12), fileName: 'recording.wav' });

    const failed = uploader.getSnapshot();
    expect(failed.phase).toBe('failed');
    expect(failed.failedChunk).toBe(2);
    expect(failed.error?.code).toBe('CHUNK_WRITE_FAILED');
    expect(harness.putCounts[2]).toBe(4);
    expect(harness.putCounts[3]).toBeUndefined();
    expect(harness.completeCalls).toBe(0);
  });

  it('init 返回的已上传分片直接跳过（刷新后续传）', async () => {
    const harness = createHarness({ totalChunks: 4, uploadedParts: [1, 2] });
    const uploader = new ChunkedUploader(harness.transport, { sleep: async () => undefined });

    await uploader.start({ projectId: 'project-1', file: makeFile(16), fileName: 'recording.wav' });

    expect(harness.putOrder).toEqual([3, 4]);
    expect(harness.putCounts[1]).toBeUndefined();
    expect(harness.putCounts[2]).toBeUndefined();
    expect(harness.completeCalls).toBe(1);
  });

  it('AUDIO_TOO_LONG 在 init 阶段失败并给出中文提示', async () => {
    const transport: ChunkTransport = {
      async init(): Promise<UploadSession> {
        throw { status: 422, code: 'AUDIO_TOO_LONG', message: 'audio duration 5h' };
      },
      async putPart(): Promise<PutPartResult> {
        throw new Error('should not be called');
      },
      async complete(): Promise<CompleteUploadResult> {
        throw new Error('should not be called');
      },
    };
    const uploader = new ChunkedUploader(transport, { sleep: async () => undefined });
    await uploader.start({ projectId: 'project-1', file: makeFile(8), fileName: 'recording.wav' });

    const snapshot = uploader.getSnapshot();
    expect(snapshot.phase).toBe('failed');
    expect(snapshot.error).toEqual({ code: 'AUDIO_TOO_LONG', message: '录音超过 4 小时', status: 422 });
  });
});
