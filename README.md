# DayLine · 팀 현황

가입한 사람이 **프로젝트**를 만들고 팀원을 초대해, 프로젝트마다 따로 할 일 · 작업 기록을 관리하는 팀 현황 웹앱과,
Claude 가 지금 프로젝트의 팀 현황을 읽고(team) 내 기록을 대신 남기는(mylog) MCP 서버.

- 한 사람이 여러 프로젝트에 속할 수 있다. 프로젝트의 데이터는 **그 프로젝트 팀원에게만** 보인다 (DB 의 RLS 가 막는다).
- **논의**: 팀원이 안건을 올려 의견을 나누고 투표해 결론을 낸다. 투표 방식은 의견만 · 찬반 · 하나 고르기 · 여러 개 고르기, 마감일을 둘 수 있고, 결론을 적어 닫는다. 상단 "논의" 에 투표할 게 남았으면 배지가 뜨고, 대시보드에 "투표 기다리는 논의" 카드가 나온다. 논의는 `D4` 로 가리킨다.
- 초대는 **링크** 또는 **깃허브 아이디 · 이메일 지정**. 로그인은 이메일 · 비밀번호 또는 **구글**.

## 구조
```
web/                     ← 팀 현황 웹앱 (Next.js 16 · Supabase Auth · Vercel 배포)
mcp/team_server.py       ← team MCP: 지금 프로젝트 현황 조회 (읽기 전용, 개인 키)
mcp/mylog_server.py      ← mylog MCP: 내 할 일 · 작업 기록 쓰기 (개인 키, 본인 것만)
mcp/project.py           ← 어느 프로젝트인지 정하기 (아래 "프로젝트 정하는 순서")
supabase/                ← DB 변경 SQL · 권한 테스트 · 데모 데이터 (SQL Editor 에서 실행)
.mcp.json                ← MCP 등록 (team · mylog, 이 폴더에서만. 어디서든 쓰려면 실행 방법 4번)
.dayline.json            ← 이 폴더의 프로젝트 { "project": "dayline" } (비밀 아님, 커밋해서 같이 씀)
CLAUDE.md                ← AI 규칙
docs/                    ← 기획서 · 회의록 (문서_찾기 대상), docs/superpowers/ 설계 · 계획
docs/구글_로그인_설정.md   ← 구글 로그인 켜는 순서 (사람이 하는 설정)
Supabase DB              ← members(계정 프로필) · projects · project_members · invite_links · invitations
                           · tasks · work_logs (+ project_id) · api_keys
```

| 테이블 | 내용 |
|---|---|
| `members` | 계정 프로필 (깃허브 아이디 · 이름 · 기본 직군). 계정당 1줄 |
| `projects` | 프로젝트 (주소 slug · 이름 · 설명). slug 는 영문 소문자 · 숫자 · `-` 3~30자, 못 바꿈 |
| `project_members` | 프로젝트 팀원 (이 프로젝트에서의 직군 · 관리자 · 나감 · 내보냄) |
| `invite_links` | 초대 링크 (프로젝트당 살아 있는 것 1개, 기간 1 · 7 · 30일) |
| `invitations` | 지정 초대 (깃허브 아이디 또는 이메일, 대기 · 수락 · 거절 · 취소) |
| `tasks` · `work_logs` | 할 일 · 작업 기록. 모두 한 프로젝트에 속한다. 할 일은 **프로젝트 안 번호 `no`** (`#01`…) |
| `api_keys` | Claude 연결 키 (사람당, sha256 만 저장) |

