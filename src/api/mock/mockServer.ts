import { SCAN_MIME_TYPES, SCAN_MAX_BYTES } from '../../lib/model';

export type MockScenario =
  | 'normal'
  | 'audio-too-long'
  | 'unsupported-format'
  | 'flaky-chunks'
  | 'guest-auth-409';

export const MOCK_SCENARIOS: Array<{ value: MockScenario; label: string; hint: string }> = [
  { value: 'normal', label: '正常上传', hint: '分片全部成功，用于步骤截图与正常流程' },
  { value: 'audio-too-long', label: '录音超长（AUDIO_TOO_LONG）', hint: 'init 返回 422 AUDIO_TOO_LONG' },
  { value: 'unsupported-format', label: '格式不支持（UNSUPPORTED_FORMAT）', hint: 'init 返回 422 UNSUPPORTED_FORMAT' },
  { value: 'flaky-chunks', label: '分片抖动（第 2 片失败 2 次）', hint: '验证失败分片自动重试' },
  { value: 'guest-auth-409', label: '授权不完整（409）', hint: '开始处理返回 409，页面按响应字段渲染缺失清单' },
];

export function isMockScenario(value: string | null | undefined): value is MockScenario {
  return MOCK_SCENARIOS.some((item) => item.value === value);
}

export interface MockResponse {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}

function jsonResponse(status: number, body: unknown): MockResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

export interface MockCall {
  method: string;
  path: string;
  partNumber?: number;
  at: string;
}

interface StoredUpload {
  id: string;
  projectId: string;
  fileName: string;
  fileSize: number;
  chunkSize: number;
  totalChunks: number;
  parts: Map<number, number>;
  attempts: Map<number, number>;
  completed: boolean;
}

export interface MockServerOptions {
  scenario?: MockScenario;
  latencyMs?: number;
  chunkSize?: number;
}

const DEFAULT_CHUNK_SIZE = 512 * 1024;

/**
 * 内存 mock 服务：实现本页依赖的 5 个接口，行为对齐 README「后端对接点」里的契约。
 * 仅用于本地演示与自动化验收，生产构建通过 VITE_USE_MOCK=false 关闭。
 */
export class MockServer {
  scenario: MockScenario;
  latencyMs: number;
  chunkSize: number;
  readonly calls: MockCall[] = [];
  private readonly uploads = new Map<string, StoredUpload>();
  private seq = 0;

  constructor(options: MockServerOptions = {}) {
    this.scenario = options.scenario ?? 'normal';
    this.latencyMs = options.latencyMs ?? 120;
    this.chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE;
  }

  setScenario(scenario: MockScenario): void {
    this.scenario = scenario;
  }

