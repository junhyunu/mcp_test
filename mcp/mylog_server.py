"""dayLine 내 기록 MCP 서버 (mylog).

Claude 가 '나'로서 내 할 일 · 작업 기록을 추가 · 수정 · 삭제한다.
팀 현황 페이지(내 정보 > Claude 연결 키)에서 발급한 개인 키로 DB 함수(mylog_*)를 부르고,
DB 가 키 주인의 것만 다루게 막는다. 남의 것은 건드릴 수 없다.

모든 것은 프로젝트에 속한다. 어느 프로젝트인지는 project 인자 → .dayline.json →
DAYLINE_PROJECT → (내 프로젝트가 하나뿐이면) 그것 순서로 정한다(project.py).
정하지 못하면 아무것도 쓰지 않고 내 프로젝트 목록과 함께 오류를 돌려준다.

실행: python mcp/mylog_server.py   (stdio 방식, 멈춰 있으면 정상)
필요한 환경변수: SUPABASE_URL, SUPABASE_ANON_KEY, DAYLINE_KEY(개인 키)
선택: DAYLINE_PROJECT(프로젝트 주소)
"""

import os
import sys
import time
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))  # common · project 를 어디서 실행해도 찾게

from mcp.server.mcpserver import MCPServer  # noqa: E402
from mcp.types import ToolAnnotations  # noqa: E402

import common  # noqa: E402
import project as proj  # noqa: E402

READ = ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False)
WRITE = ToolAnnotations(readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False)
DELETE = ToolAnnotations(readOnlyHint=False, destructiveHint=True, openWorldHint=False)

APPROVAL = (
    '실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. '
    "초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요."
)
NO_KEY = common.NO_KEY
PROJECTS_TTL = 60  # 초. 내 프로젝트 목록을 이만큼 재사용한다

server = MCPServer(
    name="mylog",
    instructions=(
        "dayLine 팀 현황에 '나'의 할 일과 작업 기록을 남기는 도구입니다. 본인 것만 다룰 수 있습니다. "
        "모든 것은 프로젝트에 속합니다. 어느 프로젝트인지는 project 인자 → 폴더의 .dayline.json → "
        "환경변수 DAYLINE_PROJECT → 내 프로젝트가 하나뿐이면 그것 순서로 정합니다. "
        "사용자가 다른 프로젝트를 말했을 때만 project 를 넘기세요(my_projects 로 주소 확인). "
        "사용자가 한 일을 말하면 my_tasks 로 내 할 일을 보고 가장 맞는 할 일 · 메모 초안을 만들어 보여 주고, "
        '"만들어" 승인 후에만 쓰기 도구를 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요. '
        "맞는 할 일이 없으면 새 할 일 추가를 제안하세요."
    ),
)

_projects_cache: dict[str, Any] = {}


def _cwd() -> Path:
    """프로젝트 설정 파일을 찾기 시작할 폴더 (테스트에서 갈아 끼운다)."""
    return Path.cwd()


def _list_projects(fresh: bool = False) -> list[dict]:
    """내 프로젝트 목록. 한 번 부른 목록은 PROJECTS_TTL 초 동안 재사용한다."""
    now = time.monotonic()
    if not fresh and "items" in _projects_cache and now - _projects_cache["at"] < PROJECTS_TTL:
        return _projects_cache["items"]
    items = common.rpc("mylog_projects") or []
    _projects_cache.update(items=items, at=now)
    return items


def _resolve(project: str) -> str:
    """어느 프로젝트인지 정한다. 못 정하면 ProjectUnknown / ConfigError (DB 쓰기 전에).

    '하나뿐이면 그것' 판단은 캐시가 아닌 새 목록으로 한다 (막 참여한 프로젝트를 놓치지 않게).
    """
    return proj.resolve(project, _cwd(), os.environ, lambda: _list_projects(fresh=True))


def _find(slug: str, items: list[dict]) -> dict | None:
    return next((p for p in items if p.get("slug") == slug), None)


def _info(slug: str) -> dict:
    """결과에 붙일 {slug, name}. 목록에 없으면 한 번 새로 받아 본다.

    쓰기가 끝난 뒤에 부르므로 실패해도 오류를 내지 않는다(이미 기록됐는데 실패로 보여 다시 쓰지 않게).
    """
    try:
        found = _find(slug, _list_projects()) or _find(slug, _list_projects(fresh=True))
    except Exception:  # 이름은 표시용일 뿐이다
        found = None
    return {"slug": slug, "name": found.get("name") if found else slug}


def _call(project: str, name: str, **args: Any) -> dict:
    """프로젝트를 정해 DB 함수를 부르고 {"project": …, "result": …} 로 감싼다."""
    slug = _resolve(project)
    result = common.rpc(name, p_project=slug, **args)
    return {"project": _info(slug), "result": result}


def _blank_to_none(v: Any) -> Any:
    """빈 값 · 0 은 '안 바꿈' → null"""
    return None if v in ("", 0, None) else v


