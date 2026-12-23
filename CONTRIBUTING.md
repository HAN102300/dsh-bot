# Contributing to dsh-bot

感谢你愿意参与 dsh-bot。这个项目是 DeepSeek Harness（DSH）的第三方插件，目标是让长期值守的 AI 队友**可预期、可回滚、可维护**。

## 先读什么

- [README](./README.md)：产品定位与用户路径
- [docs/HOST-CONTRACT.md](./docs/HOST-CONTRACT.md)：宿主真实契约与踩坑记录
- [docs/DESIGN.md](./docs/DESIGN.md)：架构与数据模型
- [docs/LESSONS.md](./docs/LESSONS.md)：工程原则

## 开发环境

- Node.js **24.22.3+**（与 DSH 宿主要求一致；CI 使用 Node 24）
- pnpm **10**（仓库使用 `pnpm-lock.yaml`）
- Windows、macOS、Linux 均可开发；**真实 CUA 验收目前只在 Windows 桌面端进行**

```bash
git clone https://github.com/HAN102300/dsh-bot.git
cd dsh-bot
pnpm install --frozen-lockfile
pnpm run verify:all
```

## 常用命令

| 命令 | 作用 |
|---|---|
| `pnpm run verify:all` | typecheck + 静态检查 + 单测 + 构建 + client 契约 + 布局断言 + e2e |
| `pnpm test` | 仅跑单元测试 |
| `pnpm run build` | 重新生成 `lib/index.js` 与 `lib/client.js` |
| `pnpm run verify:v04ui` | 组件树/布局渲染断言 |

提交 PR 前，`verify:all` 必须全绿。

## 代码与 PR 约定

- 一个 PR 只做一件事；行为变更请附带测试。
- 涉及用户可见变化时，同步更新 README、`docs/releases/` 与相关文档。
- 不要提交 `node_modules/`、`lib/`、临时截图或本地 `~/.dsh` 数据。
- 兼容性优先：新增字段/配置必须对旧 Bot、旧配方、旧运行记录保持向后兼容。
- 提交信息建议使用 `feat:` / `fix:` / `docs:` / `chore:` 前缀；说明「为什么」而不只写「改了什么」。
- 涉及宿主的改动，先在 issue/PR 里写清 DSH 版本、平台和复现步骤。

## Issue 与讨论

- Bug：使用 [Bug report](https://github.com/HAN102300/dsh-bot/issues/new?template=bug_report.yml)
- 功能建议：使用 [Feature request](https://github.com/HAN102300/dsh-bot/issues/new?template=feature_request.yml)
- 使用问题 / 经验分享：[Discussions](https://github.com/HAN102300/dsh-bot/discussions)
- 安全漏洞：见 [SECURITY.md](./SECURITY.md)，不要公开贴利用细节

## 行为准则

参与本项目即表示同意遵守 [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)。
