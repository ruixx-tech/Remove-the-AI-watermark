# 净字：Unicode 水印清理器

一个可部署到 Cloudflare Pages 的纯前端文本工具，用于：

- 删除 `U+200B`、`U+200C`、`U+200D` 和 `U+FEFF` 零宽字符；
- 通过 Unicode `NFKC` 兼容归一化还原全角字符、圈字、兼容连字等异码；
- 在浏览器本地导入、清理、复制和下载文本，全程不上传内容。

代码仓库：`git@github.com:ruixx-tech/Remove-the-AI-watermark.git`

## 本地运行

要求 Node.js 18.17 或更高版本。

```bash
npm install
npm run dev
```

打开 Wrangler 输出的本地地址即可。核心逻辑测试无需安装第三方依赖：

```bash
npm test
```

## 部署到 Cloudflare Pages

### 使用 Wrangler

首次部署前登录 Cloudflare：

```bash
npx wrangler login
npm run deploy
```

Wrangler 会根据 [`wrangler.jsonc`](./wrangler.jsonc) 创建或更新名为 `unicode-watermark-cleaner` 的 Pages 项目，并部署 `public` 目录。

### 连接 Git 仓库

也可以在 Cloudflare 控制台选择 **Workers & Pages → Create → Pages → Connect to Git**，授权 GitHub 后选择 `ruixx-tech/Remove-the-AI-watermark`，并填写：

| 设置 | 值 |
| --- | --- |
| Framework preset | `None` |
| Build command | 留空 |
| Build output directory | `public` |

项目不需要环境变量、数据库、KV 或服务端函数。

## 处理边界

“清理率 100%”仅在水印确实由上述零宽字符或 Unicode 兼容字符组成时成立：

- `NFKC` 不会把不同文字系统中的视觉同形字强行映射。例如西里尔字母 `а` 与拉丁字母 `a` 看起来相似，但语义不同，因此工具会保留原样。
- `U+200C`（ZWNJ）和 `U+200D`（ZWJ）在部分语言与 Emoji 中具有正常排版含义。工具会按用户选择删除它们，处理此类文本后应对照原文检查。
- `NFKC` 会改变一部分具有语义的兼容形式，例如 `①` 会变成 `1`、`Ａ` 会变成 `A`。界面允许分别关闭两类处理。

## 项目结构

```text
public/
├── index.html       # 页面结构
├── styles.css       # 响应式界面
├── app.js           # 浏览器交互
├── watermark.js     # 可复用清理逻辑
└── _headers         # Cloudflare Pages 安全响应头
test/
└── watermark.test.js
```
