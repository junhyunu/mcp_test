"""mylog MCP 서버 테스트 (표준 unittest, 네트워크 없음).

실행 (레포 루트에서): python -W error -m unittest discover -s mcp -p "test_*.py" -v
"""

import json
import logging
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import mylog_server  # noqa: E402
import project  # noqa: E402
import session  # noqa: E402

logging.getLogger("httpx").setLevel(logging.WARNING)  # 요청마다 찍히는 INFO 로그를 끈다

ENV = {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_ANON_KEY": "anon-test", "DAYLINE_KEY": "dlk_test"}
PROJECTS = [
    {"slug": "dayline", "name": "데이라인", "role": "개발", "is_admin": True},
    {"slug": "capstone", "name": "졸업작품", "role": "기획", "is_admin": False},
]


class MylogServerTest(unittest.TestCase):
    def setUp(self):
        self.requests: list[httpx.Request] = []
        self.reply = httpx.Response(200, json={"ok": True})
        self.projects = list(PROJECTS)
        self.projects_down = False
        self._tmp = tempfile.TemporaryDirectory()
        self.cwd = Path(self._tmp.name)

        def handler(request: httpx.Request) -> httpx.Response:
            self.requests.append(request)
            if request.url.path.endswith("/mylog_projects"):
                if self.projects_down:
                    return httpx.Response(503, text="down")
                return httpx.Response(200, json=self.projects)
            return self.reply

        transport = httpx.MockTransport(handler)
        self.patches = [
            mock.patch.dict(os.environ, ENV, clear=False),
            mock.patch.object(common, "client", lambda: httpx.Client(transport=transport, timeout=5)),
            mock.patch.object(mylog_server, "_cwd", lambda: self.cwd),
        ]
        for p in self.patches:
            p.start()
        os.environ.pop("DAYLINE_PROJECT", None)  # patch.dict 가 끝나면 되돌린다
        session._projects_cache.clear()

    def tearDown(self):
        for p in reversed(self.patches):
            p.stop()
        self._tmp.cleanup()
        session._projects_cache.clear()

    def rpc_names(self) -> list[str]:
        return [r.url.path.rsplit("/", 1)[-1] for r in self.requests]

    def body_of(self, name: str) -> dict:
        for r in reversed(self.requests):
            if r.url.path.endswith(f"/{name}"):
                return json.loads(r.content)
        self.fail(f"{name} 요청이 없습니다: {self.rpc_names()}")

    def test_missing_key_message(self):
        with mock.patch.dict(os.environ, {"DAYLINE_KEY": ""}):
            with self.assertRaises(RuntimeError) as ctx:
                mylog_server.whoami()
        self.assertIn("Claude 연결 키가 없습니다", str(ctx.exception))
        self.assertIn("DAYLINE_KEY", str(ctx.exception))
        self.assertEqual(self.requests, [])

    def test_sends_project_slug(self):
        mylog_server.log_work(task_no=3, note="x", project="dayline")
        req = next(r for r in self.requests if r.url.path.endswith("/mylog_log_work"))
        self.assertEqual(req.method, "POST")
        self.assertEqual(req.url.path, "/rest/v1/rpc/mylog_log_work")
        self.assertEqual(req.headers["apikey"], "anon-test")
        self.assertEqual(json.loads(req.content), {"p_key": "dlk_test", "p_project": "dayline", "p_no": 3, "p_note": "x"})

    def test_result_carries_project(self):
        self.reply = httpx.Response(200, json={"id": 9, "task_no": 3, "note": "x", "logged_at": "2026-12-02"})
        out = mylog_server.log_work(task_no=3, note="x", project="dayline")
        self.assertEqual(out["project"], {"slug": "dayline", "name": "데이라인"})
        self.assertEqual(out["result"]["id"], 9)

    def test_update_task_blanks_become_null(self):
        mylog_server.update_task(5, status="완료", project="dayline")
        self.assertEqual(
            self.body_of("mylog_update_task"),
            {"p_key": "dlk_test", "p_project": "dayline", "p_no": 5, "p_title": None, "p_due": None, "p_status": "완료"},
        )

    def test_update_log_uses_task_no(self):
        mylog_server.update_log(7, task_no=2, project="dayline")
        self.assertEqual(
            self.body_of("mylog_update_log"),
            {"p_key": "dlk_test", "p_project": "dayline", "p_id": 7, "p_note": None, "p_no": 2},
        )

    def test_unknown_project_makes_no_write_call(self):
        with self.assertRaises(project.ProjectUnknown) as ctx:
            mylog_server.add_task("새 일")
        self.assertEqual(self.rpc_names(), ["mylog_projects"])
        self.assertIn("capstone (졸업작품)", str(ctx.exception))

    def test_bad_config_makes_no_call(self):
        (self.cwd / project.CONFIG_NAME).write_text("{oops", encoding="utf-8")
        with self.assertRaises(project.ConfigError):
            mylog_server.log_work(task_no=1, note="x")
        self.assertEqual(self.requests, [])

    def test_only_project_is_used(self):
        self.projects = PROJECTS[:1]
        out = mylog_server.my_tasks()
        self.assertEqual(self.body_of("mylog_tasks")["p_project"], "dayline")
        self.assertEqual(out["project"]["name"], "데이라인")

    def test_config_not_mine_is_sent_as_is(self):
        (self.cwd / project.CONFIG_NAME).write_text('{ "project": "other" }', encoding="utf-8")
        self.reply = httpx.Response(400, json={"message": "없거나 내 프로젝트가 아닙니다"})
        with self.assertRaises(RuntimeError) as ctx:
            mylog_server.add_task("새 일")
        self.assertEqual(str(ctx.exception), "없거나 내 프로젝트가 아닙니다")
        self.assertEqual(self.body_of("mylog_add_task")["p_project"], "other")

    def test_write_succeeds_even_if_name_lookup_fails(self):
        self.projects_down = True
        self.reply = httpx.Response(200, json={"id": 9, "task_no": 3, "note": "x", "logged_at": "2026-12-02"})
        out = mylog_server.log_work(task_no=3, note="x", project="dayline")
        self.assertEqual(self.rpc_names().count("mylog_log_work"), 1)
        self.assertEqual(out["project"], {"slug": "dayline", "name": "dayline"})
        self.assertEqual(out["result"]["id"], 9)

    def test_only_project_decision_ignores_stale_cache(self):
        self.projects = PROJECTS[:1]
        mylog_server.my_tasks()  # 캐시에 프로젝트 1개
        self.projects = list(PROJECTS)  # 그 사이 두 번째 프로젝트에 참여
        before = len(self.requests)
        with self.assertRaises(project.ProjectUnknown):
            mylog_server.add_task("새 일")
        self.assertEqual(self.rpc_names()[before:], ["mylog_projects"])

    def test_projects_list_is_cached(self):
        mylog_server.my_tasks(project="dayline")
        mylog_server.my_logs(project="dayline")
        self.assertEqual(self.rpc_names().count("mylog_projects"), 1)

    def test_my_projects_reports_source(self):
        (self.cwd / project.CONFIG_NAME).write_text('{ "project": "capstone" }', encoding="utf-8")
        out = mylog_server.my_projects()
        self.assertEqual(out, {"projects": PROJECTS, "current": "capstone", "source": "file"})

    def test_my_projects_none(self):
        out = mylog_server.my_projects()
        self.assertEqual((out["current"], out["source"]), ("", "none"))

    def test_whoami_shape(self):
        self.reply = httpx.Response(200, json={"github_id": "me", "name": "나"})
        out = mylog_server.whoami()
        self.assertEqual(out, {"account": {"github_id": "me", "name": "나"}, "project": None})
        out = mylog_server.whoami(project="capstone")
        self.assertEqual(out["project"], {"slug": "capstone", "name": "졸업작품"})

    def test_delete_log_wrapped(self):
        self.reply = httpx.Response(204)
        out = mylog_server.delete_log(4, project="dayline")
        self.assertEqual(self.body_of("mylog_delete_log"), {"p_key": "dlk_test", "p_project": "dayline", "p_id": 4})
        self.assertEqual(out["project"]["slug"], "dayline")
        self.assertIsInstance(out["result"], str)

    def test_bad_key_message(self):
        self.reply = httpx.Response(400, json={"code": "P0001", "message": "키가 올바르지 않습니다"})
        with self.assertRaises(RuntimeError) as ctx:
            mylog_server.my_tasks(project="dayline")
        self.assertEqual(str(ctx.exception), "키가 올바르지 않습니다")

    def test_key_never_in_error(self):
        self.reply = httpx.Response(400, json={"message": "잘못된 키 dlk_test"})
        with self.assertRaises(RuntimeError) as ctx:
            mylog_server.my_tasks(project="dayline")
        self.assertNotIn("dlk_test", str(ctx.exception))

    def test_key_never_in_error_text(self):
        self.reply = httpx.Response(500, text="boom dlk_test")
        with self.assertRaises(RuntimeError) as ctx:
            mylog_server.whoami()
        self.assertNotIn("dlk_test", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
