"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_TAB, NAV_TAB_OFF, NAV_TAB_ON } from "@/lib/ui";

export interface NavTabItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

// 모바일/데스크톱 구분 없이 상단에 항상 보이는 "탭" 형태의 메뉴.
// 화면이 좁으면 가로 스크롤, 넓으면 자연스럽게 한 줄에 펼쳐진다(햄버거 메뉴 없음).
//
// 활성 탭만 민트 틴트로 강조하고 비활성은 배경 없는 회색 텍스트로 둔다 —
// 전부 채워진 알약으로 그리면 헤더가 버튼 더미처럼 보이고 현재 위치가
// 묻힌다(lib/ui.ts의 NAV_TAB 주석 참고).
export function NavTabs({ items }: { items: NavTabItem[] }) {
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement>(null);

  // 모바일에서는 탭 줄이 가로로 넘쳐 스크롤되는데, 뒤쪽 탭(관리자 등)에 있으면
  // 활성 탭이 화면 밖이라 현재 위치가 안 보인다. 들어온 페이지의 탭을 보이는
  // 곳으로 끌어온다(스크롤 위치만 건드리는 DOM 효과 — 상태 변경 없음).
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  return (
    <nav
      aria-label="주요 메뉴"
      className="scrollbar-hide -mx-1 flex items-center gap-0.5 overflow-x-auto px-1 sm:overflow-visible"
    >
      {items.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            ref={active ? activeRef : undefined}
            href={item.href}
            prefetch
            aria-current={active ? "page" : undefined}
            className={`${NAV_TAB} ${active ? NAV_TAB_ON : NAV_TAB_OFF}`}
          >
            <span className={`[&>svg]:h-4 [&>svg]:w-4 ${active ? "" : "opacity-70"}`}>{item.icon}</span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
