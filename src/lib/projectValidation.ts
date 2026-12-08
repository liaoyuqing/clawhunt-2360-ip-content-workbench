import { HOT_WORD_LIMIT, TAG_MAX_LENGTH, type ProjectDraft } from './model';

export interface ProjectInfoErrors {
  title?: string;
  columnType?: string;
  host?: string;
  recordingDate?: string;
  keywords?: string;
  brandWhitelist?: string;
  guests?: string;
  guestNames?: Record<string, string>;
}

export function validateProjectInfo(project: ProjectDraft): ProjectInfoErrors {
  const errors: ProjectInfoErrors = {};

  const title = project.title.trim();
  if (!title) errors.title = '请填写项目标题';
  else if (title.length > 80) errors.title = '项目标题不超过 80 个字符';

  if (!project.columnType) errors.columnType = '请选择栏目类型';

  if (!project.host.trim()) errors.host = '请填写主持人';

  if (!project.recordingDate) errors.recordingDate = '请选择录制日期';

  if (project.keywords.length > HOT_WORD_LIMIT) {
    errors.keywords = `热词最多 ${HOT_WORD_LIMIT} 个，当前 ${project.keywords.length} 个`;
  } else if (project.keywords.some((word) => word.length > TAG_MAX_LENGTH)) {
    errors.keywords = `单个热词不超过 ${TAG_MAX_LENGTH} 个字符`;
  }

  if (project.brandWhitelist.some((brand) => brand.length > TAG_MAX_LENGTH)) {
    errors.brandWhitelist = `单个品牌不超过 ${TAG_MAX_LENGTH} 个字符`;
  }

  if (project.guests.length === 0) {
    errors.guests = '至少填写 1 位嘉宾';
  } else {
    const guestNames: Record<string, string> = {};
    const seen = new Map<string, string>();
    for (const guest of project.guests) {
      const name = guest.displayName.trim();
      if (!name) {
        guestNames[guest.id] = '请填写嘉宾显示名';
        continue;
      }
      const previous = seen.get(name);
      if (previous) {
        guestNames[guest.id] = '嘉宾显示名重复';
        guestNames[previous] = '嘉宾显示名重复';
      } else {
        seen.set(name, guest.id);
      }
    }
    if (Object.keys(guestNames).length > 0) {
      errors.guests = '请检查嘉宾列表';
      errors.guestNames = guestNames;
    }
  }

  return errors;
}

export function hasErrors(errors: object): boolean {
  return Object.keys(errors).length > 0;
}
