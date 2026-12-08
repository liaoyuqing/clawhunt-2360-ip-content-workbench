import { useRef } from 'react';
import { Button, Progress, Tag } from 'tdesign-react';
import { AUDIO_ACCEPT } from '../../lib/model';
import { formatBytes, formatDuration } from '../../lib/format';
import type { UploadController } from './useUploadController';

export interface RecordingUploadCardProps {
  controller: UploadController;
  selectedFile: File | null;
  onSelectFile: (file: File) => void;
  onStart: () => void;
}

const PHASE_TEXT: Record<string, string> = {
  idle: '未开始',
  initializing: '正在创建上传会话',
  uploading: '上传中',
  retrying: '失败分片重试中',
  paused: '已暂停',
  completing: '正在合并分片',
  completed: '上传完成',
  failed: '上传失败',
};

export function RecordingUploadCard({ controller, selectedFile, onSelectFile, onStart }: RecordingUploadCardProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { snapshot, errors, retries, result } = controller;
  const busy = snapshot.phase === 'initializing' || snapshot.phase === 'uploading' || snapshot.phase === 'retrying' || snapshot.phase === 'completing';

  return (
    <section className="panel" data-testid="step-recording-upload">
      <h2 className="panel__title">3. 录音上传</h2>
      <p className="panel__desc">
        录音按 512KB 分片上传；失败分片自动重试 3 次；暂停后继续只会补传缺失分片。
      </p>

      <div className="upload-row">
        <input
          ref={fileRef}
          type="file"
          accept={AUDIO_ACCEPT}
          className="visually-hidden"
          data-testid="audio-input"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onSelectFile(file);
          }}
        />
        <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={busy} data-testid="btn-pick-audio">
          选择录音文件
        </Button>
        <span className="upload-row__file" data-testid="selected-file">
          {selectedFile ? `${selectedFile.name} · ${formatBytes(selectedFile.size)}` : '未选择文件（支持 MP3 / WAV / M4A / AAC / FLAC / OGG）'}
        </span>
      </div>

      <div className="upload-actions">
        <Button
          theme="primary"
          onClick={onStart}
          disabled={!selectedFile || busy || snapshot.phase === 'paused'}
          data-testid="btn-upload-start"
        >
          开始上传
        </Button>
        <Button
          onClick={controller.pause}
          disabled={snapshot.phase !== 'uploading' && snapshot.phase !== 'retrying'}
          data-testid="btn-upload-pause"
        >
          暂停
        </Button>
        <Button
          onClick={() => void controller.resume()}
          disabled={snapshot.phase !== 'paused'}
          data-testid="btn-upload-resume"
        >
          继续
        </Button>
        <Button
          variant="text"
          theme="danger"
          onClick={controller.cancel}
          disabled={!controller.pending}
          data-testid="btn-upload-cancel"
        >
          取消上传
        </Button>
      </div>

      <div className="upload-progress" data-testid="upload-progress">
        <Progress
          percentage={snapshot.percent}
          status={snapshot.phase === 'failed' ? 'error' : snapshot.phase === 'completed' ? 'success' : 'active'}
          label={`${snapshot.percent}%`}
          strokeWidth="12px"
        />
        <div className="upload-meta">
          <span data-testid="upload-phase">状态：{PHASE_TEXT[snapshot.phase]}</span>
          <span data-testid="upload-chunk">
            当前分片：{snapshot.totalChunks === 0 ? '-' : `第 ${Math.max(1, snapshot.currentChunk)} / ${snapshot.totalChunks} 片`}
          </span>
          <span data-testid="upload-chunks-done">
            已完成分片：{snapshot.uploadedChunks} / {snapshot.totalChunks || '-'}
          </span>
          <span data-testid="upload-retry-count">自动重试次数：{snapshot.retryCount}</span>
        </div>
        {snapshot.uploadId ? (
          <div className="upload-meta upload-meta--muted">
            <span>上传会话：{snapshot.uploadId}</span>
            {result ? <span data-testid="upload-result">文件已入库，时长约 {formatDuration(result.durationSeconds)}</span> : null}
          </div>
        ) : null}
      </div>

      {retries.length > 0 ? (
        <div className="retry-log" data-testid="retry-log">
          {retries.slice(-4).map((entry) => (
            <span key={entry.id} className="retry-log__item">
              第 {entry.partNumber} 片第 {entry.attempt} 次重试（{entry.message}）
            </span>
          ))}
        </div>
      ) : null}

      {snapshot.phase === 'failed' && snapshot.failedChunk ? (
        <div className="upload-failed" data-testid="upload-failed">
          <Tag theme="danger" variant="light">
            失败分片：第 {snapshot.failedChunk} 片
          </Tag>
          <span>已自动重试 3 次仍失败，已完成分片不会丢失，可再次点击「继续」重试。</span>
        </div>
      ) : null}

      <div className="upload-errors" data-testid="upload-error-list">
        {errors.map((entry) => (
          <div className="upload-error" key={entry.id} data-testid={`upload-error-${entry.code}`} data-code={entry.code}>
            <Tag theme="danger" variant="light">
              {entry.code}
            </Tag>
            <span className="upload-error__message">{entry.message}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
