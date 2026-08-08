from __future__ import annotations

import subprocess
import sys
import time
import urllib.request
from pathlib import Path


RUN_DIR = Path(__file__).resolve().parent
ROOT_DIR = RUN_DIR.parents[3]
URL = "http://127.0.0.1:4182"


def wait_for_server(timeout: float = 20.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(URL, timeout=1):
                return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"Server did not start: {URL}")


def main() -> int:
    npm = "npm.cmd" if sys.platform == "win32" else "npm"
    server = subprocess.Popen(
        [npm, "run", "dev", "--", "--host=127.0.0.1", "--port=4182"],
        cwd=ROOT_DIR,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.STDOUT,
    )
    try:
        wait_for_server()
        return subprocess.run(["node", str(RUN_DIR / "final_script.mjs")], cwd=ROOT_DIR).returncode
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    raise SystemExit(main())