### supabase/ 파일 (실행 순서)
| 파일 | 하는 일 · 실행 |
|---|---|
| `2026-12-02_multi_project_1_schema.sql` | 1. 새 테이블 · 권한 · 웹용 함수 · 기존 데이터를 `dayline` 프로젝트로 옮기기 (삭제 포함 → 사람이 실행) |
| `2026-12-02_multi_project_2_keys.sql` | 2. 키로 부르는 함수(mylog · team)에 프로젝트 지정 (1 바로 뒤에, 사람이 실행) |
| `2026-12-02_multi_project_4_counts.sql` | 4. 내 프로젝트 카드 "진행 중" 수 · 받은 초대 팀원 수 (지우는 것 없음) |
| `2026-12-03_discussions_1_schema.sql` | 논의 테이블 · 권한 · 웹용 함수 (삭제 포함 → 사람이 SQL Editor 에서 실행) |
| `2026-12-03_discussions_2_keys.sql` | 키로 부르는 논의 함수(mylog · team), 팀원 내보내기(`remove_member`)가 표 · 댓글도 지우게 바꿈 (1 바로 뒤에, 사람이 실행) |
| `tests/discussions_test.sql` | 논의 권한 · 투표 테스트 (성공: `ERROR: ALL_TESTS_PASSED`) |
| `tests/multi_project_test.sql` | 프로젝트 격리 · 권한 테스트 (성공: `ERROR: ALL_TESTS_PASSED`, 일부러 되돌림) |
| `demo/2026-12-02_demo_project.sql` | 데모 프로젝트 넣기 (아래 "데모") |
| `demo/2026-12-02_demo_project_remove.sql` | 데모 프로젝트 지우기 (삭제 포함 → 사람이 실행) |

- 1 · 2 를 실행하는 순간 옛 웹 · 옛 MCP 서버는 동작하지 않는다. 새 코드와 같이 나가야 한다 (팀원은 레포를 새로 받으면 됨).
- 논의는 1 → 2 → `discussions_test.sql` 순서로 **사람이 SQL Editor 에서** 실행한다 (함수에 delete 가 들어 있어서). `multi_project_test.sql` 도 논의 추가에 맞게 고쳐 두었다.
- 그 앞의 `2026-11-*` 파일은 이전 변경 기록이다.

## 웹앱 (web/)
| 주소 | 화면 |
|---|---|
| `/` | 로그인 전: 랜딩 · 로그인 후: `/projects` 로 |
| `/login` | 로그인 / 가입 (이메일 · 비밀번호, **Google로 계속하기**). `next=` 로 돌아갈 곳 기억 |
| `/forgot` | 비밀번호 재설정 메일 보내기 |
| `/reset-password` | 새 비밀번호 정하기 (메일 링크로 옴) |
| `/welcome` | 프로필 등록 (깃허브 아이디 · 이름 · 기본 직군). 등록 전에는 어디로 가든 여기로 |
| `/projects` | 내 프로젝트 카드 · 프로젝트 추가 · 받은 초대 (참여 · 거절) |
| `/p/<slug>` | 프로젝트 대시보드 (내 오늘 · 진행률 · 마감 임박 · 팀 할 일 · 최근 기록) |
| `/p/<slug>/members` | 팀원 · 초대 (보기는 팀원 모두, 초대 · 내보내기 · 관리자 지정은 관리자). 관리자에게는 "관리" 화면: 팀원 · 할 일 · 작업 기록 탭 (`?tab=tasks` · `?tab=logs`, 모든 할 일 · 기록 추가 · 수정 · 삭제) |
| `/p/<slug>/discuss` · `/new` · `/<no>` | 논의 목록 · 새 논의 · 논의 보기 (투표 · 댓글 · 결론으로 닫기) |
| `/p/<slug>/settings` | 프로젝트 정보 · Claude 연결(`.dayline.json` 복사) · 내 직군 · 나가기 · (관리자) 삭제 |
| `/p/<slug>/admin` | 옛 주소: (관리자) `/p/<slug>/members?tab=tasks` 로 보낸다. 관리자가 아니면 찾을 수 없음 |
| `/join/<code>` | 초대 링크 → 직군 고르고 참여 |
| `/settings` | 내 계정 (이름 · 깃허브 아이디 · 기본 직군) |
| `/settings/keys` | Claude 연결 키 발급 · 폐기 |

