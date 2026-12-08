import { Button, DatePicker, Input, Select } from 'tdesign-react';
import {
  COLUMN_TYPE_OPTIONS,
  HOT_WORD_LIMIT,
  type ColumnType,
  type ProjectDraft,
} from '../../lib/model';
import type { ProjectInfoErrors } from '../../lib/projectValidation';
import { TagInput } from '../../components/TagInput';

export interface StepProjectInfoProps {
  project: ProjectDraft;
  errors: ProjectInfoErrors;
  onChange: (patch: Partial<ProjectDraft>) => void;
  onGuestNameChange: (guestId: string, displayName: string) => void;
  onAddGuest: () => void;
  onRemoveGuest: (guestId: string) => void;
}

export function StepProjectInfo({
  project,
  errors,
  onChange,
  onGuestNameChange,
  onAddGuest,
  onRemoveGuest,
}: StepProjectInfoProps) {
  return (
    <div className="panel" data-testid="step-project-info">
      <h2 className="panel__title">1. 项目信息</h2>
      <p className="panel__desc">填写节目标识与授权品牌范围；热词用于后续切片检索，最多 {HOT_WORD_LIMIT} 个。</p>

      <div className="form-grid">
        <div className="field">
          <span className="field__label">
            项目标题 <span className="field__required">*</span>
          </span>
          <Input
            aria-label="项目标题"
            value={project.title}
            placeholder="例如 产业协同现场对谈 · 第 12 期"
            onChange={(value) => onChange({ title: String(value ?? '') })}
            data-testid="input-title"
          />
          {errors.title ? <div className="field__error">{errors.title}</div> : null}
        </div>

        <div className="field">
          <span className="field__label">
            栏目类型 <span className="field__required">*</span>
          </span>
          <Select
            value={project.columnType || undefined}
            options={COLUMN_TYPE_OPTIONS}
            placeholder="请选择栏目类型"
            onChange={(value) => onChange({ columnType: String(value ?? '') as ColumnType })}
            data-testid="select-column-type"
          />
          {errors.columnType ? <div className="field__error">{errors.columnType}</div> : null}
        </div>

        <div className="field">
          <span className="field__label">
            主持人 <span className="field__required">*</span>
          </span>
          <Input
            aria-label="主持人"
            value={project.host}
            placeholder="主持人显示名"
            onChange={(value) => onChange({ host: String(value ?? '') })}
            data-testid="input-host"
          />
          {errors.host ? <div className="field__error">{errors.host}</div> : null}
        </div>

        <div className="field">
          <span className="field__label">
            录制日期 <span className="field__required">*</span>
          </span>
          <DatePicker
            value={project.recordingDate}
            format="YYYY-MM-DD"
            placeholder="选择录制日期"
            onChange={(value) => onChange({ recordingDate: typeof value === 'string' ? value : '' })}
            data-testid="date-recording"
          />
          {errors.recordingDate ? <div className="field__error">{errors.recordingDate}</div> : null}
        </div>
      </div>

      <div className="field">
        <span className="field__label">
          嘉宾显示名 <span className="field__required">*</span>
          <span className="field__hint">至少 1 位；可增删，第 2 步为每位嘉宾登记授权。</span>
        </span>
        <div className="guest-name-list" data-testid="guest-name-list">
          {project.guests.map((guest, index) => (
            <div className="guest-name-row" key={guest.id}>
              <span className="guest-name-row__index">{index + 1}</span>
              <Input
                value={guest.displayName}
                placeholder={`嘉宾 ${index + 1} 显示名`}
                onChange={(value) => onGuestNameChange(guest.id, String(value ?? ''))}
                data-testid={`input-guest-name-${guest.id}`}
              />
              <Button
                variant="text"
                theme="danger"
                disabled={project.guests.length === 1}
                onClick={() => onRemoveGuest(guest.id)}
                data-testid={`btn-remove-guest-${guest.id}`}
              >
                删除
              </Button>
            </div>
          ))}
        </div>
        <div className="guest-name-list__actions">
          <Button variant="outline" onClick={onAddGuest} data-testid="btn-add-guest">
            添加嘉宾
          </Button>
          {errors.guests ? <span className="field__error">{errors.guests}</span> : null}
        </div>
        {errors.guestNames
          ? Object.entries(errors.guestNames).map(([guestId, message]) => (
              <div className="field__error" key={guestId}>
                {message}
              </div>
            ))
          : null}
      </div>

      <div className="form-grid">
        <div className="field">
          <span className="field__label">
            热词（标签输入，≤ {HOT_WORD_LIMIT} 个）
          </span>
          <TagInput
            testId="tag-input-keywords"
            value={project.keywords}
            limit={HOT_WORD_LIMIT}
            onChange={(keywords) => onChange({ keywords })}
            placeholder="输入热词后回车，例如 产业协同"
            error={errors.keywords}
          />
        </div>
        <div className="field">
          <span className="field__label">已授权品牌白名单（标签输入）</span>
          <TagInput
            testId="tag-input-brands"
            value={project.brandWhitelist}
            limit={50}
            onChange={(brandWhitelist) => onChange({ brandWhitelist })}
            placeholder="输入品牌名后回车"
            error={errors.brandWhitelist}
            hint="用于内容中的品牌露出校验"
          />
        </div>
      </div>
    </div>
  );
}
