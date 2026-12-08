export type ColumnType = 'interview' | 'live' | 'lecture';

export const COLUMN_TYPE_LABELS: Record<ColumnType, string> = {
  interview: '对谈',
  live: '现场版',
  lecture: '讲座',
};

export const COLUMN_TYPE_OPTIONS: Array<{ value: ColumnType; label: string }> = [
  { value: 'interview', label: '对谈' },
  { value: 'live', label: '现场版' },
  { value: 'lecture', label: '讲座' },
];

export type AuthScope = 'voice' | 'portrait' | 'program' | 'clip';

export const AUTH_SCOPE_ORDER: AuthScope[] = ['voice', 'portrait', 'program', 'clip'];

export const AUTH_SCOPE_LABELS: Record<AuthScope, string> = {
  voice: '声音',
  portrait: '肖像',
  program: '节目',
  clip: '切片',
};

export const AUTH_SCOPE_OPTIONS: Array<{ value: AuthScope; label: string }> = AUTH_SCOPE_ORDER.map((scope) => ({
  value: scope,
  label: AUTH_SCOPE_LABELS[scope],
}));

export interface AuthScan {
  fileId: string;
  name: string;
  size: number;
  mime: string;
  uploadedAt: string;
}

export interface GuestDraft {
  id: string;
  displayName: string;
  authDocNo: string;
  scopes: AuthScope[];
  validFrom: string;
  validTo: string;
  scan: AuthScan | null;
}

export interface ProjectDraft {
  title: string;
  columnType: ColumnType | '';
  host: string;
  recordingDate: string;
  keywords: string[];
  brandWhitelist: string[];
  guests: GuestDraft[];
}

/** 热词上限，来自需求：标签输入，≤ 50 个。 */
export const HOT_WORD_LIMIT = 50;
/** 单个热词长度上限（交互约束，避免标签溢出）。 */
export const TAG_MAX_LENGTH = 20;
/** 授权书扫描件上限：10MB。 */
export const SCAN_MAX_BYTES = 10 * 1024 * 1024;
/** 录音文件上限：2GB（分片上传协议约定）。 */
export const AUDIO_MAX_BYTES = 2 * 1024 * 1024 * 1024;

export const SCAN_ACCEPT = '.pdf,.jpg,.jpeg,.png';
export const SCAN_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const AUDIO_ACCEPT = '.mp3,.wav,.m4a,.aac,.flac,.ogg';

export type MissingAuthItem = 'displayName' | 'authDocNo' | 'scopes' | 'validity' | 'recordingDateCoverage' | 'scan';

/** 缺失项与文案的唯一映射，页面清单与 409 响应渲染共用。 */
export const MISSING_ITEM_LABELS: Record<MissingAuthItem, string> = {
  displayName: '嘉宾显示名',
  authDocNo: '授权书编号',
  scopes: '授权范围',
  validity: '有效期',
  recordingDateCoverage: '有效期未覆盖录制日期',
  scan: '授权书扫描件',
};

/** 与后端 409 响应 detail.missingGuests[] 完全一致的字段。 */
export interface MissingGuest {
  guestId: string;
  guestName: string;
  missingItems: MissingAuthItem[];
}

/** 后端 409：授权不完整。字段与页面缺失清单一致。 */
export interface GuestAuthIncompleteBody {
  code: 'GUEST_AUTH_INCOMPLETE';
  message: string;
  detail: { missingGuests: MissingGuest[] };
}

export function createGuest(id: string, displayName = ''): GuestDraft {
  return {
    id,
    displayName,
    authDocNo: '',
    scopes: [],
    validFrom: '',
    validTo: '',
    scan: null,
  };
}

export function createEmptyProject(): ProjectDraft {
  return {
    title: '',
    columnType: '',
    host: '',
    recordingDate: '',
    keywords: [],
    brandWhitelist: [],
    guests: [createGuest('guest-1')],
  };
}

export function toIsoDate(value: string): string {
  return value ? value.slice(0, 10) : '';
}
