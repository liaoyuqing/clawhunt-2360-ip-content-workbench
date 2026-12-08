import { MockServer, isMockScenario, type MockScenario } from './mockServer';

export interface InstalledMock {
  server: MockServer;
  uninstall: () => void;
}

export function scenarioFromSearch(search: string): MockScenario {
  const value = new URLSearchParams(search).get('scenario');
  return isMockScenario(value) ? value : 'normal';
}

export function latencyFromSearch(search: string, fallback: number): number {
  const raw = new URLSearchParams(search).get('mockLatency');
  const parsed = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/**
 * 用内存 mock 接管本页调用的 /api/v1/ip/* 请求；其他请求仍走真实 fetch。
 * 生产环境把 VITE_USE_MOCK 设为 false 即可完全关闭（页面改为请求真实网关）。
 */
export function installMockServer(options: { latencyMs?: number; scenario?: MockScenario } = {}): InstalledMock {
  const search = typeof window === 'undefined' ? '' : window.location.search;
  const server = new MockServer({
    scenario: options.scenario ?? scenarioFromSearch(search),
    latencyMs: options.latencyMs ?? latencyFromSearch(search, 140),
  });
  const target = globalThis as typeof globalThis & { __ipMockServer?: MockServer };
  target.__ipMockServer = server;

  const originalFetch = globalThis.fetch?.bind(globalThis);
  const patched = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    if (url.includes('/api/v1/ip/')) return server.handle(url, init ?? {}) as unknown as Promise<Response>;
    if (!originalFetch) return Promise.reject(new Error('fetch unavailable'));
    return originalFetch(input as RequestInfo, init);
  };
  globalThis.fetch = patched as typeof fetch;

  return {
    server,
    uninstall: () => {
      if (originalFetch) globalThis.fetch = originalFetch as typeof fetch;
      delete target.__ipMockServer;
    },
  };
}
