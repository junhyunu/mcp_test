import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { PATH_HEADER } from "@/lib/next-path";

// 요청마다 로그인 세션을 갱신해서 쿠키가 만료되지 않게 한다.
// 그리고 지금 주소(경로 + 쿼리)를 요청 헤더로 넘겨, 레이아웃이 로그인 뒤 돌아올 곳을 알게 한다.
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

  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
