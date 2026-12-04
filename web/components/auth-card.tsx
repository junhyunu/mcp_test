// 로그인 · 비밀번호 재설정 화면의 가운데 카드 (위 테두리 강조 · 제목 · 설명 · 본문)
export function AuthCard({
  id,
  title,
  description,
  children,
  footer,
  descriptionGap = 4,
}: {
  id: string;
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
  /** 카드 아래 작은 글씨 (예: 약관 링크) */
  footer?: React.ReactNode;
  /** 제목 ↔ 설명 간격 (px). 설명이 두 줄 묶음(이메일 줄 + 안내)이면 8 */
  descriptionGap?: 4 | 8;
}) {
  return (
    <main className="mx-auto flex min-h-[calc(100dvh-57px)] max-w-[400px] flex-col justify-center px-4 py-10">
      <section aria-labelledby={id} className="panel overflow-hidden border-t-2 border-t-accent">
        <div className="border-b border-panel-line px-5 py-4">
          <h1 id={id} className="text-[18px] font-semibold">
            {title}
          </h1>
          <p className={`${descriptionGap === 8 ? "mt-2" : "mt-1"} text-[13px] text-text-2`}>{description}</p>
        </div>
        {children}
      </section>
      {footer}
    </main>
  );
}
