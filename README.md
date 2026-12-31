# 吉他学练助手

默认进入和弦练习，点击蓝色播放键，以 80 BPM 循环 C、Am、Fmaj7、G6。每个和弦一小节，依次低音、下扫、拨弦、上扫。点击底部和弦图可单独试听，点击琴弦试听该弦在当前手型下的音高，点谱面或左右箭头可暂停并定位。另有单指示范和空弦练习。

点击标题下的 **BPM** 打开练习设置。内置练习原速 80 BPM，速度为 0.4–1.5 倍（32–120 BPM），每步 0.05 倍。播放中调速保持拍内位置。默认首次播放、回到起点后启动和中断恢复前预备四拍，普通暂停续播跳过倒数。续播保留进度，已经响过的音不重新起奏。

**练两小节**　从谱面上一个音横拖到另一个音，松开后选区按整小节吸附并停到 A。也可用 BPM 面板的 A、B 指定首尾小节，包含两端。在同一小节内横拖可单练一小节。点击“全曲”清除选区。切换练习保留兼容的区间，超出部分收缩至新练习末尾。播放区间外的试听音不会改变循环。

**快捷键**　空格播放或暂停，左右方向键跳小节，Home 回到循环起点。底栏左右箭头仍按拍定位。页面转入后台或音频设备发生变化时暂停，返回后点播放继续。

**节拍器** 位于同一 BPM 面板，默认关闭。开启后每小节第一拍重音，播放键内的四个光点显示拍位。可在播放中开关或调整节拍器音量。打开“仅听节拍器”可关闭自动示范并继续看谱跟拍。预备拍可单独开启。全局静音时仍可看光点跟拍。[查看手机界面](docs/metronome.png)

换和弦时，共用手指保持按弦，其余手指依次卸力、抬起、移位、落弦。开启系统“减少动态效果”可直接显示下一手型。

设置支持静音、左手镜像和弦名开关。指板上的弦名始终标注标准空弦。蓝色高亮表示发声弦，数字表示按弦指法。WebGL 不可用时只显示指位编号。木吉他音色由本地 Web Audio 合成，不采集声音。[试听一轮](docs/chords.wav)

## M2 音频诊断

从右上角设置进入「音频诊断与校准」，也可直接打开 `/?audio`。桌面使用 localhost 或 127.0.0.1，手机和平板使用设备信任的 HTTPS。点击「开启麦克风」才申请权限。保持安静约一秒，分别拨响低 E2 和高 E4，待上一根弦止音后再换弦。读数显示最近一次单音，最长停留三秒。输入电平实时更新，置信度表示周期性质量。返回练习、关闭采集或转入后台都会释放麦克风。

外放时以适中音量测量 8 次回声，耳机模式跟随 8 次点击轻敲桌面，后者包含反应偏差。也可手动填写补偿。命名路线后点「保存补偿」，本地保存测量值、时间和偏差，按名称、上下文采样率和方法区分。切换设备后请重测。当前仅用于诊断，未接入评分。见[单音界面](docs/audio.png)和[延迟记录](docs/calibration.png)，截图使用自动化模拟音频。

## 开发

使用 Node.js 22.21.0、pnpm 12.21.0 和 rustup。Windows 需安装 MSVC C++ 构建工具。仓库锁定 Rust 1.100.0、wasm32-unknown-unknown 和 wasm-pack 0.15.2。首次安装和构建需联网下载工具及绑定。仓库根目录的 dev、typecheck、build 会在缺少产物或 Rust 源更新时自动构建 WASM，也可用 `pnpm wasm:build` 强制重建。

```sh
pnpm install --frozen-lockfile
rustup show
pnpm dev
```

打开终端显示的本地地址。开发模式的显示设置提供模拟输入和播放诊断，模拟事件明确标记来源，不产生评分。按 Ctrl+C 停止。

## 全新检出验收

先完成上面的冻结安装。首次运行浏览器测试需要下载 Chromium，在 Linux 上可能还需安装系统依赖。

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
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
- `crates/dsp` 实现检测器，`crates/dsp-web` 提供 WASM 绑定，`apps/web/src/audio` 管理采集、Worker、校准和诊断页。参见[进度](docs/progress.md)。

