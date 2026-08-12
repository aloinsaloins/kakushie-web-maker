from pathlib import Path
import os
import socket
import subprocess
import time

run_dir = Path(__file__).resolve().parent
workspace = run_dir.parents[3]
log_path = run_dir / "final_script_log.txt"
log_path.write_text("", encoding="utf-8")

server = subprocess.Popen(
    ["npx.cmd", "vite", "--host", "127.0.0.1", "--port", "4193", "--strictPort"],
    cwd=workspace,
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)
try:
    for _ in range(120):
        try:
            with socket.create_connection(("127.0.0.1", 4193), timeout=0.2):
                break
        except OSError:
            time.sleep(0.25)
    else:
        raise RuntimeError("Vite server did not start")

    env = os.environ.copy()
    env["WEBWRIGHT_BASE_URL"] = "http://127.0.0.1:4193"
    subprocess.run(["node", str(run_dir / "final_script.mjs")], cwd=workspace, env=env, check=True)
finally:
    server.terminate()
    try:
        server.wait(timeout=5)
    except subprocess.TimeoutExpired:
        server.kill()
