import { ApiError, describeAudioError, toApiError } from '../../lib/apiError';
import type {
  CompleteUploadInput,
  CompleteUploadResult,
  InitUploadInput,
  PutPartResult,
  UploadSession,
} from '../../api/types';

export type UploadPhase =
  | 'idle'
  | 'initializing'
  | 'uploading'
  | 'retrying'
  | 'paused'
  | 'completing'
  | 'completed'
  | 'failed';

export interface UploadSnapshot {
  phase: UploadPhase;
  fileName: string;
  fileSize: number;
  totalChunks: number;
  uploadedChunks: number;
  /** 当前处理的分片序号（1 起）；完成时为总分片数。 */
  currentChunk: number;
  percent: number;
  /** 累计自动重试次数。 */
  retryCount: number;
  failedChunk: number | null;
  error: { code: string; message: string; status: number } | null;
  uploadId: string | null;
}

export interface ChunkTransport {
  init(input: InitUploadInput): Promise<UploadSession>;
  putPart(uploadId: string, partNumber: number, chunk: Blob): Promise<PutPartResult>;
  complete(uploadId: string, payload: CompleteUploadInput): Promise<CompleteUploadResult>;
}

export interface RetryInfo {
  partNumber: number;
  /** 第几次重试，从 1 开始（失败分片自动重试 3 次 → attempt 最大 3）。 */
  attempt: number;
  code: string;
  message: string;
}

export interface UploaderOptions {
  /** 单个分片失败后的自动重试次数，需求为 3 次。 */
  maxRetries?: number;
  retryDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  onSnapshot?: (snapshot: UploadSnapshot) => void;
  onRetry?: (info: RetryInfo) => void;
  onCompleted?: (result: CompleteUploadResult) => void;
}

export interface StartUploadInput {
  projectId: string;
  file: Blob;
  fileName: string;
  contentType?: string;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createIdleSnapshot(): UploadSnapshot {
  return {
    phase: 'idle',
    fileName: '',
    fileSize: 0,
    totalChunks: 0,
    uploadedChunks: 0,
    currentChunk: 0,
    percent: 0,
    retryCount: 0,
    failedChunk: null,
    error: null,
    uploadId: null,
  };
}

type PartResult = 'ok' | 'paused' | 'failed';

/**
 * 分片上传状态机：
 * - 先调 init 拿 uploadId / chunkSize / totalChunks / 已上传分片（断点续传）；
 * - 串行上传缺失分片，单分片失败自动重试（默认 3 次）；
 * - pause() 在“当前分片结束后”停下，resume() 从下一个缺失分片继续；
 * - 已完成分片集合来自服务端 + 本地成功分片，因此暂停/继续、刷新后续传都不会重传。
 */
export class ChunkedUploader {
  private readonly transport: ChunkTransport;
  private readonly options: UploaderOptions;
  private snapshot: UploadSnapshot = createIdleSnapshot();
  private session: UploadSession | null = null;
  private completed = new Set<number>();
  private paused = false;
  private stopped = false;
  private running: Promise<void> | null = null;
  private currentInput: StartUploadInput | null = null;

  constructor(transport: ChunkTransport, options: UploaderOptions = {}) {
    this.transport = transport;
    this.options = options;
  }

  getSnapshot(): UploadSnapshot {
    return this.snapshot;
  }

  private emit(patch: Partial<UploadSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.options.onSnapshot?.(this.snapshot);
  }

  private get retryDelay(): number {
    return this.options.retryDelayMs ?? 400;
  }

  private get maxRetries(): number {
    return this.options.maxRetries ?? 3;
  }

  private sleep(ms: number): Promise<void> {
    const impl = this.options.sleep ?? defaultSleep;
    return impl(ms);
  }

  private nextMissingChunk(): number | null {
    const total = this.session?.totalChunks ?? 0;
    for (let part = 1; part <= total; part += 1) {
      if (!this.completed.has(part)) return part;
    }
    return null;
  }

  private progressPatch(): Partial<UploadSnapshot> {
    const total = this.session?.totalChunks ?? 0;
    const uploaded = this.completed.size;
    return {
      totalChunks: total,
      uploadedChunks: uploaded,
      percent: total === 0 ? 0 : Math.floor((uploaded / total) * 100),
      currentChunk: this.nextMissingChunk() ?? total,
    };
  }

