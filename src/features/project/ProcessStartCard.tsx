import { Alert, Button, Tag } from 'tdesign-react';
import { formatMissingItems, guestAuthState } from '../../lib/guestAuth';
import type { MissingGuest, ProjectDraft } from '../../lib/model';

export interface ProcessStartState {
  status: 'idle' | 'submitting' | 'submitted' | 'blocked' | 'error';
  taskId?: string;
  message?: string;
  /** 来自 409 响应 detail.missingGuests，字段与本地清单结构一致。 */
  serverMissing: MissingGuest[];
}

export interface ProcessStartCardProps {
  project: ProjectDraft;
  missing: MissingGuest[];
  state: ProcessStartState;
  onStart: () => void;
}

const STATE_TAG = {
  valid: { theme: 'success' as const, text: '授权有效' },
  invalid: { theme: 'danger' as const, text: '授权不完整' },
  draft: { theme: 'default' as const, text: '待完善' },
};

export function ProcessStartCard({ project, missing, state, onStart }: ProcessStartCardProps) {
  const disabled = missing.length > 0 || state.status === 'submitting';

  return (
    <section className="panel process-panel" data-testid="process-panel">
      <h2 className="panel__title">提交处理</h2>
      <p className="panel__desc">
        授权不完整时「开始处理」置灰，并列出缺失嘉宾与缺失项；清单字段与后端 409 响应的 detail.missingGuests 一致。
      </p>

      <ul className="guest-summary" data-testid="guest-summary">
        {project.guests.map((guest, index) => {
          const authState = guestAuthState(guest, project.recordingDate);
          return (
            <li key={guest.id} className="guest-summary__row">
              <span className="guest-summary__name">
                {index + 1}. {guest.displayName.trim() || '未命名嘉宾'}
              </span>
              <Tag theme={STATE_TAG[authState].theme} variant="light">
                {STATE_TAG[authState].text}
              </Tag>
            </li>
          );
        })}
      </ul>

      {missing.length > 0 ? (
        <div data-testid="missing-alert">
          <Alert
            theme="warning"
            message={
              <div>
                <div>{'还有 ' + missing.length + ' 位嘉宾授权不完整，暂不能开始处理'}</div>
                <div className="alert-sub">补齐下方缺失项后，按钮会自动恢复可用。</div>
              </div>
            }
          />
        </div>
      ) : null}

      {missing.length > 0 ? (
        <ul className="missing-list" data-testid="missing-auth-list">
          {missing.map((item) => (
            <li key={item.guestId} data-testid={'missing-guest-' + item.guestName}>
              <strong>{item.guestName}</strong>
              <span>缺失：{formatMissingItems(item.missingItems)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {state.status === 'blocked' && state.serverMissing.length > 0 ? (
        <div data-testid="server-missing-block">
          <Alert
            theme="error"
            message={
              <div>
                <div>后端返回 409：嘉宾授权不完整</div>
                <div className="alert-sub">以下清单来自 409 响应的 detail.missingGuests 字段。</div>
                <ul className="missing-list" data-testid="server-missing-list">
                  {state.serverMissing.map((item) => (
                    <li key={item.guestId} data-testid={'server-missing-guest-' + item.guestName}>
                      <strong>{item.guestName}</strong>
                      <span>缺失：{formatMissingItems(item.missingItems)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            }
          />
        </div>
      ) : null}

      {state.status === 'submitted' ? (
        <div data-testid="submit-success">
          <Alert theme="success" message={'已提交处理任务 ' + (state.taskId ?? '') + '（任务已进入处理队列）'} />
        </div>
      ) : null}

      {state.status === 'error' ? <Alert theme="error" message={state.message ?? '提交失败'} /> : null}

      <div className="process-actions">
        <Button
          theme="primary"
          disabled={disabled}
          onClick={onStart}
          data-testid="btn-start-process"
          data-disabled={disabled ? 'true' : 'false'}
        >
          开始处理
        </Button>
        <span className="process-actions__hint" data-testid="start-process-hint">
          {missing.length > 0 ? '缺失嘉宾：' + missing.map((item) => item.guestName).join('、') : '授权完整，可以开始处理'}
        </span>
      </div>
    </section>
  );
}
