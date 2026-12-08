import { describe, expect, it } from 'vitest';
import { normalizeTag, removeTag, tryAddTag } from '../tags';

describe('标签输入', () => {
  it('去除首尾空白并压缩内部空格', () => {
    expect(normalizeTag('  品牌   联名  ')).toBe('品牌   联名');
    expect(normalizeTag('##热点话题')).toBe('热点话题');
    expect(normalizeTag('\u3000')).toBe('');
  });

  it('空标签被拒绝', () => {
    expect(tryAddTag([], '   ', { limit: 50 })).toEqual({ ok: false, reason: 'empty', tags: [] });
  });

  it('重复标签被拒绝', () => {
    const result = tryAddTag(['品牌'], '品牌', { limit: 50 });
    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.reason).toBe('duplicate');
    expect(result.tags).toEqual(['品牌']);
  });

  it('超过 50 个热词时拒绝第 51 个', () => {
    const tags = Array.from({ length: 50 }, (_, index) => '热词' + index);
    const result = tryAddTag(tags, '热词50', { limit: 50 });
    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.reason).toBe('limit');
    expect(result.tags).toHaveLength(50);
  });

  it('单个标签超过 20 字被拒绝', () => {
    const result = tryAddTag([], '一'.repeat(21), { limit: 50 });
    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.reason).toBe('tooLong');
  });

  it('合法标签追加到末尾，且可以删除', () => {
    const added = tryAddTag(['主持'], '现场版', { limit: 50 });
    expect(added).toEqual({ ok: true, tags: ['主持', '现场版'] });
    expect(removeTag(added.tags, '主持')).toEqual(['现场版']);
  });
});