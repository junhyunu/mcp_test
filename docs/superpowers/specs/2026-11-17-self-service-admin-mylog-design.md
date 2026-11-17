# spaceLog 팀 현황: 직접 입력 · 관리자 · Claude 기록 도구 설계

작성일: 2026-11-17

## 왜
지금 팀 현황 페이지(`web/`)는 누가 DB에 미리 넣어 둔 가짜 데이터를 보여 주는 데모다.
실제로 쓰려면 **팀원이 각자 로그인해서 자기 정보 · 할 일 · 작업 기록을 직접 넣고 고치고 지울 수 있어야** 한다.
여기에 두 가지를 더한다.
- 관리자가 모든 사람의 데이터를 고칠 수 있는 페이지
- 페이지에 들어가지 않아도, Claude 에게 "오늘 뭐 했어"라고 말하면(또는 Claude 와 한 작업을 근거로) 페이지 작업 기록 양식에 맞춰 대신 등록해 주는 도구

## 목표
1. 가짜 데이터를 모두 비운다.
2. 로그인한 사람은 **내 것**(내 정보 · 내 할 일 · 내 작업 기록)을 추가 · 수정 · 삭제할 수 있다. 남의 것은 읽기만.
3. 관리자는 `/admin` 에서 **모든 사람의 것**을 추가 · 수정 · 삭제할 수 있다.
4. 새 MCP 서버 `mylog` 로 Claude 가 **그 사람 본인으로서** 같은 일을 할 수 있다 (같은 권한 규칙 적용).

## 하지 않는 것 (non-goals)
- 페이지에서 관리자 지정 · 해제 (관리자는 Supabase 대시보드에서 사람이 `is_admin` 체크)
- Claude 가 승인 없이 알아서 기록하는 완전 자동화 (팀 규칙 3번: 초안 보여 주고 "만들어" 후 실행)
- team MCP 변경 (읽기 전용 그대로)
- 테이블 · 직군 · 상태 값 체계 변경

## 실패로 보는 것 (anti-goals)
- 권한 검사가 화면에만 있고 DB 에는 없어서, API 를 직접 호출하면 남의 것을 고칠 수 있는 상태
- Claude 기록 키가 새었을 때 막을 방법이 없는 상태
- 키 · 비밀번호가 레포 · 화면 · 로그에 남는 상태

## 제약
- Supabase 프로젝트는 하나뿐 (`junhyunu's Project`). 로컬 개발도 같은 DB 를 쓴다 → 테스트로 넣은 행은 끝나고 지운다.
- 팀 규칙(`CLAUDE.md`) 5번: 스키마 · RLS 변경과 테이블 비우기는 사람이 직접 한다 → 모든 DB 변경은 **SQL 파일 하나**(`supabase/2026-11-17_self_service.sql`)로 만들고, 사용자가 Supabase SQL Editor 에서 실행한다.
- 웹: Next.js 16 · `@supabase/ssr` · 서버 액션 구조를 그대로 따른다. 디자인은 기존 컴포넌트 스타일(`group`, `t-headline`, `pressable` 등)을 재사용한다.
- MCP: 기존 `team_server.py` 처럼 Python · mcp 2.x · stdio · httpx.

## 접근 방법 (검토한 것)
**DB 권한(①②)** — 방법이 사실상 하나: Postgres RLS 정책 + `security definer` 함수. 화면에서만 막는 방식은 anti-goal 이라 제외.

**Claude 도구가 "나"로 로그인하는 방법(④)**
| | 방법 | 결과 |
|---|---|---|
| A | 페이지 로그인 이메일 · 비밀번호를 환경변수에 | 단순하지만 비밀번호가 PC 에 평문으로 남음 |
| **B (선택)** | 페이지에서 "Claude 연결 키" 발급 → 환경변수에 등록 | 비밀번호 안 씀, 페이지에서 즉시 폐기 가능 |
| C | Vercel 에 원격 MCP + OAuth | 팀 프로젝트 규모에 과함 |

사용자가 B 를 골랐다. 이유: 팀원 PC 마다 설정해야 하고, 비밀번호 재사용 위험을 피하려고.

## 설계

### 1. DB (SQL 파일 하나, 사용자가 실행)
**데이터 비우기**: `work_logs`, `tasks`, `members` 전부 삭제, id 시퀀스 초기화. `auth.users`(가입 계정)는 그대로.

