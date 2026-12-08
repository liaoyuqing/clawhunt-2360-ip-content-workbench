import type { GuestDraft, ProjectDraft } from '../../lib/model';
import { GuestAuthCard } from './GuestAuthCard';

export interface StepGuestAuthProps {
  project: ProjectDraft;
  onGuestChange: (guestId: string, patch: Partial<GuestDraft>) => void;
}

export function StepGuestAuth({ project, onGuestChange }: StepGuestAuthProps) {
  return (
    <div className="panel" data-testid="step-guest-auth">
      <h2 className="panel__title">2. 嘉宾授权</h2>
      <p className="panel__desc">
        每位嘉宾一张授权卡：授权书编号、授权范围、有效期、扫描件齐全且有效期覆盖录制日期（{project.recordingDate || '未选择'}）时显示「授权有效」。
      </p>
      <div className="guest-grid">
        {project.guests.map((guest, index) => (
          <GuestAuthCard
            key={guest.id}
            guest={guest}
            index={index}
            recordingDate={project.recordingDate}
            onChange={(patch) => onGuestChange(guest.id, patch)}
          />
        ))}
      </div>
    </div>
  );
}
