// 랜딩 미리보기용 예시 데이터. 사람 · 프로젝트 이름은 모두 지어낸 것 (실제 계정 · 프로젝트를 쓰지 않는다)
import type { Member, Task, WorkLog } from "./data";

/** 미리보기의 "나" */
export const SAMPLE_ME = "minji-k";

/** 미리보기 · 메뉴 조각에 쓰는 프로젝트 이름 (지금 프로젝트가 맨 앞) */
export const SAMPLE_PROJECTS = [
  { slug: "capstone", name: "졸업작품", isAdmin: false, myOpen: 3 },
  { slug: "club-app", name: "동아리 앱", isAdmin: true, myOpen: 5 },
  { slug: "trip-budget", name: "여행 가계부", isAdmin: true, myOpen: 1 },
] as const;

const member = (github_id: string, name: string, role: Member["role"], is_admin = false): Member => ({
  github_id,
  name,
  role,
  is_admin,
  left: false,
  removed: false,
  joined_at: "2026-11-02T09:00:00Z",
});

const task = (
  no: number,
  title: string,
  role: Task["role"],
  assignee: string,
  status: Task["status"],
  due_date: string | null,
  done_at: string | null = null,
): Task => ({
  id: 100 + no,
  no,
  title,
  role,
  assignee,
  status,
  due_date,
  done_at,
  created_at: `2026-11-${String(10 + no).padStart(2, "0")}T01:00:00Z`,
});

const log = (id: number, no: number, member: string, note: string, logged_at: string): WorkLog => ({
  id,
  task_id: 100 + no,
  member,
  note,
  logged_at,
});

/** 팀원 4 · 할 일 9 · 기록 8. 오늘은 2026-12-02(수) */
export const SAMPLE: { members: Member[]; tasks: Task[]; logs: WorkLog[]; today: string } = {
  today: "2026-12-02",
  members: [
    member(SAMPLE_ME, "김민지", "개발"),
    member("doyun-p", "박도윤", "개발", true),
    member("yuna-c", "최유나", "PO"),
    member("haram-j", "정하람", "디자인"),
  ],
  tasks: [
    task(1, "요구사항 정리", "PO", "yuna-c", "완료", "2026-11-20", "2026-11-19T08:00:00Z"),
    task(2, "와이어프레임 공유", "디자인", SAMPLE_ME, "완료", "2026-12-01", "2026-12-01T07:30:00Z"),
    task(3, "로그인 화면 구현", "개발", SAMPLE_ME, "진행 중", "2026-12-03"),
    task(4, "API 명세 정리", "개발", "doyun-p", "진행 중", "2026-12-04"),
    task(5, "수어 인식 모델 정확도 측정", "개발", SAMPLE_ME, "진행 중", "2026-12-05"),
    task(6, "메인 화면 디자인", "디자인", "haram-j", "완료", "2026-11-28", "2026-11-27T10:00:00Z"),
    task(7, "학습 데이터 모으기", "개발", "doyun-p", "할 일", "2026-12-12"),
    task(8, "중간 발표 자료 정리", "PO", SAMPLE_ME, "할 일", "2026-12-08"),
    task(9, "홍보 포스터 시안", "마케팅", "haram-j", "할 일", "2026-12-15"),
  ],
  logs: [
    log(1, 3, SAMPLE_ME, "로그인 폼 · 오류 문구", "2026-12-02T05:10:00Z"),
    log(2, 4, "doyun-p", "인증 API 정리", "2026-12-02T03:40:00Z"),
    log(3, 5, SAMPLE_ME, "테스트 세트 나누기", "2026-12-01T09:20:00Z"),
    log(4, 2, SAMPLE_ME, "와이어프레임 공유", "2026-12-01T07:30:00Z"),
    log(5, 6, "haram-j", "메인 화면 마무리", "2026-11-27T10:00:00Z"),
    log(6, 1, "yuna-c", "요구사항 문서 확정", "2026-11-19T08:00:00Z"),
    log(7, 7, "doyun-p", "데이터 출처 조사", "2026-11-30T06:00:00Z"),
    log(8, 9, "haram-j", "포스터 참고 자료 모으기", "2026-11-29T04:00:00Z"),
  ],
};
