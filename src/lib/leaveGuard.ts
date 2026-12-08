export type LeaveGuardReason = 'beforeunload' | 'navigation';

export interface LeaveGuardOptions {
  /** 当前是否有未完成的录音上传。 */
  isDirty: () => boolean;
  /** 命中拦截时的回调（用于页面内提示或埋点）。 */
  onBlocked?: (reason: LeaveGuardReason) => void;
}

/**
 * 注册浏览器原生的 beforeunload 守卫：有未完成上传时，刷新/关闭/地址栏跳转会弹出浏览器确认框。
 * 返回注销函数。无未完成上传时不拦截（不打扰用户）。
 */
export function registerBeforeUnloadGuard(options: LeaveGuardOptions): () => void {
  const handler = (event: BeforeUnloadEvent): string | undefined => {
    if (!options.isDirty()) return undefined;
    options.onBlocked?.('beforeunload');
    event.preventDefault();
    // 旧版 Chrome / Edge 需要 returnValue 才会显示原生确认框。
    event.returnValue = '';
    return '';
  };

  window.addEventListener('beforeunload', handler as EventListener);
  return () => window.removeEventListener('beforeunload', handler as EventListener);
}

/** 判定“未完成上传”的统一口径，页面与单测共用。 */
export function hasPendingUpload(status: string): boolean {
  return status === 'initializing' || status === 'uploading' || status === 'retrying' || status === 'paused';
}
