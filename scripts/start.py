"""Launcher for the extracted candidate. Only the read-only site is served."""
from argparse import ArgumentParser
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import webbrowser

root = Path(__file__).resolve().parent
parser = ArgumentParser()
parser.add_argument('--verify', action='store_true')
parser.add_argument('--quiet', action='store_true')
parser.add_argument('--pages', action='store_true')
parser.add_argument('--port', type=int, default=4175)
options = parser.parse_args()
catalog = json.loads((root / 'release.json').read_bytes())
site = root / 'site'
for name, digest in catalog['files'].items():
    file = site / name
    if not file.is_file() or sha256(file.read_bytes()).hexdigest() != digest:
        raise SystemExit('Restore original file before starting: ' + name)
if options.verify:
    print('OK', catalog['app'], len(catalog['files']), 'files')
    raise SystemExit(0)

prefix = '/eastern-front-sandbox/' if options.pages else '/'


class App(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript',
                      '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp',
                      '.woff2': 'font/woff2', '.wasm': 'application/wasm'}

    def send_head(self):
        if not self.path.startswith(prefix):
            return self.send_error(404)
        self.path = '/' + self.path[len(prefix):]
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)

    def log_message(self, *args):
        if not options.quiet:
            super().log_message(*args)


with ThreadingHTTPServer(('127.0.0.1', options.port), partial(App, directory=str(site))) as server:
    url = 'http://127.0.0.1:' + str(server.server_port) + prefix
    print(url, flush=True)
    if not options.quiet:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
