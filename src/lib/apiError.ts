/** 与后端约定的音频错误码到中文提示的映射。 */
export const AUDIO_ERROR_MESSAGES: Record<string, string> = {
  AUDIO_TOO_LONG: '录音超过 4 小时',
  UNSUPPORTED_FORMAT: '不支持的音频格式',
  AUDIO_EMPTY: '录音文件为空',
  FILE_TOO_LARGE: '录音文件超过大小上限',
  DURATION_UNREADABLE: '无法识别录音时长',
  CHECKSUM_MISMATCH: '分片校验失败，请重试',
  UPLOAD_SESSION_EXPIRED: '上传会话已过期，请重新上传',
  STORAGE_QUOTA_EXCEEDED: '存储空间不足，请联系管理员',
  CHUNK_WRITE_FAILED: '分片写入失败',
};

export const PROJECT_ERROR_MESSAGES: Record<string, string> = {
  GUEST_AUTH_INCOMPLETE: '嘉宾授权不完整',
  PROJECT_NOT_FOUND: '项目不存在或已删除',
};

export const SCAN_ERROR_MESSAGES: Record<string, string> = {
  UNSUPPORTED_FORMAT: '仅支持 PDF / JPG / PNG',
  FILE_TOO_LARGE: '文件超过 10MB，请压缩后重新上传',
};

export function describeScanError(code: string | undefined, fallback?: string): string {
  if (code && SCAN_ERROR_MESSAGES[code]) return SCAN_ERROR_MESSAGES[code];
  return fallback || (code ? `上传失败（错误码 ${code}）` : '上传失败，请稍后重试');
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: unknown;

  constructor(message: string, options: { status?: number; code?: string; detail?: unknown } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status ?? 0;
    this.code = options.code ?? 'UNKNOWN';
    this.detail = options.detail;
  }
}

export function describeAudioError(code: string | undefined, fallback?: string): string {
  if (code && AUDIO_ERROR_MESSAGES[code]) return AUDIO_ERROR_MESSAGES[code];
  return fallback || (code ? `上传失败（错误码 ${code}）` : '上传失败，请稍后重试');
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (typeof error === 'object' && error !== null) {
    const candidate = error as { status?: unknown; code?: unknown; message?: unknown; detail?: unknown };
    const hasApiShape = typeof candidate.code === 'string' || typeof candidate.status === 'number';
    if (hasApiShape) {
      return new ApiError(typeof candidate.message === 'string' ? candidate.message : '请求失败，请稍后重试', {
        status: typeof candidate.status === 'number' ? candidate.status : 0,
        code: typeof candidate.code === 'string' ? candidate.code : 'UNKNOWN',
        detail: candidate.detail,
      });
    }
  }
  if (error instanceof Error) return new ApiError(error.message, { code: 'NETWORK_ERROR' });
  return new ApiError('网络异常，请稍后重试', { code: 'NETWORK_ERROR' });
}
