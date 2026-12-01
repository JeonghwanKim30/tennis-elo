import { TeddiWordmark } from "@/components/TeddiMark";

// 라우트 전환 중에 Next가 보여주는 로딩 화면.
//
// 카드/테두리/그림자를 일부러 두지 않는다 — 로고를 감싸는 박스가 있으면 배경과
// 색이 달라 화면 한가운데 사각형 경계가 보인다. 배경을 앱 배경색(--background)
// 그대로 깔고 inset-0 + 100dvh로 화면 전체를 덮어, 스플래시에서 이 화면을 거쳐
// 실제 페이지로 넘어갈 때까지 같은 색이 끊김 없이 이어지게 한다.
export default function Loading() {
  return (
    <div className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col items-center justify-center gap-3 bg-background">
      <TeddiWordmark size="md" />
      <span
        aria-hidden="true"
        className="h-5 w-5 animate-spin rounded-full border-2 border-primary/25 border-t-primary"
      />
      <span className="sr-only">불러오는 중</span>
    </div>
  );
}
