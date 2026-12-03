import { TennisBearHero } from "@/components/TennisBearHero";
import { TeddiWordmark } from "@/components/TeddiMark";

// 웹앱 접속/라우트 전환 중에 Next가 보여주는 로딩 화면.
//
// 예전엔 "/"에 브랜드 랜딩 페이지가 따로 있었는데, 로그인하면 곧장 내 프로필로
// 들어가는 흐름에서 그 화면은 한 번 거쳐 가는 중간 단계일 뿐이었다. 곰 캐릭터와
// 워드마크, 소개 문구를 이 로딩 화면으로 옮겨 "들어오는 동안" 브랜드를 보여주고,
// 끝나면 바로 내 프로필이 뜨게 했다.
//
// 카드/테두리/그림자를 일부러 두지 않는다 — 로고를 감싸는 박스가 있으면 배경과
// 색이 달라 화면 한가운데 사각형 경계가 보인다. 배경을 앱 배경색(--background)
// 그대로 깔고 inset-0 + 100dvh로 화면 전체를 덮어, 스플래시에서 이 화면을 거쳐
// 실제 페이지로 넘어갈 때까지 같은 색이 끊김 없이 이어지게 한다.
export default function Loading() {
  return (
    <div className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col items-center justify-center gap-3 bg-background px-4 text-center">
      <TennisBearHero className="h-40 w-40 sm:h-48 sm:w-48" />
      <TeddiWordmark size="md" />
      {/* 두 줄로 보여야 하는 문구라 <br />로 줄을 고정한다 — 화면 폭에 따라
          끊기는 위치가 달라지면 "테니스 좋아 만세"가 윗줄에 붙어버린다. */}
      <p className="text-sm leading-snug text-muted-foreground">
        테디베어 동호회 공식 앱!
        <br />
        테니스 좋아 만세
      </p>
      <span
        aria-hidden="true"
        className="mt-1 h-5 w-5 animate-spin rounded-full border-2 border-primary/25 border-t-primary"
      />
      <span className="sr-only">불러오는 중</span>
    </div>
  );
}
