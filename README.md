# 吉他学练助手

一款在浏览器里运行的六弦吉他练习工具。可以从空弦和换和弦开始，也可以导入 Guitar Pro 5 曲谱，把难弹的两小节慢放、循环，再打开麦克风检查音高和节奏。

**[在线练习](https://oneofnerv.github.io/guitar-practice/)** · [使用指南](docs/guide.md) · [桌面首页](docs/home-1280.png) · [示例曲谱](packages/gp-adapter/tests/study.gp5)

## 界面预览

| 今天 | 练习中心 | 和弦练习 |
| :---: | :---: | :---: |
| ![今天的练习和基础训练入口](docs/home-mobile.png) | ![按技巧分类的练习中心](docs/center.jpg) | ![手机上的双手示范与六线谱](docs/practice-mobile.jpg) |

<details>
<summary>查看曲库、调音器、练习记录和设置</summary>

| 我的曲库 | 指针调音器 | 练习记录 | 设置 |
| :---: | :---: | :---: | :---: |
| ![导入 GP5 曲谱](docs/library.jpg) | ![标准调弦与指针表盘](docs/tuner.png) | ![练习概览和最近进度](docs/records.jpg) | ![练习偏好与音频校准入口](docs/settings.jpg) |

</details>

### 横屏练习

![和弦练习工作台，同步显示左手指位、右手拨弦、六线谱和当前拍](docs/practice.png)

## 快速启动

准备 Node.js 22.21.0、pnpm 12.21.0 和 rustup。Windows 还需要 MSVC C++ 构建工具。首次安装和编译需要联网下载依赖、Rust 工具链和 WebAssembly 绑定。

```sh
git clone https://github.com/OneOfNerv/guitar-practice.git
cd guitar-practice
rustup show
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的本地地址。项目通过 [rust-toolchain.toml](rust-toolchain.toml) 指定 Rust 1.100.0 和 `wasm32-unknown-unknown` 目标。启动时会检查 WASM 产物，缺失或源码更新时自动编译。

## 第一次练习

1. **先看双手示范**　首页点「开始练习」，播放内置和弦练习。观察从 C 换到 Am 时左手哪些手指保持不动，再跟着右手高亮的弦拨奏。这一步无需麦克风。
2. **单练两小节**　在六线谱上从第一小节拖到第二小节，或打开标题下的速度面板设置 A、B。把 80 BPM 降到 60 BPM，熟练后逐步提速。选择「全曲」可取消循环区间。
3. **试试单音反馈**　切到「空弦练习」，点「跟练 → 弹对再走」，允许使用麦克风并保持安静约一秒。按提示拨弦，音高正确后谱面会自动前进。
4. **练自己的曲子**　在「我的曲库」导入不超过 10 MiB 的 GP5 文件，选择六弦有品轨道，点「保存并练习」。也可直接使用仓库里的 [study.gp5](packages/gp-adapter/tests/study.gp5)，第二轨为标准调弦。

## 示例谱

首次打开「我的曲库」时，下面四首新手简单版练习谱会自动加入「示例谱」文件夹，点开即可练习，无需手动导入。删除后不会自动加回。谱面为练习转录，仅供个人学习。

| 歌名 | 原唱 | 变调夹 | 速度 | 说明 |
| --- | --- | --- | --- | --- |
| 南方姑娘 | 赵雷 | 5 品 | 60 BPM | C 调指法四和弦分解循环 |
| 我们的时光 | 赵雷 | 4 品 | 84 BPM | Am–C–G 三和弦切分扫弦循环 |
| 董小姐 | 宋冬野 | 4 品 | 57 BPM | C 调指法全曲分解，半小节换和弦 |
| 斑马斑马 | 宋冬野 | 不夹 | 66 BPM | G 调全曲分解，含滑弦、击弦与勾弦 |

示例谱文件在 [apps/web/public/examples](apps/web/public/examples) 以 base64 文本存放（文件名如 `南方姑娘.gp5.b64`），应用播种时解码还原为 GP5 后走与手动导入相同的解析流程。

## 练习模式

| 练习目标 | 入口 | 练习时的反馈 |
| --- | --- | --- |
| 熟悉指板和基本动作 | 练习中心 → 基础技巧练习 | 66 项专项训练，提供建议速度和自检标准，也可自编指法与节奏 |
| 对照原谱纠错 | 曲目练习 → 原谱跟练 | 可选「弹对再走」或「节拍跟练」，明确的单音参与音高评分 |
| 改善抢拍、拖拍 | 曲目练习 → 节奏练习 | 按原谱检测每次起音，多弦齐拨计一次 |
| 练习换和弦 | 曲目练习 → 和弦练习 | 对照当前手型和下一组换指提示，慢看换指，跟练时检查起音时机 |
| 调音和查指法 | 工具箱 | 自动识别或手动锁定标准调弦的目标弦，另有节拍器、和弦字典、音阶和指板查询 |

指法建议和推断的和弦名仅供参考。单个麦克风无法区分同音异弦，也无法判断实际使用的手指或拨弦方向。和弦是否清晰可通过录音回听检查。

## 麦克风与数据保存

- **访问权限**　调音、跟练和录音需要 `localhost` 或设备信任的 HTTPS。手机通过局域网 HTTP 地址打开时，浏览器可能禁用麦克风。节拍跟练建议佩戴耳机，并在「设置 → 音频诊断与校准」中测量延迟。
- **声音处理**　调音和跟练在本机分析声音。只有主动点击「录音」才保存录音，可在「我的录音」回放或删除。
- **本地存储**　曲库、录音、偏好和最近 500 次练习记录保存在当前浏览器的当前站点。清除站点数据会移除这些内容。请保留 GP5 原文件，更换轨道时需要重新导入。

## 开发与测试

在仓库根目录执行以下命令。生产构建会运行类型检查，端到端测试会启动构建后的站点，因此修改源码后应先重新构建。

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
pnpm test
pnpm build
pnpm exec playwright install chromium --only-shell
pnpm test:e2e
```

可用 `pnpm typecheck` 单独检查类型，或用 `pnpm wasm:build` 强制重建 WASM。Playwright 默认使用本机端口 `4173`，可通过环境变量 `TEST_PORT` 调整。首次运行浏览器测试时需安装 Chromium，Linux 上可能还需安装系统依赖。

部署时将 `apps/web/dist/` 的内容放到 HTTPS 静态站点根目录，确保服务器以 `application/wasm` 返回 WASM 文件。当前版本没有离线缓存。

## 代码结构

| 目录 | 职责 |
| --- | --- |
| [apps/web](apps/web) | Vue 3、Pinia 和 Vite 应用，包含练习工作台、双手示范、Web Audio 音频处理和本地曲库 |
| [packages/core](packages/core) | 独立于 DOM 的 TypeScript 核心，管理播放时钟、曲谱时间线和跟练判定 |
| [packages/gp-adapter](packages/gp-adapter) | 通过 [alphaTab 1.10.0](https://github.com/CoderLine/alphaTab/tree/v1.10.0)（MPL-2.0，未修改）解析 GP5 并转换为内部曲谱 |
| [crates/dsp](crates/dsp) 和 [crates/dsp-web](crates/dsp-web) | Rust 音高与起音检测、持续音调音和 WebAssembly 绑定 |
| [tests/e2e](tests/e2e) | Playwright 浏览器测试，覆盖练习、曲库、音频和移动端交互 |

更多资料见[操作与快捷键](docs/guide.md)、[架构设计](GuitarPractice-Architecture.md)和[开发记录](docs/progress.md)。
