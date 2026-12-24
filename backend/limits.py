"""Process-local limits for the single-user, loopback API."""
import asyncio
from collections import deque
from time import monotonic

from starlette.responses import JSONResponse
from .images import MAX_BYTES


class RequestLimits:
    def __init__(self, app, per_minute=60, parallel=4):
        self.app = app
        self.recent = deque(maxlen=per_minute)
        self.parallel = asyncio.Semaphore(parallel)

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)

        now = monotonic()
        if self.parallel.locked() or (len(self.recent) == self.recent.maxlen and now - self.recent[0] < 60):
            return await JSONResponse({"detail": "Request limit reached"}, status_code=429)(scope, receive, send)
        self.recent.append(now)
        cap = 2 * MAX_BYTES + 65536 if scope["path"] == scope.get("root_path", "") + "/compare" else 65536
        async with self.parallel:
            # Apply the cap before multipart parsing, including chunked requests.
            body = bytearray()
            while True:
                message = await receive()
                if message["type"] == "http.disconnect":
                    return
                chunk = message.get("body", b"")
                if len(body) + len(chunk) > cap:
                    return await JSONResponse({"detail": "Request body too large"}, status_code=413)(scope, receive, send)
                body.extend(chunk)
                if not message.get("more_body"):
                    break

            pending = True
            async def replay():
                nonlocal pending
                if pending:
                    pending = False
                    return {"type": "http.request", "body": bytes(body), "more_body": False}
                return await receive()

            await self.app(scope, replay, send)