  async start(input: StartUploadInput): Promise<void> {
    if (this.running) throw new Error('已有上传任务在进行中');
    this.paused = false;
    this.stopped = false;
    this.completed = new Set<number>();
    this.currentInput = input;
    this.emit({
      ...createIdleSnapshot(),
      phase: 'initializing',
      fileName: input.fileName,
      fileSize: input.file.size,
    });

    try {
      this.session = await this.transport.init({
        projectId: input.projectId,
        fileName: input.fileName,
        fileSize: input.file.size,
        contentType: input.contentType ?? input.file.type ?? 'application/octet-stream',
      });
    } catch (error) {
      this.emitFailure(toApiError(error), null);
      return;
    }

    // 断点续传：服务端已收到的分片直接计入完成集合，不会再次上传。
    this.completed = new Set(this.session.uploadedParts);
    this.emit({
      uploadId: this.session.uploadId,
      phase: 'uploading',
      ...this.progressPatch(),
    });

    this.running = this.pump(input);
    try {
      await this.running;
    } finally {
      this.running = null;
    }
  }

  private async pump(input: StartUploadInput): Promise<void> {
    while (!this.paused && !this.stopped) {
      const part = this.nextMissingChunk();
      if (part === null) {
        await this.finish(input);
        return;
      }
      this.emit({ phase: 'uploading', currentChunk: part });
      const result = await this.uploadPart(input, part);
      if (result === 'paused') {
        this.emit({ phase: 'paused', ...this.progressPatch() });
        return;
      }
      if (result === 'failed') {
        this.emit({ phase: 'failed', ...this.progressPatch() });
        return;
      }
      this.completed.add(part);
      this.emit({ ...this.progressPatch(), phase: 'uploading' });
    }
    if (!this.stopped) this.emit({ phase: 'paused', ...this.progressPatch() });
  }

  private chunkOf(input: StartUploadInput, part: number): Blob {
    const chunkSize = this.session?.chunkSize ?? input.file.size;
    const start = (part - 1) * chunkSize;
    const end = Math.min(part * chunkSize, input.file.size);
    return input.file.slice(start, end);
  }

  private async uploadPart(input: StartUploadInput, part: number): Promise<PartResult> {
    const maxAttempts = 1 + this.maxRetries;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      if (this.paused || this.stopped) return 'paused';
      try {
        await this.transport.putPart(this.session!.uploadId, part, this.chunkOf(input, part));
        return 'ok';
      } catch (error) {
        const apiError = toApiError(error);
        if (attempt < maxAttempts) {
          this.emit({
            phase: 'retrying',
            currentChunk: part,
            retryCount: this.snapshot.retryCount + 1,
            error: { code: apiError.code, message: describeAudioError(apiError.code, apiError.message), status: apiError.status },
          });
          this.options.onRetry?.({
            partNumber: part,
            attempt,
            code: apiError.code,
            message: describeAudioError(apiError.code, apiError.message),
          });
          await this.sleep(this.retryDelay);
          continue;
        }
        this.emitFailure(apiError, part);
        return 'failed';
      }
    }
    return 'failed';
  }

  private emitFailure(error: ApiError, part: number | null): void {
    this.emit({
      phase: 'failed',
      failedChunk: part,
      error: {
        code: error.code,
        message: describeAudioError(error.code, error.message),
        status: error.status,
      },
      ...this.progressPatch(),
    });
  }

  private async finish(input: StartUploadInput): Promise<void> {
    this.emit({ phase: 'completing', ...this.progressPatch() });
    try {
      const result = await this.transport.complete(this.session!.uploadId, {
        fileName: input.fileName,
        fileSize: input.file.size,
        totalChunks: this.session!.totalChunks,
      });
      this.emit({ phase: 'completed', percent: 100, currentChunk: this.session!.totalChunks });
      this.options.onCompleted?.(result);
    } catch (error) {
      this.emitFailure(toApiError(error), null);
    }
  }

  /** 在当前分片结束后暂停；已上传分片保留。 */
  pause(): void {
    if (this.snapshot.phase === 'uploading' || this.snapshot.phase === 'retrying') {
      this.paused = true;
    }
  }

  /** 从下一个缺失分片继续，不重复上传已完成分片。 */
  async resume(): Promise<void> {
    if (this.snapshot.phase !== 'paused' || !this.session || !this.currentInput) return;
    this.paused = false;
    this.emit({ phase: 'uploading', ...this.progressPatch() });
    this.running = this.pump(this.currentInput);
    try {
      await this.running;
    } finally {
      this.running = null;
    }
  }

  cancel(): void {
    this.stopped = true;
    this.paused = false;
    if (this.snapshot.phase !== 'completed') {
      this.emit(createIdleSnapshot());
    }
  }
}
