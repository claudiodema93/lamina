"""Freeze desktop/engine.py with PyInstaller into src-tauri/engine/, the folder tauri.conf.json bundles as a resource.
A folder, not one file: a one-file build unpacks itself to a temp folder on every start (~2.5 s) and runs Python as a
second process. Run from desktop/:   uv run --with pyinstaller python build_engine.py"""
import pathlib
import shutil
import sys
import time

import PyInstaller.__main__

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
SEP = ";" if sys.platform == "win32" else ":"

build = HERE / "build"
t = time.time()
PyInstaller.__main__.run([
    str(HERE / "engine.py"), "--name", "lamina-engine", "--onedir", "--noconfirm",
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
out = HERE / "src-tauri" / "engine"
shutil.rmtree(out, ignore_errors=True)
shutil.copytree(build / "dist" / "lamina-engine", out)
size = sum(f.stat().st_size for f in out.rglob("*") if f.is_file())
print(f"{out}  {size / 1e6:.0f} MB  built in {time.time() - t:.0f} s")
