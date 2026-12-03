"""dayLine 팀 현황 MCP 서버 (읽기 전용).

지금 프로젝트의 할 일 · 팀원 · 작업 기록 · 논의와 docs/*.md 를 읽어서
누가 어떤 일을 맡았고, 얼마나 했는지 알려 준다.

개인 키(DAYLINE_KEY)로 읽기 전용 DB 함수(team_tasks · team_members · team_logs ·
team_discussions · team_discussion · mylog_projects)만 부른다. 그 함수들은 DB 에서 쓰기를 막고, 내가 팀원인 프로젝트만 보여 준다.
어느 프로젝트인지는 project 인자 → .dayline.json → DAYLINE_PROJECT →
(내 프로젝트가 하나뿐이면) 그것 순서로 정한다(project.py · session.py).

실행: python mcp/team_server.py   (stdio 방식, 멈춰 있으면 정상)
필요한 환경변수: SUPABASE_URL, SUPABASE_ANON_KEY, DAYLINE_KEY(개인 키)
선택: DAYLINE_PROJECT(프로젝트 주소)
"""

import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))  # common · project · session 을 어디서 실행해도 찾게

from mcp.server.mcpserver import MCPServer  # noqa: E402  mcp 2.x 의 서버 클래스 (1.x 의 FastMCP)
from mcp.types import ToolAnnotations  # noqa: E402

import common  # noqa: E402
import project as proj  # noqa: E402
import session  # noqa: E402

# 이 파이썬 파일 위치 기준으로 경로를 잡는다 (어디서 실행해도 같은 docs 폴더)
ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"

KST = timezone(timedelta(hours=9))  # 한국 시간
STATUSES = ("할 일", "진행 중", "완료")
READ_ONLY = ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False)

LINE_MAX = 200  # search_docs 가 돌려주는 한 줄의 최대 글자 수 (잘린 쪽의 … 는 빼고)

# 이 서버가 부를 수 있는 DB 함수. 모두 DB 에서 읽기 전용이다(STABLE).
READ_RPCS = frozenset({
    "mylog_projects", "team_tasks", "team_members", "team_logs", "team_discussions", "team_discussion",
})
DISCUSSION_STATUSES = ("진행 중", "결정됨", "전체")

server = MCPServer(
    name="team",
    instructions=(
        "지금 프로젝트의 할 일 · 진행률 · 팀원별 작업량 · 기획 문서 · 논의(투표 · 댓글 · 결론)를 조회하는 "
        "읽기 전용 도구입니다. 논의는 D4 처럼 가리킵니다. "
        "데이터를 바꾸는 도구는 없습니다. 결과에 없는 내용은 지어내지 마세요. "
        "어느 프로젝트인지는 project 인자 → 폴더의 .dayline.json → 환경변수 DAYLINE_PROJECT → "
        "내 프로젝트가 하나뿐이면 그것 순서로 정합니다. 사용자가 다른 프로젝트를 말했을 때만 project 를 넘기세요. "
        "결과를 보여 줄 때 맨 앞에 [프로젝트 이름] 을 적으세요."
    ),
)


# ---------- DB 읽기 도우미 ----------

def _cwd() -> Path:
    """프로젝트 설정 파일을 찾기 시작할 폴더 (테스트에서 갈아 끼운다)."""
    return Path.cwd()


def _read(name: str, slug: str, **args: Any) -> Any:
    """프로젝트 slug 의 읽기 전용 DB 함수 name 을 부른다 (키는 본문으로만, POST)."""
    if name not in READ_RPCS:
        raise RuntimeError(f"team 서버는 {name} 을 부를 수 없습니다 (읽기 전용).")
    return common.rpc(name, p_project=slug, **args) or []


def _today() -> date:
    return datetime.now(KST).date()


