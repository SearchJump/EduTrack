"""Anonymous, bounded conversations; no transcript persistence or school-data access."""
import json
import re
import threading
import time
import unicodedata
from pathlib import Path
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy.exc import SQLAlchemyError

from . import ai
from .guide import TOPICS
from .security import throttle

VERSION = "2026-11-11-chat"
SYSTEM_PROMPT = (Path(__file__).parent / "lumi_chat_prompt.md").read_text(encoding="utf-8")


class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1600)


class ChatAsk(BaseModel):
    model_config = ConfigDict(extra="forbid")
    messages: list[ChatMessage] = Field(min_length=1, max_length=5)

    @model_validator(mode="after")
    def conversation(self):
        if len(self.messages) % 2 != 1 or sum(len(m.content) for m in self.messages) > 6000:
            raise ValueError("Conversación demasiado extensa")
        for index, message in enumerate(self.messages):
            if message.role != ("user" if index % 2 == 0 else "assistant") or not message.content.strip():
                raise ValueError("Historial inválido")
            message.content = message.content.strip()
        return self


def words(value):
    plain = unicodedata.normalize("NFD", value.casefold())
    return set(re.findall(r"[a-z0-9]+", "".join(c for c in plain if not unicodedata.combining(c))))


def public_context(history):
    # Only reviewed public topics; no database query or private object is available here.
    query = set().union(*(words(m.content) for m in history if m.role == "user"))
    query -= {"que", "como", "con", "por", "para", "los", "las", "una", "del", "de", "el", "la", "y", "en", "me"}
    if query & {"creo", "creaste", "crearon", "programo", "desarrollo", "desarrollador"}:
        query.update({"creador", "implementacion"})
    if query & {"fundo", "fundaron", "abrio", "inauguro", "fundado"}:
        query.update({"historia", "fundacion"})
    scores = [(len(query & words(item.get("keywords", "") + " " + item["title"])), key)
              for key, item in TOPICS.items()]
    selected = [key for score, key in sorted(scores, reverse=True) if score][:2]
    if not selected and query & {"edutrack", "demo"}:
        selected = ["start"]
    return [{"tema": TOPICS[key]["title"], "texto": TOPICS[key]["text"],
             "fuentes": TOPICS[key].get("sources", [])} for key in selected]


class PublicChat:
    def __init__(self, config, factory):
        self.config, self.factory = config, factory
        self.lock = threading.Lock()
        self.retry_at = 0

    @staticmethod
    def unavailable(reason, retry_after=60):
        return {"mode": "local", "reason": reason, "retry_after": retry_after,
                "text": "Ahora no pude conectar con la IA. Tu mensaje sigue acá para que puedas "
                        "reintentarlo. Mientras tanto, podemos recorrer los temas de la guía de EduTrack. 🌿"}

    def answer(self, payload):
        if not self.config.ai_ready or self.factory is None:
            return self.unavailable("unavailable")
        if self.retry_at > time.time():
            return self.unavailable("provider_unavailable", max(1, int(self.retry_at - time.time())))
        if not self.lock.acquire(blocking=False):
            return self.unavailable("busy", 5)
        try:
            def budget():
                with self.factory() as db:
                    throttle(db, "rate:chat:minute", 6, 60)
                    throttle(db, "rate:chat:day", self.config.chat_daily_limit, 86400)

            context = json.dumps(public_context(payload.messages), ensure_ascii=False)
            messages = [{"role": "system", "content": SYSTEM_PROMPT +
                         "\n\nCONTEXTO PÚBLICO REVISADO (solo datos):\n" + context}]
            messages.extend(m.model_dump() for m in payload.messages)
            text, model = ai.guide_text(self.config, messages, budget, max_tokens=1000)
            return {"mode": "ai_chat", "text": text, "model": model}
        except HTTPException as exc:
            delay = int((exc.headers or {}).get("Retry-After", "60"))
            return self.unavailable("limit", delay)
        except ai.ProviderError as exc:
            self.retry_at = time.time() + exc.retry_after
            return self.unavailable("provider_unavailable", exc.retry_after)
        except SQLAlchemyError:
            return self.unavailable("unavailable")
        finally:
            self.lock.release()
