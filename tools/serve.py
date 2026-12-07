from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
import argparse
import os
from windows_keyboard_preview import WindowsKeyboardPreview

ROOT = Path(__file__).resolve().parents[1]
if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8793)
    parser.add_argument('--lint-pages', action='store_true',
                        help='Enable the Windows keyboard preview on arbitrary audited HTML paths')
    parser.add_argument('--experiment', choices=['foucault-pendulum', 'lunar-crater-height', 'meteor-impact', 'earth-circumference', 'light-pollution', 'solar-lunar-eclipses', 'newton-telescope', 'rocket-launch', 'components'], default='newton-telescope')
    args = parser.parse_args()
    route = 'previews/components' if args.experiment == 'components' else 'experiments/' + args.experiment
    handler = WindowsKeyboardPreview if os.name == 'nt' else SimpleHTTPRequestHandler
    server = ThreadingHTTPServer(('127.0.0.1', args.port), partial(handler, directory=str(ROOT)))
    server.lint_pages = args.lint_pages
    print(f'http://127.0.0.1:{server.server_port}/{route}/', flush=True)
    server.serve_forever()
