"""Adapter integration checks using the real notebook functions."""
import concurrent.futures
import json
from pathlib import Path
import sys
import unittest
from urllib.request import Request, urlopen
from urllib.error import HTTPError

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import Workspace, launch
from runtime import load_core


class WorkspaceTests(unittest.TestCase):
    def setUp(self):
        self.core = load_core(ROOT / 'Mishghal.ipynb')
        self.addCleanup(self.core['_workspace'].cleanup)
        self.workspace = Workspace(self.core, ROOT)
        self.sid = self.workspace.action({'action': 'start'})['session_id']

    def action(self, action, **extra):
        return self.workspace.action({'action': action, 'session_id': self.sid, **extra})

    def draft(self, **changes):
        fields = dict(learner_id='L001', resource_id='STUDIO', date='2027-03-10', start_time='10:00')
        return self.action('draft', fields=fields | changes)

    def test_confirmation_and_repeat(self):
        draft = self.draft()
        self.assertEqual(draft['new_requests'], 0)
        key = draft['draft']['request_key']
        first = self.action('confirm', request_key=key)
        repeat = self.action('confirm', request_key=key)
        self.assertEqual(first['response']['tool_calls'], ['check_availability', 'create_request'])
        self.assertEqual(first['response']['request_id'], repeat['response']['request_id'])
        self.assertEqual(repeat['new_requests'], 0)
        self.assertEqual(repeat['response']['tool_calls'], [])

    def test_stale_button_and_typed_confirmation(self):
        key = self.draft()['draft']['request_key']
        changed = self.draft(resource_id='PRINTER3D', date='2027-03-11', start_time='14:00')
        self.assertNotEqual(key, changed['draft']['request_key'])
        for action in ['confirm', 'message']:
            result = self.action(action, message='أؤكد', request_key=key)
            self.assertEqual(result['new_requests'], 0)
            self.assertEqual(result['response']['status'], 'needs_confirmation')

    def test_concurrent_confirmation_does_not_duplicate(self):
        key = self.draft()['draft']['request_key']
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: self.action('confirm', request_key=key), range(4)))
        self.assertEqual(sum(r['new_requests'] for r in results), 1)
        self.assertEqual(len({r['response']['request_id'] for r in results}), 1)

    def test_budget(self):
        key = self.draft()['draft']['request_key']
        limited = self.action('confirm', request_key=key, tool_limit=1)
        self.assertEqual(limited['new_requests'], 0)
        self.assertEqual(limited['response']['tool_calls'], ['check_availability'])
        self.assertEqual(self.action('confirm', request_key=key, tool_limit=2)['new_requests'], 1)

    def test_session_isolation(self):
        key = self.draft()['draft']['request_key']
        self.action('confirm', request_key=key)
        sid = self.workspace.action({'action': 'start'})['session_id']
        result = self.workspace.action({'action':'confirm', 'session_id':sid, 'request_key':key})
        self.assertEqual(result['records'], [])
        self.assertEqual(result['response']['status'], 'needs_details')
        self.assertEqual(len(self.action('confirm', request_key=key)['records']), 1)

    def test_safety_and_date_validation(self):
        safety = self.draft(learner_id='L002', resource_id='PRINTER3D')
        self.assertEqual(safety['response']['citations'], ['M02'])
        invalid = self.draft(date='2027-02-30')
        self.assertEqual(invalid['response']['status'], 'needs_details')
        for result in [safety, invalid]:
            self.assertEqual(result['new_requests'], 0)
            self.assertEqual(result['response']['tool_calls'], [])

    def test_source_and_abstention(self):
        self.assertEqual(self.action('message', message='هل الطابعة تحتاج تدريب؟')['response']['citations'], ['M02'])
        result = self.action('message', message='كم سعر الطباعة؟')
        self.assertEqual(result['response']['status'], 'abstained')
        self.assertEqual(result['records'], [])

    def test_http_routes(self):
        server = launch(self.core, ROOT, port=0)
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        origin = f'http://127.0.0.1:{server.server_port}'
        with urlopen(origin+'/api/meta', timeout=5) as response:
            self.assertEqual(len(json.load(response)['availability']), 6)
        request = Request(origin+'/api/action', b'{"action":"start"}', {'Content-Type':'application/json'})
        with urlopen(request, timeout=5) as response:
            self.assertTrue(json.load(response)['session_id'])
        with self.assertRaises(HTTPError) as context:
            urlopen(origin+'/Mishghal.ipynb', timeout=5)
        self.assertEqual(context.exception.code, 404)


if __name__ == '__main__':
    unittest.main()
