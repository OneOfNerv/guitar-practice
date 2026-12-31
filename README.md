# 吉他学练助手

默认进入和弦练习，点击蓝色播放键，以 80 BPM 循环 C、Am、Fmaj7、G6。每个和弦一小节，依次低音、下扫、拨弦、上扫。点击底部和弦图可单独试听，点击琴弦试听该弦在当前手型下的音高，点谱面或左右箭头可暂停并定位。另有单指示范和空弦练习。

点击标题下的 **BPM** 打开练习设置。可按 5 BPM 步进调到 40–160 BPM，或开启每次播放前的四拍倒数。A、B 分别指定首尾小节，包含两端，选同一小节可单独反复练习。更改速度会暂停，更改区间会回到 A。可在区间外试听，再播放时自动回到 A。切换练习会重置区间，刷新页面恢复全部默认值。

**节拍器** 位于同一 BPM 面板，默认关闭。开启后每小节第一拍重音，播放键内的四个光点显示拍位。可在播放中开关或调整节拍器音量。节拍器随示范播放，预备拍可单独开启。全局静音时仍可看光点跟拍。[查看手机界面](docs/metronome.png)

换和弦时，共用手指保持按弦，其余手指依次卸力、抬起、移位、落弦。开启系统“减少动态效果”可直接显示下一手型。

设置支持静音、左手镜像和弦名开关。指板上的弦名始终标注标准空弦。蓝色高亮表示发声弦，数字表示按弦指法。WebGL 不可用时只显示指位编号。木吉他音色由本地 Web Audio 合成，不采集声音。[试听一轮](docs/chords.wav)

## 开发

使用 Node.js 22.21.0 和 pnpm 12.21.0。缺少 pnpm 时可运行 `npm install -g pnpm@12.21.0`。在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的本地地址。按 Ctrl+C 停止。

## 全新检出验收

先完成上面的冻结安装。首次运行浏览器测试需要下载 Chromium，在 Linux 上可能还需安装系统依赖。

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium --only-shell
pnpm test:e2e
```

构建产物位于 `apps/web/dist`。端到端测试自动在本机 4173 端口启动生产预览，每次修改后先重新构建。截图写入 `test-results`。

真机预览可将 dist 目录部署到设备信任的 HTTPS 静态站点根路径，使用 Safari 打开并旋转设备，核对选弦和读数。当前没有离线缓存。

## 工程边界

- `apps/web` 使用 Vue 3、Pinia 和 Vite。Pinia 保存显示和静音设置。
- `packages/core` 是无 DOM 的 strict TypeScript 包。时间端口只读秒数，测试可推进虚拟时间。曲谱使用每四分音符 960 tick，区间左闭右开。
- `tests/e2e` 使用 Playwright。逻辑测试在 `packages/core/tests` 和 `apps/web/tests`，使用 Vitest。
- 按[架构第 12 节](GuitarPractice-Architecture.md)从 M2 开始接入 Cargo 和 WASM。参见[进度](docs/progress.md)。

