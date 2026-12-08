// 生成演示用音频与扫描件：全部为程序合成的虚构数据，不含真实人物信息。
import { mkdirSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const demoDir = join(here, '..', 'demo');
mkdirSync(demoDir, { recursive: true });

function writeWav(path, { seconds = 40, sampleRate = 44100, channels = 1 } = {}) {
  const samples = seconds * sampleRate;
  const bytesPerSample = 2;
  const dataSize = samples * channels * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * channels * bytesPerSample, 28);
  buffer.writeUInt16LE(channels * bytesPerSample, 32);
  buffer.writeUInt16LE(bytesPerSample * 8, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);
  for (let index = 0; index < samples; index += 1) {
    const value = Math.round(Math.sin((2 * Math.PI * 220 * index) / sampleRate) * 8000);
    buffer.writeInt16LE(value, 44 + index * bytesPerSample);
  }
  writeFileSync(path, buffer);
  return statSync(path);
}

function writePdf(path) {
  const content = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] >> endobj',
    'trailer << /Root 1 0 R >>',
    '%%EOF',
  ].join('\n');
  writeFileSync(path, content, 'utf8');
  return statSync(path);
}

const wav = writeWav(join(demoDir, 'recording-demo.wav'));
const pdf = writePdf(join(demoDir, 'auth-scan-demo.pdf'));
console.log('demo/recording-demo.wav', wav.size, 'bytes');
console.log('demo/auth-scan-demo.pdf', pdf.size, 'bytes');