**지금 DB 상태** (2026-11-17 읽기 전용으로 확인. SQL 은 이 이름들을 `if exists` 로 지운다)
- 외래키: `tasks_assignee_fkey`, `work_logs_member_fkey`(둘 다 cascade 없음), `work_logs_task_id_fkey`(on delete cascade), `members_user_id_fkey`(auth.users, on delete set null), `members_user_id_key`(unique)
- check: `members_role_check`, `tasks_role_check`(개발 · 디자인 · PO · 마케팅), `tasks_status_check`(할 일 · 진행 중 · 완료), `work_logs_hours_check`(0 < h ≤ 24)
- 정책: `read members`, `read tasks`, `read work_logs`(SELECT true), `member updates task status`(UPDATE, current_member() not null), `member logs own work`(INSERT, member = current_member())
- 함수: `current_member()`(sql stable), `claim_member(text)`(security definer)
- 권한: `authenticated` 에 `work_logs` INSERT, `tasks` 는 컬럼 단위 UPDATE 로 추정. SQL 은 추정에 기대지 말고 **`anon`, `authenticated` 의 세 테이블 INSERT/UPDATE/DELETE 를 먼저 모두 revoke 한 뒤** 필요한 것만 다시 grant 한다.

**스키마 변경**
- `members.is_admin boolean not null default false`
- 외래키를 바꿔 연결 데이터가 따라가게:
  - `tasks.assignee → members.github_id` : `on update cascade on delete cascade`
  - `work_logs.member → members.github_id` : `on update cascade on delete cascade`
  - `work_logs.task_id → tasks.id` : 이미 `on delete cascade`
- 새 테이블 `api_keys` (Claude 연결 키)
  - `id bigint identity pk`, `member text → members.github_id (on update/delete cascade)`, `key_hash text unique` (sha256 hex), `label text`, `created_at`, `last_used_at`, `revoked_at`
  - 키 원문은 저장하지 않는다. 발급 때 한 번만 화면에 보여 준다.

**도우미 함수**
- `current_member()` — 기존 그대로
- `is_admin()` — 로그인 사용자가 관리자인지 (`security definer`, `search_path ''`)

**RLS 정책** (기존 `member updates task status` 정책은 삭제)
| 테이블 | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| members | 모두 | 관리자 (본인 등록은 함수로) | `user_id = auth.uid()` 또는 관리자 | 관리자만 (본인 탈퇴는 `leave_team()` 함수) |
| tasks | 모두 | `assignee = current_member()` 또는 관리자 | 같음 (using · with check 모두) | 같음 |
| work_logs | 모두 | `member = current_member()` 또는 관리자 | 같음 | 같음 |
| api_keys | 본인 것만 (`member = current_member()`) | 함수로만 | 함수로만 | 함수로만 |

**컬럼 권한**: `authenticated` 는 `members` 의 `github_id, name, role` 만 수정 가능 (`is_admin`, `user_id` 는 못 바꿈 → 관리자도 페이지에서 관리자 지정 불가). `anon` 은 계속 SELECT 만.

**누가 팀원이 되나** (사용자 결정: A) — 가입하고 로그인한 사람은 누구나 스스로 팀원 등록할 수 있다. 외부인이 들어오면 관리자가 `/admin` 에서 지운다.

**본인 등록 함수** `register_member(p_github_id, p_name, p_role)` (`security definer`)
- 로그인 안 했거나 이미 다른 팀원과 연결된 계정이면 에러
- 같은 `github_id` 가 있고 `user_id` 가 비어 있으면 → 그 행에 연결하고 이름 · 직군 갱신 (관리자가 미리 만들어 둔 사람용). **단 `is_admin = true` 인 행은 연결하지 않는다** (먼저 아이디를 친 사람이 관리자가 되는 것을 막기 위해. 관리자 지정은 계정 연결이 끝난 뒤 대시보드에서)
- 다른 계정에 연결된 `github_id` 면 에러, 없으면 새로 만든다
- 기존 `claim_member` 는 삭제

**할 일 직군**: `tasks.role` 은 항상 담당자의 직군을 따른다. 트리거로 처리 — 할 일 추가 · 담당자 변경 시 담당자 직군으로 채우고, 팀원 직군이 바뀌면 그 사람 할 일의 직군도 바꾼다. 화면 · mylog 에서 직군을 따로 받지 않는다.

