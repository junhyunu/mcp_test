"""dayLine 내 기록 MCP 서버 (mylog).

Claude 가 '나'로서 내 할 일 · 작업 기록을 추가 · 수정 · 삭제하고, 논의를 올리고 투표 · 댓글 · 닫기를 한다.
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
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))  # common · project 를 어디서 실행해도 찾게

from mcp.server.mcpserver import MCPServer  # noqa: E402
from mcp.types import ToolAnnotations  # noqa: E402

import common  # noqa: E402
import project as proj  # noqa: E402
import session  # noqa: E402

READ = ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False)
WRITE = ToolAnnotations(readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False)
DELETE = ToolAnnotations(readOnlyHint=False, destructiveHint=True, openWorldHint=False)

DISCUSSION_KINDS = ("의견", "찬반", "하나", "여러개")

server = MCPServer(
    name="mylog",
    instructions=(
        "dayLine 팀 현황에 '나'의 할 일과 작업 기록을 남기는 도구입니다. 본인 것만 다룰 수 있습니다. "
        "모든 것은 프로젝트에 속합니다. 어느 프로젝트인지는 project 인자 → 폴더의 .dayline.json → "
        "환경변수 DAYLINE_PROJECT → 내 프로젝트가 하나뿐이면 그것 순서로 정합니다. "
        "사용자가 다른 프로젝트를 말했을 때만 project 를 넘기세요(my_projects 로 주소 확인). "
        "사용자가 한 일을 말하면 my_tasks 로 내 할 일을 보고 가장 맞는 할 일 · 메모 초안을 만들어 보여 주고, "
        '"만들어" 승인 후에만 쓰기 도구를 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요. '
        "맞는 할 일이 없으면 새 할 일 추가를 제안하세요. "
        '논의 쓰기(올리기 · 투표 · 댓글 · 닫기 · 다시 열기 · 고치기)도 초안을 보여 주고 "만들어" 승인 후 호출하고, '
        "논의는 D4 처럼 가리킵니다."
    ),
)


def _cwd() -> Path:
    """프로젝트 설정 파일을 찾기 시작할 폴더 (테스트에서 갈아 끼운다)."""
    return Path.cwd()


def _resolve(project: str) -> str:
    """어느 프로젝트인지 정한다. 못 정하면 ProjectUnknown / ConfigError (DB 쓰기 전에)."""
    return session.resolve(project, _cwd())


def _call(project: str, name: str, **args: Any) -> dict:
    """프로젝트를 정해 DB 함수를 부르고 {"project": …, "result": …} 로 감싼다."""
    slug = _resolve(project)
    return session.wrap(slug, common.rpc(name, p_project=slug, **args))


def _blank_to_none(v: Any) -> Any:
    """빈 값 · 0 은 '안 바꿈' → null"""
    return None if v in ("", 0, None) else v


# ---------- 조회 ----------

@server.tool(title="내_프로젝트", annotations=READ)
def my_projects(project: str = "") -> dict:
    """[내_프로젝트] 내가 속한 프로젝트 목록(주소 slug · 이름 · 내 직군 · 관리자 여부)과
    지금 정해진 프로젝트(current)와 그 출처(source: argument | file | env | only | none)."""
    items = session.list_projects(fresh=True)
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
    found = session.find(slug, session.list_projects()) if slug else None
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


# ---------- 논의 ----------
# DB 함수(mylog_*)에는 기본값이 없으므로 모든 인자를 이름으로 보낸다(안 쓰는 것은 null).
# 논의 지우기는 MCP 에 넣지 않는다(웹에서 확인 창을 거쳐서만).

def _did(no: Any) -> str:
    return f"D{no}"


@server.tool(title="논의_올리기", annotations=WRITE)
def open_discussion(title: str, kind: str = "하나", options: list[str] = [], body: str = "", due_date: str = "",
                    task_no: int = 0, slack_url: str = "", project: str = "") -> dict:
    """[논의_올리기] 이 프로젝트에 논의를 올립니다. 제목 1~100자, 내용 1000자까지.

    - kind: '의견'(투표 없음) / '찬반'(동의 · 비동의 · 보류 자동) / '하나'(하나 고르기) / '여러개'(여러 개 고르기).
    - options: '하나' · '여러개' 일 때 선택지 2~8개(각 1~40자, 겹치면 안 됨). 다른 방식이면 쓰지 않습니다.
    - due_date: 마감 YYYY-MM-DD(그날 23:59 한국 시간까지). 비우면 마감 없음.
    - task_no: 연결할 할 일 번호(0 = 없음). slack_url: https://….slack.com/ 대화 링크(비우면 없음).
    반환 result: {id: "D4", no, title}.

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    if kind not in DISCUSSION_KINDS:  # DB 부르기 전에
        raise ValueError(f"kind 는 {' / '.join(DISCUSSION_KINDS)} 중 하나여야 합니다. 받은 값: {kind!r}")
    out = _call(
        project,
        "mylog_open_discussion",
        p_title=title,
        p_kind=kind,
        p_options=list(options) or None,
        p_body=body,
        p_due=_blank_to_none(due_date),
        p_task_no=_blank_to_none(task_no),
        p_slack_url=_blank_to_none(slack_url),
    )
    out["result"] = {"id": _did(out["result"]["no"]), **out["result"]}
    return out


