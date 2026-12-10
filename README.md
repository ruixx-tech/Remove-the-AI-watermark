# 净字：Unicode 水印清理器

一个部署在 Cloudflare Workers 上的纯前端文本工具，用于：

- 删除 `U+200B`、`U+200C`、`U+200D` 和 `U+FEFF` 零宽字符；
- 通过 Unicode `NFKC` 兼容归一化还原全角字符、圈字、兼容连字等异码；
- 在浏览器本地导入、清理、复制和下载文本；
- 可选使用 Workers AI 对清理结果进行轻度改写。

代码仓库：`git@github.com:ruixx-tech/Remove-the-AI-watermark.git`

主域名：<https://text-cleaner.ruixxx.com/>，也可从 [Ruixx 工具箱](https://ruixxx.com/) 的快捷导航进入。<https://rm.ai.ruixxx.com/> 和 <https://aiclean.ruixxx.com/> 都可以直接访问。

## 本地运行

要求 Node.js 22.12 或更高版本。

```bash
npm ci
npm run dev -- --local
```

打开 Wrangler 输出的本地地址即可使用基础清理。要在本地联调 Workers AI，请先登录 Cloudflare，再执行 `npm run dev`。执行以下命令可构建静态页面并运行测试：

```bash
npm test
```

## 部署到 Cloudflare Workers

首次部署前安装依赖并登录 Cloudflare：

```bash
npm ci
npx wrangler login
npm run deploy
```

Wrangler 会根据 [`wrangler.jsonc`](./wrangler.jsonc) 完成以下操作：

- 创建或更新名为 `unicode-watermark-cleaner` 的 Worker；
- 执行 Astro 构建，通过 Workers Static Assets 部署 `dist` 目录；
- 绑定 Workers AI 和请求速率限制；
- 将 `text-cleaner.ruixxx.com`、`rm.ai.ruixxx.com` 和 `aiclean.ruixxx.com` 作为 Custom Domain 绑定到 Worker；
- 自动创建或接管对应 DNS 记录并管理 HTTPS 证书。

部署配置位于 `wrangler.jsonc`。轻度改写使用 `AI` 绑定，并通过 `REWRITE_RATE_LIMITER` 限制为每个 IP 每分钟最多 5 次。

`npm run deploy` 是部署入口，适合本地执行、GitHub Actions 或 Cloudflare Workers Builds。首次使用 Git 自动部署时仍需在 Cloudflare 控制台完成一次仓库授权；授权完成后，每次推送都可以自动构建和部署，不需要人工点击发布。部署目录和自定义域名始终以 `wrangler.jsonc` 为准。

部署前可以只验证 Worker 打包和配置而不上传：

```bash
npm run check
```

## 缓存与搜索

- Astro 生成的 `/_astro/` 哈希资源缓存一年。更新内容时，页面会引用带新哈希的文件名。
- `robots.txt`、`sitemap.xml` 等固定名称的静态文件缓存一小时。首页、改写接口和静态资源错误响应禁止存储。
- 三个域名的首页都使用 `https://text-cleaner.ruixxx.com/` 作为 canonical URL，站点地图也只列出这个地址。

## 处理边界

“清理率 100%”仅在水印确实由上述零宽字符或 Unicode 兼容字符组成时成立：

- `NFKC` 不会把不同文字系统中的视觉同形字强行映射。例如西里尔字母 `а` 与拉丁字母 `a` 看起来相似，但语义不同，因此工具会保留原样。
- `U+200C`（ZWNJ）和 `U+200D`（ZWJ）在部分语言与 Emoji 中具有正常排版含义。工具会按用户选择删除它们，处理此类文本后应对照原文检查。
- `NFKC` 会改变一部分具有语义的兼容形式，例如 `①` 会变成 `1`、`Ａ` 会变成 `A`。界面允许分别关闭两类处理。
- 基础清理完全在浏览器本地执行，不会上传文本。只有用户主动点击“轻度改写”时，当前清理结果才会发送到 Cloudflare Workers AI。
- 轻度改写最多接收 `5,000` 个 Unicode 字符，使用固定模型和固定提示词，不接受客户端指定模型或系统提示词。
- 模型改写具有不确定性，应复核人名、数字、专业术语和事实。改写只改变表达方式，不保证满足任何特定文本检测工具的判定标准。

## 项目结构

```text
public/
├── robots.txt
└── sitemap.xml
src/
├── assets/          # 图标
├── pages/index.astro
├── styles.css       # 响应式界面
├── app.js           # 浏览器交互
├── watermark.js     # 可复用清理逻辑
└── worker.js        # 静态资源、缓存策略与轻度改写接口
test/
├── site.test.js
├── watermark.test.js
└── worker.test.js
```
