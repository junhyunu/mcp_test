# spaceLog · 팀 현황

팀원이 각자 로그인해 자기 정보 · 할 일 · 작업 시간을 관리하는 팀 현황 웹앱과,
Claude 가 팀 현황을 읽고(team) 내 기록을 대신 남기는(mylog) MCP 서버.

## 구조
```
web/                     ← 팀 현황 웹앱 (Next.js 16 · Supabase Auth · Vercel 배포)
mcp/team_server.py       ← team MCP: 팀 현황 조회 (읽기 전용)
mcp/mylog_server.py      ← mylog MCP: 내 할 일 · 작업 기록 쓰기 (개인 키, 본인 것만)
supabase/                ← DB 변경 SQL · 권한 테스트 (SQL Editor 에서 실행)
.mcp.json                ← MCP 등록 (team · mylog)
CLAUDE.md                ← AI 규칙
docs/                    ← 기획서 · 회의록 (문서_찾기 대상), docs/superpowers/ 설계 · 계획
Supabase DB              ← members · tasks · work_logs · api_keys
```

## 웹앱 (web/)
- 누구나: 진행률 · 팀원별 작업량(14일) · 곧 마감 · 할 일 · 최근 기록 보기
- 로그인 → **팀원 등록**(깃허브 아이디 · 이름 · 직군) → 내 할 일 추가 · 수정 · 삭제, 작업 시간 기록 · 수정 · 삭제
- `/settings`: 내 정보 수정, 팀 탈퇴 (계정 연결만 끊고 데이터는 남음)
- `/settings/keys`: Claude 연결 키 발급 · 폐기
- `/admin`: 관리자만. 모든 팀원 · 할 일 · 작업 기록 추가 · 수정 · 삭제
- 실행: `cd web && npm install && npm run dev` (`web/.env.local` 에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
- 배포: Vercel 에서 이 레포 Import → Root Directory `web` → 환경변수 2개

## DB 권한 (RLS — DB 가 직접 검사)
| | 추가 | 수정 | 삭제 |
|---|---|---|---|
| 내 정보 | 계정당 1번 (등록) | 깃허브 아이디 · 이름 · 직군 | 탈퇴만 (데이터 남음, 삭제는 관리자) |
| 할 일 | 담당자 = 나 | 내 것 | 내 것 (남의 기록이 붙어 있으면 관리자만) |
| 작업 기록 | 내 이름으로 | 내 것 | 내 것 |
| 관리자 | 전부 | 전부 | 전부 |
| 비로그인 (team MCP 포함) | ❌ | ❌ | ❌ (읽기만) |

- 할 일의 직군은 담당자 직군을 자동으로 따른다.
- 깃허브 아이디를 바꾸면 할 일 · 기록 · 키도 따라 바뀐다. 관리자가 팀원을 지우면 그 사람 데이터도 지워진다.
- 관리자 지정: Supabase 대시보드 → Table Editor → `members` → `is_admin` 체크 (페이지에서는 못 바꿈).
- DB 변경 · 테스트: `supabase/*.sql` 을 SQL Editor 에서 실행. 테스트 성공 표시는 `ERROR: ALL_TESTS_PASSED` (일부러 되돌림).

## team 도구 (읽기 전용)
| 도구 | 하는 일 |
|---|---|
| 할일_보기 (`list_tasks`) | 담당자 · 상태로 할 일 거르기 |
| 진행률 (`progress`) | 직군별 · 전체 완료율 |
| 팀원_현황 (`member_status`) | 사람별 맡은 일 · 완료 · 작업 시간 · 마지막 활동 |
| 마감_임박 (`due_soon`) | N일 안 마감인 미완료 일 |
| 문서_찾기 (`search_docs`) | docs/*.md 키워드 검색 |

## mylog 도구 (내 것만)
| 도구 | 하는 일 |
|---|---|
| `whoami` · `my_tasks` · `my_logs` | 키 주인 · 내 할 일 · 최근 내 기록 보기 |
| `add_task` · `update_task` · `delete_task` | 내 할 일 추가 · 수정 · 삭제 |
| `log_work` · `update_log` · `delete_log` | 작업 시간 기록 · 수정 · 삭제 |

Claude 에게 "오늘 로그인 화면 3시간 했어, 기록해 줘"라고 하면 초안을 보여 주고, "만들어" 하면 등록한다.

> 도구 이름은 영어 — Claude API 가 도구 이름에 영문 · 숫자 · `_` · `-` 만 허용해서. 한국어 이름은 `title` 과 설명에.

## 실행 방법
1. `pip install mcp` (Mac: `pip3 install mcp`)
2. 환경변수 (키는 레포에 넣지 않기)
   - **Windows** — PowerShell:
     ```
     setx SUPABASE_URL "https://<프로젝트ID>.supabase.co"
     setx SUPABASE_ANON_KEY "<publishable 키>"
     setx SPACELOG_KEY "<팀 현황 > 내 정보 > Claude 연결 키에서 발급한 키>"
     ```
     → VS Code 완전히 껐다 켜기
   - **Mac** — 터미널 (Mac 에는 보통 `python` 이 없고 `python3` 만 있어서 `SPACELOG_PYTHON` 도 넣는다):
     ```
     echo 'export SUPABASE_URL="https://<프로젝트ID>.supabase.co"' >> ~/.zshrc
     echo 'export SUPABASE_ANON_KEY="<publishable 키>"' >> ~/.zshrc
     echo 'export SPACELOG_KEY="<팀 현황 > 내 정보 > Claude 연결 키에서 발급한 키>"' >> ~/.zshrc
     echo 'export SPACELOG_PYTHON="python3"' >> ~/.zshrc
     ```
     → VS Code 를 Cmd+Q 로 완전히 종료했다 켜기
   - `.mcp.json` 은 `SPACELOG_PYTHON` 이 없으면 `python` 으로 서버를 켠다
3. 이 폴더에서 `claude` → team · mylog 서버 허용 → `/mcp` 에서 connected 확인
4. 시험: `npx @modelcontextprotocol/inspector python mcp/mylog_server.py` (Mac 은 `python3`)
5. mylog 테스트: `python mcp/test_mylog_server.py -v` (Mac 은 `python3`)

## 안전장치
- team 서버는 HTTP **GET 만** 사용
- mylog 는 DB 함수(`mylog_*`)만 부르고, DB 가 키 주인의 것만 다루게 막는다. 키 원문은 DB 에 저장하지 않고(sha256 만), 페이지에서 바로 폐기할 수 있다
- anon 은 읽기만, 로그인 사용자는 정해진 칸만 쓸 수 있다 (`is_admin` · `user_id` 는 못 바꿈)
