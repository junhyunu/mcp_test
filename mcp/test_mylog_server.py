"""mylog MCP 서버 테스트 (표준 unittest, 네트워크 없음).

실행: python -m unittest mcp/test_mylog_server.py -v
"""

import json
import os
import sys
import unittest
from pathlib import Path
from unittest import mock

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mylog_server  # noqa: E402

ENV = {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_ANON_KEY": "anon-test", "SPACELOG_KEY": "slk_test"}


class MylogServerTest(unittest.TestCase):
    def setUp(self):
        self.requests: list[httpx.Request] = []
        self.reply = httpx.Response(200, json={"ok": True})

        def handler(request: httpx.Request) -> httpx.Response:
            self.requests.append(request)
            return self.reply

        transport = httpx.MockTransport(handler)
        self.patches = [
            mock.patch.dict(os.environ, ENV, clear=False),
            mock.patch.object(mylog_server, "_client", lambda: httpx.Client(transport=transport, timeout=5)),
        ]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in reversed(self.patches):
            p.stop()

    def body(self) -> dict:
        return json.loads(self.requests[-1].content)

    def test_missing_key_message(self):
        with mock.patch.dict(os.environ, {"SPACELOG_KEY": ""}):
            with self.assertRaises(RuntimeError) as ctx:
                mylog_server.whoami()
        self.assertIn("Claude 연결 키가 없습니다", str(ctx.exception))
        self.assertIn("SPACELOG_KEY", str(ctx.exception))
        self.assertEqual(self.requests, [])

    def test_log_work_payload(self):
        mylog_server.log_work(3, 1.5, "메모")
        req = self.requests[-1]
        self.assertEqual(req.method, "POST")
        self.assertEqual(req.url.path, "/rest/v1/rpc/mylog_log_work")
        self.assertEqual(self.body(), {"p_key": "slk_test", "p_task_id": 3, "p_hours": 1.5, "p_note": "메모"})
        self.assertEqual(req.headers["apikey"], "anon-test")

    def test_update_task_blanks_become_null(self):
        mylog_server.update_task(5, status="완료")
        self.assertEqual(
            self.body(),
            {"p_key": "slk_test", "p_id": 5, "p_title": None, "p_due": None, "p_status": "완료"},
        )

    def test_bad_key_message(self):
        self.reply = httpx.Response(400, json={"code": "P0001", "message": "키가 올바르지 않습니다"})
        with self.assertRaises(RuntimeError) as ctx:
            mylog_server.my_tasks()
        self.assertEqual(str(ctx.exception), "키가 올바르지 않습니다")

    def test_key_never_in_error_text(self):
        self.reply = httpx.Response(500, text="boom")
        with self.assertRaises(RuntimeError) as ctx:
            mylog_server.whoami()
        self.assertNotIn("slk_test", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