# ---------- 조회 ----------

@server.tool(title="내_프로젝트", annotations=READ)
def my_projects(project: str = "") -> dict:
    """[내_프로젝트] 내가 속한 프로젝트 목록(주소 slug · 이름 · 내 직군 · 관리자 여부)과
    지금 정해진 프로젝트(current)와 그 출처(source: argument | file | env | only | none)."""
    items = _list_projects(fresh=True)
    try:
        current, source = proj.resolve_with_source(project, _cwd(), os.environ, lambda: items)
    except proj.ProjectUnknown:
        current, source = "", "none"
    return {"projects": items, "current": current, "source": source}


@server.tool(title="내_정보", annotations=READ)
def whoami(project: str = "") -> dict:
    """[내_정보] 이 키의 주인(깃허브 아이디 · 이름)과 지금 정해진 프로젝트(정할 수 없으면 null)."""
    account = common.rpc("mylog_whoami")
    try:
        slug = _resolve(project)
    except proj.ProjectUnknown:
        slug = ""
    found = _find(slug, _list_projects()) if slug else None
    current = {"slug": slug, "name": found.get("name")} if found else None
    return {"account": account, "project": current}


@server.tool(title="내_할일", annotations=READ)
def my_tasks(project: str = "") -> dict:
    """[내_할일] 이 프로젝트의 내 할 일 목록 (번호 no · 제목 · 직군 · 상태 · 마감). 기록할 할 일을 고를 때 먼저 부르세요."""
    return _call(project, "mylog_tasks")


@server.tool(title="내_기록", annotations=READ)
def my_logs(days: int = 7, project: str = "") -> dict:
    """[내_기록] 이 프로젝트에서 최근 N일(기본 7) 내 작업 기록 (기록 id · 할 일 번호 · 할 일 · 메모 · 시각)."""
    return _call(project, "mylog_logs", p_days=days)


# ---------- 할 일 ----------

@server.tool(title="할일_추가", annotations=WRITE)
def add_task(title: str, due_date: str = "", project: str = "") -> dict:
    """[할일_추가] 이 프로젝트에 내 할 일을 추가합니다. 담당자는 나, 직군은 이 프로젝트에서의 내 직군. due_date 는 YYYY-MM-DD.

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    return _call(project, "mylog_add_task", p_title=title, p_due=_blank_to_none(due_date))


@server.tool(title="할일_수정", annotations=WRITE)
def update_task(task_no: int, title: str = "", due_date: str = "", status: str = "", project: str = "") -> dict:
    """[할일_수정] 내 할 일(프로젝트 안 번호 task_no)의 제목 · 마감(YYYY-MM-DD) · 상태('할 일' / '진행 중' / '완료')를 바꿉니다.
    빈 값은 그대로 둡니다. 마감을 지우는 것은 이 도구로 할 수 없습니다.

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    return _call(
        project,
        "mylog_update_task",
        p_no=task_no,
        p_title=_blank_to_none(title),
        p_due=_blank_to_none(due_date),
        p_status=_blank_to_none(status),
    )


@server.tool(title="할일_삭제", annotations=DELETE)
def delete_task(task_no: int, project: str = "") -> dict:
    """[할일_삭제] 내 할 일(프로젝트 안 번호 task_no)을 지웁니다. 그 할 일의 내 작업 기록도 함께 지워집니다.
    남의 기록이 있으면 관리자만 지울 수 있습니다.

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    return _call(project, "mylog_delete_task", p_no=task_no)


# ---------- 작업 기록 ----------

@server.tool(title="작업_기록", annotations=WRITE)
def log_work(task_no: int, note: str = "", project: str = "") -> dict:
    """[작업_기록] 할 일(프로젝트 안 번호 task_no)에 작업 기록을 내 이름으로 남깁니다. note(무엇을 했는지)는 200자까지.

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    return _call(project, "mylog_log_work", p_no=task_no, p_note=_blank_to_none(note))


@server.tool(title="기록_수정", annotations=WRITE)
def update_log(log_id: int, note: str = "", task_no: int = 0, project: str = "") -> dict:
    """[기록_수정] 내 작업 기록(log_id)의 메모 · 할 일(프로젝트 안 번호 task_no)을 바꿉니다. 0 · 빈 값은 그대로 둡니다.
    메모를 비우는 것은 이 도구로 할 수 없습니다.

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    return _call(
        project,
        "mylog_update_log",
        p_id=log_id,
        p_note=_blank_to_none(note),
        p_no=_blank_to_none(task_no),
    )


@server.tool(title="기록_삭제", annotations=DELETE)
def delete_log(log_id: int, project: str = "") -> dict:
    """[기록_삭제] 내 작업 기록 하나(log_id)를 지웁니다.

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    out = _call(project, "mylog_delete_log", p_id=log_id)
    out["result"] = f"기록 {log_id} 을 지웠습니다."
    return out


if __name__ == "__main__":
    server.run()  # 기본값 stdio
