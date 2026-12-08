import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProcessStartCard } from '../ProcessStartCard';
import { createDraftFromPreset } from '../presets';
import { collectMissingGuests } from '../../../lib/guestAuth';

describe('提交处理区（AC1 界面判据）', () => {
  it('现场版 3 位嘉宾只填 2 位授权时，按钮置灰并列出缺失嘉宾', () => {
    const project = createDraftFromPreset('ac1');
    const missing = collectMissingGuests(project);
    render(<ProcessStartCard project={project} missing={missing} state={{ status: 'idle', serverMissing: [] }} onStart={vi.fn()} />);

    const button = screen.getByTestId('btn-start-process');
    // TDesign Button 渲染为 div + t-is-disabled，用属性与类名双重判定置灰。
    expect(button).toHaveAttribute('disabled');
    expect(button.className).toContain('t-is-disabled');
    expect(button).toHaveAttribute('data-disabled', 'true');
    expect(screen.getByTestId('missing-guest-谢青禾')).toHaveTextContent('缺失：授权范围、有效期、授权书扫描件');
    expect(screen.queryByTestId('missing-guest-林一舟')).toBeNull();
    expect(screen.getByTestId('start-process-hint')).toHaveTextContent('缺失嘉宾：谢青禾');
    expect(screen.getByTestId('missing-alert')).toHaveTextContent('还有 1 位嘉宾授权不完整');
  });

  it('三位嘉宾授权都完整时按钮可用且不显示缺失清单', () => {
    const project = createDraftFromPreset('authorized');
    render(<ProcessStartCard project={project} missing={[]} state={{ status: 'idle', serverMissing: [] }} onStart={vi.fn()} />);

    const button = screen.getByTestId('btn-start-process');
    expect(button).not.toHaveAttribute('disabled');
    expect(button.className).not.toContain('t-is-disabled');
    expect(button).toHaveAttribute('data-disabled', 'false');
    expect(screen.queryByTestId('missing-auth-list')).toBeNull();
    expect(screen.getByTestId('start-process-hint')).toHaveTextContent('授权完整，可以开始处理');
  });

  it('后端返回 409 时展示服务端缺失清单', () => {
    const project = createDraftFromPreset('authorized');
    render(
      <ProcessStartCard
        project={project}
        missing={[]}
        state={{
          status: 'blocked',
          serverMissing: [{ guestId: 'guest-3', guestName: '谢青禾', missingItems: ['scan', 'validity'] }],
        }}
        onStart={vi.fn()}
      />,
    );

    expect(screen.getByTestId('server-missing-list')).toHaveTextContent('谢青禾');
    expect(screen.getByTestId('server-missing-list')).toHaveTextContent('缺失：授权书扫描件、有效期');
  });
});
