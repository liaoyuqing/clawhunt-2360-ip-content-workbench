# 验收对照（订单 2360）

环境：Node 26 / Windows，`npm run dev` 后 `http://localhost:5173`；截图与录屏由 Playwright 驱动本机 Edge。

## AC1 授权不完整时「开始处理」置灰并列出缺失嘉宾

- **判据**：`preset=ac1`（现场版，3 位嘉宾）打开第 3 步，「开始处理」按钮带 `disabled` 与 `t-is-disabled`，页面显示「缺失嘉宾：谢青禾」及逐项缺失清单。
- **实测**：`data-disabled=true`、缺失项「授权范围、有效期、授权书扫描件」、告警「还有 1 位嘉宾授权不完整」。
- **边界**：只列缺失项，不列已满足项；缺失项按嘉宾聚合；授权补齐后按钮恢复可点。
- **失败长相**：按钮仍可点、或只显示「授权不完整」不给名单 —— 均视为不通过。
- **证据**：`docs/screenshots/ac1-start-disabled-missing-list.png`；`docs/checks/ac-states.log` 中 AC1 行；单测 `src/features/project/__tests__/ProcessStartCard.test.tsx`。
- **服务端一致性**：`scenario=guest-auth-409` 时后端返回 409 `GUEST_AUTH_INCOMPLETE`，前端用 `normalizeMissingGuests` 渲染同一结构（`detail.missingGuests[].missingItems`）。

## AC2 422 错误码显示中文提示

- **判据**：mock 场景 `audio-too-long` 与 `unsupported-format` 下，页面分别出现「录音超过 4 小时」与「不支持的音频格式」，并保留错误码。
- **实测**：两场景截图分别为 `docs/screenshots/ac2-audio-too-long.png`、`docs/screenshots/ac2-unsupported-format.png`；证据日志 AC2 两行。
- **边界**：未知错误码回退为后端 message 或通用文案；上传中重试不吞错误码（`toApiError` 识别 `{ status, code, detail }`）。
- **失败长相**：直接显示 `AUDIO_TOO_LONG` 英文码、或提示为空。

## AC3 暂停后继续，已完成分片不重复上传

- **判据**：上传 6 片过程中暂停再继续，`putPart` 调用序列为 1..6 且每片恰好 1 次；重试用例中失败分片最多重试 3 次后成功或整体失败。
- **实测**：`npm test` 中 `chunkedUploader.test.ts` 覆盖：暂停/继续调用顺序、每片计数、3 次重试、`uploadedParts` 断点续传跳过。39 条用例全部通过。
- **边界**：暂停发生在分片进行中时，等当前分片结束再停；续传只补缺失分片；重试耗尽后进入 failed 并保留错误码。
- **失败长相**：继续后重复上传 1..k 片（`putCounts` > 1）、或暂停后仍有新分片发出。
- **证据**：`npx vitest run` 输出；`docs/screenshots/upload-progress-with-retry.png` 展示重试日志与进度。

## AC4 有未完成上传时刷新 / 关闭弹确认

- **判据**：上传进行中按 F5，浏览器弹出原生「重新加载站点？你所做的更改可能未保存。」；点取消留在页面且上传可继续；上传完成后不再弹。
- **实测**：`docs/video/ac4-beforeunload.mp4`（约 14 秒，1440×1000 浏览器窗口录制），对话框出现时进度为 3/7、状态「上传中」；`docs/checks/ac4-dialog-frame.png` 为同一时刻截图，`docs/checks/ac4-video-timeline.log` 记录 `DIALOG type=beforeunload` 时间线。
- **边界**：站内跳转由 `useBlocker` + TDesign Dialog 拦截；上传完成 / 取消后 `isDirty=false`，不再拦截。
- **失败长相**：刷新直接重载、无任何提示。
- **证据**：录屏 + 单测 `src/lib/__tests__/leaveGuard.test.ts`（`preventDefault` 与 pending 状态判定）。
- **说明**：录屏为浏览器窗口的外部屏幕录制（Windows gdigrab），不是页面内录制。

## 交付物清单

| 交付物 | 位置 |
| --- | --- |
| 页面代码 | `src/`（3 步页面、组件、校验、上传器） |
| mock 数据与接口 | `src/api/mock/`、`src/features/project/presets.ts` |
| 表单校验与上传单测 | `src/lib/__tests__/`、`src/features/upload/__tests__/`、`src/features/project/__tests__/` |
| 3 个步骤截图 | `docs/screenshots/step-1..3-*.png` |
| AC 截图 | `docs/screenshots/ac1-*.png`、`ac2-*.png`、`upload-progress-with-retry.png` |
| AC4 录屏 | `docs/video/ac4-beforeunload.mp4` + `docs/checks/ac4-dialog-frame.png` |
| 证据日志 | `docs/checks/ac-states.log`、`docs/checks/ac4-video-timeline.log`、`docs/checks/console-errors.log` |
| README | `README.md` |

## 复现步骤

```bash
npm install
npm test
npm run dev
# 浏览器打开 http://localhost:5173/workbench/ip/projects/new?preset=ac1&step=3      # AC1
# http://localhost:5173/workbench/ip/projects/new?preset=authorized&step=3&scenario=audio-too-long        # AC2
# http://localhost:5173/workbench/ip/projects/new?preset=authorized&step=3&scenario=unsupported-format    # AC2
# http://localhost:5173/workbench/ip/projects/new?preset=authorized&step=3&scenario=flaky-chunks          # 重试
APP_URL=http://localhost:5173 node scripts/capture.mjs
APP_URL=http://localhost:5173 node scripts/record-ac4.mjs
```
