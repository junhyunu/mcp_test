import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loginPath, safeNext } from "@/lib/next-path";
import { callbackFailKind, callbackFailNext } from "@/lib/auth-form";

// 가입 확인 메일의 링크 · 비밀번호 재설정 메일의 링크 · 구글 로그인이 돌아오는 곳: code 를 로그인 세션으로 바꾸고 next 로 보낸다.
// 프로필이 없는 사람은 next 화면의 문(requireMember)이 /welcome 으로 보낸다.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNext(params.get("next"));

  // 실패 문구: 재설정 메일(flow=recovery)은 recovery, 가입 확인 메일(flow=signup · 만료된 메일 링크)은 confirm,
  // 구글(flow=oauth)은 oauth, 어디서 왔는지 모르면(이 변경 전에 보낸 메일 · 그냥 들어온 요청) callback. 문구만 고르는 값이다
  const kind = callbackFailKind(params.get("flow"), params.get("error_code"));
  // 재설정이 실패하면 로그인 뒤 새 비밀번호 화면이 아니라 원래 가려던 곳으로
  const fail = () =>
    NextResponse.redirect(new URL(loginPath(callbackFailNext(kind, next), { error: kind }), request.nextUrl.origin));

  // 구글에서 취소했거나 Supabase 가 오류를 돌려준 경우
  if (params.get("error") || params.get("error_description")) return fail();

  const code = params.get("code");
  if (!code) return fail();

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail();

  return NextResponse.redirect(new URL(next, request.nextUrl.origin));
}
