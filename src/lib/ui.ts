/**
 * 역할별 타이포/밀도 토큰.
 *
 * 같은 역할의 요소(이름, 수치, 뱃지, 버튼, 페이지 여백)가 화면마다 제각각
 * 커지고 벌어지는 걸 막기 위해, 클래스 문자열을 여기 한 곳에 모아두고 각
 * 화면이 가져다 쓴다. CSS 클래스 대신 Tailwind 문자열 상수로 둔 이유는,
 * globals.css에 직접 선언하면 Tailwind 유틸리티 레이어보다 우선순위가 높아져
 * 예외가 필요한 자리에서 text-* 로 덮어쓸 수 없기 때문이다
 * (globals.css의 .surface-card / .event-card 주석 참고).
 *
 * 기준은 리더보드 화면이다 — 한 화면에 가장 많은 정보를 담으면서도 모바일에서
 * 읽고 누르기 불편하지 않은 밀도로 맞춰져 있다.
 */

// ── 페이지 / 섹션 ──────────────────────────────────────────────
/** 모든 페이지의 <main> 공통 — 좌우 여백·세로 리듬을 한 값으로 고정. */
export const PAGE_MAIN = "mx-auto w-full space-y-3 px-4 py-5";
export const PAGE_MAIN_NARROW = `${PAGE_MAIN} max-w-2xl`;
export const PAGE_MAIN_WIDE = `${PAGE_MAIN} max-w-3xl`;

/** 페이지 제목(h1). */
export const UI_PAGE_TITLE = "text-xl leading-tight font-bold";
/** 섹션 제목(h2). */
export const UI_SECTION_TITLE = "mb-2 text-base leading-tight font-semibold";

/** 카드 내부 여백 — 리스트 행/카드 공통. */
export const CARD_PAD = "px-3 py-2";
/** 설명·입력이 들어가는 넓은 카드(폼, 패널). */
export const PANEL_PAD = "p-4";

// ── 텍스트 역할 ────────────────────────────────────────────────
/** 사람 이름(회원·게스트·상대·파트너) — 어디서 나오든 같은 크기/굵기. */
export const UI_NAME = "text-sm leading-tight font-medium";
/** 보조 설명·메타 라벨(날짜, 상태 문구 등). */
export const UI_META = "text-[11px] leading-tight text-muted-foreground";
/** 본문 설명 문단. */
export const UI_BODY = "text-sm leading-snug text-muted-foreground";
/** 뱃지(티어·상태·라운드) 안의 글자. */
export const UI_BADGE = "text-[11px] leading-none font-semibold whitespace-nowrap";

/**
 * 핵심 수치(ELO, 경기 수, 승률, 스코어).
 * stat-num은 globals.css에서 Barlow Condensed + tabular-nums를 지정한다 —
 * 자릿수가 달라도 숫자 폭이 같아야 목록에서 세로줄이 흔들리지 않는다.
 * 크기는 자리마다 달라지므로(목록은 작게, 프로필 카드는 크게) 여기서 정하지
 * 않고 쓰는 쪽에서 text-* 로 붙인다.
 */
export const UI_STAT = "stat-num font-semibold whitespace-nowrap";

// ── 버튼 ──────────────────────────────────────────────────────
/** 탭/필터처럼 한 줄에 여러 개 늘어서는 보조 컨트롤. */
export const BTN_PILL =
  "tab-pill btn-press touch-target-sm rounded-full px-2.5 py-1 text-xs leading-tight font-medium whitespace-nowrap";
// 활성 알약에 그림자를 깔지 않는다 — 탭이 한 줄에 여러 개 늘어서는 자리라
// 그림자가 겹치면 버튼 하나하나가 튀어나와 보여 투박해진다(메인 내비게이션과
// 같은 결로 평평하게 둔다).
export const BTN_PILL_ON = "bg-primary text-white";
export const BTN_PILL_OFF = "bg-muted text-foreground/70 hover:bg-muted/70";

/**
 * 메인 내비게이션 탭(경기 목록/리더보드/상대전적/내 프로필/관리자).
 *
 * 화면 안의 필터 알약(BTN_PILL)과 달리 비활성 탭에 배경을 깔지 않는다 —
 * 모든 탭이 회색 박스로 채워져 있으면 헤더가 버튼 더미처럼 보이고, 정작
 * 어디에 있는지가 눈에 안 들어온다. 활성 탭만 은은한 민트 틴트로 띄우고
 * 나머지는 차분한 회색 텍스트로 둔다(그림자 없음).
 */
export const NAV_TAB =
  "tab-pill btn-press touch-target-sm shrink-0 rounded-full px-3 py-1.5 text-xs leading-tight font-medium whitespace-nowrap transition-colors";
export const NAV_TAB_ON = "bg-primary/12 font-semibold text-primary";
export const NAV_TAB_OFF = "text-muted-foreground hover:bg-muted/70 hover:text-foreground";

/** 폼 제출 등 주요 액션 — 터치 영역을 넉넉히 유지한다. */
export const BTN_PRIMARY =
  "btn-press touch-target rounded-full bg-primary px-4 py-2 text-sm leading-tight font-medium whitespace-nowrap text-white shadow-md shadow-primary/25 disabled:opacity-50";
/** 모달/다이얼로그의 보조 버튼(취소 등). */
export const BTN_SECONDARY =
  "btn-press touch-target rounded-full bg-muted px-4 py-2 text-sm leading-tight font-medium whitespace-nowrap text-foreground/70 disabled:opacity-50";
