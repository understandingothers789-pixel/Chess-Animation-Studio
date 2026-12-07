"""Generate the original reaction artwork used by the standalone board."""

import json
import math
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw, ImageFont

DIRECTORY = Path(__file__).parent
RESOLUTION = 144
SUPERSAMPLE = 2
FONT = "DejaVuSans-Bold.ttf"
INK = (21, 29, 42)


def draw_icon(canvas, kind, accent, progress):
    draw = ImageDraw.Draw(canvas)
    cream = (250, 245, 232)
    if kind == "queen-drop":
        crown = [(12, 24), (29, 43), (48, 19), (66, 43), (85, 24),
                 (76, 69), (22, 69)]
        draw.polygon(crown, fill=accent, outline=INK, width=3)
        draw.rounded_rectangle((23, 69, 75, 79), 4, fill=cream, outline=INK, width=3)
        for x, y in ((12, 24), (48, 19), (85, 24)):
            draw.ellipse((x - 5, y - 5, x + 5, y + 5), fill=cream, outline=INK, width=2)
        draw.polygon([(49, 47), (55, 54), (49, 61), (43, 54)], fill=INK)
    elif kind == "brilliant":
        draw.polygon([(49, 9), (87, 28), (88, 65), (49, 86), (10, 65), (11, 28)],
                     fill=accent, outline=cream, width=3)
        draw.line([(11, 28), (49, 46), (87, 28)], fill=(187, 255, 243), width=3)
        draw.line([(49, 46), (49, 86)], fill=(187, 255, 243), width=3)
        draw.text((49, 50), "!!", font=ImageFont.truetype(FONT, 51), fill=INK, anchor="mm", stroke_width=1)
    elif kind == "en-passant":
        draw.rounded_rectangle((9, 14, 89, 85), 12, fill=(46, 35, 82), outline=accent, width=2)
        for x, y, tint in ((34, 52, cream), (65, 33, accent)):
            draw.ellipse((x - 7, y - 12, x + 7, y + 2), fill=tint)
            draw.polygon([(x - 3, y), (x + 3, y), (x + 10, y + 13), (x - 10, y + 13)], fill=tint)
            draw.rounded_rectangle((x - 12, y + 13, x + 12, y + 18), 2, fill=tint)
        draw.line([(39, 56), (63, 56), (72, 47)], fill=cream, width=3)
        draw.polygon([(68, 47), (76, 44), (76, 54)], fill=cream)
    elif kind == "blunder":
        draw.ellipse((12, 13, 87, 88), fill=accent, outline=cream, width=2)
        draw.arc((28, 43, 48, 56), 200, 338, fill=INK, width=3)
        draw.arc((53, 43, 72, 56), 200, 338, fill=INK, width=3)
        draw.arc((40, 60, 61, 76), 200, 338, fill=INK, width=3)
        hand = [(73, 36), (65, 25), (34, 25), (27, 31), (32, 37),
                (45, 38), (41, 45), (47, 51), (66, 49), (77, 61), (88, 54)]
        draw.polygon(hand, fill=cream, outline=INK, width=2)
    elif kind == "thinking":
        draw.rounded_rectangle((10, 14, 88, 74), 19, fill=accent, outline=cream, width=3)
        draw.polygon([(29, 69), (26, 86), (49, 72)], fill=accent)
        draw.text((49, 44), "?", font=ImageFont.truetype(FONT, 50), fill=INK, anchor="mm")
    elif kind == "gg":
        draw.ellipse((11, 12, 87, 88), fill=accent, outline=cream, width=3)
        draw.ellipse((19, 20, 79, 80), outline=(60, 110, 46), width=2)
        draw.text((49, 51), "GG", font=ImageFont.truetype(FONT, 35), fill=INK, anchor="mm")
    elif kind == "mate":
        cross = [(43, 15), (53, 15), (53, 25), (65, 25), (65, 35),
                 (53, 35), (53, 46), (43, 46), (43, 35), (32, 35),
                 (32, 25), (43, 25)]
        draw.polygon(cross, fill=cream, outline=INK, width=2)
        draw.polygon([(25, 42), (72, 42), (62, 68), (69, 76), (29, 76),
                      (36, 68)], fill=accent, outline=INK, width=3)
        draw.rounded_rectangle((25, 75, 74, 85), 4, fill=cream, outline=INK, width=2)
    elif kind == "flag":
        cloth = [(33, 22), (49, 16), (64, 22), (82, 17), (79, 56),
                 (64, 62), (48, 55), (33, 62)]
        wave = 4 * math.sin(progress * math.tau)
        draw.line([(30, 21), (30, 83)], fill=cream, width=6)
        draw.polygon([(x, y + (x - 33) * wave / 50) for x, y in cloth],
                     fill=accent, outline=INK, width=2)
        draw.ellipse((25, 15, 35, 25), fill=cream)
        draw.line([(20, 83), (43, 83)], fill=cream, width=3)


