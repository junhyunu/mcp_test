"""어느 프로젝트에 기록할지 정한다 (team · mylog 공통).

정하는 순서:
  1. 도구에 넘긴 project 인자
  2. 폴더 설정 파일 .dayline.json — 지금 폴더에서 위로 올라가며 찾는다
  3. 환경변수 DAYLINE_PROJECT
  4. 내 프로젝트가 하나뿐이면 그것
  5. 그래도 모르면 내 프로젝트 목록과 함께 ProjectUnknown

파일 · 환경변수가 잘못돼 있으면 다음 순서로 넘어가지 않고 ConfigError 로 멈춘다
(엉뚱한 프로젝트에 기록하지 않게).
"""

import json
import re
import unicodedata
from pathlib import Path
from typing import Callable, Mapping

CONFIG_NAME = ".dayline.json"
ENV_NAME = "DAYLINE_PROJECT"
SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$")
BAD_SLUG = "프로젝트 주소는 영문 소문자 · 숫자 · - 만 씁니다 (3~30자, - 로 시작 · 끝나지 않음)"


class ProjectUnknown(RuntimeError):
    """어느 프로젝트인지 정할 수 없을 때. 문구에 내 프로젝트 목록이 들어간다."""


class ConfigError(RuntimeError):
    """.dayline.json · DAYLINE_PROJECT 가 잘못됐을 때. 다음 순서로 넘어가지 않는다."""


def is_slug(value: str) -> bool:
    return bool(SLUG_RE.match(value))


def looks_like_key(value: str) -> bool:
    """값 어디에든 dlk_ 가 들어 있으면 키일 수 있다 (앞 공백 · 따옴표 · 'DAYLINE_KEY=' · 보이지 않는 문자 포함)."""
    visible = "".join(ch for ch in value if unicodedata.category(ch) != "Cf")
    return "dlk_" in visible.lower()


def describe(value: str) -> str:
    """오류 문구에 붙일 '받은 값' 설명. 키일 수 있으면 값을 싣지 않는다. 그 밖에는 repr 로 감싸 보여 준다."""
    if looks_like_key(value):
        return "받은 값은 Claude 연결 키처럼 보여 표시하지 않습니다"
    return f"받은 값: {value!r}"


def find_config(start: Path) -> Path | None:
    """start 폴더부터 위로 올라가며 .dayline.json 을 찾는다."""
    start = Path(start).resolve()
    for folder in (start, *start.parents):
        candidate = folder / CONFIG_NAME
        if candidate.exists():  # 파일이 아니면 read_config 가 ConfigError 로 멈춘다
            return candidate
    return None


def read_config(path: Path) -> str:
    """.dayline.json 의 project 값을 읽는다. 잘못돼 있으면 ConfigError."""
    if not path.is_file():
        raise ConfigError(f"{path}: 파일이 아닙니다. {CONFIG_NAME} 은 파일이어야 합니다.")
    try:
        text = path.read_text(encoding="utf-8-sig")
    except UnicodeDecodeError:
        raise ConfigError(f"{path}: UTF-8 로 저장하세요.") from None
    except OSError as e:
        raise ConfigError(f"{path}: 파일을 읽을 수 없습니다 ({e.strerror or e}).") from None
    try:
        data = json.loads(text)
    except ValueError:
        raise ConfigError(f"{path}: JSON 이 아닙니다. 예: {{ \"project\": \"dayline\" }}") from None
    value = data.get("project") if isinstance(data, dict) else None
    if not isinstance(value, str) or not value:
        raise ConfigError(f'{path}: "project" 값이 없습니다. 예: {{ "project": "dayline" }}')
    if not is_slug(value):
        raise ConfigError(f"{path}: {BAD_SLUG}. {describe(value)}.")
    return value


def unknown_message(projects: list[dict], prefix: str = "") -> str:
    head = (
        f"{prefix}어느 프로젝트인지 알 수 없습니다. "
        f"project 를 지정하거나 이 폴더에 {CONFIG_NAME} 을 두세요. "
    )
    if not projects:
        return head + "참여한 프로젝트가 없습니다. 팀 현황 페이지에서 프로젝트를 만들거나 초대를 받으세요."
    listing = ", ".join(f"{p.get('slug')} ({p.get('name')})" for p in projects)
    return head + f"내 프로젝트: {listing}"


def resolve_with_source(
    explicit: str,
    cwd: Path,
    env: Mapping[str, str],
    list_projects: Callable[[], list[dict]],
) -> tuple[str, str]:
    """(slug, 출처) 를 돌려준다. 출처는 argument | file | env | only."""
    explicit = (explicit or "").strip()
    if explicit:
        if is_slug(explicit):
            return explicit, "argument"
        # 사람이 말한 이름일 수 있으니 목록을 보여 주고 고르게 한다 (대문자도 바꾸지 않고 묻는다)
        raise ProjectUnknown(
            unknown_message(list_projects(), f"project 인자가 프로젝트 주소가 아닙니다 ({describe(explicit)}). ")
        )

    config = find_config(cwd)
    if config is not None:
        return read_config(config), "file"

    from_env = (env.get(ENV_NAME) or "").strip()
    if from_env:
        if not is_slug(from_env):
            raise ConfigError(f"환경변수 {ENV_NAME}: {BAD_SLUG}. {describe(from_env)}.")
        return from_env, "env"

    projects = list_projects()
    if len(projects) == 1:
        return projects[0]["slug"], "only"
    raise ProjectUnknown(unknown_message(projects))


def resolve(
    explicit: str,
    cwd: Path,
    env: Mapping[str, str],
    list_projects: Callable[[], list[dict]],
) -> str:
    """어느 프로젝트인지 정해 slug 를 돌려준다. list_projects 는 4 · 5 단계에서만 부른다."""
    return resolve_with_source(explicit, cwd, env, list_projects)[0]
