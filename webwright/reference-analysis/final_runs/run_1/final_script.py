"""Run the public Kakushie Maker reference-UI observation.

The browser workflow lives beside this wrapper so that the Webwright artifact
remains runnable as ``python final_script.py`` from any working directory.
It only loads the public app and supplies an in-memory, self-authored test PNG;
it never clicks an external link or performs an external post.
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
