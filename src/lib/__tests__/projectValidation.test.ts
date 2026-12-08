import { describe, expect, it } from 'vitest';
import { hasErrors, validateProjectInfo } from '../projectValidation';
import { createEmptyProject, createGuest, type ProjectDraft } from '../model';

function validProject(): ProjectDraft {
  const project = createEmptyProject();
  project.title = '产业协同现场对谈 · 第 12 期';
  project.columnType = 'live';
  project.host = '顾南舟';
  project.recordingDate = '2026-04-18';
  project.guests = [createGuest('guest-1', '林一舟')];
  return project;
}

describe('项目信息表单校验', () => {
  it('完整表单没有错误', () => {
    expect(validateProjectInfo(validProject())).toEqual({});
    expect(hasErrors(validateProjectInfo(validProject()))).toBe(false);
  });

  it('标题、主持人、录制日期、栏目类型必填', () => {
    const errors = validateProjectInfo(createEmptyProject());
    expect(errors.title).toBe('请填写项目标题');
    expect(errors.columnType).toBe('请选择栏目类型');
    expect(errors.host).toBe('请填写主持人');
    expect(errors.recordingDate).toBe('请选择录制日期');
    expect(errors.guests).toBe('请检查嘉宾列表');
    expect(errors.guestNames).toEqual({ 'guest-1': '请填写嘉宾显示名' });
  });

  it('标题超过 80 字报错', () => {
    const project = validProject();
    project.title = '标'.repeat(81);
    expect(validateProjectInfo(project).title).toBe('项目标题不超过 80 个字符');
  });

  it('热词超过 50 个报错', () => {
    const project = validProject();
    project.keywords = Array.from({ length: 51 }, (_, index) => '热词' + index);
    expect(validateProjectInfo(project).keywords).toBe('热词最多 50 个，当前 51 个');
  });

  it('单条热词超过 20 字报错', () => {
    const project = validProject();
    project.keywords = ['一'.repeat(21)];
    expect(validateProjectInfo(project).keywords).toBe('单个热词不超过 20 个字符');
  });

  it('嘉宾显示名为空或重复时报错', () => {
    const project = validProject();
    project.guests = [createGuest('guest-1', '  ')];
    expect(validateProjectInfo(project).guestNames).toEqual({ 'guest-1': '请填写嘉宾显示名' });
    project.guests = [createGuest('guest-1', '林一舟'), createGuest('guest-2', '林一舟')];
    expect(validateProjectInfo(project).guestNames).toEqual({ 'guest-1': '嘉宾显示名重复', 'guest-2': '嘉宾显示名重复' });
  });

  it('品牌白名单单条超过 20 字报错', () => {
    const project = validProject();
    project.brandWhitelist = ['品'.repeat(21)];
    expect(validateProjectInfo(project).brandWhitelist).toBe('单个品牌不超过 20 个字符');
  });
});
