"""《澄怀阁夜雨》美术资产处理、3 张事件 CG 合成与完整离线包导出脚本。"""

from __future__ import annotations

import json
import math
import os
import random
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

BRAIN_DIR = Path(r"C:\Users\admin\.gemini\antigravity\brain\afe825d9-1462-4f21-82a5-a6684d92a8a2")
GALGAME_DIR = Path(r"C:\Users\admin\.gemini\antigravity\scratch\wenzhou_univ_story\galgame")
FRONTEND_DIR = GALGAME_DIR / "frontend"
ASSETS_DIR = FRONTEND_DIR / "assets"
CHAR_DIR = ASSETS_DIR / "characters"
BG_DIR = ASSETS_DIR / "backgrounds"
CG_DIR = ASSETS_DIR / "cgs"

SIMKAI_FONT = r"C:\Windows\Fonts\simkai.ttf"

BG_SOURCES = {
    "bg_chenghuai.png": BRAIN_DIR / "bg_chenghuai_1796724727430.jpg",
    "bg_shuomen.png": BRAIN_DIR / "bg_shuomen_1796724736301.jpg",
    "bg_darkroom.png": BRAIN_DIR / "bg_darkroom_1796724747793.jpg",
    "bg_rooftop.png": BRAIN_DIR / "bg_rooftop_1796724770651.jpg",
}

CHAR_SOURCES = {
    "xumingchi_cool.png": (BRAIN_DIR / "xumingchi_cool_1796724730223.jpg", 1.00),
    "xumingchi_blush.png": (BRAIN_DIR / "xumingchi_blush_1796724784503.jpg", 1.00),
    "baoyicheng.png": (BRAIN_DIR / "baoyicheng_1796724739120.jpg", 0.65),
    "qiuqiuqiu.png": (BRAIN_DIR / "qiuqiuqiu_1796724761917.jpg", 0.66),
    "xuyouchen.png": (BRAIN_DIR / "xuyouchen_1796724735043.jpg", 1.00),
    "panbocan.png": (BRAIN_DIR / "panbocan_1796724747899.jpg", 1.00),
    "lihanshu.png": (BRAIN_DIR / "lihanshu_1796724764054.jpg", 1.00),
}


