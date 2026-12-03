"""team MCP 서버 테스트 (표준 unittest, 네트워크 없음).

실행 (레포 루트에서): python -W error -m unittest discover -s mcp -p "test_*.py" -v
"""

import json
import logging
import os
import sys
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from unittest import mock

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import project  # noqa: E402
import session  # noqa: E402
import team_server  # noqa: E402

logging.getLogger("httpx").setLevel(logging.WARNING)  # 요청마다 찍히는 INFO 로그를 끈다

ENV = {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_ANON_KEY": "anon-test", "DAYLINE_KEY": "dlk_test"}
PROJECTS = [
    {"slug": "dayline", "name": "데이라인", "role": "개발", "is_admin": True},
    {"slug": "capstone", "name": "졸업작품", "role": "기획", "is_admin": False},
]


def task(no, role, status, assignee="dev-a", due=None, title=None):
    return {"no": no, "title": title or f"일 {no}", "role": role, "assignee": assignee,
            "assignee_name": assignee, "status": status, "due_date": due}


TASKS = [
    task(1, "개발", "완료", "dev-a"),
    task(2, "개발", "진행 중", "dev-a"),
    task(3, "디자인", "할 일", "des-b"),
    task(4, "PO", "할 일", None),
]


class TeamServerTest(unittest.TestCase):
    def setUp(self):
        self.requests: list[httpx.Request] = []
        self.data = {
            "mylog_projects": list(PROJECTS),
            "team_tasks": list(TASKS),
            "team_members": [],
            "team_logs": [],
        }
        self.reply: httpx.Response | None = None  # 있으면 team_* 요청에 이것을 돌려준다
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)  # setUp 이 중간에 실패해도 지운다
        self.cwd = Path(self._tmp.name)

        def handler(request: httpx.Request) -> httpx.Response:
            self.requests.append(request)
            name = request.url.path.rsplit("/", 1)[-1]
            if self.reply is not None and name != "mylog_projects":
                return self.reply
            if name not in self.data:
                return httpx.Response(404, json={"message": f"없는 함수 {name}"})
            return httpx.Response(200, json=self.data[name])

        transport = httpx.MockTransport(handler)
        self.patches = [
            mock.patch.dict(os.environ, ENV, clear=False),
            mock.patch.object(common, "client", lambda: httpx.Client(transport=transport, timeout=5)),
            mock.patch.object(team_server, "_cwd", lambda: self.cwd),
        ]
        for p in self.patches:
            p.start()
        os.environ.pop("DAYLINE_PROJECT", None)  # patch.dict 가 끝나면 되돌린다
        session._projects_cache.clear()

    def tearDown(self):
        for p in reversed(self.patches):
            p.stop()
        session._projects_cache.clear()

    def rpc_names(self) -> list[str]:
        return [r.url.path.rsplit("/", 1)[-1] for r in self.requests]

    def body_of(self, name: str) -> dict:
        for r in reversed(self.requests):
            if r.url.path.endswith(f"/{name}"):
                return json.loads(r.content)
        self.fail(f"{name} 요청이 없습니다: {self.rpc_names()}")

    # ---------- 브리프 표 ----------

    def test_uses_key_and_post_rpc(self):
        team_server.progress(project="dayline")
        req = next(r for r in self.requests if r.url.path.endswith("/team_tasks"))
        self.assertEqual(req.method, "POST")
        self.assertEqual(req.url.path, "/rest/v1/rpc/team_tasks")
        self.assertEqual(json.loads(req.content), {"p_key": "dlk_test", "p_project": "dayline"})
        for r in self.requests:
            self.assertEqual(r.method, "POST")
            self.assertNotIn("dlk_test", str(r.url))

    def test_progress_math_unchanged(self):
        out = team_server.progress(project="dayline")
        self.assertEqual(out["project"], {"slug": "dayline", "name": "데이라인"})
        # 옛 구현(테이블 직접 읽기)에 같은 4개를 넣어 얻은 값
        self.assertEqual(out["result"], {
            "직군별": [
                {"직군": "PO", "완료": 0, "전체": 1, "진행률(%)": 0.0},
                {"직군": "개발", "완료": 1, "전체": 2, "진행률(%)": 50.0},
                {"직군": "디자인", "완료": 0, "전체": 1, "진행률(%)": 0.0},
            ],
            "전체": {"완료": 1, "전체": 4, "진행률(%)": 25.0},
        })

    def test_no_key_message(self):
        with mock.patch.dict(os.environ, {"DAYLINE_KEY": ""}):
            with self.assertRaises(RuntimeError) as ctx:
                team_server.progress(project="dayline")
        self.assertEqual(str(ctx.exception), common.NO_KEY)
        self.assertEqual(self.requests, [])

    def test_search_docs_uses_config_folder(self):
        (self.cwd / project.CONFIG_NAME).write_text("{ broken", encoding="utf-8")  # 위치만 쓴다
        (self.cwd / "docs").mkdir()
        (self.cwd / "docs" / "a.md").write_text("# 제목\n바나나 회의\n", encoding="utf-8")
        sub = self.cwd / "src"
        sub.mkdir()
        with mock.patch.object(team_server, "_cwd", lambda: sub):  # 아래 폴더에서도 위로 찾는다
            hits = team_server.search_docs("바나나")
        self.assertEqual(hits, [{"파일": "a.md", "줄": 2, "내용": "바나나 회의"}])
        self.assertEqual(self.requests, [])

    def test_search_docs_survives_non_utf8_and_caps_line(self):
        (self.cwd / project.CONFIG_NAME).write_text('{ "project": "dayline" }', encoding="utf-8")
        docs = self.cwd / "docs"
        docs.mkdir()
        (docs / "a_cp949.md").write_bytes("바나나 회의록\n".encode("cp949"))  # UTF-8 이 아님
        (docs / "b.md").write_text("바나나 " + "가" * 500 + "\n", encoding="utf-8")
        hits = team_server.search_docs("바나나")
        self.assertEqual([h["파일"] for h in hits], ["b.md"])  # 깨진 파일 때문에 멈추지 않는다
        self.assertEqual(len(hits[0]["내용"]), team_server.LINE_MAX + 1)
        self.assertTrue(hits[0]["내용"].endswith("…"))

    def test_search_docs_window_around_late_match(self):
        (self.cwd / project.CONFIG_NAME).write_text('{ "project": "dayline" }', encoding="utf-8")
        docs = self.cwd / "docs"
        docs.mkdir()
        (docs / "a.md").write_text("가" * 500 + "바나나" + "나" * 500 + "\n", encoding="utf-8")
        (docs / "b.md").write_text("가" * 500 + "바나나\n", encoding="utf-8")
        mid, end = team_server.search_docs("바나나")
        # 가운데: 양쪽이 잘리고, 키워드가 보인다
        self.assertIn("바나나", mid["내용"])
        self.assertTrue(mid["내용"].startswith("…") and mid["내용"].endswith("…"))
        self.assertEqual(len(mid["내용"]), team_server.LINE_MAX + 2)
        # 줄 끝: 앞만 잘린다
        self.assertTrue(end["내용"].startswith("…") and end["내용"].endswith("바나나"))
        self.assertEqual(len(end["내용"]), team_server.LINE_MAX + 1)

    def test_search_docs_falls_back_to_repo(self):
        self.assertIsNone(project.find_config(self.cwd))  # 임시 폴더 위에 설정 파일이 없어야 의미가 있다
        # 레포의 실제 docs 대신 임시 폴더를 기본 docs 로 (레포 문서가 바뀌어도 결과가 같게)
        fallback = Path(self._tmp.name) / "repo_docs"
        fallback.mkdir()
        (fallback / "plan.md").write_text("# dayLine 기획\n다른 줄\n", encoding="utf-8")
        with mock.patch.object(team_server, "DOCS_DIR", fallback):
            hits = team_server.search_docs("dayLine")
        self.assertEqual(hits, [{"파일": "plan.md", "줄": 1, "내용": "# dayLine 기획"}])

    # ---------- 그 밖 ----------

    def test_list_tasks_uses_no_and_filters(self):
        out = team_server.list_tasks(assignee="dev-a", project="dayline")
        self.assertEqual([t["no"] for t in out["result"]], [1, 2])
        self.assertNotIn("id", out["result"][0])
        out = team_server.list_tasks(status="할 일", project="dayline")
        self.assertEqual([t["no"] for t in out["result"]], [3, 4])
        self.assertEqual(out["result"][1]["담당자"], "(미배정)")

    def test_list_tasks_bad_status_is_error(self):
        with self.assertRaises(ValueError) as ctx:
            team_server.list_tasks(status="끝남", project="dayline")
        for valid in team_server.STATUSES:
            self.assertIn(valid, str(ctx.exception))
        self.assertEqual(self.requests, [])  # 프로젝트 정하기 · DB 호출 전에 멈춘다

    def test_member_status_counts_and_left_flag(self):
        self.data["team_members"] = [
            {"github_id": "dev-a", "name": "가", "role": "개발", "is_admin": True, "left": False},
            {"github_id": "des-b", "name": "나", "role": "디자인", "is_admin": False, "left": True},
        ]
        self.data["team_logs"] = [
            {"id": 1, "task_no": 1, "member": "des-b", "note": "x", "logged_at": "2026-12-01T10:00:00+09:00"},
            {"id": 2, "task_no": 3, "member": "des-b", "note": "y", "logged_at": "2026-11-30T10:00:00+09:00"},
            {"id": 3, "task_no": 1, "member": "dev-a", "note": "z", "logged_at": "2026-11-29T10:00:00+09:00"},
        ]
        out = team_server.member_status(days=7, project="dayline")
        self.assertEqual(self.body_of("team_logs"), {"p_key": "dlk_test", "p_project": "dayline", "p_days": 7})
        self.assertEqual(out["result"], [
            {"담당자": "des-b", "이름": "나", "직군": "디자인", "맡은 일": 1, "완료": 0, "진행 중": 0,
             "작업 기록 수": 2, "마지막 활동": "2026-12-01", "left": True},
            {"담당자": "dev-a", "이름": "가", "직군": "개발", "맡은 일": 2, "완료": 1, "진행 중": 1,
             "작업 기록 수": 1, "마지막 활동": "2026-11-29", "left": False},
        ])

    def test_member_status_all_days(self):
        team_server.member_status(project="dayline")
        self.assertEqual(self.body_of("team_logs")["p_days"], 0)

    def test_due_soon(self):
        today = team_server._today()
        d = lambda n: (today + timedelta(days=n)).isoformat()  # noqa: E731
        self.data["team_tasks"] = [
            task(1, "개발", "할 일", due=d(3)),
            task(2, "개발", "완료", due=d(1)),  # 완료는 빼고
            task(3, "개발", "진행 중", due=d(-2)),  # 지난 것은 포함
            task(4, "개발", "할 일", due=d(10)),  # 범위 밖
            task(5, "개발", "할 일", due=None),  # 마감 없음
        ]
        out = team_server.due_soon(days=7, project="dayline")
        self.assertEqual([(t["no"], t["남은 날"]) for t in out["result"]], [(3, "지남"), (1, "D-3")])

    def test_unknown_project_lists_mine(self):
        with self.assertRaises(project.ProjectUnknown) as ctx:
            team_server.progress()
        self.assertIn("capstone (졸업작품)", str(ctx.exception))
        self.assertEqual(self.rpc_names(), ["mylog_projects"])

    def test_only_project_is_used(self):
        self.data["mylog_projects"] = PROJECTS[:1]
        out = team_server.progress()
        self.assertEqual(self.body_of("team_tasks")["p_project"], "dayline")
        self.assertEqual(out["project"], {"slug": "dayline", "name": "데이라인"})

    def test_not_my_project_message(self):
        self.reply = httpx.Response(400, json={"message": "없거나 내 프로젝트가 아닙니다"})
        with self.assertRaises(RuntimeError) as ctx:
            team_server.list_tasks(project="other")
        self.assertEqual(str(ctx.exception), "없거나 내 프로젝트가 아닙니다")

    def test_only_read_functions_called(self):
        self.data["mylog_projects"] = PROJECTS[:1]
        team_server.list_tasks()
        team_server.progress()
        team_server.member_status()
        team_server.due_soon()
        team_server.search_docs("dayLine")
        self.assertTrue(set(self.rpc_names()) <= {"mylog_projects", "team_tasks", "team_members", "team_logs"})
        self.assertTrue(all(r.method == "POST" for r in self.requests))

    # ---------- 논의 ----------

    def test_list_discussions_sends_status_and_adds_id(self):
        self.data["team_discussions"] = [
            {"no": 4, "title": "로고 색", "kind": "하나", "created_at": "2026-12-03T01:05:09.123456+00:00",
             "due_at": "2026-12-05T14:59:59+00:00", "closed_at": None},
        ]
        out = team_server.list_discussions(project="dayline")
        self.assertEqual(self.body_of("team_discussions"),
                         {"p_key": "dlk_test", "p_project": "dayline", "p_status": "진행 중"})
        self.assertEqual(out["project"], {"slug": "dayline", "name": "데이라인"})
        d = out["result"][0]
        self.assertEqual(d["id"], "D4")
        self.assertEqual(d["created_at"], "2026-12-03 10:05")  # 한국 시간
        self.assertEqual(d["due_at"], "2026-12-05 23:59")
        self.assertIsNone(d["closed_at"])
        self.assertNotIn("dlk_", json.dumps(out, ensure_ascii=False))

    def test_list_discussions_all_status(self):
        self.data["team_discussions"] = []
        out = team_server.list_discussions(status="전체", project="dayline")
        self.assertEqual(self.body_of("team_discussions")["p_status"], "전체")
        self.assertEqual(out["result"], [])

    def test_list_discussions_bad_status_makes_no_call(self):
        with self.assertRaises(ValueError):
            team_server.list_discussions(status="열림", project="dayline")
        self.assertEqual(self.requests, [])

    def test_get_discussion_sends_no_and_formats(self):
        self.data["team_discussion"] = {
            "no": 4, "title": "로고 색", "kind": "하나", "created_at": "2026-12-02T15:00:00+00:00",
            "due_at": None, "closed_at": "2026-12-03T00:30:00+00:00",
            "options": [{"id": 1, "label": "파랑", "votes": 2}],
            "comments": [{"id": 7, "body": "좋아요", "created_at": "2026-12-03T00:00:00+00:00", "edited_at": None}],
        }
        out = team_server.get_discussion(4, project="dayline")
        self.assertEqual(self.body_of("team_discussion"), {"p_key": "dlk_test", "p_project": "dayline", "p_no": 4})
        r = out["result"]
        self.assertEqual(r["id"], "D4")
        self.assertEqual((r["created_at"], r["closed_at"]), ("2026-12-03 00:00", "2026-12-03 09:30"))
        self.assertEqual(r["comments"][0]["created_at"], "2026-12-03 09:00")
        self.assertIsNone(r["comments"][0]["edited_at"])
        self.assertNotIn("dlk_", json.dumps(out, ensure_ascii=False))

    def test_discussions_unknown_project_makes_no_call(self):
        with self.assertRaises(project.ProjectUnknown):
            team_server.list_discussions()
        with self.assertRaises(project.ProjectUnknown):
            team_server.get_discussion(4)
        self.assertEqual(set(self.rpc_names()), {"mylog_projects"})

    def test_discussion_error_has_no_key(self):
        self.reply = httpx.Response(400, json={"message": "없는 논의입니다 dlk_test"})
        with self.assertRaises(RuntimeError) as ctx:
            team_server.get_discussion(99, project="dayline")
        self.assertNotIn("dlk_", str(ctx.exception))

    def test_discussion_rpcs_are_read_only_allowed(self):
        self.assertTrue({"team_discussions", "team_discussion"} <= team_server.READ_RPCS)
        self.assertFalse(any(n.startswith("mylog_") and n != "mylog_projects" for n in team_server.READ_RPCS))


if __name__ == "__main__":
    unittest.main()
