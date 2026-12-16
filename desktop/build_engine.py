"""Freeze desktop/engine.py with PyInstaller into src-tauri/binaries/lamina-engine-<target triple>, the name Tauri's
externalBin looks for. Run from desktop/:   uv run --with pyinstaller python build_engine.py"""
import os
import pathlib
import shutil
import subprocess
import sys
import time

import PyInstaller.__main__

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
SEP = ";" if sys.platform == "win32" else ":"
try:  # TARGET_TRIPLE names it for another platform (CI) or without Rust installed
    triple = os.environ.get("TARGET_TRIPLE") or subprocess.run(["rustc", "--print", "host-tuple"], capture_output=True, text=True).stdout.strip()
except FileNotFoundError:
    sys.exit("rustc not found: install Rust (https://rustup.rs) or set TARGET_TRIPLE")

build = HERE / "build"
t = time.time()
PyInstaller.__main__.run([
    str(HERE / "engine.py"), "--name", "lamina-engine", "--onefile", "--noconfirm",
    "--distpath", str(build / "dist"), "--workpath", str(build / "work"), "--specpath", str(build),
    "--paths", str(ROOT),
    # web/app.py finds these beside itself (static) and beside web/ (examples, changelog): bundled()
    "--add-data", f"{ROOT / 'web' / 'static'}{SEP}web/static",
    "--add-data", f"{ROOT / 'examples'}{SEP}examples",
    "--add-data", f"{ROOT / 'CHANGELOG.md'}{SEP}.",
    "--collect-submodules", "uvicorn",          # picks its loop and protocol modules by name at run time
    "--collect-submodules", "core",             # modes are looked up by name (core.plan MODES)
    "--collect-data", "trimesh",
])
ext = ".exe" if sys.platform == "win32" else ""
out = HERE / "src-tauri" / "binaries" / f"lamina-engine-{triple}{ext}"
out.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(build / "dist" / f"lamina-engine{ext}", out)
print(f"{out}  {out.stat().st_size / 1e6:.0f} MB  built in {time.time() - t:.0f} s")
