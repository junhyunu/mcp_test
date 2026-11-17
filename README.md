# spaceLog · 팀 현황 MCP

누가 어떤 일을 맡아 얼마나 했는지 Claude 에게 물어보면 Supabase DB 에서 꺼내 알려 주는 **읽기 전용** MCP 서버.

## 구조
```
web/                ← 팀 현황 웹앱 (Next.js 16 · Supabase Auth · Vercel 배포)
.mcp.json           ← team MCP 등록 (조원 모두 같은 도구)
CLAUDE.md           ← AI 규칙
mcp/team_server.py  ← team MCP 서버 (mcp 2.x · stdio, 읽기 전용)
docs/               ← 기획서 · 회의록 (문서_찾기 대상)
Supabase DB         ← members · tasks · work_logs
```

## 웹앱 (web/)
- 누구나: 진행률 · 팀원별 작업량(14일) · 곧 마감 · 할 일 · 최근 기록 보기
- 로그인 + 팀원 연결: 내 작업 시간 기록, 할 일 상태 변경
- 실행: `cd web && npm install && npm run dev` (`web/.env.local` 에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
- 배포: Vercel 에서 이 레포 Import → Root Directory `web` → 환경변수 2개

## DB 권한 (RLS)
| 누가 | 읽기 | 작업 기록 추가 | 상태 변경 | 삭제 · 제목 변경 |
|---|---|---|---|---|
| 비로그인 (MCP 포함) | ✅ | ❌ | ❌ | ❌ |
| 로그인, 팀원 연결 전 | ✅ | ❌ | ❌ | ❌ |
| 로그인, 팀원 연결 후 | ✅ | 내 이름으로만 | ✅ (status 칸만) | ❌ |

## team 도구
| 도구 | 하는 일 |
|---|---|
| 할일_보기 (`list_tasks`) | 담당자 · 상태로 할 일 거르기 |
| 진행률 (`progress`) | 직군별 · 전체 완료율 |
| 팀원_현황 (`member_status`) | 사람별 맡은 일 · 완료 · 작업 시간 · 마지막 활동 |
| 마감_임박 (`due_soon`) | N일 안 마감인 미완료 일 |
| 문서_찾기 (`search_docs`) | docs/*.md 키워드 검색 |

> 도구 이름은 영어 — Claude API 가 도구 이름에 영문 · 숫자 · `_` · `-` 만 허용해서. 한국어 이름은 `title` 과 설명에.

## 실행 방법
1. `pip install mcp`
2. 환경변수 (키는 레포에 넣지 않기) — Windows PowerShell:
   ```
   setx SUPABASE_URL "https://<프로젝트ID>.supabase.co"
   setx SUPABASE_ANON_KEY "<publishable 키>"
   ```
   → VS Code 완전히 껐다 켜기
3. 이 폴더에서 `claude` → team 서버 허용 → `/mcp` 에서 team connected 확인
4. 시험: `npx @modelcontextprotocol/inspector python mcp/team_server.py`

## 안전장치
- 서버 코드는 HTTP **GET 만** 사용 (쓰기 · 삭제 도구 없음)
- DB: RLS 로 SELECT 만 허용 + anon 의 INSERT/UPDATE/DELETE 권한 회수
- 데이터는 모두 가짜
