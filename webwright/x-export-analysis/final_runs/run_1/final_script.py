from __future__ import annotations

import subprocess
from pathlib import Path


RUN_DIR = Path(__file__).resolve().parent
ROOT_DIR = RUN_DIR.parents[3]


if __name__ == "__main__":
    raise SystemExit(
        subprocess.run(["node", str(RUN_DIR / "final_script.mjs")], cwd=ROOT_DIR).returncode
    )

