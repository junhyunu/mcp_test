"""spaceLog 팀 현황 MCP 서버 (읽기 전용).

Supabase DB(members · tasks · work_logs)와 docs/*.md 를 읽어서
누가 어떤 일을 맡았고, 얼마나 했는지 알려 준다.

실행: python mcp/team_server.py   (stdio 방식, 멈춰 있으면 정상)
필요한 환경변수: SUPABASE_URL, SUPABASE_ANON_KEY
"""

import os
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import httpx  # mcp 를 설치하면 같이 깔리는 HTTP 라이브러리
from mcp.server.mcpserver import MCPServer  # mcp 2.x 의 서버 클래스 (1.x 의 FastMCP)
from mcp.types import ToolAnnotations

# 이 파이썬 파일 위치 기준으로 경로를 잡는다 (어디서 실행해도 같은 docs 폴더)
ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"

KST = timezone(timedelta(hours=9))  # 한국 시간
STATUSES = ("할 일", "진행 중", "완료")
READ_ONLY = ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False)

server = MCPServer(
    name="team",
    instructions=(
        "spaceLog 팀의 할 일 · 진행률 · 팀원별 작업량 · 기획 문서를 조회하는 읽기 전용 도구입니다. "
        "데이터를 바꾸는 도구는 없습니다. 결과에 없는 내용은 지어내지 마세요."
    ),
)


# ---------- Supabase 읽기 도우미 ----------

def _select(table: str, params: dict | None = None) -> list[dict]:
    """Supabase REST API 로 테이블을 읽는다 (GET 만 사용 = 읽기 전용)."""
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_ANON_KEY", "")
    if not url or not key:
        raise RuntimeError("환경변수 SUPABASE_URL / SUPABASE_ANON_KEY 가 설정되지 않았습니다.")
    resp = httpx.get(
        f"{url}/rest/v1/{table}",
        params=params or {},
        headers={"apikey": key, "Authorization": f"Bearer {key}"},
        timeout=10,
    )
    resp.raise_for_status()  # 4xx·5xx 면 에러로 알려 준다
    return resp.json()


def _today() -> date:
    return datetime.now(KST).date()


# ---------- 도구 1: 할 일 보기 ----------

@server.tool(title="할일_보기", annotations=READ_ONLY)
def list_tasks(assignee: str = "", status: str = "") -> list[dict]:
    """[할일_보기] spaceLog 팀의 할 일 목록을 보여 줍니다.

    - assignee: 담당자 깃허브 아이디 (예: dev-minjun). 비우면 전체.
    - status: '할 일' / '진행 중' / '완료' 중 하나. 비우면 전체.
    반환: 번호 · 할 일 · 직군 · 담당자 · 상태 · 마감. 맞는 게 없으면 빈 목록.
    """
    params = {"select": "id,title,role,assignee,status,due_date", "order": "id"}
    if assignee.strip():
        params["assignee"] = f"eq.{assignee.strip()}"
    if status.strip():
        if status.strip() not in STATUSES:
            return []  # 없는 상태값이면 에러 대신 빈 목록
        params["status"] = f"eq.{status.strip()}"
    rows = _select("tasks", params)
    return [
        {"번호": r["id"], "할 일": r["title"], "직군": r["role"],
         "담당자": r["assignee"] or "(미배정)", "상태": r["status"], "마감": r["due_date"]}
        for r in rows
    ]


# ---------- 도구 2: 진행률 ----------

