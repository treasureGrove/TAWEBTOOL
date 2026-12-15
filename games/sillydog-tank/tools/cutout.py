"""Cut the warm paper background out of the character art.

Used once to produce assets/sillydog.png. The source is a screenshot of a
character sheet, so the paper is warm cream rather than pure white. The paper
test is a hue test (cream is much redder than it is blue, and nearly neutral),
which keeps pale pink skin and hair highlights inside the figure. Only the
largest foreground island survives, so stray shadows and sheet badges go away.

    python tools/cutout.py assets/sillydog-raw.png assets/sillydog.png
"""

import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

PAD = 4


def paper_mask(rgb: np.ndarray, paper: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    spread = rgb.max(axis=2) - rgb.min(axis=2)
    warmth = r - b
    dist = np.abs(rgb - paper).max(axis=2)
    return (
        (dist <= 20)
        & (spread <= 24)
        & (warmth >= 8)
        & (warmth <= 26)
        & (g >= 225)
    )


def largest_island(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    seen = np.zeros((h, w), dtype=bool)
    best = np.zeros((h, w), dtype=bool)
    best_size = 0
    for sy in range(h):
        for sx in range(w):
            if not mask[sy, sx] or seen[sy, sx]:
                continue
            stack = [(sx, sy)]
            seen[sy, sx] = True
            cells = []
            while stack:
                x, y = stack.pop()
                cells.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((nx, ny))
            if len(cells) > best_size:
                best_size = len(cells)
                best = np.zeros((h, w), dtype=bool)
                for x, y in cells:
                    best[y, x] = True
    return best


def paper_colour(rgb: np.ndarray) -> np.ndarray:
    h, w, _ = rgb.shape
    corners = np.concatenate(
        [
            rgb[0:4, 0:4].reshape(-1, 3),
            rgb[0:4, w - 4 : w].reshape(-1, 3),
            rgb[h - 4 : h, 0:4].reshape(-1, 3),
            rgb[h - 4 : h, w - 4 : w].reshape(-1, 3),
        ]
    )
    return np.median(corners, axis=0)


def cutout(src: Image.Image) -> Image.Image:
    rgb = np.asarray(src.convert("RGB"), dtype=np.float32)
    h, w, _ = rgb.shape
    paper = paper_colour(rgb)

    paperish = paper_mask(rgb, paper)

    # flood the paper that touches the border
    seen = np.zeros((h, w), dtype=bool)
    queue = deque()

    def seed(x: int, y: int) -> None:
        if paperish[y, x] and not seen[y, x]:
            seen[y, x] = True
            queue.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while queue:
        x, y = queue.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and paperish[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                queue.append((nx, ny))

    foreground = ~seen
    foreground = largest_island(foreground)

    alpha = np.where(foreground, 255.0, 0.0).astype(np.uint8)
    alpha_img = Image.fromarray(alpha, mode="L").filter(ImageFilter.GaussianBlur(0.85))

    a = np.asarray(alpha_img, dtype=np.float32)[..., None] / 255.0
    # Un-mix the paper matte: C = a*F + (1-a)*paper  ->  F = (C - paper(1-a)) / a
    safe = np.clip(a, 1e-3, 1.0)
    fg = np.clip((rgb - paper * (1.0 - a)) / safe, 0, 255)
    out = np.where(a > 0.002, fg, 0).astype(np.uint8)

    image = Image.fromarray(np.dstack([out, np.asarray(alpha_img)]), mode="RGBA")

    box = image.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if box:
        left, top, right, bottom = box
        image = image.crop(
            (
                max(left - PAD, 0),
                max(top - PAD, 0),
                min(right + PAD, image.width),
                min(bottom + PAD, image.height),
            )
        )
    return image


if __name__ == "__main__":
    source_path = sys.argv[1] if len(sys.argv) > 1 else "assets/sillydog-raw.png"
    target_path = sys.argv[2] if len(sys.argv) > 2 else "assets/sillydog.png"
    image = cutout(Image.open(source_path))
    image.save(target_path)
    print(f"{target_path}: {image.width}x{image.height} {image.mode}")
