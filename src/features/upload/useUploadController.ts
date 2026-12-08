import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createHttpTransport } from '../../api/client';
import type { CompleteUploadResult } from '../../api/types';
import { ChunkedUploader, createIdleSnapshot, type RetryInfo, type UploadSnapshot } from './chunkedUploader';
import { hasPendingUpload } from '../../lib/leaveGuard';

export interface UploadErrorEntry {
  id: string;
  code: string;
  message: string;
  at: string;
}

export interface RetryEntry extends RetryInfo {
  id: string;
  at: string;
}

export interface UploadController {
  snapshot: UploadSnapshot;
  errors: UploadErrorEntry[];
  retries: RetryEntry[];
  result: CompleteUploadResult | null;
  pending: boolean;
  start: (file: File) => Promise<void>;
  pause: () => void;
  resume: () => Promise<void>;
  cancel: () => void;
}

export function useUploadController(projectId: string): UploadController {
  const [snapshot, setSnapshot] = useState<UploadSnapshot>(() => createIdleSnapshot());
  const [errors, setErrors] = useState<UploadErrorEntry[]>([]);
  const [retries, setRetries] = useState<RetryEntry[]>([]);
  const [result, setResult] = useState<CompleteUploadResult | null>(null);
  const uploaderRef = useRef<ChunkedUploader | null>(null);
  const errorSeq = useRef(0);
  const retrySeq = useRef(0);

  useEffect(() => {
    return () => {
      uploaderRef.current?.cancel();
    };
  }, []);

  const start = useCallback(
    async (file: File) => {
      uploaderRef.current?.cancel();
      errorSeq.current = 0;
      retrySeq.current = 0;
      setResult(null);
      const uploader = new ChunkedUploader(createHttpTransport(), {
        maxRetries: 3,
        retryDelayMs: 220,
        onSnapshot: (next) => {
          setSnapshot(next);
          if (next.phase === 'failed' && next.error) {
            errorSeq.current += 1;
            const entry: UploadErrorEntry = {
              id: `err-${errorSeq.current}`,
              code: next.error.code,
              message: next.error.message,
              at: new Date().toISOString(),
            };
            setErrors((previous) => [...previous, entry]);
          }
        },
        onRetry: (info) => {
          retrySeq.current += 1;
          const entry: RetryEntry = { ...info, id: `retry-${retrySeq.current}`, at: new Date().toISOString() };
          setRetries((previous) => [...previous, entry]);
        },
        onCompleted: (completed) => setResult(completed),
      });
      uploaderRef.current = uploader;
      await uploader.start({
        projectId,
        file,
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
      });
    },
    [projectId],
  );

  const pause = useCallback(() => uploaderRef.current?.pause(), []);
  const resume = useCallback(async () => {
    await uploaderRef.current?.resume();
  }, []);
  const cancel = useCallback(() => {
    uploaderRef.current?.cancel();
    setSnapshot(createIdleSnapshot());
  }, []);

  const pending = useMemo(() => hasPendingUpload(snapshot.phase), [snapshot.phase]);

  return { snapshot, errors, retries, result, pending, start, pause, resume, cancel };
}
