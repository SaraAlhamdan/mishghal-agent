"""Local/Colab teaching UI. Standard library only; no real bookings."""
import argparse
from copy import deepcopy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from threading import RLock, Thread
from urllib.parse import urlsplit
from uuid import uuid4


class Workspace:
    def __init__(self, core, project_dir):
        self.core = core
        self.project_dir = Path(project_dir)
        self.lock = RLock()
        self.clients = {}

    def metadata(self):
        path = self.project_dir / 'runs.jsonl'
        runs = [json.loads(x) for x in path.read_text(encoding='utf-8').splitlines() if x.strip()] if path.exists() else []
        return {'resources': self.core['resources'], 'learners': self.core['learners'],
                'availability': self.core['availability'], 'evaluation': runs,
                'policies': dict(re.findall(r'## (M\d+)\s*\n(.*?)(?=\n## |\Z)', self.core['policies_text'], re.S)),
                'timezone': 'Asia/Riyadh'}

    def action(self, payload):
        with self.lock:
            action = payload.get('action')
            if action == 'start':
                sid = uuid4().hex
                self.clients[sid] = set()
                self.core['sessions'][sid] = {'draft': None}
                return {'session_id': sid, 'draft': None, 'records': []}
            sid = payload.get('session_id')
            if not isinstance(sid, str) or sid not in self.clients:
                raise ValueError('الجلسة غير متاحة. ابدئي جلسة جديدة.')
            limit = payload.get('tool_limit', 2)
            if type(limit) is not int or limit not in (1, 2):
                raise ValueError('اختاري حد أدوات 1 أو 2.')
            core = self.core
            before = len(core['request_log'])
            if action == 'draft':
                fields = payload.get('fields')
                if not isinstance(fields, dict) or set(fields) != {'learner_id', 'resource_id', 'date', 'start_time'}:
                    raise ValueError('بيانات المسودة غير مكتملة.')
                if any(not isinstance(v, str) or len(v) > 80 for v in fields.values()):
                    raise ValueError('بيانات المسودة غير صالحة.')
                core['sessions'][sid].pop('pending_fields', None)
                core['sessions'][sid].pop('pending_intent', None)
                result = core['prepare_draft'](sid, **fields)
            elif action == 'confirm':
                result = core['confirm_draft'](sid, 'أؤكد', payload.get('request_key'), limit)
            elif action == 'message':
                message = payload.get('message')
                if not isinstance(message, str) or not message.strip() or len(message) > 2000:
                    raise ValueError('اكتبي رسالة بين حرف واحد و2000 حرف.')
                current = core['sessions'][sid].get('draft')
                if (core['classify_intent'](message) == 'confirmation' and current
                        and payload.get('request_key') != current['request_key']):
                    result = core['confirm_draft'](sid, 'أؤكد', payload.get('request_key'), limit)
                else:
                    result = core['mishghal'](message, sid, limit)
            else:
                raise ValueError('الإجراء غير معروف.')
            draft = core['sessions'].get(sid, {}).get('draft')
            if draft:
                self.clients[sid].add(draft['request_key'])
            records = [r for r in core['request_log'] if r['request_key'] in self.clients[sid]]
            return deepcopy({'session_id': sid, 'response': result, 'draft': draft,
                             'records': records, 'new_requests': len(core['request_log']) - before})


def make_server(core=None, project_dir=None, port=8765):
    root = Path(project_dir or Path(__file__).parent)
    if core is None:
        from runtime import load_core
        core = load_core(root / 'Mishghal.ipynb')
    workspace = Workspace(core, root)
    assets = {'/': ('ui/index.html', 'text/html'), '/styles.css': ('ui/styles.css', 'text/css'),
              '/app.js': ('ui/app.js', 'text/javascript')}

    class Handler(BaseHTTPRequestHandler):
        def send_body(self, body, status=200, mime='application/json'):
            if not isinstance(body, bytes):
                body = json.dumps(body, ensure_ascii=False).encode('utf-8')
            self.send_response(status)
            self.send_header('Content-Type', mime + '; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            path = urlsplit(self.path).path
            if path == '/api/meta':
                with workspace.lock:
                    self.send_body(workspace.metadata())
            elif path in assets:
                filename, mime = assets[path]
                self.send_body((root / filename).read_bytes(), mime=mime)
            else:
                self.send_body({'error': 'Not found'}, 404)

        def do_POST(self):
            if urlsplit(self.path).path != '/api/action':
                self.send_body({'error': 'Not found'}, 404)
                return
            if self.headers.get_content_type() != 'application/json':
                self.send_body({'error': 'JSON required'}, 415)
                return
            try:
                length = int(self.headers.get('Content-Length', '0'))
                if not 0 < length <= 16384:
                    raise ValueError('الرسالة أكبر من الحجم المسموح.')
                payload = json.loads(self.rfile.read(length))
                if not isinstance(payload, dict):
                    raise ValueError('طلب غير صالح.')
                self.send_body(workspace.action(payload))
            except (ValueError, TypeError) as error:
                self.send_body({'error': str(error)}, 400)

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    server.workspace = workspace
    return server


def launch(core=None, project_dir=None, port=8765):
    server = make_server(core, project_dir, port)
    Thread(target=server.serve_forever, daemon=True).start()
    return server


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Run the Mishghal teaching demo.')
    parser.add_argument('--port', type=int, default=8765)
    server = make_server(port=parser.parse_args().port)
    print(f'Mishghal: http://127.0.0.1:{server.server_port}', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
