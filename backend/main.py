"""Run locally with python -m uvicorn backend.main:app --host 127.0.0.1."""
import asyncio
from collections import OrderedDict
import importlib
import os
from threading import Lock
from time import monotonic
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
import onnxruntime as ort
from starlette.concurrency import run_in_threadpool
from .core import build_comparison, preset, PRESETS, compare_images
from .images import decode_image, MAX_BYTES
from .limits import RequestLimits
from .interpreter import format_sse, genai_configured, interpret, offline_interpret, stream_interpret
from .models import CompareResponse, Question

class ComparisonCache:
    def __init__(self, capacity=32, ttl=3600):
        self.capacity, self.ttl = capacity, ttl
        self.items = OrderedDict()
        self.lock = Lock()

    def put(self, result):
        with self.lock:
            self.items[result.comparison_id] = (monotonic(), result.model_dump_json())
            self.items.move_to_end(result.comparison_id)
            while len(self.items) > self.capacity:
                self.items.popitem(last=False)

    def get(self, key):
        with self.lock:
            item = self.items.get(key)
            if item is None:
                return None
            if monotonic()-item[0] > self.ttl:
                del self.items[key]
                return None
            self.items.move_to_end(key)
            return CompareResponse.model_validate_json(item[1])

class ImagePairCache:
    """Bounded TTL cache for optional, explicitly consented paired image bytes."""
    def __init__(self, capacity=32, ttl=3600):
        self.capacity, self.ttl = capacity, ttl
        self.items = OrderedDict()
        self.lock = Lock()

    def put(self, key, image_a_bytes: bytes, image_b_bytes: bytes):
        with self.lock:
            self.items[key] = (monotonic(), image_a_bytes, image_b_bytes)
            self.items.move_to_end(key)
            while len(self.items) > self.capacity:
                self.items.popitem(last=False)

    def get(self, key):
        with self.lock:
            item = self.items.get(key)
            if item is None:
                return None, None
            if monotonic() - item[0] > self.ttl:
                del self.items[key]
                return None, None
            self.items.move_to_end(key)
            return item[1], item[2]

class ExplainRequest(Question):
    use_ai: bool = False
    image_consent: bool = False
    stream: bool = False

def offline_answer(comparison, question):
    return offline_interpret(comparison, question)["answer"]

