"""Starts the app: run  python3 serve.py  and open http://localhost:8000

Python's own "python3 -m http.server" keeps only 5 connections waiting. This app asks for about
40 small files at once, so that server sometimes refuses a few. This one has a longer queue."""
import functools
import http.server
import pathlib
import sys


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(pathlib.Path(__file__).parent))
    with Server(('127.0.0.1', port), handler) as server:
        print(f'Open http://localhost:{port}   (press Ctrl+C to stop)', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
