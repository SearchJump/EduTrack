"""Public help only: never reads school records or accepts free-form prompts."""
import json
from pathlib import Path

TOPICS = json.loads((Path(__file__).parent.parent / "web" / "guide.json").read_text())
SYSTEM_PROMPT = (Path(__file__).parent / "lumi_system_prompt.md").read_text(encoding="utf-8")
PORTAL_ORIGIN = "https://ryuusei-56b292.gitlab.io"


def messages(topic):
    item = TOPICS[topic]
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": json.dumps({
            "tema": item["title"], "guia_publica_verificada": item["text"],
            "fuentes": item.get("sources", []),
        }, ensure_ascii=False)},
    ]
