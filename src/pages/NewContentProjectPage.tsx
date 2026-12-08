import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useNavigate } from 'react-router-dom';
import { Button, Dialog, Steps, Tag } from 'tdesign-react';
import { api } from '../api/client';
import { ApiError } from '../lib/apiError';
import { collectMissingGuests, normalizeMissingGuests } from '../lib/guestAuth';
import { registerBeforeUnloadGuard } from '../lib/leaveGuard';
import { createEmptyProject, createGuest, type GuestDraft, type ProjectDraft } from '../lib/model';
import { hasErrors, validateProjectInfo, type ProjectInfoErrors } from '../lib/projectValidation';
import { createDraftFromPreset, isPresetName, type PresetName } from '../features/project/presets';
import { StepProjectInfo } from '../features/project/StepProjectInfo';
import { StepGuestAuth } from '../features/guest/StepGuestAuth';
import { RecordingUploadCard } from '../features/upload/RecordingUploadCard';
import { ProcessStartCard, type ProcessStartState } from '../features/project/ProcessStartCard';
import { MockPanel } from '../features/upload/MockPanel';
import { useUploadController } from '../features/upload/useUploadController';

export interface NewContentProjectPageProps {
  /** 测试与验收演示用：直接注入草稿（preset 之外的确定性入口）。 */
  initialDraft?: ProjectDraft;
  initialStep?: number;
  projectId?: string;
  mockEnabled?: boolean;
}

const STEP_OPTIONS = [
  { title: '项目信息', content: '标题 / 栏目 / 嘉宾 / 热词' },
  { title: '嘉宾授权', content: '授权书与有效期' },
  { title: '录音上传', content: '分片上传与提交' },
];

function readPreset(): PresetName | null {
  if (typeof window === 'undefined') return null;
  const value = new URLSearchParams(window.location.search).get('preset');
  return isPresetName(value) ? value : null;
}

function readStep(): number {
  if (typeof window === 'undefined') return 0;
  const raw = Number(new URLSearchParams(window.location.search).get('step'));
  return Number.isInteger(raw) && raw >= 1 && raw <= 3 ? raw - 1 : 0;
}

function draftFromLocation(): ProjectDraft {
  const preset = readPreset();
  return preset ? createDraftFromPreset(preset) : createEmptyProject();
}

