import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { ENTRY_PATH } from "@/lib/routes";

const PUBLIC_PATHS = ["/login", "/signup"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isPublic) return NextResponse.next();

  const hasSession = request.cookies.has("tennis_session");

  // "/"에는 더 이상 페이지가 없다(랜딩 삭제). 홈 화면 바로가기(PWA start_url),
  // 북마크, 예전 링크가 전부 여기로 들어오므로 진입 화면으로 넘긴다.
  // 비로그인이면 로그인 후 랜딩이 아니라 곧바로 진입 화면으로 가도록
  // next를 "/" 대신 ENTRY_PATH로 적어 보낸다(왕복 한 번을 줄인다).
  if (pathname === "/") {
    if (hasSession) return NextResponse.redirect(new URL(ENTRY_PATH, request.url));
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", ENTRY_PATH);
    return NextResponse.redirect(loginUrl);
  }

  if (!hasSession) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|brand/|favicon.ico|icon.png|apple-icon.png|apple-touch-icon.png|manifest.json).*)",
  ],
};
