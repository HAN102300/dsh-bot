# dev/visuals — README 视觉素材源码

这里存放 README 宣传图、信息图与架构图的可复现源码。产物都在仓库的 `assets/` 下，已随 npm 包发布。

## 文件一览

| 源码 | 产物 | 说明 |
|---|---|---|
| `hero.html` | `assets/hero-light.webp` · `assets/hero-dark.webp` | README 顶部宣传主图（1600×800 @2x），亮 / 暗两套主题；`?theme=light\|dark` 切换 |
| `gen-architecture.mjs` | `assets/architecture.svg` | 运行架构图：用户 → 进程内插件内核 → 执行与数据，附一次真实运行的旅程 |
| `gen-pillars.mjs` | `assets/pillars.svg` | 三根支柱：记得住 / 守得住 / 收得回 |
| `gen-features.mjs` | `assets/features.svg` | 六项核心能力卡片 |
| `make-crops.py` | `assets/panel-*.webp` | 从 `assets/screenshot-v040-*.png` 裁掉 DSH 侧边栏 / 菜单栏，缩放并编码为 WebP |
| `render.py` | — | 用本机 Edge（Playwright）把 `hero.html` 渲染成 PNG |
| `render-svg.py` | — | 用本机 Edge 把 SVG 栅格化为 PNG，便于人工检查 |
| `to-webp.py` | — | 把渲染出的 PNG 压成 WebP 并删除 PNG |
| `preview-readme.py` | `dev/visuals/.preview/readme.html` | 用 marked 把 README 渲染成近似 GitHub 的本地 HTML，便于目检 |

## 重新生成

需要：Node.js、Python 3（含 Pillow、Playwright）、本机安装 Microsoft Edge。以下命令都在仓库根目录执行。

```bash
# 1. SVG 信息图（纯 Node，无依赖）
node dev/visuals/gen-architecture.mjs
node dev/visuals/gen-pillars.mjs
node dev/visuals/gen-features.mjs

# 2. 宣传主图：渲染 → 压成 WebP
python dev/visuals/render.py dev/visuals/hero.html assets/hero-light.png --query theme=light --scale 2
python dev/visuals/render.py dev/visuals/hero.html assets/hero-dark.png  --query theme=dark  --scale 2
python dev/visuals/to-webp.py assets/hero-light.png assets/hero-dark.png

# 3. 真实面板截图（只裁切缩放，不改原始截图）
python dev/visuals/make-crops.py

# 4. 人工检查：把任意 SVG 渲染成 PNG 查看
python dev/visuals/render-svg.py assets/architecture.svg out/architecture.png 1440 1004 1.0

# 5. README 预览（可选；marked 装在临时目录，不要加进仓库依赖）
npm install --prefix /tmp/marked marked@14
MARKED_DIR=/tmp/marked/node_modules/marked python dev/visuals/preview-readme.py
```

## 约定

- `assets/screenshot-v040-*.png` 是历史真实截图原件，只读保留；新图从原件派生，不覆盖原件。
- `screenshots.json` 声明 README 展示的面板图（awesome-dsh-plugin 等索引会读取），路径必须存在。
- 宣传主图里的桌面窗口与浮层是**概念示意图**；面板四宫格是**真实截图**。改文案时保持这一区分，并同步 README 中的说明。
- `.preview/` 为本地预览产物，不提交。
