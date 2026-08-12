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
    ["npx.cmd", "vite", "--host", "127.0.0.1", "--port", "4190", "--strictPort"],
    cwd=workspace,
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)
try:
    for _ in range(120):
        try:
            with socket.create_connection(("127.0.0.1", 4190), timeout=0.2):
                break
        except OSError:
            time.sleep(0.25)
    else:
        raise RuntimeError("Vite server did not start")

    env = os.environ.copy()
    env["WEBWRIGHT_BASE_URL"] = "http://127.0.0.1:4190"
    subprocess.run(["node", str(run_dir / "final_script.mjs")], cwd=workspace, env=env, check=True)
    subprocess.run(["npm.cmd", "test", "--", "--run"], cwd=workspace, check=True)
    subprocess.run(["npm.cmd", "run", "build"], cwd=workspace, check=True)
    with log_path.open("a", encoding="utf-8") as log:
        log.write("step 4 action: unit tests 18件成功、TypeScript/Vite build成功\n")
finally:
    server.terminate()
    try:
        server.wait(timeout=5)
    except subprocess.TimeoutExpired:
        server.kill()
