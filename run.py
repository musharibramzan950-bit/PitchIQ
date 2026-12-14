"""Run the prebuilt application using only the Python standard library."""

import argparse
import sys
import webbrowser
from pathlib import Path

from backend.server import ROOT, AppServer


def main():
    parser = argparse.ArgumentParser(description="PitchIQ • local football analytics")
    parser.add_argument("--port", type=int, default=None)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument(
        "--database", type=Path, default=Path.home() / ".pitchiq" / "saved.sqlite3"
    )
    options = parser.parse_args()
    if not (ROOT / "frontend/dist/index.html").exists():
        sys.exit(
            "Frontend missing. Run npm ci and npm run build in the frontend folder."
        )
    print("Loading PitchIQ ...", flush=True)
    try:
        httpd = AppServer(
            8765 if options.port is None else options.port, options.database
        )
    except OSError as exc:
        if options.port is not None or exc.errno not in (48, 98, 10048):
            raise
        httpd = AppServer(0, options.database)
    with httpd:
        url = f"http://127.0.0.1:{httpd.server_port}"
        print(
            f"PitchIQ is ready at {url}\nKeep this window open. Press Ctrl+C to stop.",
            flush=True,
        )
        if not options.no_browser:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
