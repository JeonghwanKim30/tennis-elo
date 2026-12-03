// 내 프로필 상단 요약(현재 연승 / 최근 5전 / ELO 추이)에 쓰는 순수 집계 함수.
// DB·React와 분리해 두고 테스트로 고정한다 — 연승 계산은 "어디서부터 세느냐"를
// 한 번 틀리면 화면에서는 그럴듯해 보이는 숫자가 나와 발견이 늦다.

export type ProfileOutcome = "WIN" | "LOSS" | "DRAW";

export interface ProfileMatchRecord {
  id: string;
  type: "SINGLES" | "DOUBLES";
  outcome: ProfileOutcome;
  /** 이 경기에서 본인이 실제로 얻은 ELO 변동량(EloHistory.delta). 기록이 없으면 0. */
  delta: number;
  /** 이 경기 직후 본인의 레이팅(EloHistory.ratingAfter). 기록이 없으면 null. */
  ratingAfter: number | null;
  /** 경기일(MatchDay.date) — 그래프 X축 라벨과 툴팁에 쓴다. */
  date: Date;
  opponentNames: string[];
  teammateName: string | null;
  /** "6:4" 형태. 점수가 없으면 null. */
  scoreLabel: string | null;
}

export interface CurrentStreak {
  /** NONE은 "완료된 경기가 한 건도 없음". */
  kind: ProfileOutcome | "NONE";
  count: number;
}

export interface RecentFormSummary {
  /** 실제로 집계된 경기 수 — 5경기가 안 되면 그보다 작다. */
  size: number;
  wins: number;
  losses: number;
  draws: number;
  /** 0~100, 소수 1자리. 무승부도 분모에 포함한다(리더보드·리캡과 같은 기준). */
  winRate: number;
  /** 최근 n경기 ELO 변동 합계 — 음수일 수 있다. */
  eloChange: number;
  /** 폼 스트립용 — 오래된 경기부터(왼쪽) 최신(오른쪽) 순서. */
  form: ProfileOutcome[];
  /** ELO 변동폭이 가장 컸던 경기 — "주요 매치" 한 줄 요약용. 없으면 null. */
  highlight: ProfileMatchRecord | null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * 가장 최근 경기부터 같은 결과가 몇 번 연속됐는지 센다.
 *
 * records는 **최신 경기가 앞**(approvalSeq 내림차순)이어야 한다. 무승부는
 * 연승/연패를 끊되 그 자체로 하나의 상태(kind: "DRAW")로 돌려준다 — 끊겼다고
 * 0연승으로 뭉뚱그리면 "최근에 무승부를 했다"는 정보가 사라진다.
 */
export function currentStreak(recordsNewestFirst: ProfileMatchRecord[]): CurrentStreak {
  if (recordsNewestFirst.length === 0) return { kind: "NONE", count: 0 };
  const kind = recordsNewestFirst[0].outcome;
  let count = 0;
  for (const r of recordsNewestFirst) {
    if (r.outcome !== kind) break;
    count += 1;
  }
  return { kind, count };
}

/** 현재 폼을 사람이 읽는 한 줄로. 연승이 아닐 때도 어색하지 않게 문구를 나눈다. */
export function streakLabel(streak: CurrentStreak): string {
  switch (streak.kind) {
    case "WIN":
      return `${streak.count}연승 중`;
    case "LOSS":
      return `${streak.count}연패 중`;
    case "DRAW":
      return streak.count > 1 ? `${streak.count}무승부` : "무승부";
    default:
      return "0연승";
  }
}

/**
 * 최근 n경기(기본 5) 흐름 요약.
 * records는 최신 경기가 앞이어야 하며, form은 읽기 순서에 맞춰 뒤집어 돌려준다.
 */
export function recentFormSummary(
  recordsNewestFirst: ProfileMatchRecord[],
  size = 5
): RecentFormSummary {
  const slice = recordsNewestFirst.slice(0, size);
  const wins = slice.filter((r) => r.outcome === "WIN").length;
  const losses = slice.filter((r) => r.outcome === "LOSS").length;
  const draws = slice.filter((r) => r.outcome === "DRAW").length;
  const eloChange = slice.reduce((sum, r) => sum + r.delta, 0);

  // 변동폭이 가장 컸던 경기 — 동률이면 더 최근 경기를 고른다(slice가 최신 우선이라
  // 엄격한 부등호만 쓰면 자연히 앞쪽이 남는다).
  let highlight: ProfileMatchRecord | null = null;
  for (const r of slice) {
    if (!highlight || Math.abs(r.delta) > Math.abs(highlight.delta)) highlight = r;
  }

  return {
    size: slice.length,
    wins,
    losses,
    draws,
    winRate: slice.length > 0 ? round1((wins / slice.length) * 100) : 0,
    eloChange,
    form: slice.map((r) => r.outcome).reverse(),
    highlight: highlight && highlight.delta === 0 ? null : highlight,
  };
}

export interface EloTrendPoint {
  matchId: string;
  /** 1부터 시작하는 경기 순번(X축). */
  index: number;
  rating: number;
  delta: number;
  outcome: ProfileOutcome;
  date: Date;
  label: string;
}

/**
 * 종목별 ELO 추이 좌표. records는 최신 우선으로 받아 **오래된 순으로 뒤집어**
 * 돌려준다(그래프는 왼쪽이 과거다).
 *
 * ratingAfter가 없는 경기(ELO를 반영하지 않는 특수 이벤트 등)는 선이 끊기지
 * 않도록 아예 제외한다 — 0으로 채우면 그래프가 바닥까지 곤두박질친다.
 */
export function buildEloTrend(
  recordsNewestFirst: ProfileMatchRecord[],
  type: "SINGLES" | "DOUBLES"
): EloTrendPoint[] {
  return recordsNewestFirst
    .filter((r) => r.type === type && r.ratingAfter !== null)
    .reverse()
    .map((r, i) => ({
      matchId: r.id,
      index: i + 1,
      rating: Math.round(r.ratingAfter!),
      delta: r.delta,
      outcome: r.outcome,
      date: r.date,
      label: r.scoreLabel
        ? `${r.opponentNames.join("·") || "상대"} ${r.scoreLabel}`
        : r.opponentNames.join("·") || "상대",
    }));
}
