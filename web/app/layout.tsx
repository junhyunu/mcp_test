import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "dayLine", template: "%s · dayLine" },
  description: "프로젝트마다 누가 어떤 일을 맡아 얼마나 했는지 함께 보는 곳",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef0f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0d10" },
  ],
};

// 첫 화면을 그리기 전에 저장된 모드를 적용해 반대 색이 번쩍이지 않게 한다
// (예전 이름 spacelog-theme 에 저장된 값은 dayline-theme 로 옮긴다)
const THEME_SCRIPT = `try{var s=localStorage,o=s.getItem("spacelog-theme");if(o!==null){if(s.getItem("dayline-theme")===null)s.setItem("dayline-theme",o);s.removeItem("spacelog-theme")}var t=s.getItem("dayline-theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
