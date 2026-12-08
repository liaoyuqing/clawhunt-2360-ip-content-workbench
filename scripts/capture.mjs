// 用 playwright-core 驱动本机 Edge，抓 3 步截图与 AC1/AC2 验收截图，并写出机器可读证据日志。
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const rootDir = join(here, '..');
const shotDir = join(rootDir, 'docs', 'screenshots');
const checkDir = join(rootDir, 'docs', 'checks');
const edgePath = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const baseUrl = process.env.APP_URL || 'http://localhost:5173';
const audioFile = join(rootDir, 'demo', 'recording-demo.wav');

mkdirSync(shotDir, { recursive: true });
mkdirSync(checkDir, { recursive: true });

const rows = [];
function record(ac, item, expected, actual, evidence) {
  rows.push([ac, item, expected, actual, evidence].join('\t'));
  console.log(`${ac}\t${item}\t期望=${expected}\t实测=${actual}\t证据=${evidence}`);
}

const browser = await chromium.launch({ executablePath: edgePath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, locale: 'zh-CN' });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text());
});
page.on('pageerror', (error) => consoleErrors.push(String(error)));

async function gotoStep(preset, step, extra = '') {
  await page.goto(`${baseUrl}/workbench/ip/projects/new?preset=${preset}&step=${step}${extra}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="mock-banner"]');
  // 整页截图时把吸顶头部与吸底页脚改为普通流，避免固定定位遮住表单内容（仅影响截图，不影响页面本身）。
  await page.addStyleTag({ content: '.page-header,.page-footer{position:static!important;box-shadow:none!important;}' });
}

// 1. 三个步骤截图
await gotoStep('authorized', 1);
await page.screenshot({ path: join(shotDir, 'step-1-project-info.png'), fullPage: true });
record('STEP', 'step-1-project-info', '项目信息表单可见', await page.locator('[data-testid="input-title"]').count() + ' 个标题输入', 'docs/screenshots/step-1-project-info.png');

await gotoStep('authorized', 2);
await page.waitForSelector('[data-testid="guest-card-guest-1"]');
await page.screenshot({ path: join(shotDir, 'step-2-guest-auth.png'), fullPage: true });
record('STEP', 'step-2-guest-auth', '3 张嘉宾授权卡', await page.locator('[data-testid^="guest-card-"]').count() + ' 张', 'docs/screenshots/step-2-guest-auth.png');

await gotoStep('authorized', 3);
await page.screenshot({ path: join(shotDir, 'step-3-recording-upload.png'), fullPage: true });
record('STEP', 'step-3-recording-upload', '录音上传区与提交区可见', await page.locator('[data-testid="step-recording-upload"]').count() + ' 个上传卡片', 'docs/screenshots/step-3-recording-upload.png');

// 2. AC1：现场版 3 位嘉宾只完成 2 位授权
await gotoStep('ac1', 3);
await page.waitForSelector('[data-testid="btn-start-process"]');
const startButton = page.locator('[data-testid="btn-start-process"]');
const disabledAttr = await startButton.getAttribute('disabled');
const disabledClass = (await startButton.getAttribute('class')) ?? '';
const disabledFlag = (await startButton.getAttribute('data-disabled')) ?? '';
const missingText = (await page.locator('[data-testid="missing-auth-list"]').innerText()).replace(/\s+/g, ' ').trim();
const hintText = (await page.locator('[data-testid="start-process-hint"]').innerText()).trim();
await page.screenshot({ path: join(shotDir, 'ac1-start-disabled-missing-list.png'), fullPage: true });
record('AC1', 'start-button-disabled', 'true', `${disabledAttr !== null && disabledClass.includes('t-is-disabled') && disabledFlag === 'true'}`.toString() === 'true' ? 'true' : `false(disabled=${disabledAttr},class=${disabledClass},data-disabled=${disabledFlag})`, 'docs/screenshots/ac1-start-disabled-missing-list.png');
record('AC1', 'missing-guests-text', '谢青禾 列出缺失授权范围/有效期/扫描件', missingText, 'docs/screenshots/ac1-start-disabled-missing-list.png');
record('AC1', 'start-hint', '缺失嘉宾：谢青禾', hintText, 'docs/screenshots/ac1-start-disabled-missing-list.png');

// 3. AC2：422 错误码中文提示
await gotoStep('authorized', 3, '&scenario=audio-too-long');
await page.setInputFiles('[data-testid="audio-input"]', audioFile);
await page.click('[data-testid="btn-upload-start"]');
await page.waitForSelector('[data-testid="upload-error-AUDIO_TOO_LONG"]');
const tooLong = (await page.locator('[data-testid="upload-error-AUDIO_TOO_LONG"]').innerText()).replace(/\s+/g, ' ').trim();
await page.screenshot({ path: join(shotDir, 'ac2-audio-too-long.png'), fullPage: true });
record('AC2', 'AUDIO_TOO_LONG-message', '录音超过 4 小时', tooLong, 'docs/screenshots/ac2-audio-too-long.png');

await gotoStep('authorized', 3, '&scenario=unsupported-format');
await page.setInputFiles('[data-testid="audio-input"]', audioFile);
await page.click('[data-testid="btn-upload-start"]');
await page.waitForSelector('[data-testid="upload-error-UNSUPPORTED_FORMAT"]');
const unsupported = (await page.locator('[data-testid="upload-error-UNSUPPORTED_FORMAT"]').innerText()).replace(/\s+/g, ' ').trim();
await page.screenshot({ path: join(shotDir, 'ac2-unsupported-format.png'), fullPage: true });
record('AC2', 'UNSUPPORTED_FORMAT-message', '不支持的音频格式', unsupported, 'docs/screenshots/ac2-unsupported-format.png');

// 4. 额外：分片上传过程中的进度（用于 README 与 AC3 对照）
await gotoStep('authorized', 3, '&scenario=flaky-chunks&mockLatency=120');
await page.setInputFiles('[data-testid="audio-input"]', audioFile);
await page.click('[data-testid="btn-upload-start"]');
await page.waitForSelector('[data-testid="retry-log"]', { timeout: 20000 });
const progressText = (await page.locator('[data-testid="upload-progress"]').innerText()).replace(/\s+/g, ' ').trim();
const retryText = (await page.locator('[data-testid="retry-log"]').innerText()).replace(/\s+/g, ' ').trim();
await page.screenshot({ path: join(shotDir, 'upload-progress-with-retry.png'), fullPage: true });
record('UPLOAD', 'progress-and-retry', '重试日志出现且进度可读', progressText + ' | ' + retryText, 'docs/screenshots/upload-progress-with-retry.png');

writeFileSync(join(checkDir, 'ac-states.log'), ['AC\tITEM\tEXPECTED\tACTUAL\tEVIDENCE', ...rows].join('\n') + '\n', 'utf8');
writeFileSync(join(checkDir, 'console-errors.log'), consoleErrors.length === 0 ? 'no console errors\n' : consoleErrors.join('\n') + '\n', 'utf8');
console.log('console errors:', consoleErrors.length);
await browser.close();