def _kst(value: Any) -> Any:
    """DB 시각(ISO, UTC 등) → 한국 시간 'YYYY-MM-DD HH:MM'. 비었거나 읽을 수 없으면 그대로."""
    if not isinstance(value, str) or not value:
        return value
    try:
        at = datetime.fromisoformat(value)
    except ValueError:
        return value
    if at.tzinfo is None:  # 시간대가 없으면 UTC 로 본다 (DB 는 timestamptz 라 늘 붙어 온다)
        at = at.replace(tzinfo=timezone.utc)
    return at.astimezone(KST).strftime("%Y-%m-%d %H:%M")


def _times_to_kst(value: Any) -> Any:
    """dict · list 안의 '..._at' 칸을 모두 한국 시간 글자로 바꾼다."""
    if isinstance(value, list):
        return [_times_to_kst(v) for v in value]
    if isinstance(value, dict):
        return {k: _kst(v) if k.endswith("_at") else _times_to_kst(v) for k, v in value.items()}
    return value


def _discussion(d: dict) -> dict:
    """논의 하나: 맨 앞에 "id": "D4" 를 붙이고 시각은 한국 시간으로."""
    return {"id": f"D{d.get('no')}", **_times_to_kst(d)}


# ---------- 도구 1: 할 일 보기 ----------

@server.tool(title="할일_보기", annotations=READ_ONLY)
def list_tasks(assignee: str = "", status: str = "", project: str = "") -> dict:
    """[할일_보기] 지금 프로젝트의 할 일 목록을 보여 줍니다.

    - assignee: 담당자 깃허브 아이디 (예: dev-minjun). 비우면 전체.
    - status: '할 일' / '진행 중' / '완료' 중 하나. 비우면 전체. 그 밖의 값이면 오류.
    - project: 프로젝트 주소(slug). 사용자가 다른 프로젝트를 말했을 때만 넘기세요.
    반환: {project: {slug, name}, result: [할 일 번호 no · 할 일 · 직군 · 담당자 · 상태 · 마감]}.
    맞는 게 없으면 result 는 빈 목록.
    """
    who, state = assignee.strip(), status.strip()
    if state and state not in STATUSES:  # 빈 목록은 '할 일 없음'으로 읽히므로 오류로 알린다 (DB 부르기 전에)
        raise ValueError(f"status 는 {' / '.join(STATUSES)} 중 하나여야 합니다. 받은 값: {state!r}")
    slug = session.resolve(project, _cwd())
    rows = [
        r for r in _read("team_tasks", slug)
        if (not who or r["assignee"] == who) and (not state or r["status"] == state)
    ]
    return session.wrap(slug, [
        {"no": r["no"], "할 일": r["title"], "직군": r["role"],
         "담당자": r["assignee"] or "(미배정)", "상태": r["status"], "마감": r["due_date"]}
        for r in sorted(rows, key=lambda r: r["no"])
    ])


# ---------- 도구 2: 진행률 ----------

@server.tool(title="진행률", annotations=READ_ONLY)
def progress(project: str = "") -> dict:
    """[진행률] 지금 프로젝트의 직군별(개발·디자인·PO·마케팅) 완료 수 / 전체 수와 전체 진행률(%)을 보여 줍니다.

    - project: 프로젝트 주소(slug). 사용자가 다른 프로젝트를 말했을 때만 넘기세요.
    """
    slug = session.resolve(project, _cwd())
    rows = _read("team_tasks", slug)
    by_role: dict[str, list[int]] = defaultdict(lambda: [0, 0])  # [완료, 전체]
    for r in rows:
        by_role[r["role"]][1] += 1
        if r["status"] == "완료":
            by_role[r["role"]][0] += 1
    done = sum(v[0] for v in by_role.values())
    total = sum(v[1] for v in by_role.values())
    return session.wrap(slug, {
        "직군별": [
            {"직군": role, "완료": d, "전체": t, "진행률(%)": round(d / t * 100, 1)}
            for role, (d, t) in sorted(by_role.items())
        ],
        "전체": {"완료": done, "전체": total,
                 "진행률(%)": round(done / total * 100, 1) if total else 0.0},
    })


# ---------- 도구 3: 팀원 현황 (누가 얼마나 했나) ----------

