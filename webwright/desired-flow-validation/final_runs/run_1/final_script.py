import subprocess
from pathlib import Path

run_dir = Path(__file__).resolve().parent
raise SystemExit(subprocess.run(["node", str(run_dir / "final_script.mjs")], cwd=run_dir.parents[3]).returncode)
