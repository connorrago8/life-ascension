"""Record which base-strip hexes are safe to recolor. Hair hexes in base_body are boots, so they stay out of that map."""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "qa" / "appearance-palette.json"

def main() -> None:
    payload = {
        "base_body": {
            "recolor": ["#dba47c", "#c4926a", "#8d5e42", "#00f0ff"],
            "present_but_not_recolored": ["#101218", "#2e3446"],
        },
        "base_rear": {"recolor": ["#101218"]},
        "base_front": {"recolor": ["#101218", "#2e3446"]},
    }
    OUT.write_text(json.dumps(payload, indent=2) + "\n")
    print(OUT)

if __name__ == "__main__":
    main()
