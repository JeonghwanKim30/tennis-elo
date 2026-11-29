import { isPlacement } from "./tier";
import type { Gender } from "../generated/prisma/client";

export interface RatingRowLike {
  userId: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  user: { name: string; gender: Gender; avatarSrc: string };
}

export interface MatchCountRow {
  userId: string;
  user: { name: string; gender: Gender; avatarSrc: string };
  /** 단식 + 복식 합계 출전 경기 수. */
  totalMatches: number;
  wins: number;
  losses: number;
  draws: number;
  /** 0~100. 무승부는 분모에 포함하되 승으로 치지 않는다. 경기가 없으면 null. */
  winRate: number | null;
  /**
   * 배치가 끝난 종목 중 가장 높은 레이팅. 두 종목 모두 배치 중이면 null이고
   * 화면에서는 티어 대신 "배치 중" 배지를 보여준다 — 5경기도 안 치른 종목의
   * 레이팅으로 티어를 붙이면 실제 실력과 동떨어진 배지가 달린다.
   */
  bestRating: number | null;
}

/**
 * 단식/복식 레이팅 행을 회원 단위로 합쳐 "경기 수 랭킹"을 만든다.
 *
 * 정렬: 총 경기 수 내림차순 → 동률이면 승률 → 그래도 같으면 레이팅.
 * 경기 수 랭킹은 "얼마나 많이 나왔는가"가 기준이라, ELO 랭킹과 달리
 * 배치 중(5경기 미만) 회원을 뒤로 밀지 않는다.
 */
export function buildMatchCountRanking(
  singlesRows: RatingRowLike[],
  doublesRows: RatingRowLike[]
): MatchCountRow[] {
  const byUser = new Map<string, MatchCountRow>();

  function add(row: RatingRowLike) {
    const games = row.wins + row.losses + row.draws;
    const established = !isPlacement(games);
    const current = byUser.get(row.userId);

    if (!current) {
      byUser.set(row.userId, {
        userId: row.userId,
        user: row.user,
        totalMatches: games,
        wins: row.wins,
        losses: row.losses,
        draws: row.draws,
        winRate: null,
        bestRating: established ? row.rating : null,
      });
      return;
    }

    current.totalMatches += games;
    current.wins += row.wins;
    current.losses += row.losses;
    current.draws += row.draws;
    if (established) {
      current.bestRating = current.bestRating === null ? row.rating : Math.max(current.bestRating, row.rating);
    }
  }

  for (const row of singlesRows) add(row);
  for (const row of doublesRows) add(row);

  const rows = Array.from(byUser.values()).filter((r) => r.totalMatches > 0);
  for (const r of rows) {
    r.winRate = r.totalMatches > 0 ? (r.wins / r.totalMatches) * 100 : null;
  }

  return rows.sort((a, b) => {
    if (a.totalMatches !== b.totalMatches) return b.totalMatches - a.totalMatches;
    const rateA = a.winRate ?? -1;
    const rateB = b.winRate ?? -1;
    if (rateA !== rateB) return rateB - rateA;
    return (b.bestRating ?? -1) - (a.bestRating ?? -1);
  });
}
