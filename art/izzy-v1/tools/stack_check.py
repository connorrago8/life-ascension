"""Opaque-pixel overlap for Izzy body-tattoo strips.

Reads public/sprites/izzy/png strips (1024x96, 16 frames of 64x96).
A pair conflicts when the union of opaque pixels across frames 0-15 intersects.
Writes art/izzy-v1/qa/stack-conflicts.json. Does not edit sprites.
"""
import json
import os
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
SPRITE = ROOT / 'public' / 'sprites' / 'izzy' / 'izzy-sprite.json'
PNG = ROOT / 'public' / 'sprites' / 'izzy' / 'png'
OUT = ROOT / 'art' / 'izzy-v1' / 'qa' / 'stack-conflicts.json'

# Level map: these five are the body_tattoo wear slot.
BODY_TATTOO = [
    'wrist-tattoo',
    'arm-sleeve-tattoo',
    'neck-tattoo',
    'hand-tattoos',
    'back-tattoo',
]


def opaque_union(cosmetic_id: str, layers: list[str]) -> set[tuple[int, int]]:
    pixels: set[tuple[int, int]] = set()
    for layer in layers:
        path = PNG / f'{cosmetic_id}__{layer}.png'
        image = Image.open(path).convert('RGBA')
        width, height = image.size
        frame_w = width // 16
        raw = image.load()
        for frame in range(16):
            ox = frame * frame_w
            for y in range(height):
                for x in range(frame_w):
                    if raw[ox + x, y][3] > 0:
                        pixels.add((x, y))
    return pixels


def main() -> None:
    sprite = json.loads(SPRITE.read_text())
    def layers(cid: str) -> list[str]:
        entry = sprite['cosmetics'][cid]
        return entry['layers'] if isinstance(entry, dict) else entry
    masks = {cid: opaque_union(cid, layers(cid)) for cid in BODY_TATTOO}
    pairs = []
    ids = BODY_TATTOO
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            shared = masks[a] & masks[b]
            if shared:
                left, right = sorted((a, b))
                pairs.append({'a': left, 'b': right, 'pixels': len(shared)})
    payload = {
        'wear_slot': 'body_tattoo',
        'frames': '0-15',
        'rule': 'intersection > 0 opaque pixels',
        'pairs': pairs,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, indent=1) + '\n')
    print(json.dumps(payload, indent=1))


if __name__ == '__main__':
    main()
