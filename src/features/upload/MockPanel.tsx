import { useEffect, useState } from 'react';
import { Select, Tag } from 'tdesign-react';
import { MOCK_SCENARIOS, type MockScenario, type MockServer } from '../../api/mock/mockServer';

function readServer(): MockServer | null {
  const target = globalThis as typeof globalThis & { __ipMockServer?: MockServer };
  return target.__ipMockServer ?? null;
}

export function MockPanel() {
  const [server, setServer] = useState<MockServer | null>(null);
  const [scenario, setScenario] = useState<MockScenario>('normal');
  const [calls, setCalls] = useState(0);

  useEffect(() => {
    const instance = readServer();
    setServer(instance);
    if (instance) {
      setScenario(instance.scenario);
      setCalls(instance.calls.length);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setCalls(readServer()?.calls.length ?? 0), 400);
    return () => clearInterval(timer);
  }, []);

  if (!server) return null;

  return (
    <section className="mock-panel" data-testid="mock-panel">
      <div className="mock-panel__head">
        <Tag theme="warning" variant="light">
          MOCK
        </Tag>
        <span className="mock-panel__title">接口场景（仅 mock 模式可见，生产环境由 VITE_USE_MOCK=false 关闭）</span>
        <span className="mock-panel__calls" data-testid="mock-call-count">已拦截 {calls} 次请求</span>
      </div>
      <Select
        value={scenario}
        options={MOCK_SCENARIOS.map((item) => ({ value: item.value, label: item.label }))}
        onChange={(value) => {
          const next = value as MockScenario;
          server.setScenario(next);
          setScenario(next);
        }}
        data-testid="mock-scenario"
      />
      <p className="mock-panel__hint">{MOCK_SCENARIOS.find((item) => item.value === scenario)?.hint}</p>
    </section>
  );
}
