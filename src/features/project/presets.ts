import { createEmptyProject, type GuestDraft, type ProjectDraft } from '../../lib/model';

export type PresetName = 'empty' | 'ac1' | 'authorized';

export function isPresetName(value: string | null | undefined): value is PresetName {
  return value === 'empty' || value === 'ac1' || value === 'authorized';
}

function guest(partial: Partial<GuestDraft> & { id: string; displayName: string }): GuestDraft {
  return {
    authDocNo: '',
    scopes: [],
    validFrom: '',
    validTo: '',
    scan: null,
    ...partial,
  };
}

/**
 * 验收演示预设（仅 mock 模式使用）：
 * - ac1：现场版 3 位嘉宾，只完成 2 位授权，用于 AC1「开始处理」置灰 + 缺失清单；
 * - authorized：3 位全部授权有效，用于 409 分支与正常提交；
 * - empty：空白表单。
 */
export function createDraftFromPreset(name: PresetName): ProjectDraft {
  if (name === 'empty') return createEmptyProject();

  const base: ProjectDraft = {
    title: '产业协同现场对谈 · 第 12 期',
    columnType: 'live',
    host: '顾南舟',
    recordingDate: '2026-04-18',
    keywords: ['产业协同', '园区运营', '会员增长', '内容 IP'],
    brandWhitelist: ['云栖商会', '北辰产服'],
    guests: [],
  };

  const first = guest({
    id: 'guest-1',
    displayName: '林一舟',
    authDocNo: 'AUTH-2026-0311',
    scopes: ['voice', 'portrait', 'program', 'clip'],
    validFrom: '2026-01-01',
    validTo: '2026-12-31',
    scan: {
      fileId: 'scan_demo_0001',
      name: '林一舟-肖像与声音授权书.pdf',
      size: 284112,
      mime: 'application/pdf',
      uploadedAt: '2026-03-30T10:12:00+08:00',
    },
  });

  const second = guest({
    id: 'guest-2',
    displayName: '周未',
    authDocNo: 'AUTH-2026-0327',
    scopes: ['voice', 'portrait', 'program'],
    validFrom: '2026-02-01',
    validTo: '2026-11-30',
    scan: {
      fileId: 'scan_demo_0002',
      name: '周未-授权书扫描件.jpg',
      size: 1245312,
      mime: 'image/jpeg',
      uploadedAt: '2026-03-30T10:14:00+08:00',
    },
  });

  if (name === 'authorized') {
    const third = guest({
      id: 'guest-3',
      displayName: '谢青禾',
      authDocNo: 'AUTH-2026-0402',
      scopes: ['voice', 'program'],
      validFrom: '2026-03-01',
      validTo: '2026-09-30',
      scan: {
        fileId: 'scan_demo_0003',
        name: '谢青禾-授权书.pdf',
        size: 198240,
        mime: 'application/pdf',
        uploadedAt: '2026-03-30T10:16:00+08:00',
      },
    });
    return { ...base, guests: [first, second, third] };
  }

  const thirdIncomplete = guest({
    id: 'guest-3',
    displayName: '谢青禾',
    authDocNo: 'AUTH-2026-0402',
  });
  return { ...base, guests: [first, second, thirdIncomplete] };
}
