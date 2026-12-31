# 部署说明

吉他学练助手是纯静态站点：构建产物在 `apps/web/dist/`，不需要后端服务。
麦克风功能（调音、跟练、录音）要求页面运行在 `localhost` 或浏览器信任的
HTTPS 环境下，局域网 HTTP 打开时浏览器会禁用麦克风。

## 构建

环境要求：Node.js 22.21.0、pnpm 12.21.0、rustup（工具链版本见
`rust-toolchain.toml`，含 `wasm32-unknown-unknown` 目标）。Windows 还需要
MSVC C++ 构建工具。首次构建需要联网下载依赖与 Rust 工具链。

```sh
git clone https://github.com/OneOfNerv/guitar-practice.git
cd guitar-practice
rustup show
pnpm install --frozen-lockfile
pnpm build
```

构建会先做类型检查，再生成 `apps/web/dist/`。WASM 产物缺失或源码更新时
构建脚本会自动编译 Rust DSP 模块。

## 部署到静态托管

把 `apps/web/dist/` 的全部内容放到任意静态站点根目录即可，例如
GitHub Pages、Cloudflare Pages、Vercel、Netlify 或自有 Nginx。

两点必须满足：

1. **HTTPS**：除 localhost 外必须用 HTTPS，否则麦克风不可用。
2. **WASM MIME 类型**：服务器必须以 `application/wasm` 返回 `.wasm`
   文件，否则音高检测模块加载失败。

### Nginx 示例

```nginx
server {
    listen 443 ssl;
    server_name guitar.example.com;

    ssl_certificate     /path/to/fullchain.pem;
    ssl_certificate_key /path/to/privkey.pem;

    root /var/www/guitar-practice/dist;
    index index.html;

    types {
        application/wasm wasm;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }

    # 构建产物带内容哈希，可长缓存；index.html 不要缓存
    location ~* \.(js|css|wasm|png|jpg|svg|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
    location = /index.html {
        add_header Cache-Control "no-cache";
    }
}
```

### GitHub Pages

仓库 Settings → Pages 选择 GitHub Actions 部署，构建命令 `pnpm build`，
发布目录 `apps/web/dist`。注意 GitHub Pages 默认已正确返回 WASM 的
MIME 类型，且自带 HTTPS。

## 本地预览

```sh
pnpm dev
```

打开终端显示的本地地址。手机真机测试麦克风时，不要用局域网 HTTP 地址，
改用 HTTPS 隧道或先部署到静态托管再访问。

## 数据与隐私

曲库、录音、偏好和练习记录都保存在浏览器本地（IndexedDB / localStorage），
不上传服务器。换域名或清除站点数据会丢失，请保留 GP5 原文件。

## 常见问题

- **麦克风按钮没反应**：确认是 HTTPS 或 localhost，且浏览器已授权。
- **音高检测加载失败**：检查 `.wasm` 的 Content-Type 是否为
  `application/wasm`，以及浏览器控制台是否有 CSP 拦截。
- **构建时 Rust 报错**：执行 `rustup show` 确认工具链与
  `rust-toolchain.toml` 一致，Windows 确认已装 MSVC C++ 构建工具。
