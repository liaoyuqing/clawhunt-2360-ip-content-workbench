import { TAG_MAX_LENGTH } from './model';

export type AddTagResult =
  | { ok: true; tags: string[] }
  | { ok: false; reason: 'empty' | 'duplicate' | 'limit' | 'tooLong'; tags: string[] };

export function normalizeTag(raw: string): string {
  return raw.trim().replace(/^#+/, '').trim();
}

export function tryAddTag(tags: string[], raw: string, options: { limit: number; maxLength?: number }): AddTagResult {
  const tag = normalizeTag(raw);
  if (!tag) return { ok: false, reason: 'empty', tags };
  if (tag.length > (options.maxLength ?? TAG_MAX_LENGTH)) return { ok: false, reason: 'tooLong', tags };
  if (tags.includes(tag)) return { ok: false, reason: 'duplicate', tags };
  if (tags.length >= options.limit) return { ok: false, reason: 'limit', tags };
  return { ok: true, tags: [...tags, tag] };
}

export function removeTag(tags: string[], tag: string): string[] {
  return tags.filter((item) => item !== tag);
}