@server.tool(title="논의_수정", annotations=WRITE)
def update_discussion(no: int, title: str = "", body: str = "", due_date: str = "", clear_due: bool = False,
                      options: list[str] = [], project: str = "") -> dict:
    """[논의_수정] 열려 있는 논의(번호 no, D4 면 4)의 제목 · 내용 · 마감(YYYY-MM-DD) · 선택지를 바꿉니다.
    빈 값은 그대로 둡니다. clear_due=True 면 마감을 없앱니다(due_date 와 함께 쓸 수 없음).
    선택지는 '하나' · '여러개' 논의에서 아직 표가 없을 때만 바꿀 수 있습니다. 올린 사람 · 관리자만.

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    if clear_due and due_date:
        raise ValueError("due_date 와 clear_due 는 함께 쓸 수 없습니다.")
    patch: dict[str, Any] = {}
    if title:
        patch["title"] = title
    if body:
        patch["body"] = body
    if clear_due:
        patch["due"] = None  # JSON null = 마감 없앰
    elif due_date:
        patch["due"] = due_date
    if options:
        patch["options"] = list(options)
    if not patch:  # DB 부르기 전에
        raise ValueError("바꿀 내용이 없습니다.")
    out = _call(project, "mylog_update_discussion", p_no=no, p_patch=patch)
    out["result"] = f"{_did(no)} 을 고쳤습니다."
    return out


@server.tool(title="투표", annotations=WRITE)
def vote(no: int, choices: list[str], project: str = "") -> dict:
    """[투표] 논의(번호 no)에 내 표를 넣습니다. choices 는 선택지 이름(대소문자 · 앞뒤 공백 무시).
    '하나' · '찬반' 은 1개, '여러개' 는 여러 개. 다시 부르면 내 표를 바꾸고, 빈 목록이면 내 표를 취소합니다.
    반환 result: {id: "D4", no, options: [{label, votes, mine}]}.

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    out = _call(project, "mylog_vote", p_no=no, p_choices=list(choices))
    out["result"] = {"id": _did(out["result"]["no"]), **out["result"]}
    return out


@server.tool(title="댓글", annotations=WRITE)
def comment(no: int, body: str, project: str = "") -> dict:
    """[댓글] 논의(번호 no)에 댓글을 내 이름으로 답니다(1~1000자, 닫힌 논의에는 못 담). 반환 result: {id(댓글 id), discussion: "D4"}.

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    out = _call(project, "mylog_comment", p_no=no, p_body=body)
    out["result"] = {**out["result"], "discussion": _did(no)}
    return out


@server.tool(title="댓글_수정", annotations=WRITE)
def update_comment(comment_id: int, body: str, project: str = "") -> dict:
    """[댓글_수정] 내 댓글(comment_id)의 내용을 바꿉니다(1~1000자).

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    out = _call(project, "mylog_update_comment", p_id=comment_id, p_body=body)
    out["result"] = f"댓글 {comment_id} 을 고쳤습니다."
    return out


@server.tool(title="댓글_삭제", annotations=DELETE)
def delete_comment(comment_id: int, project: str = "") -> dict:
    """[댓글_삭제] 댓글(comment_id)을 지웁니다. 내 댓글만(관리자는 남의 댓글도).

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    out = _call(project, "mylog_delete_comment", p_id=comment_id)
    out["result"] = f"댓글 {comment_id} 을 지웠습니다."
    return out


@server.tool(title="논의_닫기", annotations=WRITE)
def close_discussion(no: int, conclusion: str, project: str = "") -> dict:
    """[논의_닫기] 논의(번호 no)에 결론(1~200자)을 적고 닫습니다. 올린 사람 · 관리자만.

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    out = _call(project, "mylog_close_discussion", p_no=no, p_conclusion=conclusion)
    out["result"] = f"{_did(no)} 에 결론을 적고 닫았습니다."
    return out


@server.tool(title="논의_다시열기", annotations=WRITE)
def reopen_discussion(no: int, due_date: str = "", no_due: bool = False, project: str = "") -> dict:
    """[논의_다시열기] 닫힌 논의(번호 no)를 다시 엽니다(결론은 지워집니다). 올린 사람 · 관리자만.
    due_date(YYYY-MM-DD) = 새 마감, no_due=True = 마감 없앰, 둘 다 비우면 마감 그대로(이미 지났으면 거절).

    실행 전에 사용자에게 초안을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요. 초안 맨 앞에 [프로젝트 이름] 을 적어 보여 주세요.
    """
    if no_due and due_date:
        raise ValueError("due_date 와 no_due 는 함께 쓸 수 없습니다.")
    out = _call(project, "mylog_reopen_discussion", p_no=no, p_due=_blank_to_none(due_date), p_no_due=bool(no_due))
    out["result"] = f"{_did(no)} 을 다시 열었습니다."
    return out


if __name__ == "__main__":
    server.run()  # 기본값 stdio
