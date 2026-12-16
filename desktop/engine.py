"""Lamina's engine for the desktop app: the same web app, served on 127.0.0.1 at a free port that it prints first
(`LAMINA_PORT=<n>`) so the Tauri shell knows where to point its window. Argument: the folder to keep jobs in."""
import os
import socket
import sys
import threading


def main():
    watch = "--exit-with-stdin" in sys.argv
    if watch:
        sys.argv.remove("--exit-with-stdin")
    # web/app.py keeps jobs under the folder it starts in, and an installed app's own folder is not writable
    data = sys.argv[1] if len(sys.argv) > 1 else "."
    os.makedirs(data, exist_ok=True)
    os.chdir(data)
    import uvicorn
    from web.app import app

    # bound here and handed to uvicorn, so the port printed is the one served: no window for another process to take it
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    print(f"LAMINA_PORT={sock.getsockname()[1]}", flush=True)
    if watch:
        # The app holds our stdin open: when it quits or crashes the pipe closes and this process goes with it. Killing
        # the frozen binary is not enough, since PyInstaller's launcher runs Python as a child that outlives it.
        # Started only now: on Windows a read blocked on the pipe stalls anything else that touches stdin (imports do)
        threading.Thread(target=lambda: (sys.stdin.read(), os._exit(0)), daemon=True).start()
    # shortcut: no token on the API yet, same as `uvx lamina3d` on localhost; add one when the React client lands
    uvicorn.Server(uvicorn.Config(app, log_level="warning")).run(sockets=[sock])


if __name__ == "__main__":
    main()
