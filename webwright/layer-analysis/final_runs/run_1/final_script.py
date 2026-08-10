"""Reproduce the public Kakushie layer/preview behavior inspection.

This one-shot Webwright artifact loads only a self-authored in-memory PNG.
It does not download output, open external links, or submit any post.
"""

from pathlib import Path
import subprocess


def main() -> None:
    run_dir = Path(__file__).resolve().parent
    subprocess.run(
        ["node", str(run_dir / "final_script.mjs")],
        cwd=run_dir,
        check=True,
    )


if __name__ == "__main__":
    main()
