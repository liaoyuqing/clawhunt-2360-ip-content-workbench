import type { AuthScan, MissingGuest } from '../lib/model';

export interface CreateProjectPayload {
  title: string;
  columnType: string;
  host: string;
  recordingDate: string;
  keywords: string[];
  brandWhitelist: string[];
  guests: Array<{ id: string; displayName: string }>;
}

export interface CreateProjectResponse {
  id: string;
  status: string;
}

export interface ProcessPayload {
  uploadId: string | null;
  guestCount: number;
}

export interface ProcessResponse {
  taskId: string;
  status: 'queued';
}

export interface InitUploadInput {
  projectId: string;
  fileName: string;
  fileSize: number;
  contentType: string;
}

export interface UploadSession {
  uploadId: string;
  chunkSize: number;
  totalChunks: number;
  /** 断点续传：服务端已经收到的分片序号（1 起）。 */
  uploadedParts: number[];
}

export interface PutPartResult {
  partNumber: number;
  etag: string;
}

export interface CompleteUploadInput {
  fileName: string;
  fileSize: number;
  totalChunks: number;
}

export interface CompleteUploadResult {
  fileId: string;
  durationSeconds: number;
}

export interface ScanUploadResult extends AuthScan {}

export interface GuestAuthIncompleteDetail {
  missingGuests: MissingGuest[];
}
