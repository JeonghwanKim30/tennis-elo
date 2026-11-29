import { describe, expect, it } from "vitest";
import { buildMatchCountRanking, type RatingRowLike } from "./leaderboard";

function row(
  userId: string,
  rating: number,
  wins: number,
  losses: number,
  draws = 0
): RatingRowLike {
  return {
    userId,
    rating,
    wins,
    losses,
    draws,
    user: { name: userId, gender: "MALE", avatarSrc: "" },
  };
}

describe("buildMatchCountRanking", () => {
  it("merges singles and doubles into one total per user", () => {
    const rows = buildMatchCountRanking([row("a", 1300, 3, 2)], [row("a", 1400, 4, 1)]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: "a", totalMatches: 10, wins: 7, losses: 3, draws: 0 });
  });

  it("sorts by total matches descending", () => {
    const rows = buildMatchCountRanking(
      [row("few", 1500, 1, 1), row("many", 1100, 10, 10)],
      [row("many", 1100, 5, 5)]
    );
    expect(rows.map((r) => r.userId)).toEqual(["many", "few"]);
    expect(rows[0].totalMatches).toBe(30);
  });

  it("breaks a tie on total matches by win rate, then rating", () => {
    const rows = buildMatchCountRanking(
      [
        row("lowRate", 1400, 2, 8), // 10경기 20%
        row("highRate", 1200, 8, 2), // 10경기 80%
      ],
      []
    );
    expect(rows.map((r) => r.userId)).toEqual(["highRate", "lowRate"]);

    const sameRate = buildMatchCountRanking(
      [row("lowElo", 1100, 5, 5), row("highElo", 1600, 5, 5)],
      []
    );
    expect(sameRate.map((r) => r.userId)).toEqual(["highElo", "lowElo"]);
  });

  it("counts draws in the denominator but not as wins", () => {
    const rows = buildMatchCountRanking([row("a", 1200, 5, 3, 2)], []);
    expect(rows[0].totalMatches).toBe(10);
    expect(rows[0].winRate).toBe(50);
  });

  it("uses the highest rating among types that finished placement", () => {
    // 단식은 배치 중(3경기)이고 복식만 배치 완료(6경기) -> 복식 레이팅을 쓴다.
    const rows = buildMatchCountRanking([row("a", 1900, 2, 1)], [row("a", 1250, 3, 3)]);
    expect(rows[0].bestRating).toBe(1250);
  });

  it("leaves bestRating null when every type is still in placement", () => {
    const rows = buildMatchCountRanking([row("a", 1800, 1, 1)], [row("a", 1700, 1, 1)]);
    expect(rows[0].bestRating).toBeNull();
    expect(rows[0].totalMatches).toBe(4);
  });

  it("does not rank users who have not played at all", () => {
    const rows = buildMatchCountRanking([row("zero", 1200, 0, 0)], [row("zero", 1200, 0, 0)]);
    expect(rows).toHaveLength(0);
  });

  it("keeps a user that only has one of the two ranking types", () => {
    const rows = buildMatchCountRanking([], [row("doublesOnly", 1300, 6, 2)]);
    expect(rows.map((r) => r.userId)).toEqual(["doublesOnly"]);
    expect(rows[0].totalMatches).toBe(8);
  });
});
