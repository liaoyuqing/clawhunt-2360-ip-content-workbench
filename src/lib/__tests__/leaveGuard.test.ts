import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasPendingUpload, registerBeforeUnloadGuard } from '../leaveGuard';

const unregisters: Array<() => void> = [];

afterEach(() => {
  while (unregisters.length > 0) unregisters.pop()!();
});

describe('离开页面确认（AC4 单元层）', () => {
  it('有未完成上传时 beforeunload 被阻止', () => {
    const onBlocked = vi.fn();
    unregisters.push(registerBeforeUnloadGuard({ isDirty: () => true, onBlocked }));
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(onBlocked).toHaveBeenCalledTimes(1);
  });

  it('没有未完成上传时不拦截刷新/关闭', () => {
    const onBlocked = vi.fn();
    unregisters.push(registerBeforeUnloadGuard({ isDirty: () => false, onBlocked }));
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(onBlocked).not.toHaveBeenCalled();
  });

  it('isDirty 为 false 时阻止逻辑不再生效（上传完成后放行）', () => {
    let dirty = true;
    unregisters.push(registerBeforeUnloadGuard({ isDirty: () => dirty }));
    const blocked = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);
    dirty = false;
    const allowed = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(allowed);
    expect(allowed.defaultPrevented).toBe(false);
  });

  it('只有上传中/暂停/重试等状态算未完成', () => {
    expect(hasPendingUpload('initializing')).toBe(true);
    expect(hasPendingUpload('uploading')).toBe(true);
    expect(hasPendingUpload('retrying')).toBe(true);
    expect(hasPendingUpload('paused')).toBe(true);
    expect(hasPendingUpload('completed')).toBe(false);
    expect(hasPendingUpload('failed')).toBe(false);
    expect(hasPendingUpload('idle')).toBe(false);
  });
});
