"""Render stacking previews at 3x from the public PNG strips. Review art only."""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
SPRITE = json.loads((ROOT / 'public' / 'sprites' / 'izzy' / 'izzy-sprite.json').read_text())
PNG = ROOT / 'public' / 'sprites' / 'izzy' / 'png'
OUT = ROOT / 'art' / 'izzy-v1' / 'qa'

STACKS = {
    'stack-a': ['neck-tattoo', 'hand-tattoos', 'back-tattoo', 'fingerless-gloves', 'crop-top'],
    'stack-b': ['obsidian-gown', 'cargo-pants', 'combat-boots', 'leather-jacket'],
    'stack-c': ['hooded-cloak', 'trench-coat'],
    'stack-d': ['rune-lantern', 'shoulder-pauldron', 'utility-belt'],
    'stack-e': ['nose-ring', 'cyber-visor', 'silver-circlet'],
    'stack-f': [
        'neon-aura', 'hooded-cloak', 'neck-tattoo', 'cargo-pants', 'combat-boots', 'crop-top',
        'leather-jacket', 'utility-belt', 'fingerless-gloves', 'neon-yoga-wrap', 'nose-ring',
        'cyber-visor', 'neon-hair-streak', 'silver-circlet', 'rune-lantern', 'rune-drone',
    ],
}


def layers_of(cosmetic_id: str) -> list[str]:
    entry = SPRITE['cosmetics'][cosmetic_id]
    return entry['layers'] if isinstance(entry, dict) else entry


def frame_image(worn: list[str], frame: int) -> Image.Image:
    canvas = Image.new('RGBA', (64, 96), (12, 14, 18, 255))
    for layer in SPRITE['z_order']:
        names = [layer] if layer.startswith(('base', 'fx')) else [
            f'{cid}__{layer}' for cid in worn if layer in layers_of(cid)
        ]
        for name in names:
            path = PNG / f'{name}.png'
            if not path.exists():
                continue
            strip = Image.open(path).convert('RGBA')
            crop = strip.crop((frame * 64, 0, frame * 64 + 64, 96))
            canvas.alpha_composite(crop)
    return canvas.resize((192, 288), Image.NEAREST)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, worn in STACKS.items():
        for frame in (0, 10):
            path = OUT / f'{name}-frame{frame}.png'
            frame_image(worn, frame).save(path)
            print(path)


if __name__ == '__main__':
    main()