export default function NewContentProjectPage({
  initialDraft,
  initialStep,
  projectId = 'prj_local_2360',
  mockEnabled = import.meta.env.VITE_USE_MOCK !== 'false',
}: NewContentProjectPageProps) {
  const navigate = useNavigate();
  const [project, setProject] = useState<ProjectDraft>(() => initialDraft ?? draftFromLocation());
  const [step, setStep] = useState(() => initialStep ?? readStep());
  const [infoErrors, setInfoErrors] = useState<ProjectInfoErrors>({});
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [processState, setProcessState] = useState<ProcessStartState>({ status: 'idle', serverMissing: [] });
  const [leaveOpen, setLeaveOpen] = useState(false);

  const uploader = useUploadController(projectId);
  const pendingRef = useRef(false);
  pendingRef.current = uploader.pending;
  const allowLeaveRef = useRef(false);

  const missing = useMemo(() => collectMissingGuests(project), [project]);

  // 有未完成上传时：刷新 / 关闭 / 地址栏跳转 → 浏览器原生确认框。
  useEffect(
    () =>
      registerBeforeUnloadGuard({
        isDirty: () => pendingRef.current,
        onBlocked: () => undefined,
      }),
    [],
  );

  // 有未完成上传时：站内路由跳转 → 页面内确认弹窗。
  const blocker = useBlocker(
    useCallback(
      ({ currentLocation, nextLocation }: { currentLocation: { pathname: string }; nextLocation: { pathname: string } }) =>
        pendingRef.current && !allowLeaveRef.current && currentLocation.pathname !== nextLocation.pathname,
      [],
    ),
  );

  useEffect(() => {
    if (blocker.state === 'blocked') setLeaveOpen(true);
  }, [blocker.state]);

  const updateProject = useCallback((patch: Partial<ProjectDraft>) => {
    setProject((previous) => ({ ...previous, ...patch }));
  }, []);

  const updateGuest = useCallback((guestId: string, patch: Partial<GuestDraft>) => {
    setProject((previous) => ({
      ...previous,
      guests: previous.guests.map((guest) => (guest.id === guestId ? { ...guest, ...patch } : guest)),
    }));
  }, []);

  const addGuest = useCallback(() => {
    setProject((previous) => {
      const nextIndex = previous.guests.length + 1;
      return { ...previous, guests: [...previous.guests, createGuest(`guest-${nextIndex}-${Date.now()}`)] };
    });
  }, []);

  const removeGuest = useCallback((guestId: string) => {
    setProject((previous) =>
      previous.guests.length <= 1
        ? previous
        : { ...previous, guests: previous.guests.filter((guest) => guest.id !== guestId) },
    );
  }, []);

  const goNext = () => {
    if (step === 0) {
      const errors = validateProjectInfo(project);
      setInfoErrors(errors);
      if (hasErrors(errors)) return;
    }
    setStep((previous) => Math.min(previous + 1, 2));
  };

  const goPrevious = () => setStep((previous) => Math.max(previous - 1, 0));

  const startProcess = async () => {
    if (missing.length > 0) return;
    setProcessState({ status: 'submitting', serverMissing: [] });
    try {
      const created = await api.createProject({
        title: project.title.trim(),
        columnType: project.columnType,
        host: project.host.trim(),
        recordingDate: project.recordingDate,
        keywords: project.keywords,
        brandWhitelist: project.brandWhitelist,
        guests: project.guests.map((guest) => ({ id: guest.id, displayName: guest.displayName.trim() })),
      });
      const result = await api.processProject(created.id, {
        uploadId: uploader.snapshot.uploadId,
        guestCount: project.guests.length,
      });
      setProcessState({ status: 'submitted', serverMissing: [], taskId: result.taskId });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setProcessState({
          status: 'blocked',
          serverMissing: normalizeMissingGuests(error.detail),
        });
        return;
      }
      setProcessState({
        status: 'error',
        serverMissing: [],
        message: error instanceof ApiError ? error.message : '提交失败，请稍后重试',
      });
    }
  };

  const confirmLeave = () => {
    allowLeaveRef.current = true;
    setLeaveOpen(false);
    blocker.proceed?.();
  };

  const cancelLeave = () => {
    blocker.reset?.();
    setLeaveOpen(false);
  };

  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__main">
          <div className="page-header__crumb">个人 IP 内容助手 / 新建内容项目</div>
          <h1 className="page-header__title">新建内容项目</h1>
        </div>
        <div className="page-header__actions">
          {uploader.pending ? (
            <Tag theme="warning" variant="light" data-testid="pending-upload-tag">
              有未完成的上传
            </Tag>
          ) : null}
          <Button variant="outline" onClick={() => navigate('/workbench/ip/projects')} data-testid="btn-back">
            返回项目列表
          </Button>
        </div>
      </header>

      <main className="page-body">
        <div className="panel panel--steps">
          <Steps current={step} options={STEP_OPTIONS} />
        </div>

        {mockEnabled ? (
          <div className="mock-banner" data-testid="mock-banner">
            当前为 mock 接口模式（VITE_USE_MOCK 默认开启）；下方可切换接口场景以复现验收用例。
          </div>
        ) : null}

        {step === 0 ? (
          <StepProjectInfo
            project={project}
            errors={infoErrors}
            onChange={updateProject}
            onGuestNameChange={(guestId, displayName) => updateGuest(guestId, { displayName })}
            onAddGuest={addGuest}
            onRemoveGuest={removeGuest}
          />
        ) : null}

        {step === 1 ? <StepGuestAuth project={project} onGuestChange={updateGuest} /> : null}

        {step === 2 ? (
          <div className="step-upload">
            <RecordingUploadCard
              controller={uploader}
              selectedFile={selectedFile}
              onSelectFile={setSelectedFile}
              onStart={() => {
                if (selectedFile) void uploader.start(selectedFile);
              }}
            />
            {mockEnabled ? <MockPanel /> : null}
            <ProcessStartCard project={project} missing={missing} state={processState} onStart={() => void startProcess()} />
          </div>
        ) : null}

        <div className="page-footer">
          <Button onClick={goPrevious} disabled={step === 0} data-testid="btn-previous">
            上一步
          </Button>
          {step < 2 ? (
            <Button theme="primary" onClick={goNext} data-testid="btn-next">
              下一步
            </Button>
          ) : (
            <span className="page-footer__hint">
              共 3 步，当前为最后一步；授权完整后点击下方「开始处理」提交任务。
            </span>
          )}
        </div>
      </main>

      <Dialog
        visible={leaveOpen}
        header="有未完成的上传"
        body="录音仍在分片上传中（或已暂停）。离开本页会中断上传，已上传的分片会保留，下次可继续。确定离开吗？"
        confirmBtn="离开页面"
        cancelBtn="继续上传"
        onConfirm={confirmLeave}
        onCancel={cancelLeave}
        onClose={cancelLeave}
        data-testid="leave-dialog"
      />
    </div>
  );
}