**할 일 삭제와 남의 기록**: 작업 기록은 아무 할 일에나 남길 수 있다. 그래서 할 일에 **다른 사람의 작업 기록이 있으면 관리자만 삭제**할 수 있다 (DELETE 정책 또는 트리거로 DB 에서 막음). 본인 기록만 있으면 본인이 지울 수 있고 기록도 같이 지워진다.

**Claude 연결 키 함수** (페이지용, `security definer`, 로그인 + 팀원 연결 필요)
- `create_api_key(p_label) returns text` — 랜덤 32바이트(`gen_random_bytes`) → `slk_` + base64url 원문 반환, sha256 만 저장. 1인당 살아 있는 키 최대 5개.
- `revoke_api_key(p_id)` — 본인 키만 폐기(`revoked_at` 기록)

**mylog 용 함수** (`security definer`, `anon` 에게 EXECUTE 허용 — 키가 곧 인증)
모두 첫 인자 `p_key`. 내부에서 `sha256(p_key)` 로 살아 있는 키를 찾아 팀원(`github_id`)을 정하고 `last_used_at` 갱신. 키가 틀리면 같은 에러 메시지("키가 올바르지 않습니다").
- `mylog_whoami(p_key)` → 내 github_id · 이름 · 직군
- `mylog_tasks(p_key)` → 내 할 일 목록
- `mylog_logs(p_key, p_days int)` → 내 최근 작업 기록
- `mylog_add_task(p_key, p_title, p_due date)` → 담당자=나, 직군=내 직군
- `mylog_update_task(p_key, p_id, p_title, p_due, p_status)` → 내 할 일만, null 인 인자는 안 바꿈
- `mylog_delete_task(p_key, p_id)` → 내 할 일만
- `mylog_log_work(p_key, p_task_id, p_hours, p_note)` → 내 이름으로, 할 일은 아무 할 일이나 (페이지와 같음)
- `mylog_update_log(p_key, p_id, p_hours, p_note, p_task_id)` / `mylog_delete_log(p_key, p_id)` → 내 기록만
- 관리자 키여도 mylog 는 **본인 것만** 다룬다 (Claude 실수 범위를 줄이려고).

### 2. 웹 페이지
**메인(`/`)**
- 로그인했지만 팀원 등록 전 → `ClaimForm` 대신 **내 정보 등록** 폼 (깃허브 아이디 · 이름 · 직군)
- 팀원 → 사이드에 **할 일 추가** 폼(제목 · 마감일), 기존 작업 기록 폼
- 할 일 목록: 내 할 일에만 상태 변경 · 수정(제목 · 마감) · 삭제. 남의 것은 읽기만
- 최근 기록: 내 기록에만 수정 · 삭제
- 상단 이름 옆 **내 정보** 메뉴 → 이름 · 깃허브 아이디 · 직군 수정, 팀 탈퇴
- **탈퇴는 본인이 언제든 할 수 있고 데이터는 남는다** (사용자 결정): 탈퇴하면 계정 연결이 끊기고(`user_id = null`) `members.left_at` 에 시각이 찍히며 Claude 연결 키는 모두 폐기된다. 팀원 행 · 할 일 · 작업 기록은 그대로 남아 화면에 "(탈퇴)"로 보인다. 탈퇴한 행은 다른 사람이 같은 깃허브 아이디로 등록해도 차지할 수 없다. 실제 삭제는 관리자가 `/admin` 에서 한다. 팀원 행 DELETE 는 관리자만.
- 관리자면 상단에 **관리자** 링크

**삭제 확인**: 지우기 전에 같이 지워지는 것을 알려 준다.
- 할 일 삭제: "작업 기록 N개도 함께 지워집니다"
- 탈퇴: "계정 연결이 끊기고 Claude 연결 키가 폐기됩니다. 할 일과 작업 기록은 남습니다"
- 관리자의 팀원 삭제: "할 일 N개 · 작업 기록 M개 · Claude 연결 키도 모두 지워집니다"

**`/admin`** (관리자가 아니면 메인으로 보냄. 권한은 DB 가 다시 검사)
- 탭 3개: 팀원 · 할 일 · 작업 기록. 각 표에서 행 추가 · 수정 · 삭제
- 팀원 추가 시 계정 없이 만들 수 있다 → 그 사람이 나중에 같은 깃허브 아이디로 등록하면 연결됨
- 할 일 · 기록의 담당자를 아무 팀원으로 지정 가능

