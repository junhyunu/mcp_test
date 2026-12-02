/**
 * 꼭 적을 칸 표시: 라벨 뒤 빨간 *.
 * 별표는 눈으로만 보는 표시다 (aria-hidden). 화면 읽기 프로그램에는 칸의 required / aria-required 가 "필수"로 알린다.
 * 선택 칸은 별표 없이 라벨에 "(선택)"을 붙인다.
 * 안내 문구(RequiredLegend)는 꼭 적을 칸과 선택 칸이 섞인 폼에만 한 번 둔다.
 */

/** 라벨 글자 뒤에 붙이는 빨간 * (--danger: 패널 위 라이트 6.05:1 · 다크 5.83:1) */
export function RequiredMark() {
  return (
    <span aria-hidden="true" className="ml-0.5 font-semibold text-danger">
      *
    </span>
  );
}

/** 칸 라벨: 글자 + (required 면) 빨간 * */
export function FieldLabel({
  htmlFor,
  required,
  className = "text-[12px] font-medium text-text-2",
  children,
}: {
  htmlFor: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className={className}>
      {children}
      {required && <RequiredMark />}
    </label>
  );
}

/** 폼 맨 위 한 줄 안내. 화면 읽기 프로그램은 칸마다 "필수"를 듣으므로 읽지 않는다 */
export function RequiredLegend({ className = "" }: { className?: string }) {
  return (
    <p aria-hidden="true" className={`text-[12px] text-text-2 ${className}`}>
      <span className="font-semibold text-danger">*</span> 표시는 꼭 적어야 해요
    </p>
  );
}
