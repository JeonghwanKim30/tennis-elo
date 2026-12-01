import { TennisBearHero } from "@/components/TennisBearHero";
import { TeddiWordmark } from "@/components/TeddiMark";

// 홈은 브랜드만 보여주는 화면이다. 예전엔 설명 문구 아래에 경기 목록/내 프로필/
// 리더보드 바로가기 버튼을 깔았는데, 전부 상단 내비게이션에 이미 있는 항목이라
// 같은 화면에 같은 링크가 두 벌로 보였다(로그인 전의 로그인/회원가입도 마찬가지).
export default function Home() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-4 py-16 text-center">
      <TennisBearHero className="h-56 w-56 sm:h-64 sm:w-64" />
      <TeddiWordmark size="md" />
      {/* 두 줄로 보여야 하는 문구라 <br />로 줄을 고정한다 — 화면 폭에 따라
          끊기는 위치가 달라지면 "테니스 좋아 만세"가 윗줄에 붙어버린다. */}
      <p className="text-muted-foreground">
        테디베어 동호회 공식 앱!
        <br />
        테니스 좋아 만세
      </p>
    </main>
  );
}
