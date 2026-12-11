# 干员战力象限 · Operator Matrix

GitHub：[ParrotNotFound/arknights-operator-matrix](https://github.com/ParrotNotFound/arknights-operator-matrix)

一个纯前端的明日方舟干员四象限小工具：

- 横轴：游戏内强度
- 纵轴：剧情战力
- 底部一排全部干员的战斗小人，拖入坐标系即可完成自己的排布
- 默认按实装顺序倒序排列（最新实装的干员在最左侧）
- 小人取自 PRTS.wiki 的默认时装「战斗正面」Spine 模型，统一截取 `Idle` 动画第 0 帧
- 页面上没有干员名、象限说明等多余文字

![预览](docs/preview.png)

## 一键运行

Windows：双击 `start.cmd`。

macOS / Linux：

```bash
chmod +x start.sh
./start.sh
```

首次运行会自动安装依赖，随后启动 Vite 并打开浏览器。窗口关闭或按 `Ctrl+C` 即停止服务。

## 运行

```bash
npm install
npm run dev
```

打开终端提示的本地地址即可。

生产构建：

```bash
npm run build
npm run preview
```

`npm run build` 会在 `dist/` 生成静态版本，可用任意静态服务器托管。`dist/` 与 `node_modules/` 不提交到仓库。

## 交互

- 从底部待选区把小人拖进坐标系
- 坐标系内可继续拖动调整位置
- 把小人拖出坐标系，或双击 / 连点两下小人，退回待选区
- 左下角搜索框可按干员名、英文名、职业或 ID 过滤；清空后恢复全部
- 键盘：Tab 选中待选干员后按 Enter / Space 放入；选中场内干员后按 Delete / Backspace 退回
- 位置会自动保存在 `localStorage`，刷新后仍然保留
- 右上角「重置」清空所有位置

## 素材与处理

干员列表、实装顺序与 Spine 文件来自 [PRTS.wiki](https://prts.wiki)（非官方维基）。每个干员读取其默认时装的「战斗正面」配置：

```text
https://torappu.prts.wiki/assets/char_spine/{char_id}/meta.json
```

再根据 `meta.json` 中的 `skin.默认.正面.file` 下载对应的 `.skel`、`.atlas` 与贴图。共 443 个干员形态，包含异格、阿米娅不同形态与 0 星机械干员。

处理流程：

1. 下载官方 Spine 3.8.99 的 `.skel`、`.atlas` 与贴图
2. 用 headless Chromium 加载 Spine 3.8 runtime，播放 `Idle` 动画并停在第 0 帧
3. 以 1:1 像素比例渲染，不做逐图宽高归一化
4. 裁掉透明边距，按原始像素尺寸导出 WebP

网页运行时只加载静态帧，不需要 Spine runtime。所有模型在显示时使用同一个缩放系数；如果最大模型超出待选区，就整体等比缩小，保持模型之间的原始大小关系。待选区按可视区域懒加载。

一星（rarity 0）机械干员与动物型模型（如 Miss.Christine）也使用同一套原始像素导出方式。

## 说明

本项目为非官方同人作品，与鹰角网络 / Hypergryph 无关。明日方舟角色与美术资源版权归原作者所有，仅供学习与交流使用，请勿用于商业用途。
