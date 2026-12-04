"""DayLine MCP 서버 공통 도우미 (team · mylog).

개인 키(DAYLINE_KEY)로 Supabase DB 함수를 부른다.
키는 요청 본문의 p_key 로만 보내고, 주소 · 오류 문구에는 넣지 않는다.
"""

import os
from typing import Any

import httpx

NO_KEY = (
    "Claude 연결 키가 없습니다. 팀 현황 페이지 > 내 정보 > Claude 연결 키에서 발급해 "
    "DAYLINE_KEY 환경변수에 등록하세요."
)
NO_SUPABASE = "환경변수 SUPABASE_URL / SUPABASE_ANON_KEY 가 설정되지 않았습니다."


def client() -> httpx.Client:
    """HTTP 클라이언트. 테스트는 이것을 갈아 끼운다."""
    return httpx.Client(timeout=10)


def rpc(name: str, **args: Any) -> Any:
    """DB 함수 public.<name> 을 부른다. 키는 p_key 로만 보내고 오류 문구에는 넣지 않는다."""
    key = os.environ.get("DAYLINE_KEY", "").strip()
    if not key:
        raise RuntimeError(NO_KEY)
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    anon = os.environ.get("SUPABASE_ANON_KEY", "")
    if not url or not anon:
        raise RuntimeError(NO_SUPABASE)

    with client() as c:
        resp = c.post(
            f"{url}/rest/v1/rpc/{name}",
            json={"p_key": key, **args},
            headers={"apikey": anon, "Authorization": f"Bearer {anon}"},
        )
    if resp.status_code >= 400:
        try:
            body = resp.json()
            message = body.get("message") if isinstance(body, dict) else None
        except ValueError:
            message = None
        if not isinstance(message, str) or key in message:
            message = None
        raise RuntimeError(message or f"요청이 실패했습니다 (HTTP {resp.status_code}).")
    return resp.json() if resp.content else None
