import { describe, expect, it } from 'vitest';
import {
  collectGuestMissing,
  collectMissingGuests,
  formatMissingItems,
  guestAuthState,
  isGuestAuthorized,
  normalizeMissingGuests,
} from '../guestAuth';
import { createDraftFromPreset } from '../../features/project/presets';
import { createGuest, type GuestDraft } from '../model';

function completeGuest(): GuestDraft {
  const guest = createGuest('guest-1', '林一舟');
  guest.authDocNo = 'AUTH-2026-0311';
  guest.scopes = ['voice', 'portrait', 'program', 'clip'];
  guest.validFrom = '2026-01-01';
  guest.validTo = '2027-01-01';
  guest.scan = { fileId: 'scan-1', name: 'auth.pdf', size: 1024, mime: 'application/pdf', uploadedAt: '2026-04-01T00:00:00Z' };
  return guest;
}

describe('嘉宾授权完整性', () => {
  it('完整授权的嘉宾没有缺失项', () => {
    expect(collectGuestMissing(completeGuest(), '2026-04-18')).toEqual([]);
    expect(isGuestAuthorized(completeGuest(), '2026-04-18')).toBe(true);
    expect(guestAuthState(completeGuest(), '2026-04-18')).toBe('valid');
  });

  it('空白嘉宾逐项列出缺失（有效期缺失时不再重复报覆盖问题）', () => {
    const missing = collectGuestMissing(createGuest('g1'), '2026-04-18');
    expect(missing).toEqual(['displayName', 'authDocNo', 'scopes', 'validity', 'scan']);
    expect(guestAuthState(createGuest('g1'), '2026-04-18')).toBe('draft');
  });

  it('有效期未覆盖录制日期视为无效', () => {
    const guest = { ...completeGuest(), validTo: '2026-03-31' };
    expect(collectGuestMissing(guest, '2026-04-18')).toEqual(['recordingDateCoverage']);
    expect(guestAuthState(guest, '2026-04-18')).toBe('invalid');
  });

  it('现场版 3 位嘉宾里第 3 位授权不完整（AC1 数据）', () => {
    const project = createDraftFromPreset('ac1');
    const missing = collectMissingGuests(project);
    expect(project.guests).toHaveLength(3);
    expect(missing).toHaveLength(1);
    expect(missing[0].guestName).toBe('谢青禾');
    expect(missing[0].missingItems).toEqual(['scopes', 'validity', 'scan']);
    expect(formatMissingItems(missing[0].missingItems)).toBe('授权范围、有效期、授权书扫描件');
  });

  it('三位嘉宾都完整时没有缺失', () => {
    expect(collectMissingGuests(createDraftFromPreset('authorized'))).toEqual([]);
  });

  it('能解析后端 409 响应的 detail.missingGuests', () => {
    const payload = {
      code: 'GUEST_AUTH_INCOMPLETE',
      message: '嘉宾授权不完整',
      detail: {
        missingGuests: [{ guestId: 'guest-3', guestName: '谢青禾', missingItems: ['scan', 'validity'] }],
      },
    };
    expect(normalizeMissingGuests(payload)).toEqual([
      { guestId: 'guest-3', guestName: '谢青禾', missingItems: ['scan', 'validity'] },
    ]);
  });

  it('字段名异常时 409 解析不抛错，未知缺失项被丢弃', () => {
    expect(normalizeMissingGuests({ detail: { missingGuests: [{ guestName: '谢青禾', missingItems: ['scan', 'unknown'] }] } })).toEqual([
      { guestId: '', guestName: '谢青禾', missingItems: ['scan'] },
    ]);
    expect(normalizeMissingGuests(null)).toEqual([]);
  });
});
