import { useRef, useState } from 'react';
import { Button, Checkbox, DatePicker, Input, Tag } from 'tdesign-react';
import { api } from '../../api/client';
import { ApiError, describeScanError } from '../../lib/apiError';
import { AUTH_SCOPE_OPTIONS, SCAN_ACCEPT, type AuthScope, type GuestDraft } from '../../lib/model';
import { collectGuestMissing, guestAuthState } from '../../lib/guestAuth';
import { formatBytes } from '../../lib/format';
import { validateScanFile } from '../upload/scanFile';

export interface GuestAuthCardProps {
  guest: GuestDraft;
  recordingDate: string;
  index: number;
  onChange: (patch: Partial<GuestDraft>) => void;
}

const STATE_META = {
  valid: { theme: 'success' as const, text: '授权有效' },
  invalid: { theme: 'danger' as const, text: '授权不完整' },
  draft: { theme: 'default' as const, text: '待完善' },
};

export function GuestAuthCard({ guest, recordingDate, index, onChange }: GuestAuthCardProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [scanState, setScanState] = useState<{ uploading: boolean; error: string }>({ uploading: false, error: '' });
  const state = guestAuthState(guest, recordingDate);
  const missing = collectGuestMissing(guest, recordingDate);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const invalid = validateScanFile(file);
    if (invalid) {
      setScanState({ uploading: false, error: invalid });
      return;
    }
    setScanState({ uploading: true, error: '' });
    try {
      const scan = await api.uploadScan(file);
      onChange({ scan });
      setScanState({ uploading: false, error: '' });
    } catch (error) {
      const message = error instanceof ApiError ? describeScanError(error.code, error.message) : '上传失败，请稍后重试';
      setScanState({ uploading: false, error: message });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <section className="guest-card" data-testid={`guest-card-${guest.id}`} data-state={state}>
      <header className="guest-card__head">
        <div>
          <span className="guest-card__index">嘉宾 {index + 1}</span>
          <h3 className="guest-card__name">{guest.displayName.trim() || '未命名嘉宾'}</h3>
        </div>
        <Tag theme={STATE_META[state].theme} variant="light" data-testid={`auth-badge-${guest.id}`}>
          {STATE_META[state].text}
        </Tag>
      </header>

      <div className="field">
        <span className="field__label">授权书编号</span>
        <Input
          aria-label="授权书编号"
          value={guest.authDocNo}
          placeholder="例如 AUTH-2026-0311"
          onChange={(next) => onChange({ authDocNo: String(next ?? '') })}
          data-testid={`auth-doc-input-${guest.id}`}
        />
      </div>

      <div className="field">
        <span className="field__label">授权范围</span>
        <Checkbox.Group
          value={guest.scopes}
          onChange={(value) => onChange({ scopes: value as AuthScope[] })}
          data-testid={`auth-scope-${guest.id}`}
        >
          {AUTH_SCOPE_OPTIONS.map((option) => (
            <Checkbox key={option.value} value={option.value}>
              {option.label}
            </Checkbox>
          ))}
        </Checkbox.Group>
      </div>

      <div className="field field--inline">
        <div>
          <span className="field__label">有效期起</span>
          <DatePicker
            value={guest.validFrom}
            format="YYYY-MM-DD"
            placeholder="开始日期"
            onChange={(value) => onChange({ validFrom: typeof value === 'string' ? value : '' })}
            data-testid={`auth-from-${guest.id}`}
          />
        </div>
        <div>
          <span className="field__label">有效期止</span>
          <DatePicker
            value={guest.validTo}
            format="YYYY-MM-DD"
            placeholder="结束日期"
            onChange={(value) => onChange({ validTo: typeof value === 'string' ? value : '' })}
            data-testid={`auth-to-${guest.id}`}
          />
        </div>
      </div>

      <div className="field">
        <span className="field__label">授权书扫描件（PDF / JPG / PNG，≤ 10MB）</span>
        <div className="scan-row">
          <input
            ref={fileRef}
            type="file"
            accept={SCAN_ACCEPT}
            className="visually-hidden"
            data-testid={`scan-input-${guest.id}`}
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <Button
            variant="outline"
            loading={scanState.uploading}
            onClick={() => fileRef.current?.click()}
            data-testid={`scan-pick-${guest.id}`}
          >
            {guest.scan ? '重新上传' : '选择文件'}
          </Button>
          {guest.scan ? (
            <span className="scan-row__file" data-testid={`scan-file-${guest.id}`}>
              {guest.scan.name} · {formatBytes(guest.scan.size)} · 已上传
            </span>
          ) : (
            <span className="scan-row__empty">未上传</span>
          )}
        </div>
        {scanState.error ? (
          <div className="field__error" data-testid={`scan-error-${guest.id}`}>
            {scanState.error}
          </div>
        ) : null}
      </div>

      {missing.length > 0 ? (
        <p className="guest-card__missing" data-testid={`guest-missing-${guest.id}`}>
          缺失：{missing.map((item) => ({ displayName: '显示名', authDocNo: '授权书编号', scopes: '授权范围', validity: '有效期', recordingDateCoverage: '有效期未覆盖录制日期', scan: '扫描件' })[item]).join('、')}
        </p>
      ) : (
        <p className="guest-card__ok">授权材料齐全，有效期覆盖录制日期。</p>
      )}
    </section>
  );
}
