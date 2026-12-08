import { ApiError } from '../lib/apiError';
import type {
  CompleteUploadInput,
  CompleteUploadResult,
  CreateProjectPayload,
  CreateProjectResponse,
  InitUploadInput,
  ProcessPayload,
  ProcessResponse,
  PutPartResult,
  ScanUploadResult,
  UploadSession,
} from './types';

/** 配置只从环境变量读取；默认同源，便于网关转发。 */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
export const API_PREFIX = '/api/v1/ip';

async function parseError(response: { status: number; json: () => Promise<unknown> }): Promise<ApiError> {
  let body: Record<string, unknown> | null = null;
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }
  const code = typeof body?.code === 'string' ? body.code : `HTTP_${response.status}`;
  const message = typeof body?.message === 'string' ? body.message : `请求失败（HTTP ${response.status}）`;
  return new ApiError(message, { status: response.status, code, detail: body });
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${API_PREFIX}${path}`, init);
  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export const api = {
  createProject(payload: CreateProjectPayload): Promise<CreateProjectResponse> {
    return request<CreateProjectResponse>('/projects', jsonInit('POST', payload));
  },

  processProject(projectId: string, payload: ProcessPayload): Promise<ProcessResponse> {
    return request<ProcessResponse>(`/projects/${encodeURIComponent(projectId)}/process`, jsonInit('POST', payload));
  },

  initUpload(payload: InitUploadInput): Promise<UploadSession> {
    return request<UploadSession>('/uploads/init', jsonInit('POST', payload));
  },

  putPart(uploadId: string, partNumber: number, chunk: Blob): Promise<PutPartResult> {
    return request<PutPartResult>(`/uploads/${encodeURIComponent(uploadId)}/parts/${partNumber}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/octet-stream' },
      body: chunk,
    });
  },

  completeUpload(uploadId: string, payload: CompleteUploadInput): Promise<CompleteUploadResult> {
    return request<CompleteUploadResult>(`/uploads/${encodeURIComponent(uploadId)}/complete`, jsonInit('POST', payload));
  },

  uploadScan(file: File): Promise<ScanUploadResult> {
    const form = new FormData();
    form.append('file', file, file.name);
    return request<ScanUploadResult>('/scans', { method: 'POST', body: form });
  },
};

export interface HttpTransport {
  init(input: InitUploadInput): Promise<UploadSession>;
  putPart(uploadId: string, partNumber: number, chunk: Blob): Promise<PutPartResult>;
  complete(uploadId: string, payload: CompleteUploadInput): Promise<CompleteUploadResult>;
}

export function createHttpTransport(): HttpTransport {
  return {
    init: (input) => api.initUpload(input),
    putPart: (uploadId, partNumber, chunk) => api.putPart(uploadId, partNumber, chunk),
    complete: (uploadId, payload) => api.completeUpload(uploadId, payload),
  };
}
