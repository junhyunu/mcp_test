"""spaceLog 내 기록 MCP 서버 (mylog).

Claude 가 '나'로서 내 할 일 · 작업 기록을 추가 · 수정 · 삭제한다.
팀 현황 페이지(내 정보 > Claude 연결 키)에서 발급한 개인 키로 DB 함수(mylog_*)를 부르고,
DB 가 키 주인의 것만 다루게 막는다. 남의 것은 건드릴 수 없다.

실행: python mcp/mylog_server.py   (stdio 방식, 멈춰 있으면 정상)
필요한 환경변수: SUPABASE_URL, SUPABASE_ANON_KEY, SPACELOG_KEY(개인 키)
"""

import os
from typing import Any

import httpx
from mcp.server.mcpserver import MCPServer
from mcp.types import ToolAnnotations

READ = ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False)
WRITE = ToolAnnotations(readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False)
DELETE = ToolAnnotations(readOnlyHint=False, destructiveHint=True, openWorldHint=False)

APPROVAL = '실행 전에 사용자에게 내용을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요.'
NO_KEY = (
    "Claude 연결 키가 없습니다. 팀 현황 페이지 > 내 정보 > Claude 연결 키에서 발급해 "
    "SPACELOG_KEY 환경변수에 등록하세요."
)

server = MCPServer(
    name="mylog",
    instructions=(
        "spaceLog 팀 현황에 '나'의 할 일과 작업 기록을 남기는 도구입니다. 본인 것만 다룰 수 있습니다. "
        "사용자가 한 일을 말하면 my_tasks 로 내 할 일을 보고 가장 맞는 할 일 · 시간 · 메모 초안을 만들어 보여 주고, "
        '"만들어" 승인 후에만 쓰기 도구를 호출하세요. 맞는 할 일이 없으면 새 할 일 추가를 제안하세요.'
    ),
)


def _client() -> httpx.Client:
    return httpx.Client(timeout=10)


def _rpc(name: str, **args: Any) -> Any:
    """DB 함수 public.<name> 을 부른다. 키는 p_key 로만 보내고 에러 문구에는 넣지 않는다."""
    key = os.environ.get("SPACELOG_KEY", "").strip()
    if not key:
        raise RuntimeError(NO_KEY)
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    anon = os.environ.get("SUPABASE_ANON_KEY", "")
    if not url or not anon:
        raise RuntimeError("환경변수 SUPABASE_URL / SUPABASE_ANON_KEY 가 설정되지 않았습니다.")

    with _client() as client:
        resp = client.post(
            f"{url}/rest/v1/rpc/{name}",
            json={"p_key": key, **args},
            headers={"apikey": anon, "Authorization": f"Bearer {anon}"},
        )
    if resp.status_code >= 400:
        try:
            message = resp.json().get("message")
        except ValueError:
            message = None
        raise RuntimeError(message or f"요청이 실패했습니다 (HTTP {resp.status_code}).")
    return resp.json() if resp.content else None


def _blank_to_none(v: Any) -> Any:
    """빈 값 · 0 은 '안 바꿈' → null"""
    return None if v in ("", 0, None) else v


# ---------- 조회 ----------

@server.tool(title="내_정보", annotations=READ)
def whoami() -> dict:
    """[내_정보] 이 키의 주인(깃허브 아이디 · 이름 · 직군)을 보여 줍니다."""
    return _rpc("mylog_whoami")


@server.tool(title="내_할일", annotations=READ)
def my_tasks() -> list[dict]:
    """[내_할일] 내 할 일 목록 (번호 · 제목 · 직군 · 상태 · 마감). 기록할 할 일을 고를 때 먼저 부르세요."""
    return _rpc("mylog_tasks")


@server.tool(title="내_기록", annotations=READ)
def my_logs(days: int = 7) -> list[dict]:
    """[내_기록] 최근 N일(기본 7) 내 작업 기록 (번호 · 할 일 · 시간 · 메모 · 시각)."""
    return _rpc("mylog_logs", p_days=days)


# ---------- 할 일 ----------

@server.tool(title="할일_추가", annotations=WRITE)
def add_task(title: str, due_date: str = "") -> dict:
    """[할일_추가] 내 할 일을 추가합니다. 담당자는 나, 직군은 내 직군. due_date 는 YYYY-MM-DD.

    실행 전에 사용자에게 내용을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요.
    """
    return _rpc("mylog_add_task", p_title=title, p_due=_blank_to_none(due_date))


@server.tool(title="할일_수정", annotations=WRITE)
def update_task(task_id: int, title: str = "", due_date: str = "", status: str = "") -> dict:
    """[할일_수정] 내 할 일의 제목 · 마감(YYYY-MM-DD) · 상태('할 일' / '진행 중' / '완료')를 바꿉니다. 빈 값은 그대로 둡니다.

    실행 전에 사용자에게 내용을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요.
    """
    return _rpc(
        "mylog_update_task",
        p_id=task_id,
        p_title=_blank_to_none(title),
        p_due=_blank_to_none(due_date),
        p_status=_blank_to_none(status),
    )


@server.tool(title="할일_삭제", annotations=DELETE)
def delete_task(task_id: int) -> dict:
    """[할일_삭제] 내 할 일을 지웁니다. 그 할 일의 내 작업 기록도 함께 지워집니다. 남의 기록이 있으면 관리자만 지울 수 있습니다.

    실행 전에 사용자에게 내용을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요.
    """
    return _rpc("mylog_delete_task", p_id=task_id)


# ---------- 작업 기록 ----------

@server.tool(title="작업_기록", annotations=WRITE)
def log_work(task_id: int, hours: float, note: str = "") -> dict:
    """[작업_기록] 작업 시간을 내 이름으로 기록합니다. hours 는 0 초과 24 이하, note 는 200자까지.

    실행 전에 사용자에게 내용을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요.
    """
    return _rpc("mylog_log_work", p_task_id=task_id, p_hours=hours, p_note=_blank_to_none(note))


@server.tool(title="기록_수정", annotations=WRITE)
def update_log(log_id: int, hours: float = 0, note: str = "", task_id: int = 0) -> dict:
    """[기록_수정] 내 작업 기록의 시간 · 메모 · 할 일을 바꿉니다. 0 · 빈 값은 그대로 둡니다.

    실행 전에 사용자에게 내용을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요.
    """
    return _rpc(
        "mylog_update_log",
        p_id=log_id,
        p_hours=_blank_to_none(hours),
        p_note=_blank_to_none(note),
        p_task_id=_blank_to_none(task_id),
    )


@server.tool(title="기록_삭제", annotations=DELETE)
def delete_log(log_id: int) -> str:
    """[기록_삭제] 내 작업 기록 하나를 지웁니다.

    실행 전에 사용자에게 내용을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요.
    """
    _rpc("mylog_delete_log", p_id=log_id)
    return "지웠습니다."


if __name__ == "__main__":
    server.run()  # 기본값 stdio
