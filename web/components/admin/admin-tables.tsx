"use client";

import { useState, useTransition } from "react";
import type { Member, Task, WorkLog } from "@/lib/data";
import type { FormState } from "@/app/actions";
import { ROLE_LIST, STATUS_LIST, taskNo } from "@/lib/ui";
import {
  adminDeleteLog,
  adminDeleteMember,
  adminDeleteTask,
  adminSaveLog,
  adminSaveMember,
  adminSaveTask,
} from "@/app/admin/actions";
import { ConfirmButton } from "@/components/confirm-button";

const cellInput = "input h-8 min-h-8 w-full text-[13px]";
const td = "px-2 py-1.5 align-top";

// 표 공통: 머리글 + 맨 위 "새로 추가" 줄 고정
function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="scroll-thin max-h-[calc(100dvh-260px)] overflow-auto">
      <table className="w-full min-w-[760px] border-collapse text-[13px]">
        <thead className="sticky top-0 z-10 bg-panel">
          <tr className="text-left text-[11px] tracking-[0.08em] text-text-2">
            {head.map((h, i) => (
              <th key={h} scope="col" className={`border-b border-panel-line px-2 py-2 font-semibold ${i === head.length - 1 ? "w-36 text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

// 행 끝의 저장 · 삭제 칸
function Actions({
  isNew,
  onSave,
  onSaved,
  onDelete,
  deleteMessage,
}: {
  isNew?: boolean;
  onSave: () => Promise<FormState>;
  onSaved?: () => void;
  onDelete?: () => Promise<FormState>;
  deleteMessage?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<FormState>();

  return (
    <td className={`${td} text-right`}>
      <div className="flex items-center justify-end gap-2">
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
          className={`${isNew ? "btn-primary" : "btn-ghost"} h-8 min-h-8`}
        >
          {pending ? "저장 중" : isNew ? "추가" : "저장"}
        </button>
        {onDelete && deleteMessage && (
          <ConfirmButton message={deleteMessage} onConfirm={onDelete} className="text-[12px] font-semibold text-danger hover:underline">
            삭제
          </ConfirmButton>
        )}
      </div>
      {msg?.error && (
        <p role="alert" className="mt-1 text-[12px] text-danger">
          {msg.error}
        </p>
      )}
      {msg?.ok && !isNew && (
        <p role="status" className="mt-1 text-[12px] text-st-done">
          {msg.ok}
        </p>
      )}
    </td>
  );
}

const rowCls = (isNew: boolean) => `border-b border-panel-line ${isNew ? "bg-fill/50" : "row-hover"}`;

// ---------- 팀원 ----------

function MemberRow({ m, tasks, logs }: { m?: Member; tasks: Task[]; logs: WorkLog[] }) {
  const empty = { github_id: "", name: "", role: "" };
  const [v, setV] = useState(m ? { github_id: m.github_id, name: m.name, role: m.role as string } : empty);
  const taskCount = m ? tasks.filter((t) => t.assignee === m.github_id).length : 0;
  const logCount = m ? logs.filter((l) => l.member === m.github_id).length : 0;

  return (
    <tr className={rowCls(!m)}>
      <td className={td}>
        <input aria-label="깃허브 아이디" placeholder={m ? "" : "새 팀원 아이디"} value={v.github_id} onChange={(e) => setV({ ...v, github_id: e.target.value })} className={`${cellInput} num`} />
      </td>
      <td className={td}>
        <input aria-label="이름" placeholder={m ? "" : "이름"} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} className={cellInput} />
      </td>
      <td className={`${td} w-28`}>
        <select aria-label="직군" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })} className={cellInput}>
          <option value="" disabled>
            직군
          </option>
          {ROLE_LIST.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </td>
      <td className={`${td} w-40 pt-3 text-[12px] text-text-2`}>
        {m ? (
          <>
            {m.is_admin && <span className="mr-1.5 font-semibold text-accent">관리자</span>}
            {m.left ? "탈퇴" : m.claimed ? "계정 연결됨" : "계정 없음"}
            <span className="num ml-1.5 text-text-3">
              {taskCount}·{logCount}
            </span>
          </>
        ) : (
          "새로 추가"
        )}
      </td>
      <Actions
        isNew={!m}
        onSave={() => adminSaveMember(m?.github_id ?? null, v)}
        onSaved={() => !m && setV(empty)}
        onDelete={m ? () => adminDeleteMember(m.github_id) : undefined}
        deleteMessage={`${m?.name} 팀원을 지울까요? 할 일 ${taskCount}개 · 작업 기록 ${logCount}개 · Claude 연결 키도 모두 지워집니다.`}
      />
    </tr>
  );
}

export function MembersTable({ members, tasks, logs }: { members: Member[]; tasks: Task[]; logs: WorkLog[] }) {
  return (
    <Table head={["깃허브 아이디", "이름", "직군", "상태 · 할 일·기록 수", "동작"]}>
      <MemberRow tasks={tasks} logs={logs} />
      {members.map((m) => (
        <MemberRow key={`${m.github_id}|${m.name}|${m.role}|${m.left}`} m={m} tasks={tasks} logs={logs} />
      ))}
    </Table>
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
    <tr className={rowCls(!t)}>
      <td className={`${td} num w-14 pt-3 text-[12px] text-text-3`}>{t ? taskNo(t.id) : "새"}</td>
      <td className={td}>
        <input aria-label="제목" placeholder={t ? "" : "새 할 일 제목"} value={v.title} maxLength={100} onChange={(e) => setV({ ...v, title: e.target.value })} className={cellInput} />
      </td>
      <td className={`${td} w-36`}>
        <select aria-label="담당자" value={v.assignee} onChange={(e) => setV({ ...v, assignee: e.target.value })} className={cellInput}>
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
      </td>
      <td className={`${td} w-28`}>
        <select aria-label="상태" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })} className={cellInput}>
          {STATUS_LIST.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </td>
      <td className={`${td} w-36`}>
        <input aria-label="마감" type="date" value={v.due_date} onChange={(e) => setV({ ...v, due_date: e.target.value })} className={`${cellInput} num`} />
      </td>
      <Actions
        isNew={!t}
        onSave={() => adminSaveTask(t?.id ?? null, v)}
        onSaved={() => !t && setV(empty)}
        onDelete={t ? () => adminDeleteTask(t.id) : undefined}
        deleteMessage={`이 할 일을 지울까요? 작업 기록 ${logCount}개도 함께 지워집니다.`}
      />
    </tr>
  );
}

export function TasksTable({ tasks, members, logs }: { tasks: Task[]; members: Member[]; logs: WorkLog[] }) {
  return (
    <Table head={["번호", "제목", "담당자", "상태", "마감", "동작"]}>
      <TaskRow members={members} logs={logs} />
      {tasks.map((t) => (
        <TaskRow key={`${t.id}|${t.title}|${t.assignee}|${t.status}|${t.due_date}`} t={t} members={members} logs={logs} />
      ))}
    </Table>
  );
}

// ---------- 작업 기록 ----------

function LogRow({ l, tasks, members }: { l?: WorkLog; tasks: Task[]; members: Member[] }) {
  const empty = { task_id: 0, member: "", hours: 1, note: "" };
  const [v, setV] = useState(l ? { task_id: l.task_id, member: l.member, hours: l.hours, note: l.note ?? "" } : empty);

  return (
    <tr className={rowCls(!l)}>
      <td className={`${td} w-36`}>
        <select aria-label="팀원" value={v.member} onChange={(e) => setV({ ...v, member: e.target.value })} className={cellInput}>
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
      </td>
      <td className={td}>
        <select aria-label="할 일" value={v.task_id || ""} onChange={(e) => setV({ ...v, task_id: Number(e.target.value) })} className={cellInput}>
          <option value="" disabled>
            할 일
          </option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {taskNo(t.id)} {t.title}
            </option>
          ))}
        </select>
      </td>
      <td className={`${td} w-20`}>
        <input aria-label="시간" type="number" step="0.5" min="0.5" max="24" value={v.hours} onChange={(e) => setV({ ...v, hours: Number(e.target.value) })} className={`${cellInput} num`} />
      </td>
      <td className={td}>
        <input aria-label="메모" placeholder="메모" value={v.note} maxLength={200} onChange={(e) => setV({ ...v, note: e.target.value })} className={cellInput} />
      </td>
      <Actions
        isNew={!l}
        onSave={() => adminSaveLog(l?.id ?? null, v)}
        onSaved={() => !l && setV(empty)}
        onDelete={l ? () => adminDeleteLog(l.id) : undefined}
        deleteMessage="이 작업 기록을 지울까요?"
      />
    </tr>
  );
}

export function LogsTable({ logs, tasks, members }: { logs: WorkLog[]; tasks: Task[]; members: Member[] }) {
  return (
    <Table head={["팀원", "할 일", "시간", "메모", "동작"]}>
      <LogRow tasks={tasks} members={members} />
      {logs.map((l) => (
        <LogRow key={`${l.id}|${l.task_id}|${l.member}|${l.hours}|${l.note}`} l={l} tasks={tasks} members={members} />
      ))}
    </Table>
  );
}
