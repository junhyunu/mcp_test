import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { daylineJson } from "@/lib/project-settings";

// 이 프로젝트를 코드 폴더에 잇는 방법: .dayline.json 내용 + 복사, 키가 없으면 키 만들기로
export function ClaudeConnect({ slug, hasKey }: { slug: string; hasKey: boolean }) {
  const json = daylineJson(slug);
  return (
    <div className="flex flex-col gap-3 p-4 break-keep">
      <p className="text-[13px]">이 파일을 코드 폴더 맨 위에 두면 Claude 가 이 프로젝트에 기록해요.</p>

      <figure className="overflow-hidden rounded-md border border-panel-line">
        <figcaption className="flex min-h-11 items-center justify-between gap-2 border-b border-line-2 bg-panel-head pl-3 pr-1">
          <span className="num text-[12px] text-text-2">.dayline.json</span>
          <CopyButton
            text={json}
            label="복사"
            name=".dayline.json 복사"
            className="btn-ghost h-11 min-h-11 shadow-none sm:h-10 sm:min-h-10"
          />
        </figcaption>
        <pre className="num px-3 py-2.5 text-[13px] leading-5 whitespace-pre-wrap [overflow-wrap:anywhere] select-all" dir="ltr">
          <code>{json.trimEnd()}</code>
        </pre>
      </figure>

      <p className="text-[12px] text-text-2">
        커밋해 두면 팀원도 같은 설정을 써요. 비밀 값은 들어 있지 않아요.
      </p>

      {hasKey ? (
        <div className="flex flex-col gap-1 border-t border-line-2 pt-3 text-[13px]">
          <p className="flex items-start gap-1.5">
            <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" className="mt-[3px] shrink-0 text-st-done">
              <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>
              Claude 연결 키가 있어요. 이 PC 에 <code className="num text-[12px]">DAYLINE_KEY</code> 로 등록돼 있어야 기록돼요.
            </span>
          </p>
          <Link href="/settings/keys" className="ml-5 inline-flex min-h-11 w-fit items-center font-semibold text-accent underline-offset-2 hover:underline sm:min-h-10">
            키 관리
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-md border border-line-2 bg-fill px-3 py-3">
          <p className="text-[13px]">
            아직 Claude 연결 키가 없어요. 키를 만들어 PC 에 <code className="num text-[12px]">DAYLINE_KEY</code> 로 등록해야 Claude 가 기록할 수 있어요.
          </p>
          <Link href="/settings/keys" className="btn-primary h-11 min-h-11 w-fit sm:h-10 sm:min-h-10">
            키 만들기
          </Link>
        </div>
      )}
    </div>
  );
}
