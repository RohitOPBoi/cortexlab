"""Serve the exported application and local API from one loopback port."""
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware

from .main import app as api
from .science import ROOT

PUBLIC = ROOT / "frontend" / "out"
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=3)
app.mount("/api/cortex", api)


@app.get("/studio")
def studio():
    return FileResponse(PUBLIC / "studio.html")


app.mount("/", StaticFiles(directory=PUBLIC, html=True))