@server.tool(title="팀원_현황", annotations=READ_ONLY)
def member_status(days: int = 0, project: str = "") -> dict:
    """[팀원_현황] 지금 프로젝트의 팀원별 맡은 일 수 · 완료 수 · 작업 기록 수 · 마지막 활동일을 보여 줍니다.

    - days: 최근 며칠 동안의 작업 기록만 셀지 (예: 7 = 최근 일주일). 0 이면 전체 기간.
    - project: 프로젝트 주소(slug). 사용자가 다른 프로젝트를 말했을 때만 넘기세요.
    맡은 일 · 완료 수는 기간과 상관없이 현재 기준입니다. 작업 기록 수가 많은 순으로 정렬합니다.
    프로젝트에서 나간 팀원은 left 가 true 입니다.
    """
    slug = session.resolve(project, _cwd())
    members = _read("team_members", slug)
    tasks = _read("team_tasks", slug)
    logs = _read("team_logs", slug, p_days=max(days, 0))  # 0 = 전체 기간

    result = []
    for m in members:
        gid = m["github_id"]
        mine = [t for t in tasks if t["assignee"] == gid]
        my_logs = [l for l in logs if l["member"] == gid]
        last = max((l["logged_at"] for l in my_logs), default=None)
        result.append({
            "담당자": gid, "이름": m["name"], "직군": m["role"],
            "맡은 일": len(mine),
            "완료": sum(t["status"] == "완료" for t in mine),
            "진행 중": sum(t["status"] == "진행 중" for t in mine),
            "작업 기록 수": len(my_logs),
            "마지막 활동": last[:10] if last else None,
            "left": bool(m.get("left")),
        })
    return session.wrap(slug, sorted(result, key=lambda r: r["작업 기록 수"], reverse=True))


# ---------- 도구 4: 마감 임박 ----------

@server.tool(title="마감_임박", annotations=READ_ONLY)
def due_soon(days: int = 7, project: str = "") -> dict:
    """[마감_임박] 지금 프로젝트에서 오늘부터 N일 안에 마감인, 아직 완료되지 않은 할 일을 마감 순으로 보여 줍니다.

    - days: 며칠 안까지 볼지 (기본 7). 이미 마감이 지난 미완료 일도 '지남'으로 함께 보여 줍니다.
    - project: 프로젝트 주소(slug). 사용자가 다른 프로젝트를 말했을 때만 넘기세요.
    """
    slug = session.resolve(project, _cwd())
    today = _today()
    limit = today + timedelta(days=max(days, 0))
    rows = [
        r for r in _read("team_tasks", slug)
        if r["status"] != "완료" and r["due_date"] and date.fromisoformat(r["due_date"]) <= limit
    ]
    out = []
    for r in sorted(rows, key=lambda r: (r["due_date"], r["no"])):
        left = (date.fromisoformat(r["due_date"]) - today).days
        out.append({"no": r["no"], "할 일": r["title"], "담당자": r["assignee"] or "(미배정)",
                    "상태": r["status"], "마감": r["due_date"],
                    "남은 날": "지남" if left < 0 else f"D-{left}"})
    return session.wrap(slug, out)


# ---------- 도구 5 · 6: 논의 ----------

@server.tool(title="논의_목록", annotations=READ_ONLY)
def list_discussions(status: str = "진행 중", project: str = "") -> dict:
    """[논의_목록] 지금 프로젝트의 논의 목록을 최근 올린 순으로 보여 줍니다. 논의는 id(D4 처럼)로 가리키세요.

    - status: '진행 중'(안 닫힘, 마감 지난 것 포함) / '결정됨'(닫힘) / '전체'. 기본 '진행 중'. 그 밖의 값이면 오류.
    - project: 프로젝트 주소(slug). 사용자가 다른 프로젝트를 말했을 때만 넘기세요.
    반환: {project, result: [id · no · 제목 · 방식(kind) · 올린 사람 · 마감(due_at) · overdue · 결론 · 표/댓글 수 · my_voted …]}.
    시각은 한국 시간 'YYYY-MM-DD HH:MM'.
    """
    state = status.strip()
    if state not in DISCUSSION_STATUSES:  # DB 부르기 전에
        raise ValueError(f"status 는 {' / '.join(DISCUSSION_STATUSES)} 중 하나여야 합니다. 받은 값: {state!r}")
    slug = session.resolve(project, _cwd())
    return session.wrap(slug, [_discussion(d) for d in _read("team_discussions", slug, p_status=state)])