  reset(): void {
    this.calls.length = 0;
    this.uploads.clear();
    this.seq = 0;
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}_${String(this.seq).padStart(4, '0')}`;
  }

  private record(method: string, path: string, partNumber?: number): void {
    this.calls.push({ method, path, partNumber, at: new Date().toISOString() });
  }

  /** 每个分片被 PUT 的次数，验收脚本用它证明暂停/继续没有重复上传。 */
  partPutCounts(): Record<number, number> {
    const counts: Record<number, number> = {};
    for (const call of this.calls) {
      if (call.method === 'PUT' && typeof call.partNumber === 'number') {
        counts[call.partNumber] = (counts[call.partNumber] ?? 0) + 1;
      }
    }
    return counts;
  }

  private async tick(): Promise<void> {
    if (this.latencyMs <= 0) return;
    await new Promise<void>((resolve) => setTimeout(resolve, this.latencyMs));
  }

  async handle(rawUrl: string, init: RequestInit = {}): Promise<MockResponse> {
    const url = new URL(rawUrl, 'http://mock.local');
    const path = url.pathname.replace(/^\/api\/v1\/ip/, '');
    const method = (init.method ?? 'GET').toUpperCase();
    await this.tick();

    const partMatch = /^\/uploads\/([^/]+)\/parts\/(\d+)$/.exec(path);
    if (method === 'PUT' && partMatch) {
      return this.handlePart(decodeURIComponent(partMatch[1]), Number(partMatch[2]), init);
    }

    this.record(method, path);

    if (method === 'POST' && path === '/projects') {
      return jsonResponse(201, { id: this.nextId('prj'), status: 'draft' });
    }

    const processMatch = /^\/projects\/([^/]+)\/process$/.exec(path);
    if (method === 'POST' && processMatch) {
      if (this.scenario === 'guest-auth-409') {
        return jsonResponse(409, {
          code: 'GUEST_AUTH_INCOMPLETE',
          message: '嘉宾授权不完整，请补齐后再开始处理',
          detail: {
            missingGuests: [
              { guestId: 'guest-3', guestName: '谢青禾', missingItems: ['scan', 'validity'] },
            ],
          },
        });
      }
      return jsonResponse(202, { taskId: this.nextId('task'), status: 'queued' });
    }

    if (method === 'POST' && path === '/uploads/init') {
      const body = this.parseJson(init);
      if (this.scenario === 'audio-too-long') {
        return jsonResponse(422, { code: 'AUDIO_TOO_LONG', message: '录音超过 4 小时' });
      }
      if (this.scenario === 'unsupported-format') {
        return jsonResponse(422, { code: 'UNSUPPORTED_FORMAT', message: '不支持的音频格式' });
      }
      const fileSize = Number(body?.fileSize ?? 0);
      const totalChunks = Math.max(1, Math.ceil(fileSize / this.chunkSize));
      const upload: StoredUpload = {
        id: this.nextId('up'),
        projectId: String(body?.projectId ?? ''),
        fileName: String(body?.fileName ?? 'recording'),
        fileSize,
        chunkSize: this.chunkSize,
        totalChunks,
        parts: new Map(),
        attempts: new Map(),
        completed: false,
      };
      this.uploads.set(upload.id, upload);
      return jsonResponse(201, {
        uploadId: upload.id,
        chunkSize: upload.chunkSize,
        totalChunks: upload.totalChunks,
        uploadedParts: [],
      });
    }

    const completeMatch = /^\/uploads\/([^/]+)\/complete$/.exec(path);
    if (method === 'POST' && completeMatch) {
      const uploadId = decodeURIComponent(completeMatch[1]);
      const upload = this.uploads.get(uploadId);
      if (!upload) return jsonResponse(404, { code: 'UPLOAD_NOT_FOUND', message: '上传会话不存在' });
      if (upload.parts.size !== upload.totalChunks) {
        return jsonResponse(409, { code: 'UPLOAD_INCOMPLETE', message: '仍有分片未上传完成' });
      }
      upload.completed = true;
      const durationSeconds = Math.max(1, Math.round(upload.fileSize / 32000));
      return jsonResponse(200, { fileId: `audio_${upload.id}`, durationSeconds });
    }

    if (method === 'POST' && path === '/scans') {
      return this.handleScan(init);
    }

    return jsonResponse(404, { code: 'MOCK_NOT_FOUND', message: `mock 未实现 ${method} ${path}` });
  }

  private parseJson(init: RequestInit): Record<string, unknown> | null {
    if (typeof init.body !== 'string') return null;
    try {
      return JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  private handlePart(uploadId: string, partNumber: number, init: RequestInit): MockResponse {
    this.record('PUT', `/uploads/${uploadId}/parts/${partNumber}`, partNumber);
    const upload = this.uploads.get(uploadId);
    if (!upload) return jsonResponse(404, { code: 'UPLOAD_NOT_FOUND', message: '上传会话不存在' });

    const attempt = (upload.attempts.get(partNumber) ?? 0) + 1;
    upload.attempts.set(partNumber, attempt);
    if (this.scenario === 'flaky-chunks' && partNumber === 2 && attempt <= 2) {
      return jsonResponse(500, { code: 'CHUNK_WRITE_FAILED', message: '分片写入失败' });
    }

    const size = typeof init.body === 'object' && init.body !== null && 'size' in init.body ? Number((init.body as Blob).size) : 0;
    upload.parts.set(partNumber, size);
    return jsonResponse(200, { partNumber, etag: `"etag-part-${partNumber}"` });
  }

  private handleScan(init: RequestInit): MockResponse {
    const body = init.body;
    if (typeof FormData === 'undefined' || !(body instanceof FormData)) {
      return jsonResponse(400, { code: 'SCAN_BODY_INVALID', message: '缺少授权书文件' });
    }
    const file = body.get('file');
    if (!(file instanceof Blob)) {
      return jsonResponse(400, { code: 'SCAN_BODY_INVALID', message: '缺少授权书文件' });
    }
    const name = typeof (file as File).name === 'string' ? (file as File).name : 'scan.pdf';
    if (file.size > SCAN_MAX_BYTES) {
      return jsonResponse(422, { code: 'FILE_TOO_LARGE', message: '授权书扫描件超过 10MB' });
    }
    if (!SCAN_MIME_TYPES.includes(file.type || '')) {
      return jsonResponse(422, { code: 'UNSUPPORTED_FORMAT', message: '仅支持 PDF / JPG / PNG' });
    }
    return jsonResponse(201, {
      fileId: this.nextId('scan'),
      name,
      size: file.size,
      mime: file.type,
      uploadedAt: new Date().toISOString(),
    });
  }
}