def fit_cover(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    src_w, src_h = img.size
    scale = max(target_w / src_w, target_h / src_h)
    new_w, new_h = int(round(src_w * scale)), int(round(src_h * scale))
    resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    left = (new_w - target_w) // 2
    top = (new_h - target_h) // 2
    return resized.crop((left, top, left + target_w, top + target_h))


def process_backgrounds() -> dict[str, Image.Image]:
    BG_DIR.mkdir(parents=True, exist_ok=True)
    loaded = {}
    for out_name, src_path in BG_SOURCES.items():
        img = Image.open(src_path).convert("RGB")
        hd = fit_cover(img, 1600, 900)
        out_path = BG_DIR / out_name
        hd.save(out_path, "PNG", optimize=True)
        loaded[out_name] = hd
        print(f"[BG] {out_name} -> {hd.size}")
    return loaded


def fix_panbocan_book_cover(img: Image.Image) -> Image.Image:
    """用古旧靛蓝封皮底色覆盖潘博灿书中日文字样，改为竖排楷书《松雪斋印色记》。"""
    img = img.copy()
    w, h = img.size
    draw = ImageDraw.Draw(img)

    # 书本文字区约位于横向 42%~59%，纵向 41%~56%
    x1, y1 = int(w * 0.435), int(h * 0.415)
    x2, y2 = int(w * 0.590), int(h * 0.558)

    # 从书本右下空白蓝色封皮区域取样平均色
    arr = np.array(img)
    sample = arr[int(h * 0.57):int(h * 0.61), int(w * 0.45):int(w * 0.57)]
    base_rgb = tuple(int(v) for v in sample.mean(axis=(0, 1)))

    # 覆盖原文字区域并加轻微纸纹质感
    patch = Image.new("RGB", (x2 - x1, y2 - y1), base_rgb)
    p_arr = np.array(patch, dtype=np.int16)
    rng = np.random.default_rng(42)
    noise = rng.integers(-6, 7, size=p_arr.shape)
    p_arr = np.clip(p_arr + noise, 0, 255).astype(np.uint8)
    patch = Image.fromarray(p_arr).filter(ImageFilter.GaussianBlur(radius=0.8))
    img.paste(patch, (x1, y1))

    # 绘制素雅米白竖排签条 + 楷书“松雪斋印色记”
    label_w = int((x2 - x1) * 0.34)
    label_x1 = int((x1 + x2) * 0.5 - label_w * 0.5)
    label_y1 = y1 + int((y2 - y1) * 0.06)
    label_x2 = label_x1 + label_w
    label_y2 = y2 - int((y2 - y1) * 0.06)
    draw.rectangle([label_x1, label_y1, label_x2, label_y2], fill=(224, 214, 192), outline=(88, 76, 62), width=2)

    title_chars = list("松雪斋印色记")
    font_size = max(14, int((label_y2 - label_y1) / (len(title_chars) + 1.1)))
    try:
        font = ImageFont.truetype(SIMKAI_FONT, font_size)
    except OSError:
        font = ImageFont.load_default()

    cx = (label_x1 + label_x2) // 2
    step = (label_y2 - label_y1 - 8) / len(title_chars)
    for idx, ch in enumerate(title_chars):
        cy = int(label_y1 + 4 + step * (idx + 0.5))
        draw.text((cx, cy), ch, fill=(38, 34, 30), font=font, anchor="mm")
    return img


def remove_white_bg_bfs(img: Image.Image, thresh: int = 235) -> Image.Image:
    """从四条画布边界做 4-连通 BFS 泛洪去白底，完整保护角色内部白色衣物（如徐茗池白衬衫）。"""
    rgba = img.convert("RGBA")
    arr = np.array(rgba)
    h, w, _ = arr.shape

    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    lum = (r + g + b) / 3.0

    is_bg_candidate = (r > thresh) & (g > thresh) & (b > thresh) & ((cmax - cmin) < 22)

    bg_mask = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        if is_bg_candidate[0, x] and not bg_mask[0, x]:
            bg_mask[0, x] = True
            q.append((0, x))
        if is_bg_candidate[h - 1, x] and not bg_mask[h - 1, x]:
            bg_mask[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_candidate[y, 0] and not bg_mask[y, 0]:
            bg_mask[y, 0] = True
            q.append((y, 0))
        if is_bg_candidate[y, w - 1] and not bg_mask[y, w - 1]:
            bg_mask[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg_mask[ny, nx] and is_bg_candidate[ny, nx]:
                bg_mask[ny, nx] = True
                q.append((ny, nx))

    alpha = np.full((h, w), 255, dtype=np.uint8)
    alpha[bg_mask] = 0

    # 对外部轮廓相邻的 2px 抗锯齿白边做柔和透明度羽化
    bg_img = Image.fromarray((bg_mask.astype(np.uint8) * 255))
    dilated = np.array(bg_img.filter(ImageFilter.MaxFilter(5))) > 0
    edge_ring = dilated & (~bg_mask)
    soft_white = edge_ring & (lum > 205) & ((cmax - cmin) < 35)
    soft_alpha = np.clip((246.0 - lum) * 6.2, 0, 255).astype(np.uint8)
    alpha[soft_white] = np.minimum(alpha[soft_white], soft_alpha[soft_white])

    arr[:, :, 3] = alpha
    return Image.fromarray(arr, "RGBA")


def process_characters() -> dict[str, Image.Image]:
    CHAR_DIR.mkdir(parents=True, exist_ok=True)
    sprites = {}
    for out_name, (src_path, crop_ratio) in CHAR_SOURCES.items():
        img = Image.open(src_path).convert("RGB")
        if out_name == "panbocan.png":
            img = fix_panbocan_book_cover(img)
        if crop_ratio < 0.99:
            w, h = img.size
            img = img.crop((0, 0, w, int(h * crop_ratio)))

        cut = remove_white_bg_bfs(img, thresh=234)
        arr = np.array(cut)
        transparent_ratio = float((arr[:, :, 3] < 20).mean())

        # 若白衬衫极少数情况渗漏导致透明占比异常高，自动提高阈值重抠
        if transparent_ratio > 0.85:
            cut = remove_white_bg_bfs(img, thresh=246)
            arr = np.array(cut)
            transparent_ratio = float((arr[:, :, 3] < 20).mean())

        # 裁去顶部与左右多余空白，保留底部紧贴画布底边
        non_empty = np.where(arr[:, :, 3] > 24)
        if len(non_empty[0]) > 0:
            y_min = max(0, int(non_empty[0].min()) - 12)
            x_min = max(0, int(non_empty[1].min()) - 18)
            x_max = min(cut.width, int(non_empty[1].max()) + 18)
            y_max = cut.height
            cut = cut.crop((x_min, y_min, x_max, y_max))

        # 统一输出高度 1100px
        target_h = 1100
        target_w = int(round(cut.width * (target_h / cut.height)))
        cut = cut.resize((target_w, target_h), Image.Resampling.LANCZOS)

        out_path = CHAR_DIR / out_name
        cut.save(out_path, "PNG", optimize=True)
        sprites[out_name] = cut
        print(f"[CHAR] {out_name} -> {cut.size}, transparent={transparent_ratio:.1%}")
    return sprites


def add_radial_glow(canvas: Image.Image, center: tuple[int, int], radius: int, color: tuple[int, int, int], max_alpha: int) -> Image.Image:
    w, h = canvas.size
    yy, xx = np.ogrid[:h, :w]
    dist = np.sqrt((xx - center[0]) ** 2 + (yy - center[1]) ** 2)
    falloff = np.clip(1.0 - dist / radius, 0.0, 1.0) ** 2.1
    glow = np.zeros((h, w, 4), dtype=np.uint8)
    glow[:, :, 0] = color[0]
    glow[:, :, 1] = color[1]
    glow[:, :, 2] = color[2]
    glow[:, :, 3] = (falloff * max_alpha).astype(np.uint8)
    return Image.alpha_composite(canvas, Image.fromarray(glow, "RGBA"))


def add_vignette(canvas: Image.Image, color: tuple[int, int, int] = (12, 18, 26), strength: float = 0.55) -> Image.Image:
    w, h = canvas.size
    yy, xx = np.ogrid[:h, :w]
    nx = (xx - w / 2) / (w / 2)
    ny = (yy - h / 2) / (h / 2)
    dist = np.sqrt(nx * nx + ny * ny)
    mask = np.clip((dist - 0.52) / 0.85, 0.0, 1.0) ** 1.7
    vig = np.zeros((h, w, 4), dtype=np.uint8)
    vig[:, :, 0] = color[0]
    vig[:, :, 1] = color[1]
    vig[:, :, 2] = color[2]
    vig[:, :, 3] = (mask * 255 * strength).astype(np.uint8)
    return Image.alpha_composite(canvas, Image.fromarray(vig, "RGBA"))


def scale_sprite(sprite: Image.Image, target_h: int, flip: bool = False) -> Image.Image:
    tw = int(round(sprite.width * (target_h / sprite.height)))
    sp = sprite.resize((tw, target_h), Image.Resampling.LANCZOS)
    if flip:
        sp = sp.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return sp


def composite_cgs(bgs: dict[str, Image.Image], sprites: dict[str, Image.Image]) -> None:
    """基于已生成的 16:9 背景与高精透明角色立绘，合成 3 张电影级 16:9 暧昧事件 CG。"""
    CG_DIR.mkdir(parents=True, exist_ok=True)
    W, H = 1600, 900

    # ------------------------------------------------------------------
    # CG 1: cg_ferry_hands.png — 瓯江渡轮 · 十秒掌温
    # ------------------------------------------------------------------
    bg1 = bgs["bg_shuomen.png"].filter(ImageFilter.GaussianBlur(radius=6.5)).convert("RGBA")
    bg1 = ImageEnhance.Brightness(bg1).enhance(0.78)
    cool_tint = Image.new("RGBA", (W, H), (22, 46, 68, 95))
    c1 = Image.alpha_composite(bg1, cool_tint)

    # 鲍亦程偏左挡风（略高大），徐茗池偏右近距离依偎并肩
    bao1 = scale_sprite(sprites["baoyicheng.png"], 1360)
    xu1 = scale_sprite(sprites["xumingchi_cool.png"], 1240)
    c1.alpha_composite(bao1, (265, 35))
    c1.alpha_composite(xu1, (705, 85))

    # 两人之间掌心暖琥珀微光 + 江雾细雨
    c1 = add_radial_glow(c1, (775, 620), 420, (255, 198, 128), 110)
    c1 = add_radial_glow(c1, (800, 320), 680, (175, 215, 232), 45)
    rain_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rdraw = ImageDraw.Draw(rain_layer)
    rng = random.Random(101)
    for _ in range(210):
        rx = rng.randint(0, W)
        ry = rng.randint(0, H)
        length = rng.randint(36, 95)
        rdraw.line([(rx, ry), (rx - length // 3, ry + length)], fill=(215, 234, 245, rng.randint(25, 65)), width=1)
    c1 = Image.alpha_composite(c1, rain_layer)
    c1 = add_vignette(c1, (10, 22, 34), 0.62)
    c1.convert("RGB").save(CG_DIR / "cg_ferry_hands.png", "PNG", optimize=True)
    print("[CG] cg_ferry_hands.png -> (1600, 900)")

    # ------------------------------------------------------------------
    # CG 2: cg_darkroom_collar.png — 暗室传拓 · 摘镜扣领
    # ------------------------------------------------------------------
    bg2 = bgs["bg_darkroom.png"].filter(ImageFilter.GaussianBlur(radius=5.5)).convert("RGBA")
    bg2 = ImageEnhance.Brightness(bg2).enhance(0.68)
    warm_tint = Image.new("RGBA", (W, H), (44, 24, 14, 80))
    c2 = Image.alpha_composite(bg2, warm_tint)

    # 极近景特写：鲍亦程左前、徐茗池摘镜脸红版右前，咫尺对视
    bao2 = scale_sprite(sprites["baoyicheng.png"], 1660)
    xu2 = scale_sprite(sprites["xumingchi_blush.png"], 1580)
    c2.alpha_composite(bao2, (150, -35))
    c2.alpha_composite(xu2, (625, 0))

    # 暖黄罩灯顶光 + 心动绯红柔光 + 浮动微尘
    c2 = add_radial_glow(c2, (800, 120), 650, (255, 206, 120), 105)
    c2 = add_radial_glow(c2, (840, 440), 420, (238, 122, 134), 68)
    dust_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ddraw = ImageDraw.Draw(dust_layer)
    rng2 = random.Random(202)
    for _ in range(95):
        dx = rng2.randint(120, W - 120)
        dy = rng2.randint(40, H - 80)
        rad = rng2.randint(2, 6)
        ddraw.ellipse([dx - rad, dy - rad, dx + rad, dy + rad], fill=(255, 224, 160, rng2.randint(40, 130)))
    dust_layer = dust_layer.filter(ImageFilter.GaussianBlur(radius=1.2))
    c2 = Image.alpha_composite(c2, dust_layer)
    c2 = add_vignette(c2, (26, 12, 14), 0.72)
    c2.convert("RGB").save(CG_DIR / "cg_darkroom_collar.png", "PNG", optimize=True)
    print("[CG] cg_darkroom_collar.png -> (1600, 900)")

    # ------------------------------------------------------------------
    # CG 3: cg_rooftop_seal.png — 桂花烟火 · 朱砂私印
    # ------------------------------------------------------------------
    bg3 = bgs["bg_rooftop.png"].filter(ImageFilter.GaussianBlur(radius=3.5)).convert("RGBA")
    bg3 = ImageEnhance.Color(bg3).enhance(1.12)
    c3 = bg3.copy()

    bao3 = scale_sprite(sprites["baoyicheng.png"], 1440)
    xu3 = scale_sprite(sprites["xumingchi_blush.png"], 1360)
    c3.alpha_composite(bao3, (235, 10))
    c3.alpha_composite(xu3, (640, 45))

    # 烟火暖金轮廓光 + 漫天金桂花瓣
    c3 = add_radial_glow(c3, (800, 260), 680, (255, 214, 130), 82)
    c3 = add_radial_glow(c3, (780, 480), 460, (242, 142, 148), 55)

    petal_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pdraw = ImageDraw.Draw(petal_layer)
    rng3 = random.Random(303)
    for _ in range(130):
        px = rng3.randint(0, W)
        py = rng3.randint(0, H)
        rw = rng3.randint(5, 12)
        rh = rng3.randint(3, 7)
        col = rng3.choice([(247, 206, 102, 195), (255, 226, 138, 175), (235, 178, 72, 165)])
        pdraw.ellipse([px, py, px + rw, py + rh], fill=col)
    petal_layer = petal_layer.filter(ImageFilter.GaussianBlur(radius=0.6))
    c3 = Image.alpha_composite(c3, petal_layer)

    # 右下角点缀雅致半透明朱砂闲章“朱砂私印”
    seal_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(seal_layer)
    sx, sy, ssz = W - 156, H - 156, 98
    sdraw.rounded_rectangle([sx, sy, sx + ssz, sy + ssz], radius=10, fill=(184, 51, 58, 165), outline=(245, 224, 185, 200), width=2)
    try:
        sfont = ImageFont.truetype(SIMKAI_FONT, 32)
    except OSError:
        sfont = ImageFont.load_default()
    sdraw.text((sx + ssz * 0.72, sy + ssz * 0.30), "朱", fill=(252, 245, 232, 235), font=sfont, anchor="mm")
    sdraw.text((sx + ssz * 0.72, sy + ssz * 0.72), "砂", fill=(252, 245, 232, 235), font=sfont, anchor="mm")
    sdraw.text((sx + ssz * 0.28, sy + ssz * 0.30), "私", fill=(252, 245, 232, 235), font=sfont, anchor="mm")
    sdraw.text((sx + ssz * 0.28, sy + ssz * 0.72), "印", fill=(252, 245, 232, 235), font=sfont, anchor="mm")
    c3 = Image.alpha_composite(c3, seal_layer)
    c3 = add_vignette(c3, (14, 18, 36), 0.50)
    c3.convert("RGB").save(CG_DIR / "cg_rooftop_seal.png", "PNG", optimize=True)
    print("[CG] cg_rooftop_seal.png -> (1600, 900)")


def export_offline_data_and_verify() -> None:
    sys.path.insert(0, str(GALGAME_DIR))
    from backend.script_data import FLOWCHART_CHAPTERS, GAME_META, NODES

    # 校验所有节点与元数据引用的资产 100% 存在
    referenced: set[str] = set()
    for ch in GAME_META["characters"]:
        for url in ch["sprites"].values():
            referenced.add(url)
    for cg in GAME_META["cgs"]:
        referenced.add(cg["url"])
    for node in NODES.values():
        if node.get("bg"):
            referenced.add(node["bg"])
        if node.get("cg"):
            referenced.add(node["cg"])
        for sp in node.get("sprites", []):
            if sp.get("url"):
                referenced.add(sp["url"])

    missing = []
    for rel in sorted(referenced):
        full = FRONTEND_DIR / rel
        if not full.is_file() or full.stat().st_size < 1024:
            missing.append(rel)
    if missing:
        raise RuntimeError(f"Missing or empty assets referenced by script_data.py: {missing}")
    print(f"[VERIFY] All {len(referenced)} referenced assets exist and are non-empty.")

    # 导出完整 121 节点离线数据包，兼容 app.js 的 OfflineEngine 格式
    chapters_compat = []
    for ch in FLOWCHART_CHAPTERS:
        chapters_compat.append(
            {
                "id": ch["chapter_id"],
                "title": ch["chapter_title"],
                "milestones": ch["nodes"],
            }
        )

    offline_payload = {
        "meta": GAME_META,
        "start_node_id": "ch1_01",
        "chapters": chapters_compat,
        "nodes": NODES,
    }
    offline_js_path = FRONTEND_DIR / "js" / "offline_data.js"
    js_content = (
        "// Auto-generated from backend/script_data.py for standalone file:// offline fallback\n"
        f"window.OFFLINE_GALGAME_DATA = {json.dumps(offline_payload, ensure_ascii=False)};\n"
    )
    offline_js_path.write_text(js_content, encoding="utf-8")
    print(f"[OFFLINE] Exported {len(NODES)} nodes to {offline_js_path} ({len(js_content):,} bytes)")


def main() -> None:
    bgs = process_backgrounds()
    sprites = process_characters()
    composite_cgs(bgs, sprites)
    export_offline_data_and_verify()
    print("ALL ASSETS PROCESSED & VERIFIED SUCCESSFULLY.")


if __name__ == "__main__":
    main()
