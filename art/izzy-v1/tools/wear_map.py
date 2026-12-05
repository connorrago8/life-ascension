"""Izzy wear slots. Matches lib/cosmeticLayers.ts. Legacy slots are not stored here."""

LEVEL = {
    2: ('hands', 'item'),
    4: ('face_jewelry', 'item'),
    6: ('legs', 'item'),
    8: ('torso', 'item'),
    10: ('outerwear', 'item'),
    12: ('body_tattoo', 'item'),
    14: ('feet', 'item'),
    16: ('headwear', 'item'),
    18: ('hair', 'item'),
    20: ('body_tattoo', 'item'),
    22: ('utility', 'item'),
    24: ('eyes', 'item'),
    26: ('outerwear', 'item'),
    28: ('body_tattoo', 'item'),
    30: ('headwear', 'item'),
    32: ('held', 'item'),
    34: ('torso', 'item'),
    36: ('body_tattoo', 'item'),
    38: ('back', 'item'),
    40: ('companion_effect', 'item'),
    42: ('armor', 'item'),
    44: ('body_tattoo', 'item'),
    46: ('hair', 'item'),
    48: ('aura', 'item'),
    50: ('torso', 'full_outfit'),
}

UNLOCK = {
    'fingerless-gloves': 2, 'nose-ring': 4, 'cargo-pants': 6, 'crop-top': 8, 'leather-jacket': 10,
    'wrist-tattoo': 12, 'combat-boots': 14, 'silver-circlet': 16, 'neon-hair-streak': 18,
    'arm-sleeve-tattoo': 20, 'utility-belt': 22, 'cyber-visor': 24, 'trench-coat': 26,
    'neck-tattoo': 28, 'nightcat-headset': 30, 'rune-lantern': 32, 'armored-corset': 34,
    'hand-tattoos': 36, 'hooded-cloak': 38, 'rune-drone': 40, 'shoulder-pauldron': 42,
    'back-tattoo': 44, 'silver-neon-hair': 46, 'neon-aura': 48, 'obsidian-gown': 50,
}

ACTIVITY = {
    'neon-yoga-wrap': ('accessory', 'item'),
    'rune-cleaning-drone': ('companion_effect', 'item'),
}

WEAR = {cid: LEVEL[level] for cid, level in UNLOCK.items()}
WEAR.update(ACTIVITY)
