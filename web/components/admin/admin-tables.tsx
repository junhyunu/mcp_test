"use client";

import { useState, useTransition } from "react";
import type { Member, Task, WorkLog } from "@/lib/data";
import type { FormState } from "@/app/actions";
import { ROLE_LIST, STATUS_LIST } from "@/lib/ui";
import {
  adminDeleteLog,
  adminDeleteMember,
  adminDeleteTask,
  adminSaveLog,
  adminSaveMember,
  adminSaveTask,
} from "@/app/admin/actions";
import { ConfirmButton } from "@/components/confirm-button";

const input = "min-w-0 rounded-lg bg-fill px-2.5 py-1.5 outline-none placeholder:text-label-3";

// 한 행: 입력칸들 + 저장 (+ 삭제). 새 행이면 저장 후 입력칸을 비운다
function Row({
  children,
  onSave,
  onDelete,
  deleteMessage,
  isNew,
  onSaved,
}: {
  children: React.ReactNode;
  onSave: () => Promise<FormState>;
  onDelete?: () => Promise<FormState>;
  deleteMessage?: string;
  isNew?: boolean;
  onSaved?: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<FormState>();

  return (
    <div className="cell flex flex-col gap-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        {isNew && <span className="t-footnote font-semibold text-label-2">새로</span>}
        {children}
        <span className="flex-1" />
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await onSave();
              setMsg(res);
              if (!res?.error) onSaved?.();
            })
          }
          className="pressable t-footnote rounded-full bg-blue px-3 py-1.5 font-semibold text-white disabled:opacity-50"
        >
          {pending ? "저장 중" : isNew ? "추가" : "저장"}
        </button>
        {onDelete && deleteMessage && (
          <ConfirmButton message={deleteMessage} onConfirm={onDelete}>
            삭제
          </ConfirmButton>
        )}
      </div>
      {msg?.error && (
        <p className="t-footnote text-red" role="alert">
          {msg.error}
        </p>
      )}
      {msg?.ok && !isNew && (
        <p className="t-footnote text-green" role="status">
          {msg.ok}
        </p>
      )}
    </div>
  );
}

// ---------- 팀원 ----------

function MemberRow({ m, tasks, logs }: { m?: Member; tasks: Task[]; logs: WorkLog[] }) {
  const empty = { github_id: "", name: "", role: "" };
  const [v, setV] = useState(m ? { github_id: m.github_id, name: m.name, role: m.role as string } : empty);
  const taskCount = m ? tasks.filter((t) => t.assignee === m.github_id).length : 0;
  const logCount = m ? logs.filter((l) => l.member === m.github_id).length : 0;

  return (
    <Row
      isNew={!m}
      onSave={() => adminSaveMember(m?.github_id ?? null, v)}
      onSaved={() => !m && setV(empty)}
      onDelete={m ? () => adminDeleteMember(m.github_id) : undefined}
      deleteMessage={`${m?.name} 팀원을 지울까요? 할 일 ${taskCount}개 · 작업 기록 ${logCount}개 · Claude 연결 키도 모두 지워집니다.`}
    >
      <input
        aria-label="깃허브 아이디"
        placeholder="깃허브 아이디"
        value={v.github_id}
        onChange={(e) => setV({ ...v, github_id: e.target.value })}
        className={`${input} w-36`}
      />
      <input
        aria-label="이름"
        placeholder="이름"
        value={v.name}
        onChange={(e) => setV({ ...v, name: e.target.value })}
        className={`${input} w-24`}
      />
      <select aria-label="직군" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })} className={input}>
        <option value="" disabled>
          직군
        </option>
        {ROLE_LIST.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      {m && (
        <span className="t-footnote text-label-2">
          {m.is_admin && "관리자 · "}
          {m.left ? "탈퇴" : m.claimed ? "계정 연결됨" : "계정 없음"}
        </span>
      )}
    </Row>
  );
}

export function MembersTable({ members, tasks, logs }: { members: Member[]; tasks: Task[]; logs: WorkLog[] }) {
  return (
    <>
      <MemberRow tasks={tasks} logs={logs} />
      {members.map((m) => (
        <MemberRow key={`${m.github_id}|${m.name}|${m.role}|${m.left}`} m={m} tasks={tasks} logs={logs} />
      ))}
    </>
  );
}

// ---------- 할 일 ----------

