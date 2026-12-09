# 海螺小姐骑章鱼 · MiniMax Q 版 3D

按 MiniMax Q 版人设图（三视图）建模的 3D 互动页。

**成品是 `index.html`：单文件，双击即可打开，不需要联网或本地服务器**（three.js 已内联）。

## 玩法

| 操作 | 说明 |
| --- | --- |
| 拖动 / 滚轮 | 旋转 / 缩放 |
| 骑行 ↔ 三视图 | 骑行模式：海螺小姐骑着章鱼在海底游动；三视图模式：角色单独站在白底上，方便和人设图对照 |
| 正面 / 侧面 / 背面 | 相机转到对应角度（侧面取角色左侧，与人设图一致） |
| 表情 | 微笑 → 开心 → 惊讶 → 眨眼 |
| 冲刺 / 跳跃 / 喷墨 | 骑行模式下的动作；按住空格可持续冲刺 |
| 章鱼 | 切换章鱼配色（珊瑚粉 / 蜜桃橙 / 薄荷绿 / 葡萄紫） |
| 人设图 | 右上角弹出原始人设图 |

快捷键：`空格` 冲刺、`J` 跳跃、`I` 喷墨、`E` 表情、`R` 自动旋转、`H` 人设图、`M` 切换模式、`1/2/3` 正/侧/背面。

## 目录

```
index.html            成品（由 build.mjs 生成）
src/
  main.js             入口：场景、两种模式、交互与 UI
  character.js        Q 版角色（头、五官、头发、贝雷帽、服装、配饰、姿态）
  octopus.js          章鱼（头部、八条程序化触手、吸盘、配色）
  environment.js      海底（沙地焦散、石头、珊瑚、海草、光柱、气泡）
  fx.js               喷墨、速度线
  toon.js             卡通着色 + 反向外壳描边
  geo.js              几何工具（锥形管、车削体）
  textures.js         Canvas 贴图（脸、格纹、外套、工牌、包……）
  assets.js           内嵌素材（由 tools/make_assets.py 生成）
  template.html       页面骨架与样式
tools/make_assets.py  从人设图提取 logo 蒙版和缩略图
assets/minimax_ref.png  人设图原图（不入库；重新提取素材时需自行放回这里）
build.mjs             打包脚本
```

线上有两个入口：`games/minimax-octopus/` 是独立页面（就是 `index.html`），`tools_html/minimax_octopus.html` 是工具站里的游戏页外壳，用 iframe 嵌着它。

模型全部由代码生成，没有外部模型文件；贴图用 Canvas 2D 现场绘制，只有贝雷帽上的声波 logo 蒙版和「人设图」面板里的缩略图取自原图。

## 重新构建

```bash
npm install          # three + esbuild
node build.mjs       # 生成 index.html（加 --no-minify 输出未压缩版本）

# 换了一张人设图时，先把它存成 assets/minimax_ref.png，再重新提取素材（需要 Pillow 和 numpy）
python tools/make_assets.py
```

## 调试参数

在地址后加查询参数，例如 `index.html?mode=studio&view=side&freeze&ui=0`：

- `mode=ride|studio`、`view=front|side|back`、`expr=smile|happy|wow|wink`
- `freeze`：冻结时间（配合 `t=秒数` 指定时刻），用于截图
- `ui=0`：隐藏界面
- `az` / `el` / `dist` / `tx` / `ty`：直接指定相机方位角、仰角、距离和注视点
