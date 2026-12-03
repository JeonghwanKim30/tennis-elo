import Link from "next/link";
import { ENTRY_PATH } from "@/lib/routes";
import { getCurrentUser } from "@/lib/session";
import { logoutAction } from "@/app/actions/auth";
import { NavTabs, type NavTabItem } from "@/components/NavTabs";
import { TeddiWordmark } from "@/components/TeddiMark";
import {
  AdminIcon,
  H2HIcon,
  LeaderboardIcon,
  LoginIcon,
  LogoutIcon,
  MatchesIcon,
  ProfileIcon,
  SignupIcon,
} from "@/components/icons";

// 로고 옆(모바일)과 탭 오른쪽 끝(데스크톱) 두 자리에 같은 버튼이 들어가므로
// 한 번만 정의해서 쓴다.
function LogoutButton() {
  return (
    <button
      type="submit"
      aria-label="로그아웃"
      className="btn-press touch-target-sm flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs leading-tight font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <LogoutIcon className="h-4 w-4" />
      <span className="hidden sm:inline">로그아웃</span>
    </button>
  );
}

export async function NavBar() {
  const user = await getCurrentUser();

  // 내 프로필이 앱의 진입 화면이므로 탭도 맨 앞에 둔다 — 들어오자마자 보이는
  // 화면의 탭이 줄 중간에 있으면 현재 위치가 어디인지 한 박자 늦게 읽힌다.
  const items: NavTabItem[] = [];
  if (user) {
    items.push({ href: "/profile", label: "내 프로필", icon: <ProfileIcon /> });
  }
  items.push(
    { href: "/matches", label: "경기 목록", icon: <MatchesIcon /> },
    { href: "/leaderboard", label: "리더보드", icon: <LeaderboardIcon /> },
    { href: "/h2h", label: "상대전적", icon: <H2HIcon /> }
  );
  if (user?.role === "ADMIN") {
    items.push({ href: "/admin", label: "관리자", icon: <AdminIcon /> });
  }
  if (!user) {
    items.push({ href: "/login", label: "로그인", icon: <LoginIcon /> });
    items.push({ href: "/signup", label: "회원가입", icon: <SignupIcon /> });
  }

  // 데스크톱은 [로고 · 탭 · 로그아웃]을 한 줄로 합쳐 헤더 높이를 절반으로
  // 줄이고, 모바일은 탭이 가로로 길어 두 줄로 떨어뜨린다.
  return (
    <header className="border-b border-border bg-card/80 backdrop-blur">
      <div className="mx-auto flex max-w-4xl flex-col gap-1.5 px-4 py-2 sm:flex-row sm:items-center sm:gap-3">
        <div className="flex shrink-0 items-center justify-between gap-3">
          <Link href={user ? ENTRY_PATH : "/login"} className="btn-press">
            <TeddiWordmark size="sm" />
          </Link>
          {user && (
            <form action={logoutAction} className="sm:hidden">
              <LogoutButton />
            </form>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <NavTabs items={items} />
        </div>

        {user && (
          <form action={logoutAction} className="hidden shrink-0 sm:block">
            <LogoutButton />
          </form>
        )}
      </div>
    </header>
  );
}
