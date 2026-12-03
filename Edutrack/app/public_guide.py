"""Availability controls for Lumi's fixed, public topics only."""
import hashlib
import json
import threading
import time

from fastapi import HTTPException
from sqlalchemy import delete
from sqlalchemy.exc import SQLAlchemyError

from . import ai
from .db import GuideAnswer
from .guide import TOPICS, messages
from .security import throttle

VERSION = "2026-11-11"
CACHE_SECONDS = 7 * 86400


class PublicGuide:
    def __init__(self, config, factory):
        self.config, self.factory = config, factory
        self.cache = {}
        self.lock = threading.Lock()
        self.retry_at = 0

    def answer(self, topic):
        if topic not in TOPICS:
            raise HTTPException(422, "Elegí un tema de la guía.")
        fallback = {"mode": "guide", "text": TOPICS[topic]["text"], "topic": topic}
        if not self.config.groq_key or not self.config.ai_enabled:
            return {**fallback, "reason": "unavailable"}
        context = messages(topic)
        key = hashlib.sha256(json.dumps([
            VERSION, context, self.config.groq_guide_model, self.config.groq_guide_fallback,
        ], ensure_ascii=False, sort_keys=True).encode()).hexdigest()
        now = time.time()
        cached = self.cache.get(key)
        if cached and cached["expires"] > now:
            return {**cached["result"], "cached": True}
        # Avoid waiting threads and duplicate provider calls during a visitor burst.
        if not self.lock.acquire(blocking=False):
            return {**fallback, "reason": "busy", "retry_after": 10}
        try:
            if self.factory is None:
                return {**fallback, "reason": "unavailable"}
            with self.factory() as db:
                saved = db.get(GuideAnswer, key)
                if saved and saved.expires > now:
                    result = self.result(topic, saved.answer, saved.model)
                    self.cache[key] = {"expires": saved.expires, "result": result}
                    return {**result, "cached": True}
            if self.retry_at > now:
                return {**fallback, "reason": "provider_unavailable",
                        "retry_after": max(1, int(self.retry_at - now))}

            def budget():
                with self.factory() as db:
                    # Separate from private extraction. Never spend quota on cache hits.
                    throttle(db, "rate:guide:minute", 3, 60)
                    throttle(db, "rate:guide:day", self.config.guide_daily_limit, 86400)

            answer, model = ai.guide_text(self.config, context, budget)
            result = self.result(topic, answer, model)
            expires = time.time() + CACHE_SECONDS
            self.cache[key] = {"expires": expires, "result": result}
            try:
                with self.factory() as db:
                    db.execute(delete(GuideAnswer).where(GuideAnswer.expires <= time.time()))
                    db.merge(GuideAnswer(key=key, answer=answer, model=model, expires=expires))
                    db.commit()
            except SQLAlchemyError:
                pass  # A successful answer remains usable if persistence is temporarily down.
            return {**result, "cached": False}
        except HTTPException:
            return {**fallback, "reason": "limit", "retry_after": 60}
        except ai.ProviderError as exc:
            self.retry_at = time.time() + exc.retry_after
            return {**fallback, "reason": "provider_unavailable", "retry_after": exc.retry_after}
        except SQLAlchemyError:
            return {**fallback, "reason": "unavailable", "retry_after": 60}
        finally:
            self.lock.release()

    @staticmethod
    def result(topic, answer, model):
        return {"mode": "ai_guide", "text": answer, "topic": topic, "model": model,
                "cache_seconds": CACHE_SECONDS}