@server.tool(title="진행률", annotations=READ_ONLY)
def progress() -> dict:
    """[진행률] 직군별(개발·디자인·PO·마케팅) 완료 수 / 전체 수와 팀 전체 진행률(%)을 보여 줍니다."""
    rows = _select("tasks", {"select": "role,status"})
    by_role: dict[str, list[int]] = defaultdict(lambda: [0, 0])  # [완료, 전체]
    for r in rows:
        by_role[r["role"]][1] += 1
        if r["status"] == "완료":
            by_role[r["role"]][0] += 1
    done = sum(v[0] for v in by_role.values())
    total = sum(v[1] for v in by_role.values())
    return {
        "직군별": [
            {"직군": role, "완료": d, "전체": t, "진행률(%)": round(d / t * 100, 1)}
            for role, (d, t) in sorted(by_role.items())
        ],
        "전체": {"완료": done, "전체": total,
                 "진행률(%)": round(done / total * 100, 1) if total else 0.0},
    }


# ---------- 도구 3: 팀원 현황 (누가 얼마나 했나) ----------

@server.tool(title="팀원_현황", annotations=READ_ONLY)
def member_status(days: int = 0) -> list[dict]:
    """[팀원_현황] 팀원별로 맡은 일 수 · 완료 수 · 작업 시간 합계 · 작업 기록 횟수 · 마지막 활동일을 보여 줍니다.

    - days: 최근 며칠 동안의 작업 기록만 셀지 (예: 7 = 최근 일주일). 0 이면 전체 기간.
    맡은 일 · 완료 수는 기간과 상관없이 현재 기준입니다. 작업 시간 순으로 정렬합니다.
    """
    members = _select("members", {"select": "github_id,name,role"})
    tasks = _select("tasks", {"select": "assignee,status"})
    log_params = {"select": "member,hours,logged_at"}
    if days > 0:
        since = datetime.now(KST) - timedelta(days=days)
        log_params["logged_at"] = f"gte.{since.isoformat()}"
    logs = _select("work_logs", log_params)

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
            "작업 시간(h)": round(sum(float(l["hours"]) for l in my_logs), 1),
            "작업 기록 수": len(my_logs),
            "마지막 활동": last[:10] if last else None,
        })
    return sorted(result, key=lambda r: r["작업 시간(h)"], reverse=True)


# ---------- 도구 4: 마감 임박 ----------

@server.tool(title="마감_임박", annotations=READ_ONLY)
def due_soon(days: int = 7) -> list[dict]:
    """[마감_임박] 오늘부터 N일 안에 마감인, 아직 완료되지 않은 할 일을 마감 순으로 보여 줍니다.

    - days: 며칠 안까지 볼지 (기본 7). 이미 마감이 지난 미완료 일도 '지남'으로 함께 보여 줍니다.
    """
    today = _today()
    limit = today + timedelta(days=max(days, 0))
    rows = _select("tasks", {
        "select": "id,title,role,assignee,status,due_date",
        "status": "neq.완료",
        "due_date": f"lte.{limit.isoformat()}",
        "order": "due_date",
    })
    out = []
    for r in rows:
        left = (date.fromisoformat(r["due_date"]) - today).days
        out.append({"번호": r["id"], "할 일": r["title"], "담당자": r["assignee"] or "(미배정)",
                    "상태": r["status"], "마감": r["due_date"],
                    "남은 날": "지남" if left < 0 else f"D-{left}"})
    return out


# ---------- 도구 5: 문서 찾기 ----------

@server.tool(title="문서_찾기", annotations=READ_ONLY)
def search_docs(keyword: str) -> list[dict]:
    """[문서_찾기] docs 폴더의 기획서 · 회의록(.md)에서 키워드가 들어간 줄을 찾습니다.

    - keyword: 찾을 단어 (대소문자 무시).
    반환: 파일 이름 · 줄 번호 · 그 줄 내용 (최대 30개).
    """
    kw = keyword.strip().lower()
    if not kw or not DOCS_DIR.is_dir():
        return []
    hits = []
    for path in sorted(DOCS_DIR.glob("*.md")):
        for no, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), start=1):
            if kw in line.lower():
                hits.append({"파일": path.name, "줄": no, "내용": line.strip()})
                if len(hits) >= 30:
                    return hits
    return hits


if __name__ == "__main__":
    server.run()  # 기본값 stdio
