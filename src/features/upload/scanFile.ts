import { SCAN_MIME_TYPES, SCAN_MAX_BYTES } from '../../lib/model';

export interface ScanLikeFile {
  name: string;
  size: number;
  type: string;
}

/** 授权书扫描件前端校验：PDF / JPG / PNG，≤ 10MB。返回中文错误或 null。 */
export function validateScanFile(file: ScanLikeFile): string | null {
  const lower = file.name.toLowerCase();
  const extensionOk = ['.pdf', '.jpg', '.jpeg', '.png'].some((ext) => lower.endsWith(ext));
  const mimeOk = SCAN_MIME_TYPES.includes(file.type) || file.type === '';
  if (!extensionOk || !mimeOk) return '仅支持 PDF / JPG / PNG 格式';
  if (file.size <= 0) return '文件内容为空，请重新选择';
  if (file.size > SCAN_MAX_BYTES) return '文件超过 10MB，请压缩后重新上传';
  return null;
}
