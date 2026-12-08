// AC4 录屏：真实 Edge 窗口内开始分片上传，按 F5 触发 Chromium 原生「离开此网站？」确认框。
// 录制范围固定为浏览器窗口矩形（1440x1000 @ 0,0），只录应用窗口内容，不录桌面其他部分。
import { chromium } from 'playwright-core';
import { spawn, execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const rootDir = join(here, '..');
const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const baseUrl = process.env.APP_URL || 'http://localhost:5177';
const audioFile = join(rootDir, 'demo', 'recording-demo.wav');
const videoDir = join(rootDir, 'docs', 'video');
const checkDir = join(rootDir, 'docs', 'checks');
const videoFile = join(videoDir, 'ac4-beforeunload.mp4');
const W = 1440;
const H = 1000;
mkdirSync(videoDir, { recursive: true });
mkdirSync(checkDir, { recursive: true });

const timeline = [];
function mark(text) { const stamp = new Date().toISOString(); timeline.push(`${stamp}\t${text}`); console.log(`[${stamp}] ${text}`); }
function regionCapture(target, frames) {
  return ['-y', '-f', 'gdigrab', '-framerate', '2', '-offset_x', '0', '-offset_y', '0', '-video_size', `${W}x${H}`, '-i', 'desktop', '-frames:v', String(frames), target];
}

const browser = await chromium.launch({ executablePath: edgePath, headless: false, args: ['--window-position=0,0', '--window-size=1440,1000', '--no-first-run'] });
const context = await browser.newContext({ viewport: null, locale: 'zh-CN' });
const page = await context.newPage();
let dialogSeen = false;
page.on('dialog', (dialog) => { dialogSeen = true; mark(`DIALOG type=${dialog.type()}`); });

let recorder = null;
let recorderDone = null;
let edgePid = '0';
try {
  await page.goto(`${baseUrl}/workbench/ip/projects/new?preset=authorized&step=3&scenario=normal&mockLatency=3000`, { waitUntil: 'networkidle' });
  await page.evaluate(() => { document.title = 'Clawhunt 2360 AC4 Demo'; });
  await page.setInputFiles('[data-testid="audio-input"]', audioFile);
  await page.click('[data-testid="btn-upload-start"]');
  await page.waitForFunction(() => { const el = document.querySelector('[data-testid="upload-chunks-done"]'); return el && !/0 \//.test(el.textContent || ''); }, { timeout: 30000 });
  mark('UPLOADING ' + (await page.locator('[data-testid="upload-chunks-done"]').innerText()));

  recorder = spawn(ffmpeg, ['-y', '-f', 'gdigrab', '-framerate', '15', '-offset_x', '0', '-offset_y', '0', '-video_size', `${W}x${H}`, '-i', 'desktop', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', videoFile], { stdio: ['pipe', 'ignore', 'ignore'] });
  recorderDone = new Promise((resolve) => recorder.on('exit', resolve));
  mark('RECORDER started');
  await new Promise((r) => setTimeout(r, 1800));

  const focus = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(rootDir, 'scripts', 'focus-and-reload.ps1'), '-Title', 'Clawhunt 2360 AC4 Demo'], { encoding: 'utf8' });
  mark('FOCUS ' + focus.trim().replace(/\r?\n/g, ' | '));
  if (!dialogSeen) {
    await new Promise((r) => setTimeout(r, 1500));
    if (!dialogSeen) {
      const retry = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(rootDir, 'scripts', 'focus-and-reload.ps1'), '-Title', 'Clawhunt 2360 AC4 Demo'], { encoding: 'utf8' });
      mark('RETRY ' + retry.trim().replace(/\r?\n/g, ' | '));
    }
  }
  await new Promise((r) => setTimeout(r, 5000));
  mark('DIALOG_SEEN=' + dialogSeen);

  execFileSync(ffmpeg, regionCapture(join(checkDir, 'ac4-dialog-frame.png'), 1), { stdio: 'ignore' });
  mark('FRAME captured');
  recorder.stdin.write('q');
  await recorderDone;
  mark('RECORDER stopped');
  edgePid = (focus.match(/found=(\d+)/) || [])[1] || '0';
} finally {
  if (recorder) { try { recorder.stdin.write('q'); } catch {} }
  try { execFileSync('taskkill', ['/PID', edgePid, '/T', '/F'], { stdio: 'ignore' }); mark('EDGE killed'); } catch (error) { mark('taskkill failed'); }
  writeFileSync(join(checkDir, 'ac4-video-timeline.log'), timeline.join('\n') + '\n', 'utf8');
  process.exit(0);
}