def frame(reaction, index):
    t = index / 9
    accent = ImageColor.getrgb(reaction["color"])
    background = tuple(int(a * 0.18 + b * 0.82) for a, b in zip(accent, INK))
    size = RESOLUTION * SUPERSAMPLE
    card = Image.new("RGB", (size, size), background)
    draw = ImageDraw.Draw(card)
    draw.rounded_rectangle((7, 7, size - 8, size - 8), 25, outline=accent, width=4)
    draw.rounded_rectangle((13, 13, size - 14, size - 14), 20,
                           outline=tuple((a + b) // 3 for a, b in zip(accent, background)), width=2)
    for i in range(16):
        angle = math.tau * i / 16
        radius = 66 + (16 + 9 * math.sin(i * 1.9)) * t
        x = size / 2 + math.cos(angle) * radius
        y = 110 + math.sin(angle) * radius
        length = 2 + i % 4
        draw.line((x, y, x + length * math.cos(angle), y + length * math.sin(angle)),
                  fill=accent, width=2 + i % 2)
    icon = Image.new("RGBA", (98, 98))
    draw_icon(icon, reaction["id"], accent, t)
    wobble = math.sin(t * math.pi * 2) * (1 - t)
    scale = 1.63 + 0.32 * math.sin(t * math.pi)
    angle = {
        "queen-drop": -11 + 31 * t,
        "mate": 8 + 42 * t,
    }.get(reaction["id"], wobble * 14)
    icon = icon.resize((round(98 * scale),) * 2, Image.Resampling.BICUBIC)
    icon = icon.rotate(-angle, resample=Image.Resampling.BICUBIC, expand=True)
    y = 111 + (18 * t if reaction["id"] == "queen-drop" else -13 * wobble)
    card.paste(icon, (round((size - icon.width) / 2), round(y - icon.height / 2)), icon)
    lines = reaction["caption"]
    draw.rounded_rectangle((21, 202, size - 22, size - 24), 15, fill=INK)
    for line_index, line in enumerate(lines):
        font = ImageFont.truetype(FONT, min(38, 234 // len(line) + 7))
        draw.text((size / 2, 232 + 29 * (line_index - (len(lines) - 1) / 2)),
                  line, font=font, fill=accent, anchor="mm", stroke_width=1)
    return card.resize((RESOLUTION,) * 2, Image.Resampling.LANCZOS)


for reaction in json.loads((DIRECTORY / "index.json").read_text()):
    frames = [frame(reaction, i) for i in range(10)]
    strip = Image.new("RGB", (RESOLUTION * len(frames), RESOLUTION))
    for i, image in enumerate(frames):
        strip.paste(image, (RESOLUTION * i, 0))
    palette = strip.quantize(colors=112)
    indexed = [image.quantize(palette=palette, dither=Image.Dither.NONE) for image in frames]
    indexed[0].save(DIRECTORY / (reaction["id"] + ".gif"), save_all=True,
                   append_images=indexed[1:], duration=[50] * 9 + [250],
                   disposal=1, optimize=True)
    frames[4].save(DIRECTORY / (reaction["id"] + ".webp"), quality=80)