def create_app(*, mock_gpu=None, live_enabled=None):
    mock = os.getenv("MOCK_GPU", "true").lower() != "false" if mock_gpu is None else mock_gpu
    enabled = os.getenv("LIVE_GPU_ENABLED", "false").lower() == "true" if live_enabled is None else live_enabled
    app = FastAPI(title="CortexLab thumbnail studio", version="1.1")
    app.add_middleware(RequestLimits)
    app.state.cache = ComparisonCache()
    app.state.image_cache = ImagePairCache()
    live_lock = asyncio.Lock()

    @app.get("/health")
    def health():
        available = ort.get_available_providers()
        dml = "DmlExecutionProvider" in available
        return {"status":"ok", "application":"CortexLab", "mock_gpu":mock, "live_enabled":enabled,
                "local_gpu":{"directml_available":dml,
                             "provider":"DmlExecutionProvider" if dml else "CPUExecutionProvider",
                             "available_providers":available},
                "capabilities":{"synthetic_compare":True, "offline_explanations":True,
                "streaming_explanations":True, "ai_interpretation":genai_configured(),
                "live_compare": bool(enabled and not mock), "live_requires_consent":True,
                "max_image_bytes":MAX_BYTES, "cache_ttl_seconds":3600}}

    @app.post("/warmup")
    def warmup():
        from .thumbnails import warmup_models
        return warmup_models()

    @app.post("/compare", response_model=CompareResponse)
    async def compare(design_a: UploadFile = File(...), design_b: UploadFile = File(...),
                      mode: str = Form("synthetic"), consent: bool = Form(False),
                      image_consent: bool = Form(False), video_title: str = Form("", max_length=200)):
        try:
            if mode not in {"synthetic", "live"}:
                raise HTTPException(422, "mode must be synthetic or live")
            if mode == "live" and (mock or not enabled or not consent):
                raise HTTPException(403, "Live comparison requires nonmock configuration, enabled live GPU and explicit request consent")
            raw_bytes_a = await design_a.read(MAX_BYTES+1)
            raw_bytes_b = await design_b.read(MAX_BYTES+1)
            try:
                a = await run_in_threadpool(decode_image, raw_bytes_a)
                b = await run_in_threadpool(decode_image, raw_bytes_b)
            except ValueError as exc:
                raise HTTPException(422, str(exc)) from exc
            if mode == "live":
                if live_lock.locked():
                    raise HTTPException(429, "Live comparison already in progress")
                async with live_lock:
                    try:
                        adapter = importlib.import_module("backend.live")
                        raw_a, raw_b = await run_in_threadpool(adapter.predict_pair, a, b)
                        result = await run_in_threadpool(build_comparison, raw_a, raw_b, provenance="live_model")
                    except Exception as exc:
                        raise HTTPException(503, "Live adapter unavailable or returned invalid predictions") from exc
            else:
                result = await run_in_threadpool(compare_images, a, b, video_title=video_title.strip())
            app.state.cache.put(result)
            if image_consent:
                app.state.image_cache.put(result.comparison_id, raw_bytes_a, raw_bytes_b)
            return result
        finally:
            await design_a.close()
            await design_b.close()

    def lookup(key):
        result = app.state.cache.get(key)
        if result is None:
            for name in PRESETS:
                if key == f"synthetic-{name}-v1":
                    result = preset(name)
                    app.state.cache.put(result)
                    break
        if result is None:
            raise HTTPException(404, "Comparison unknown or expired; compare again")
        return result

    def _consented_images(body: ExplainRequest):
        if not body.image_consent:
            return None, None
        return app.state.image_cache.get(body.comparison_id)

    def _stream_response(comparison, body: ExplainRequest):
        img_a, img_b = _consented_images(body)
        def event_stream():
            for event in stream_interpret(
                comparison,
                body.question,
                image_a_bytes=img_a,
                image_b_bytes=img_b,
                image_consent=body.image_consent,
                use_ai=body.use_ai,
            ):
                yield format_sse(event)
        return StreamingResponse(event_stream(), media_type="text/event-stream")

    @app.post("/explain")
    async def explain(body: ExplainRequest):
        comparison = lookup(body.comparison_id)
        if body.stream:
            return _stream_response(comparison, body)
        img_a, img_b = _consented_images(body)
        result = await run_in_threadpool(
            interpret,
            comparison,
            body.question,
            image_a_bytes=img_a,
            image_b_bytes=img_b,
            image_consent=body.image_consent,
            use_ai=body.use_ai,
        )
        return {
            "comparison_id": body.comparison_id,
            "summary": result["summary"],
            "intent": result["intent"],
            "mode": result["mode"],
            "verdict": result["verdict"],
            "top_regions": result["top_regions"],
            "citations": result["citations"],
        }

    @app.post("/chat")
    async def chat(body: ExplainRequest):
        comparison = lookup(body.comparison_id)
        if body.stream:
            return _stream_response(comparison, body)
        img_a, img_b = _consented_images(body)
        result = await run_in_threadpool(
            interpret,
            comparison,
            body.question,
            image_a_bytes=img_a,
            image_b_bytes=img_b,
            image_consent=body.image_consent,
            use_ai=body.use_ai,
        )
        return {
            "comparison_id": body.comparison_id,
            "answer": result["answer"],
            "intent": result["intent"],
            "mode": result["mode"],
            "verdict": result["verdict"],
            "top_regions": result["top_regions"],
            "citations": result["citations"],
        }

    @app.post("/explain/stream")
    async def explain_stream(body: ExplainRequest):
        comparison = lookup(body.comparison_id)
        return _stream_response(comparison, body)

    @app.post("/chat/stream")
    async def chat_stream(body: ExplainRequest):
        comparison = lookup(body.comparison_id)
        return _stream_response(comparison, body)

    return app

app = create_app()
