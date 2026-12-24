"""Start the local studio and open its isolated browser once the server is ready."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import threading
from urllib.request import urlopen

import uvicorn

from .science import ROOT

PORT = 3000
URL = f"http://127.0.0.1:{PORT}"


def ready():
    try:
        with urlopen(URL + "/api/cortex/health", timeout=1) as response:
            return json.load(response).get("application") == "CortexLab"
    except (OSError, ValueError, AttributeError):
        return False


def open_studio():
    browser = Path(os.environ["PLAYWRIGHT_BROWSERS_PATH"]) / "chromium-1248/chrome-win64/chrome.exe"
    profile = ROOT / ".cache" / "studio-profile"
    preferences = profile / "Default/Preferences"
    if not preferences.exists():
        preferences.parent.mkdir(parents=True, exist_ok=True)
        exports = ROOT / "exports"
        exports.mkdir(exist_ok=True)
        preferences.write_text(json.dumps({"download": {"default_directory": str(exports)}}))
    subprocess.Popen([str(browser), f"--user-data-dir={profile}", "--no-first-run",
                      "--no-default-browser-check", "--disable-background-networking",
                      "--enable-gpu", "--use-angle=d3d11", f"--app={URL}"],
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    if ready():
        print(f"CortexLab is already running at {URL}")
        if not args.no_browser:
            open_studio()
        return

    server = uvicorn.Server(uvicorn.Config("backend.server:app", host="127.0.0.1", port=PORT,
                                            access_log=False))
    stop = threading.Event()

    def on_ready():
        while not stop.wait(0.2):
            if server.started and ready():
                print(f"Open {URL}  |  Press Ctrl+C here to stop CortexLab.", flush=True)
                if not args.no_browser:
                    open_studio()
                return

    threading.Thread(target=on_ready, daemon=True).start()
    try:
        server.run()
    finally:
        stop.set()


if __name__ == "__main__":
    main()
