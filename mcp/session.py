"""MCP 서버 공통: 내 프로젝트 목록 · 프로젝트 정하기 · 결과 감싸기 (team · mylog).

- 내 프로젝트 목록(mylog_projects)은 표시 이름용으로 PROJECTS_TTL 초 동안 재사용한다.
- '하나뿐이면 그것' 판단은 늘 새 목록으로 한다 (막 참여한 프로젝트를 놓치지 않게).
- 결과는 {"project": {slug, name}, "result": …} 로 감싼다.
"""

import os
import time
from pathlib import Path
from typing import Any

import common
import project as proj

PROJECTS_TTL = 60  # 초. 내 프로젝트 목록을 이만큼 재사용한다

_projects_cache: dict[str, Any] = {}


def list_projects(fresh: bool = False) -> list[dict]:
    """내 프로젝트 목록. 한 번 부른 목록은 PROJECTS_TTL 초 동안 재사용한다."""
    now = time.monotonic()
    if not fresh and "items" in _projects_cache and now - _projects_cache["at"] < PROJECTS_TTL:
        return _projects_cache["items"]
    items = common.rpc("mylog_projects") or []
    _projects_cache.update(items=items, at=now)
    return items


def resolve(project: str, cwd: Path) -> str:
    """어느 프로젝트인지 정한다. 못 정하면 ProjectUnknown / ConfigError (DB 함수를 부르기 전에).

    '하나뿐이면 그것' 판단은 캐시가 아닌 새 목록으로 한다.
    """
    return proj.resolve(project, cwd, os.environ, lambda: list_projects(fresh=True))


def find(slug: str, items: list[dict]) -> dict | None:
    return next((p for p in items if p.get("slug") == slug), None)


def info(slug: str) -> dict:
    """결과에 붙일 {slug, name}. 목록에 없으면 한 번 새로 받아 본다.

    DB 함수를 부른 뒤에 쓰므로 실패해도 오류를 내지 않는다(이미 기록됐는데 실패로 보여 다시 쓰지 않게).
    """
    try:
        found = find(slug, list_projects()) or find(slug, list_projects(fresh=True))
    except Exception:  # 이름은 표시용일 뿐이다
        found = None
    return {"slug": slug, "name": found.get("name") if found else slug}


def wrap(slug: str, result: Any) -> dict:
    """{"project": {slug, name}, "result": result}"""
    return {"project": info(slug), "result": result}
