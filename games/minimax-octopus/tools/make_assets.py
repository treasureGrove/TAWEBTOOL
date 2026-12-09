# 从人设图里提取 3D 页面要用的贴图素材，生成 src/assets.js（内嵌 data URI）。
# 用法：python tools/make_assets.py
# 产出：
#   REF_SHEET  人设图缩略版（WebP），用于页面里的「人设图」对照面板
#   LOGO_MASK  贝雷帽上的 MiniMax 声波 logo 灰度蒙版（放大 8 倍并锐化边缘），
#              运行时在 canvas 里按需着色（粉 / 白 / 橙）
import base64
import io
import os

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, "assets", "minimax_ref.png")
OUT = os.path.join(ROOT, "src", "assets.js")


def data_uri(img, fmt, **kw):
    buf = io.BytesIO()
    img.save(buf, fmt, **kw)
    mime = "image/webp" if fmt == "WEBP" else "image/png"
    return "data:%s;base64,%s" % (mime, base64.b64encode(buf.getvalue()).decode("ascii"))


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def make_ref(im):
    w = 1100
    h = round(im.height * w / im.width)
    small = im.resize((w, h), Image.LANCZOS)
    return data_uri(small, "WEBP", quality=84, method=6)


def make_logo_mask(im):
    # 正面贝雷帽上的 logo 区域（原图坐标）
    box = (296, 156, 376, 224)
    crop = np.asarray(im.crop(box).convert("RGB")).astype(np.float32)
    r, g, b = crop[..., 0], crop[..., 1], crop[..., 2]
    # 奶油底色 R-G≈19，logo 粉色 R-G≈165；用 R-G 差值做「粉度」
    pink = np.clip((r - g - 34.0) / (120.0 - 34.0), 0.0, 1.0)
    # 去掉最外圈可能混进来的描边/阴影
    mask = Image.fromarray((pink * 255).astype(np.uint8), "L")
    scale = 8
    big = mask.resize((mask.width * scale, mask.height * scale), Image.BICUBIC)
    big = big.filter(ImageFilter.GaussianBlur(1.6))
    a = np.asarray(big).astype(np.float32) / 255.0
    a = smoothstep(0.40, 0.60, a)
    # 存成「白 + alpha」的 RGBA：画到 canvas 上再用 source-in 着色时必须靠 alpha 通道
    alpha = Image.fromarray((a * 255).astype(np.uint8), "L")
    white = Image.new("L", alpha.size, 255)
    out = Image.merge("RGBA", (white, white, white, alpha))
    return data_uri(out, "PNG", optimize=True), out.size


def main():
    im = Image.open(SRC).convert("RGB")
    ref = make_ref(im)
    logo, size = make_logo_mask(im)
    js = (
        "// 由 tools/make_assets.py 自动生成，请勿手改。\n"
        "// 素材来源：assets/minimax_ref.png（MiniMax Q 版人设图）\n"
        "export const REF_SHEET = %r;\n"
        "export const LOGO_MASK = %r;\n"
        "export const LOGO_MASK_SIZE = [%d, %d];\n" % (ref, logo, size[0], size[1])
    )
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(js)
    print("ref sheet  : %.1f KB" % (len(ref) * 3 / 4 / 1024))
    print("logo mask  : %.1f KB  %dx%d" % (len(logo) * 3 / 4 / 1024, size[0], size[1]))
    print("written    :", OUT)


if __name__ == "__main__":
    main()
