import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { loginPath, needsLogin, PATH_HEADER } from "@/lib/next-path";

// 요청마다 로그인 세션을 갱신해서 쿠키가 만료되지 않게 한다.
// 그리고 지금 주소(경로 + 쿼리)를 요청 헤더로 넘겨, 레이아웃이 로그인 뒤 돌아올 곳을 알게 한다.
// 로그인 안 한 채 로그인이 필요한 화면을 열면(GET · HEAD) /login?next=<지금 주소> 로 보낸다 (각 화면의 requireMember 와 이중으로 막는다).
export async function proxy(request: NextRequest) {
  // 브라우저가 보낸 같은 이름의 헤더는 믿지 않고 항상 덮어쓴다
  const url = request.nextUrl.clone();
  url.searchParams.delete("_rsc");
  const here = `${url.pathname}${url.search}`;

  const forward = () => {
    const headers = new Headers(request.headers);
    headers.set(PATH_HEADER, here);
    return NextResponse.next({ request: { headers } });
  };
  let response = forward();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = forward();
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 화면을 여는 요청(GET · HEAD)만 돌려보낸다. 서버 액션 같은 다른 요청은 그대로 두고 RLS · 화면의 문이 막는다
  const opensPage = request.method === "GET" || request.method === "HEAD";
  if (!user && opensPage && needsLogin(request.nextUrl.pathname)) {
    const to = NextResponse.redirect(new URL(loginPath(here), request.url));
    // 세션 갱신 중 바뀐(지워진) 쿠키도 그대로 브라우저에 전한다
    response.cookies.getAll().forEach((c) => to.cookies.set(c));
    return to;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
