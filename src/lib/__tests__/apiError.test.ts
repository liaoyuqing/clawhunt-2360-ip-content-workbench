import { describe, expect, it } from 'vitest';
import { AUDIO_ERROR_MESSAGES, describeAudioError, describeScanError, toApiError } from '../apiError';

describe('接口错误码中文化（AC2）', () => {
  it('AUDIO_TOO_LONG 显示「录音超过 4 小时」', () => {
    expect(describeAudioError('AUDIO_TOO_LONG')).toBe('录音超过 4 小时');
  });

  it('UNSUPPORTED_FORMAT 显示不支持的音频格式', () => {
    expect(describeAudioError('UNSUPPORTED_FORMAT')).toBe('不支持的音频格式');
  });

  it('未知错误码回退到后端 message，没有 message 时给出可读兜底', () => {
    expect(describeAudioError('SOMETHING_NEW', '后端原始提示')).toBe('后端原始提示');
    expect(describeAudioError('SOMETHING_NEW')).toBe('上传失败（错误码 SOMETHING_NEW）');
  });

  it('9 个音频错误码都有中文文案', () => {
    expect(Object.keys(AUDIO_ERROR_MESSAGES)).toHaveLength(9);
    for (const message of Object.values(AUDIO_ERROR_MESSAGES)) {
      expect(message).not.toMatch(/[A-Z]{4,}/);
    }
  });

  it('扫描件错误有独立文案', () => {
    expect(describeScanError('UNSUPPORTED_FORMAT')).toBe('仅支持 PDF / JPG / PNG');
    expect(describeScanError('FILE_TOO_LARGE')).toBe('文件超过 10MB，请压缩后重新上传');
  });

  it('toApiError 保留 status / code / detail（传输层抛出的普通对象）', () => {
    const error = toApiError({ status: 422, code: 'AUDIO_TOO_LONG', message: 'too long', detail: { limit: 14400 } });
    expect(error.status).toBe(422);
    expect(error.code).toBe('AUDIO_TOO_LONG');
    expect(error.detail).toEqual({ limit: 14400 });
  });

  it('普通 Error 归类为网络错误', () => {
    const error = toApiError(new Error('fetch failed'));
    expect(error.code).toBe('NETWORK_ERROR');
    expect(error.message).toBe('fetch failed');
  });
});
