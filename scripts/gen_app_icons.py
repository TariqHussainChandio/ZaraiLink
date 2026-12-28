"""Draws the Furrow Z mark (D29) as the launcher, adaptive and splash images app.config.ts points at.

The numbers are the app's own, `logoArt` in frontend/theme/artwork.ts: change both together.
Run from the repository root with a Python that has Pillow: `python scripts/gen_app_icons.py`.
"""

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "frontend" / "assets" / "images"
OLIVE = (79, 100, 40, 255)
WHITE = (255, 255, 255, 255)
GOLD = (242, 177, 28, 255)
# The mark's 96-unit canvas.
CANVAS = 96
STROKE = 11
FURROW = [(26, 30), (70, 30), (28, 68), (72, 68)]
SEED = (72, 47, 7)


def draw(size: int, scale: float, background=None, seed=GOLD) -> Image.Image:
    """One square image: the mark at `scale` of the canvas, centred, drawn large and shrunk for smooth edges."""
    large = size * 4
    image = Image.new("RGBA", (large, large), background or (0, 0, 0, 0))
    pen = ImageDraw.Draw(image)
    unit = large * scale / CANVAS
    offset = (large - CANVAS * unit) / 2

    def point(x: float, y: float) -> tuple[float, float]:
        return offset + x * unit, offset + y * unit

    def disc(x: float, y: float, radius: float, fill) -> None:
        cx, cy = point(x, y)
        pen.ellipse([cx - radius * unit, cy - radius * unit, cx + radius * unit, cy + radius * unit], fill=fill)

    pen.line([point(*xy) for xy in FURROW], fill=WHITE, width=round(STROKE * unit), joint="curve")
    for x, y in FURROW:
        disc(x, y, STROKE / 2, WHITE)
    disc(SEED[0], SEED[1], SEED[2], seed)
    return image.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    images = {
        "icon.png": draw(1024, 1.0, background=OLIVE),
        # Android crops an adaptive icon to its launcher's shape, so the mark keeps inside the safe zone.
        "adaptive-foreground.png": draw(1024, 0.78),
        "adaptive-monochrome.png": draw(1024, 0.78, seed=WHITE),
        "splash-icon.png": draw(1024, 0.95),
    }
    for name, image in images.items():
        image.save(OUT / name, optimize=True)
        print(f"wrote {OUT / name}")


if __name__ == "__main__":
    main()