@server.tool(title="논의_보기", annotations=READ_ONLY)
def get_discussion(no: int, project: str = "") -> dict:
    """[논의_보기] 논의 하나(번호 no, D4 면 4)의 내용 · 선택지별 표와 고른 사람 · 아직 안 한 사람 · 댓글 · 결론을 보여 줍니다.

    - project: 프로젝트 주소(slug). 사용자가 다른 프로젝트를 말했을 때만 넘기세요.
    없는 번호면 '없는 논의입니다' 오류. 시각은 한국 시간 'YYYY-MM-DD HH:MM'.
    """
    slug = session.resolve(project, _cwd())
    return session.wrap(slug, _discussion(_read("team_discussion", slug, p_no=no)))


# ---------- 도구 7: 문서 찾기 ----------

def _docs_dir() -> Path:
    """.dayline.json 이 있는 폴더의 docs/. 설정 파일이 없으면 이 레포의 docs/ (설정 파일 내용은 보지 않는다)."""
    config = proj.find_config(_cwd())
    return config.parent / "docs" if config is not None else DOCS_DIR


def _snippet(line: str, kw: str) -> str:
    """긴 줄은 LINE_MAX 자로 자른다. 키워드가 앞 LINE_MAX 자 뒤에 있으면 키워드 둘레를 보여 주고, 잘린 쪽에 … 를 붙인다."""
    content = line.strip()
    if len(content) <= LINE_MAX:
        return content
    at = content.lower().find(kw)
    if at < 0 or at + len(kw) <= LINE_MAX:
        return content[:LINE_MAX] + "…"
    start = max(0, at - max(0, LINE_MAX - len(kw)) // 2)
    end = min(len(content), start + LINE_MAX)
    start = max(0, end - LINE_MAX)
    return ("…" if start > 0 else "") + content[start:end] + ("…" if end < len(content) else "")


@server.tool(title="문서_찾기", annotations=READ_ONLY)
def search_docs(keyword: str) -> list[dict]:
    """[문서_찾기] docs 폴더의 기획서 · 회의록(.md)에서 키워드가 들어간 줄을 찾습니다.

    - keyword: 찾을 단어 (대소문자 무시).
    docs 폴더는 지금 폴더에서 위로 찾은 .dayline.json 옆의 docs/, 설정 파일이 없으면 dayLine 레포의 docs/ 입니다.
    반환: 파일 이름 · 줄 번호 · 그 줄 내용 (최대 30개). 긴 줄은 키워드 둘레 200자 안팎만, 잘린 쪽에 … 를 붙여 돌려줍니다.
    UTF-8 이 아닌 글자는 깨진 채로 찾고, 읽을 수 없는 파일은 건너뜁니다.
    """
    kw = keyword.strip().lower()
    docs_dir = _docs_dir()
    if not kw or not docs_dir.is_dir():
        return []
    hits = []
    for path in sorted(docs_dir.glob("*.md")):
        try:
            text = path.read_text(encoding="utf-8-sig", errors="replace")  # CP949 등이 섞여도 멈추지 않게
        except OSError:  # 잠긴 · 읽을 수 없는 파일은 건너뛴다
            continue
        for no, line in enumerate(text.splitlines(), start=1):
            if kw in line.lower():
                hits.append({"파일": path.name, "줄": no, "내용": _snippet(line, kw)})
                if len(hits) >= 30:
                    return hits
    return hits


if __name__ == "__main__":
    server.run()  # 기본값 stdio
