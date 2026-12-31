# 开发进度

## M0 工程基线 · 2026-12-31

- 本地指板预览可点击琴弦切换标准音高。横屏 1194×834 显示 12 品，竖屏 390×844 显示 6 品。见[横屏](landscape.png)和[竖屏](portrait.png)。
- 根目录提供 pnpm workspace、冻结锁和 strict 配置。核心契约在 packages/core/src/contracts.ts，虚拟音频时钟在 clock.ts。页面入口为 apps/web/src/App.vue。
- Windows、Node 22.21.0、pnpm 12.21.0。冻结安装、类型检查、Vitest 6 项、生产构建和 Playwright Chromium 1 项均通过。复现命令见 README。浏览器测试验证切弦、视口切换、横向溢出和无麦克风请求。
- Vue、Pinia、Vite、TypeScript、vue-tsc、Vitest 和 Playwright 版本由锁文件固定。只允许 esbuild 安装脚本。没有引入曲谱、录屏、音色或字体资源，无持久化迁移。完整依赖许可清单待发布前核查。
- 未验证 Safari、真机触控和设备旋转。无示范音、评分、GP 导入或离线缓存。Rust 本机为 1.100.0，wasm-pack 未安装，按第 12 节到 M2 再锁定 Rust 工具链并建立 Cargo workspace。
- M1 先建立两小节空弦夹具和分段速度表测试，以虚拟时钟验证原速 6 秒、半速 12 秒和循环边界，再接入实际播放。

独立临时 Git 索引检出至空目录后，从零安装 93 个包，按 README 复跑类型检查、单测、构建、浏览器安装和端到端测试，全部通过。

## M0 界面更新

改用生成的木吉他透明渲染图（apps/web/src/assets/acoustic.png），搭配玻璃风格按钮和 HandTab.vue 手写 SVG 谱。弦名、音高、两小节谱面和选弦按钮同步。窄屏保留琴头并裁切琴颈，取代原先的 12 / 6 品布局。图片仅用于空弦预览，不提供实时三维模型，后续按品定位需独立校准。未加入播放或麦克风。Chromium 端到端 2 项通过，截图已更新。

## 指法示范

默认显示半透明蓝色模拟手。Three.js 0.180.0（MIT）按需加载，前四品的指尖坐标按当前素材校准。80 BPM 静音循环使用 AudioContext.currentTime 定位，点击谱面或换弦暂停。切换空弦模式移除手部模型。自制单音指法练习未覆盖和弦、完整换把、示范音和评分。Windows Chromium 生产预览 3 项、单测 6 项、类型检查与构建通过，移动端 WebGL 性能待真机验证。

## 多指和弦与木吉他声音

- 默认进入和弦练习，原创 C、Am、Fmaj7、G6 四小节演示，80 BPM，每轮 12 秒。音频、谱面、按指与弦高亮读取同一份 exercise.ts 数据。保留原两种模式。
- acoustic.ts 本地计算拨弦泛音、拨片瞬态和箱体共振，按扫弦方向错开起音。固定短练习使用循环音频缓冲，AudioContext.currentTime 驱动滚谱，切换时淡出。未使用参考视频音轨，未新增依赖。试听文件见 chords.wav。
- pose.ts 固定共用指位，换型前约 210 ms 依次抬起移动指并沿弧线落下。支持逐拍定位、手动切换和弦与静音。
- 类型检查、生产构建、10 个单测和 4 个 Chromium 端到端测试通过。验证了 44.1/48 kHz PCM 范围、C3 基频、循环保留手型和 16 拍非静音。截图见 landscape.png 与 portrait.png。未实测真机听感、蓝牙延迟或真琴拟合。当前为合成音及四种预设手型，暂停后从当前拍开头重播。后续仍需实现变速、预备拍和 A/B 区间。