**`/settings/keys`** (Claude 연결 키)
- 키 목록(이름 · 만든 날 · 마지막 사용 · 폐기 여부), 새 키 발급, 폐기
- 발급 직후 원문을 한 번만 보여 주고 복사 버튼 + 등록 명령 안내:
  `setx SPACELOG_KEY "<키>"` → VS Code 재시작

### 3. MCP 서버 `mylog`
- 파일 `mcp/mylog_server.py`, `.mcp.json` 에 추가. 환경변수 `SUPABASE_URL`, `SUPABASE_ANON_KEY`(기존과 같음), `SPACELOG_KEY`(개인)
- 각 도구는 위 `mylog_*` 함수를 `POST /rest/v1/rpc/<함수>` 로 부른다
- 도구: `whoami`, `my_tasks`, `my_logs`, `add_task`, `update_task`, `delete_task`, `log_work`, `update_log`, `delete_log`
- 도구 설명에 "실행 전에 사용자에게 내용을 보여 주고 승인받을 것"을 적는다. annotations: 조회는 readOnly, 삭제는 destructive.
- 키가 없으면 "페이지의 Claude 연결 키 화면에서 키를 발급해 SPACELOG_KEY 에 등록하세요" 에러

**Claude 가 기록 초안을 만드는 흐름**
1. 사용자가 한 일을 말하거나 "오늘 한 거 기록해 줘"라고 함 (Claude 는 대화 · `git log` 를 참고 가능)
2. `my_tasks` 로 내 할 일을 보고 가장 맞는 것을 고름. 없으면 새 할 일 추가를 제안
3. 할 일 · 시간 · 메모 · (필요하면) 상태 변경 초안을 보여 줌
4. "만들어" → `log_work` (+ `update_task`) 실행 → 결과를 보여 줌

### 4. 내보내는 순서
지금 데이터는 가짜이고 실사용자가 없으므로 짧은 중단은 괜찮다.
1. 코드 완성 · 로컬 빌드 확인
2. 사용자가 SQL 파일 실행 (이 순간부터 배포된 옛 페이지의 팀원 연결 · 상태 변경이 안 됨)
3. 로컬에서 새 코드로 동작 확인 → 테스트 데이터 정리
4. 사용자 승인 후 Vercel 배포

### 5. 문서 · 규칙
- `CLAUDE.md`: 도구 목록에 `mylog` 추가, "mylog 쓰기는 초안 → '만들어' 승인 후" 명시. 기존 `supabase` 규칙(4번)은 유지 — supabase 도구는 레포 주인 PC 에만 있는 관리자용이고, 팀원이 Claude 로 자기 데이터를 다룰 때는 mylog 를 쓴다.
- `README.md`: 권한 표 · 실행 방법 · mylog 설정 방법 갱신

## 사용자가 정한 것
- 셋 다(내 정보 · 할 일 · 작업 기록) 본인 것은 추가 · 수정 · 삭제 가능
- 관리자 페이지에서 모든 사람 것 추가 · 수정 · 삭제
- Claude 연결은 B (페이지에서 키 발급)
- 기존 데이터는 모두 비운다
- DB 변경은 SQL 파일로 만들고 사용자가 직접 실행
- 팀원 등록은 A: 누구나 가입 후 스스로 등록, 외부인은 관리자가 삭제

## 설계 중 Claude 가 정한 것 (사용자 확인 필요)
- 관리자 표시가 된 빈 팀원 칸은 등록으로 차지할 수 없음
- 할 일 직군은 담당자 직군을 자동으로 따름
- 남의 작업 기록이 붙은 할 일은 관리자만 삭제
- 배포 순서: SQL 실행 → 로컬 확인 → 승인 후 배포 (짧은 중단 허용)
- supabase 도구 규칙은 유지, mylog 는 관리자 키여도 본인 것만

## 만드는 사람에게 맡기는 것
- 화면 세부 배치와 컴포넌트 분리
- 서버 액션 · 함수의 에러 문구
- 키 원문 형식의 세부 사항 (접두사 + 충분한 길이면 됨)
- 테스트 방법 (단, 같은 운영 DB 를 쓰므로 테스트 데이터는 끝나고 지운다)
