"""프로젝트 정하기(project.py) 테스트 (표준 unittest, 네트워크 없음).

실행 (레포 루트에서): python -W error -m unittest discover -s mcp -p "test_*.py" -v
"""

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import project  # noqa: E402

TWO = [
    {"slug": "dayline", "name": "데이라인", "role": "개발", "is_admin": True},
    {"slug": "capstone", "name": "졸업작품", "role": "기획", "is_admin": False},
]


class ResolveTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.calls = 0

    def tearDown(self):
        self._tmp.cleanup()

    def write_config(self, folder: Path, content: str) -> Path:
        path = folder / project.CONFIG_NAME
        path.write_text(content, encoding="utf-8")
        return path

    def lister(self, items: list[dict]):
        def list_projects() -> list[dict]:
            self.calls += 1
            return items

        return list_projects

    def resolve(self, explicit="", env=None, items=None, cwd=None) -> str:
        return project.resolve(explicit, cwd or self.tmp, env or {}, self.lister(items if items is not None else TWO))

    def test_explicit_wins(self):
        self.write_config(self.tmp, json.dumps({"project": "bbb"}))
        self.assertEqual(self.resolve("aaa", env={"DAYLINE_PROJECT": "ccc"}), "aaa")
        self.assertEqual(self.calls, 0)

    def test_file_beats_env(self):
        self.write_config(self.tmp, json.dumps({"project": "bbb"}))
        self.assertEqual(self.resolve(env={"DAYLINE_PROJECT": "ccc"}), "bbb")

    def test_file_found_in_parent(self):
        self.write_config(self.tmp, json.dumps({"project": "bbb"}))
        deep = self.tmp / "x" / "y"
        deep.mkdir(parents=True)
        self.assertEqual(project.find_config(deep), self.tmp / project.CONFIG_NAME)
        self.assertEqual(self.resolve(cwd=deep), "bbb")

    def test_env_when_no_file(self):
        self.assertIsNone(project.find_config(self.tmp))
        self.assertEqual(self.resolve(env={"DAYLINE_PROJECT": "ccc"}), "ccc")
        self.assertEqual(self.calls, 0)

    def test_env_bad_format_names_variable(self):
        with self.assertRaises(project.ConfigError) as ctx:
            self.resolve(env={"DAYLINE_PROJECT": "Bad Slug"})
        self.assertIn("DAYLINE_PROJECT", str(ctx.exception))

    def test_only_project(self):
        self.assertEqual(self.resolve(items=TWO[:1]), "dayline")
        self.assertEqual(self.calls, 1)

        self.calls = 0
        self.resolve(env={"DAYLINE_PROJECT": "ccc"}, items=TWO[:1])
        self.write_config(self.tmp, json.dumps({"project": "bbb"}))
        self.resolve(items=TWO[:1])
        self.assertEqual(self.calls, 0)

    def test_unknown_lists_projects(self):
        with self.assertRaises(project.ProjectUnknown) as ctx:
            self.resolve()
        text = str(ctx.exception)
        self.assertIn("어느 프로젝트인지 알 수 없습니다", text)
        for p in TWO:
            self.assertIn(p["slug"], text)
            self.assertIn(p["name"], text)

    def test_no_projects(self):
        with self.assertRaises(project.ProjectUnknown) as ctx:
            self.resolve(items=[])
        self.assertIn("참여한 프로젝트가 없습니다", str(ctx.exception))

    def test_bad_json_stops(self):
        path = self.write_config(self.tmp, "{oops")
        with self.assertRaises(project.ConfigError) as ctx:
            self.resolve(env={"DAYLINE_PROJECT": "ccc"})
        self.assertIn(str(path), str(ctx.exception))
        self.assertIn("JSON 이 아닙니다", str(ctx.exception))
        self.assertEqual(self.calls, 0)

    def test_missing_key_stops(self):
        for content in ("{}", '{"project": ""}', '{"project": 3}'):
            with self.subTest(content=content):
                self.write_config(self.tmp, content)
                with self.assertRaises(project.ConfigError) as ctx:
                    self.resolve(env={"DAYLINE_PROJECT": "ccc"})
                self.assertIn('"project" 값이 없습니다', str(ctx.exception))

    def test_uppercase_slug_stops(self):
        self.write_config(self.tmp, json.dumps({"project": "DayLine"}))
        with self.assertRaises(project.ConfigError) as ctx:
            self.resolve(env={"DAYLINE_PROJECT": "ccc"})
        self.assertIn("프로젝트 주소는 영문 소문자 · 숫자 · - 만 씁니다", str(ctx.exception))

    def test_explicit_is_trimmed_lowercase_checked(self):
        self.assertEqual(self.resolve(" dayline "), "dayline")
        for typed in ("DayLine", "Day Line"):
            with self.subTest(typed=typed):
                with self.assertRaises(project.ProjectUnknown) as ctx:
                    self.resolve(typed, env={"DAYLINE_PROJECT": "ccc"}, items=TWO[:1])
                text = str(ctx.exception)
                self.assertIn(f"'{typed}'", text)  # 사용자가 쓴 그대로 보여 준다
                self.assertIn("dayline (데이라인)", text)

    def test_non_utf8_config_stops(self):
        path = self.tmp / project.CONFIG_NAME
        path.write_text('{ "project": "dayline" }', encoding="utf-16")  # PowerShell 5.1 의 > 기본값
        with self.assertRaises(project.ConfigError) as ctx:
            self.resolve(env={"DAYLINE_PROJECT": "ccc"})
        self.assertIn("UTF-8 로 저장하세요", str(ctx.exception))
        self.assertIn(str(path), str(ctx.exception))

    def test_config_directory_stops(self):
        path = self.tmp / project.CONFIG_NAME
        path.mkdir()
        with self.assertRaises(project.ConfigError) as ctx:
            self.resolve(env={"DAYLINE_PROJECT": "ccc"})
        self.assertIn(str(path), str(ctx.exception))
        self.assertEqual(self.calls, 0)

    def test_key_like_value_never_echoed(self):
        body = "SECRETvalue123"
        variants = [
            f"dlk_{body}",
            f" dlk_{body}",
            f"\ndlk_{body}",
            f"\tdlk_{body}",
            f"\u200bdlk_{body}",  # 보이지 않는 문자(zero-width space)
            f"dlk\u200b_{body}",
            f'"dlk_{body}"',  # cmd.exe 의 set X="..."
            f"DAYLINE_KEY=dlk_{body}",
            f"DLK_{body}",
        ]

        def check(text: str):
            self.assertNotIn(body, text)
            self.assertNotIn("dlk_", text.lower())
            self.assertIn("Claude 연결 키처럼 보여 표시하지 않습니다", text)

        for value in variants:
            with self.subTest(source="env", value=value):
                with self.assertRaises(project.ConfigError) as ctx:
                    self.resolve(env={"DAYLINE_PROJECT": value})
                self.assertIn("DAYLINE_PROJECT", str(ctx.exception))
                check(str(ctx.exception))

            with self.subTest(source="file", value=value):
                path = self.write_config(self.tmp, json.dumps({"project": value}))
                with self.assertRaises(project.ConfigError) as ctx:
                    self.resolve()
                self.assertIn(str(path), str(ctx.exception))
                check(str(ctx.exception))
                path.unlink()

            with self.subTest(source="argument", value=value):
                with self.assertRaises(project.ProjectUnknown) as ctx:
                    self.resolve(value)
                check(str(ctx.exception))

    def test_typed_argument_is_quoted(self):
        with self.assertRaises(project.ProjectUnknown) as ctx:
            self.resolve("bad\nline")
        text = str(ctx.exception)
        self.assertNotIn("\n", text)  # 줄바꿈이 문구 모양을 바꾸지 않는다
        self.assertIn("'bad\\nline'", text)


if __name__ == "__main__":
    unittest.main()