- 로그인 안 한 채 `/projects` · `/p/…` · `/settings…` 로 오면 `/login?next=…` 로 간다. 로그인 · 가입 확인 뒤 그 화면으로 돌아온다.
- 내가 팀원이 아닌 `/p/<slug>` 는 없는 프로젝트와 똑같이 "찾을 수 없어요".
- 옛 `/admin` 은 `/projects` 로 보낸다. 비로그인 공개 보기는 없다.
- 실행: `cd web && npm install && npm run dev` (`web/.env.local` 에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
- 배포: Vercel 에서 이 레포 Import → Root Directory `web` → 환경변수 2개
- 구글 로그인: [`docs/구글_로그인_설정.md`](docs/구글_로그인_설정.md) 순서대로 사람이 설정 (그 전에는 구글 버튼만 안 되고 이메일 로그인은 된다)

## 권한 (RLS — DB 가 직접 검사)
| | 보기 | 추가 | 수정 | 삭제 |
|---|---|---|---|---|
| 프로젝트 | 그 팀원 | 프로필 등록한 누구나 (만든 사람 = 관리자) | 그 관리자 (이름 · 설명) | 그 관리자 |
| 팀원 목록 | 그 팀원 | 초대 수락 · 링크 참여로만 | 내 직군은 나, 남의 직군 · 관리자 지정은 관리자 | 나가기는 본인, 내보내기는 관리자 |
| 할 일 | 그 팀원 | 담당자 = 나 | 내 것 | 내 것 (남의 기록이 붙어 있으면 관리자만) |
| 작업 기록 | 그 팀원 | 내 이름으로 | 내 것 | 내 것 |
| 초대 링크 | 그 관리자 | 그 관리자 | 폐기: 그 관리자 | — |
| 지정 초대 | 그 관리자 + 초대받은 본인 | 그 관리자 | 수락 · 거절: 본인 / 취소: 관리자 | — |
| 프로젝트 관리자 | 위 전부를 **그 프로젝트 안에서** | | | |
| 비로그인 | ❌ | ❌ | ❌ | ❌ |

- 관리자는 프로젝트마다 따로, 여러 명일 수 있다. 링크 · 초대로 들어온 사람은 일반 팀원 → 관리자가 `/p/<slug>/members` 에서 지정.
- 프로젝트에는 관리자가 **항상 1명 이상**. 마지막 관리자는 나가거나 관리자를 내려놓을 수 없다 (다른 사람을 관리자로 올리거나 프로젝트를 삭제).
- 나간 사람은 팀원이 아니다 (그 프로젝트를 못 봄). 할 일 · 기록은 남고, 다시 들어오면 이어진다.
- 관리자가 **내보낸 사람은 초대 링크로 다시 들어올 수 없다.** 관리자가 아이디 · 이메일로 다시 초대해 수락해야 한다. 스스로 나간 사람은 링크로 돌아올 수 있다.
- 내보낼 때 "이 프로젝트의 할 일 · 기록도 지우기"를 고르면: 그 사람 기록과, 남의 기록이 없는 할 일을 지운다. 남의 기록이 붙은 할 일은 담당자만 비우고 남긴다.
- 초대
  - **링크**: 가진 사람은 누구나 참여. 프로젝트당 1개, 새로 만들면 앞의 것은 폐기. 만료 · 폐기된 링크로는 못 들어온다.
  - **깃허브 아이디**: 초대하는 순간 그 아이디를 쓰는 **계정**에 묶인다 (뒤에 누가 그 아이디로 바꿔도 못 받음).
  - **이메일**: 그 이메일(확인된 이메일)로 로그인한 사람의 `/projects` 에 보인다. **메일은 보내지 않는다.**
  - 상대가 가입했는지와 상관없이 같은 안내가 나온다 (가입 여부를 캐낼 수 없게).
- 계정 프로필은 본인 + 나와 같은 프로젝트에 있는 사람에게만 보인다.
- 할 일의 직군은 담당자의 **그 프로젝트 직군**을 자동으로 따른다. 깃허브 아이디를 바꾸면 할 일 · 기록 · 키도 따라 바뀐다.
- 프로젝트 삭제는 되돌릴 수 없다 (이름을 그대로 입력해야 지워짐). 그 프로젝트의 할 일 · 기록 · 팀원 · 초대가 지워지고, 계정과 키는 남는다.
- DB 변경 · 테스트: `supabase/*.sql` 을 SQL Editor 에서 실행. 테스트 성공 표시는 `ERROR: ALL_TESTS_PASSED` (일부러 되돌림).

## MCP — 프로젝트 정하는 순서
team · mylog 모두 **개인 키(`DAYLINE_KEY`) 하나로 내가 속한 모든 프로젝트**에 닿는다. 어느 프로젝트인지는 이 순서로 정한다:
1. 도구에 넘긴 `project` 인자 ("졸업작품에 기록해 줘")
2. **`.dayline.json`** — 서버가 켜진 폴더에서 위로 올라가며 찾는다
3. 환경변수 `DAYLINE_PROJECT`
4. 내 프로젝트가 하나뿐이면 그것
5. 그래도 모르면 **기록하지 않고** 내 프로젝트 목록과 함께 "어느 프로젝트인지" 묻는 오류

- `.dayline.json` 은 코드 폴더 맨 위에 한 줄: `{ "project": "<slug>" }` (예: 이 레포는 `{ "project": "dayline" }`). `/p/<slug>/settings` 의 Claude 연결에서 복사할 수 있다.
- `.dayline.json` · `DAYLINE_PROJECT` 가 잘못됐거나 내 프로젝트가 아닌 곳을 가리키면 **다음 순서로 넘어가지 않고 멈춘다** (엉뚱한 프로젝트에 기록하지 않게).
- 결과에는 프로젝트 이름 · slug 가 같이 나온다. 없는 프로젝트와 내 것이 아닌 프로젝트는 같은 오류("없거나 내 프로젝트가 아닙니다").

## team 도구 (읽기 전용)
| 도구 | 하는 일 |
|---|---|
| 할일_보기 (`list_tasks`) | 담당자 · 상태로 할 일 거르기 |
| 진행률 (`progress`) | 직군별 · 전체 완료율 |
| 팀원_현황 (`member_status`) | 사람별 맡은 일 · 완료 · 작업 기록 수 · 마지막 활동 |
| 마감_임박 (`due_soon`) | N일 안 마감인 미완료 일 |
| 논의_목록 (`list_discussions`) | 논의 목록 (상태로 거르기) |
| 논의_보기 (`get_discussion`) | 논의 하나: 선택지 · 투표 결과 · 댓글 · 결론 (`no`) |
| 문서_찾기 (`search_docs`) | `docs/*.md` 키워드 검색 (`.dayline.json` 옆의 `docs/`, 없으면 이 레포의 `docs/`) |

- `search_docs` 를 뺀 여섯 도구는 선택 인자 `project` 를 받고, 내가 팀원인 프로젝트만 보여 준다.

## mylog 도구 (내 것만)
| 도구 | 하는 일 |
|---|---|
| `my_projects` | 내 프로젝트 목록 (slug · 이름 · 내 직군 · 관리자 여부) + 지금 정해진 프로젝트와 그 출처 |
| `whoami` · `my_tasks` · `my_logs` | 키 주인 · 지금 프로젝트 · 내 할 일 · 최근 내 기록 보기 |
| `add_task` · `update_task` · `delete_task` | 내 할 일 추가 · 수정 · 삭제 (할 일은 프로젝트 안 번호 `task_no`) |
| `log_work` · `update_log` · `delete_log` | 작업 기록 · 수정 · 삭제 (기록은 `log_id`) |
| `open_discussion` · `update_discussion` | 논의 올리기 · 수정 (논의는 `no`, `D4`) |
| `vote` · `comment` · `update_comment` · `delete_comment` | 투표 · 댓글 · 댓글 수정 · 삭제 (댓글은 `comment_id`) |
| `close_discussion` · `reopen_discussion` | 결론 적어 닫기 · 다시 열기 |

- 모든 도구가 선택 인자 `project` 를 받는다. 관리자 키여도 mylog 로는 본인 것만 다룬다.
- 논의 삭제 도구는 없다 (웹에서만).

Claude 에게 "오늘 로그인 화면 작업했어, 기록해 줘"라고 하면 `[프로젝트 이름]` 을 붙인 초안을 보여 주고, "만들어" 하면 등록한다.

> 도구 이름은 영어 — Claude API 가 도구 이름에 영문 · 숫자 · `_` · `-` 만 허용해서. 한국어 이름은 `title` 과 설명에.

## 실행 방법
1. `pip install mcp` (Mac: `pip3 install mcp`)
2. 환경변수 (키는 레포에 넣지 않기). **team · mylog 둘 다 `DAYLINE_KEY` 가 필요하다.**
   - **Windows** — PowerShell:
     ```
     setx SUPABASE_URL "https://<프로젝트ID>.supabase.co"
     setx SUPABASE_ANON_KEY "<publishable 키>"
     setx DAYLINE_KEY "<팀 현황 > 내 정보 > Claude 연결 키에서 발급한 키>"
     ```
     → VS Code 완전히 껐다 켜기
   - **Mac** — 터미널 (Mac 에는 보통 `python` 이 없고 `python3` 만 있어서 `DAYLINE_PYTHON` 도 넣는다):
     ```
     echo 'export SUPABASE_URL="https://<프로젝트ID>.supabase.co"' >> ~/.zshrc
     echo 'export SUPABASE_ANON_KEY="<publishable 키>"' >> ~/.zshrc
     echo 'export DAYLINE_KEY="<팀 현황 > 내 정보 > Claude 연결 키에서 발급한 키>"' >> ~/.zshrc
     echo 'export DAYLINE_PYTHON="python3"' >> ~/.zshrc
     ```
     → VS Code 를 Cmd+Q 로 완전히 종료했다 켜기
   - `.mcp.json` 은 `DAYLINE_PYTHON` 이 없으면 `python` 으로 서버를 켠다
   - (선택) `DAYLINE_PROJECT` 에 프로젝트 주소를 넣으면 `.dayline.json` 이 없는 폴더에서 그 프로젝트를 쓴다
3. 이 폴더에서 `claude` → team · mylog 서버 허용 → `/mcp` 에서 connected 확인
   - 여기까지 하면 **이 폴더(p2-team)를 열었을 때만** team · mylog 가 켜진다 (`.mcp.json` 은 프로젝트 설정이라서).
4. (선택) **어느 프로젝트에서든 쓰기** — github MCP 처럼 다른 폴더를 열어도 켜지게 내 계정 설정(user scope)에 등록한다.
   이 폴더(p2-team)에서 터미널을 열고 그대로 붙여넣기 (`$PWD` 가 지금 폴더의 절대경로로 바뀐다):
   - **Windows** — PowerShell:
     ```
     claude mcp add --scope user team -- python "$PWD/mcp/team_server.py"
     claude mcp add --scope user mylog -- python "$PWD/mcp/mylog_server.py"
     ```
   - **Mac** — 터미널:
     ```
     claude mcp add --scope user team -- python3 "$PWD/mcp/team_server.py"
     claude mcp add --scope user mylog -- python3 "$PWD/mcp/mylog_server.py"
     ```
   - 확인: 아무 다른 폴더에서 `claude mcp list` → `team` · `mylog` 가 `✔ Connected` 면 성공. 그다음 VS Code 껐다 켜기
   - `Failed to connect` 면 `pip install mcp` 한 파이썬이 아닌 것 → `python` 대신 그 파이썬의 전체 경로를 넣는다
     (Windows: `(Get-Command python).Source`, Mac: `which python3` 로 경로 확인)
   - 키는 등록 명령에 넣지 않는다. 2번의 환경변수를 서버가 그대로 읽는다
   - 레포 폴더를 옮기면 경로가 바뀌므로 지우고 다시 등록: `claude mcp remove --scope user team` (mylog 도 같이)
   - 문서_찾기는 그 폴더(위쪽 포함)의 `.dayline.json` 옆 `docs/` 를 찾고, `.dayline.json` 이 없으면 이 레포의 `docs/` 를 찾는다
5. **코드 폴더마다 `.dayline.json`** — 기록할 프로젝트의 코드 폴더 맨 위에 `{ "project": "<slug>" }` 를 두고 커밋한다 (비밀 아님).
   `<slug>` 는 `/p/<slug>/settings` → Claude 연결에서 복사. 이 레포에는 이미 `{ "project": "dayline" }` 이 있다.
6. 시험: `npx @modelcontextprotocol/inspector python mcp/mylog_server.py` (Mac 은 `python3`)
7. mylog 테스트: `python mcp/test_mylog_server.py -v` (Mac 은 `python3`)
   - MCP 테스트 전체 (team · mylog · 프로젝트 정하기): `python -W error -m unittest discover -s mcp -p "test_*.py" -v`
8. 웹 로그인 돌아올 주소: Supabase 대시보드 → Authentication → URL Configuration → **Redirect URLs** 에
   `http://localhost:3000/**` 와 `배포 주소/**` 를 **추가**한다 (가입 확인 · 구글 로그인 · 비밀번호 재설정이 여기로 돌아옴).
   - **Site URL 은 절대 바꾸지 않는다** — 같은 Supabase 를 쓰는 다른 앱과 공유된다. 이미 있는 다른 앱 주소도 지우지 않는다.
   - 구글 로그인까지 켜려면 [`docs/구글_로그인_설정.md`](docs/구글_로그인_설정.md)

## 안전장치
- team 서버는 DB 의 **읽기 전용(STABLE) 함수**(`team_*` · `mylog_projects`)만 부른다. 쓰기는 DB 가 막고, 키의 "마지막 사용" 시각도 건드리지 않는다
- mylog 는 DB 함수(`mylog_*`)만 부르고, DB 가 키 주인의 것 · 그 사람이 (나가지 않은) 팀원인 프로젝트만 다루게 막는다. 키 원문은 DB 에 저장하지 않고(sha256 만), 페이지에서 바로 폐기할 수 있다
- 키는 요청 본문(POST)으로만 보낸다. **주소 · 오류 문구에는 키를 싣지 않는다** (키처럼 보이는 값도 오류에 안 찍음)
- **프로젝트 격리는 RLS 가 강제**한다. 남의 프로젝트의 할 일 · 기록 · 팀원 · 초대를 보기 · 추가 · 수정 · 삭제 못 함, 비로그인은 전부 못 봄, 나간 사람 · 남의 초대 · 만료 링크 · 키로 남의 프로젝트 등을
  `supabase/tests/multi_project_test.sql` 이 확인한다 (성공: `ERROR: ALL_TESTS_PASSED`)
- 로그인 사용자는 정해진 칸만 쓸 수 있다 (`is_admin` · `user_id` 는 못 바꿈, 할 일 · 기록을 다른 프로젝트로 옮길 수 없음. 팀원 추가 · 관리자 지정 · 직군 · 내보내기는 DB 함수로만)

## 데모
- `supabase/demo/2026-12-02_demo_project.sql` — 화면 · 기능 점검용 **데모 프로젝트**(주소 `demo`, 이름 "데모 프로젝트")를 넣는다.
  가짜 팀원 5명(`demo-…`, 로그인 계정 없음, 1명은 나감) · 할 일 24 · 기록 40. 지우는 것 없음, 행 추가만.
  - 프로필이 있는 계정이 정확히 1개일 때만 동작하고, 그 계정이 데모의 관리자가 된다. 이미 데모가 있으면 멈춘다.
- 보기: 그 계정으로 로그인 → `/projects` 의 "데모 프로젝트" 카드 → `/p/demo`
- 지우기: `supabase/demo/2026-12-02_demo_project_remove.sql` 을 **사람이 SQL Editor 에서** 실행 (삭제가 들어 있어서).
  `demo` 프로젝트(할 일 · 기록 · 팀원 · 초대)와 `demo-` 가짜 프로필만 지운다. `dayline` 프로젝트 · 계정 · 키 · 다른 앱은 그대로.
