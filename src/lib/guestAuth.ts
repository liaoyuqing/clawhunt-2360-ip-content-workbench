import {
  type GuestDraft,
  type MissingAuthItem,
  type MissingGuest,
  type ProjectDraft,
  MISSING_ITEM_LABELS,
} from './model';

/**
 * 单张嘉宾卡的缺失项。判定规则（README 与 docs/acceptance.md 同步）：
 * - 显示名非空；
 * - 授权书编号非空；
 * - 授权范围至少 1 项；
 * - 有效期起止齐全且 起 <= 止；
 * - 有效期覆盖录制日期（录制日期存在时才判定）；
 * - 授权书扫描件已上传。
 */
export function collectGuestMissing(guest: GuestDraft, recordingDate: string): MissingAuthItem[] {
  const missing: MissingAuthItem[] = [];
  if (!guest.displayName.trim()) missing.push('displayName');
  if (!guest.authDocNo.trim()) missing.push('authDocNo');
  if (guest.scopes.length === 0) missing.push('scopes');

  const from = guest.validFrom ? guest.validFrom.slice(0, 10) : '';
  const to = guest.validTo ? guest.validTo.slice(0, 10) : '';
  if (!from || !to || from > to) {
    missing.push('validity');
  } else if (recordingDate && (recordingDate < from || recordingDate > to)) {
    missing.push('recordingDateCoverage');
  }

  if (!guest.scan) missing.push('scan');
  return missing;
}

export function isGuestAuthorized(guest: GuestDraft, recordingDate: string): boolean {
  return collectGuestMissing(guest, recordingDate).length === 0;
}

/** 'valid' 授权有效 / 'invalid' 已填但有缺失 / 'draft' 完全未填 */
export function guestAuthState(guest: GuestDraft, recordingDate: string): 'valid' | 'invalid' | 'draft' {
  const touched =
    Boolean(guest.authDocNo.trim()) ||
    guest.scopes.length > 0 ||
    Boolean(guest.validFrom) ||
    Boolean(guest.validTo) ||
    Boolean(guest.scan);
  if (isGuestAuthorized(guest, recordingDate)) return 'valid';
  return touched ? 'invalid' : 'draft';
}

export function collectMissingGuests(project: ProjectDraft): MissingGuest[] {
  return project.guests
    .map((guest) => ({
      guestId: guest.id,
      guestName: guest.displayName.trim() || '未命名嘉宾',
      missingItems: collectGuestMissing(guest, project.recordingDate),
    }))
    .filter((entry) => entry.missingItems.length > 0);
}

export function formatMissingItems(items: MissingAuthItem[]): string {
  return items.map((item) => MISSING_ITEM_LABELS[item]).join('、');
}

/**
 * 渲染后端 409 的 detail.missingGuests：只信任响应体里的字段，
 * 用于保证“页面缺失清单”与“后端 409 响应字段”是同一份结构。
 */
export function normalizeMissingGuests(payload: unknown): MissingGuest[] {
  if (!payload || typeof payload !== 'object') return [];
  const detail = (payload as { detail?: unknown }).detail;
  if (!detail || typeof detail !== 'object') return [];
  const list = (detail as { missingGuests?: unknown }).missingGuests;
  if (!Array.isArray(list)) return [];
  return list
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .map((entry) => {
      const rawItems = Array.isArray(entry.missingItems) ? entry.missingItems : [];
      const items = rawItems.filter((item): item is MissingAuthItem => typeof item === 'string' && item in MISSING_ITEM_LABELS);
      return {
        guestId: String(entry.guestId ?? ''),
        guestName: String(entry.guestName ?? '未命名嘉宾'),
        missingItems: items,
      };
    });
}