function TaskRow({ t, members, logs }: { t?: Task; members: Member[]; logs: WorkLog[] }) {
  const empty = { title: "", assignee: "", status: "할 일", due_date: "" };
  const [v, setV] = useState(
    t ? { title: t.title, assignee: t.assignee ?? "", status: t.status as string, due_date: t.due_date ?? "" } : empty,
  );
  const logCount = t ? logs.filter((l) => l.task_id === t.id).length : 0;

  return (
    <Row
      isNew={!t}
      onSave={() => adminSaveTask(t?.id ?? null, v)}
      onSaved={() => !t && setV(empty)}
      onDelete={t ? () => adminDeleteTask(t.id) : undefined}
      deleteMessage={`이 할 일을 지울까요? 작업 기록 ${logCount}개도 함께 지워집니다.`}
    >
      {t && <span className="num t-footnote w-8 text-label-3">#{t.id}</span>}
      <input
        aria-label="제목"
        placeholder="할 일 제목"
        value={v.title}
        maxLength={100}
        onChange={(e) => setV({ ...v, title: e.target.value })}
        className={`${input} w-56`}
      />
      <select
        aria-label="담당자"
        value={v.assignee}
        onChange={(e) => setV({ ...v, assignee: e.target.value })}
        className={input}
      >
        <option value="" disabled>
          담당자
        </option>
        {members.map((m) => (
          <option key={m.github_id} value={m.github_id}>
            {m.name}
            {m.left ? " (탈퇴)" : ""}
          </option>
        ))}
      </select>
      <select aria-label="상태" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })} className={input}>
        {STATUS_LIST.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <input
        aria-label="마감"
        type="date"
        value={v.due_date}
        onChange={(e) => setV({ ...v, due_date: e.target.value })}
        className={`${input} num`}
      />
    </Row>
  );
}

export function TasksTable({ tasks, members, logs }: { tasks: Task[]; members: Member[]; logs: WorkLog[] }) {
  return (
    <>
      <TaskRow members={members} logs={logs} />
      {tasks.map((t) => (
        <TaskRow key={`${t.id}|${t.title}|${t.assignee}|${t.status}|${t.due_date}`} t={t} members={members} logs={logs} />
      ))}
    </>
  );
}

// ---------- 작업 기록 ----------

function LogRow({ l, tasks, members }: { l?: WorkLog; tasks: Task[]; members: Member[] }) {
  const empty = { task_id: 0, member: "", hours: 1, note: "" };
  const [v, setV] = useState(l ? { task_id: l.task_id, member: l.member, hours: l.hours, note: l.note ?? "" } : empty);

  return (
    <Row
      isNew={!l}
      onSave={() => adminSaveLog(l?.id ?? null, v)}
      onSaved={() => !l && setV(empty)}
      onDelete={l ? () => adminDeleteLog(l.id) : undefined}
      deleteMessage="이 작업 기록을 지울까요?"
    >
      <select aria-label="팀원" value={v.member} onChange={(e) => setV({ ...v, member: e.target.value })} className={input}>
        <option value="" disabled>
          팀원
        </option>
        {members.map((m) => (
          <option key={m.github_id} value={m.github_id}>
            {m.name}
            {m.left ? " (탈퇴)" : ""}
          </option>
        ))}
      </select>
      <select
        aria-label="할 일"
        value={v.task_id || ""}
        onChange={(e) => setV({ ...v, task_id: Number(e.target.value) })}
        className={`${input} max-w-56`}
      >
        <option value="" disabled>
          할 일
        </option>
        {tasks.map((t) => (
          <option key={t.id} value={t.id}>
            #{t.id} {t.title}
          </option>
        ))}
      </select>
      <input
        aria-label="시간"
        type="number"
        step="0.5"
        min="0.5"
        max="24"
        value={v.hours}
        onChange={(e) => setV({ ...v, hours: Number(e.target.value) })}
        className={`${input} num w-16`}
      />
      <input
        aria-label="메모"
        placeholder="메모"
        value={v.note}
        maxLength={200}
        onChange={(e) => setV({ ...v, note: e.target.value })}
        className={`${input} w-48`}
      />
    </Row>
  );
}

export function LogsTable({ logs, tasks, members }: { logs: WorkLog[]; tasks: Task[]; members: Member[] }) {
  return (
    <>
      <LogRow tasks={tasks} members={members} />
      {logs.map((l) => (
        <LogRow key={`${l.id}|${l.task_id}|${l.member}|${l.hours}|${l.note}`} l={l} tasks={tasks} members={members} />
      ))}
    </>
  );
}
