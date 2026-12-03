import { describe, it, expect } from "vitest";
import {
  buildEloTrend,
  currentStreak,
  recentFormSummary,
  streakLabel,
  type ProfileMatchRecord,
  type ProfileOutcome,
} from "./profileInsights";

let seq = 0;
function rec(
  outcome: ProfileOutcome,
  over: Partial<ProfileMatchRecord> = {}
): ProfileMatchRecord {
  seq += 1;
  return {
    id: `m${seq}`,
    type: "DOUBLES",
    outcome,
    delta: outcome === "WIN" ? 10 : outcome === "LOSS" ? -10 : 0,
    ratingAfter: 1000,
    date: new Date("2026-11-01T00:00:00Z"),
    opponentNames: ["상대"],
    teammateName: null,
    scoreLabel: "6:4",
    ...over,
  };
}

describe("currentStreak", () => {
  it("counts consecutive wins from the most recent match", () => {
    // 최신 우선 순서: 승 승 승 패 ...
    const s = currentStreak([rec("WIN"), rec("WIN"), rec("WIN"), rec("LOSS"), rec("WIN")]);
    expect(s).toEqual({ kind: "WIN", count: 3 });
  });

  it("reports a losing run instead of silently showing 0연승", () => {
    expect(currentStreak([rec("LOSS"), rec("LOSS"), rec("WIN")])).toEqual({ kind: "LOSS", count: 2 });
  });

  it("treats a draw as its own state so the streak is not misread as a win", () => {
    expect(currentStreak([rec("DRAW"), rec("WIN"), rec("WIN")])).toEqual({ kind: "DRAW", count: 1 });
  });

  it("returns NONE with no matches", () => {
    expect(currentStreak([])).toEqual({ kind: "NONE", count: 0 });
  });

  it("labels every state without an awkward phrase", () => {
    expect(streakLabel({ kind: "WIN", count: 3 })).toBe("3연승 중");
    expect(streakLabel({ kind: "LOSS", count: 2 })).toBe("2연패 중");
    expect(streakLabel({ kind: "DRAW", count: 1 })).toBe("무승부");
    expect(streakLabel({ kind: "DRAW", count: 2 })).toBe("2무승부");
    expect(streakLabel({ kind: "NONE", count: 0 })).toBe("0연승");
  });
});

describe("recentFormSummary", () => {
  it("summarises the last 5 matches and orders the form strip oldest to newest", () => {
    const records = [
      rec("WIN", { delta: 12 }),
      rec("WIN", { delta: 8 }),
      rec("LOSS", { delta: -20 }),
      rec("WIN", { delta: 9 }),
      rec("WIN", { delta: 7 }),
      rec("LOSS", { delta: -30 }), // 6번째 — 집계에서 빠져야 한다
    ];
    const s = recentFormSummary(records);
    expect(s.size).toBe(5);
    expect(s.wins).toBe(4);
    expect(s.losses).toBe(1);
    expect(s.winRate).toBe(80);
    expect(s.eloChange).toBe(16); // 12+8-20+9+7
    expect(s.form).toEqual(["WIN", "WIN", "LOSS", "WIN", "WIN"]);
    expect(s.highlight?.delta).toBe(-20); // 변동폭이 가장 컸던 경기
  });

  it("counts draws in the denominator, like the leaderboard and recap do", () => {
    const s = recentFormSummary([rec("WIN"), rec("DRAW"), rec("LOSS"), rec("WIN")]);
    expect(s.size).toBe(4);
    expect(s.draws).toBe(1);
    expect(s.winRate).toBe(50);
  });

  it("handles fewer than 5 matches and an empty history without NaN", () => {
    const two = recentFormSummary([rec("WIN"), rec("LOSS")]);
    expect(two.size).toBe(2);
    expect(two.winRate).toBe(50);

    const none = recentFormSummary([]);
    expect(none).toMatchObject({ size: 0, wins: 0, winRate: 0, eloChange: 0, highlight: null });
    expect(none.form).toEqual([]);
  });

  it("drops the highlight when no match actually moved the rating", () => {
    expect(recentFormSummary([rec("DRAW", { delta: 0 })]).highlight).toBeNull();
  });
});

describe("buildEloTrend", () => {
  it("keeps only the requested type and flips to oldest-first", () => {
    const records = [
      rec("WIN", { type: "SINGLES", ratingAfter: 1030 }),
      rec("LOSS", { type: "DOUBLES", ratingAfter: 980 }),
      rec("LOSS", { type: "SINGLES", ratingAfter: 1010 }),
    ];
    const trend = buildEloTrend(records, "SINGLES");
    expect(trend.map((p) => p.rating)).toEqual([1010, 1030]);
    expect(trend.map((p) => p.index)).toEqual([1, 2]);
  });

  it("skips matches with no ELO record so the line never drops to zero", () => {
    const trend = buildEloTrend(
      [rec("WIN", { type: "SINGLES", ratingAfter: null }), rec("WIN", { type: "SINGLES", ratingAfter: 1005 })],
      "SINGLES"
    );
    expect(trend).toHaveLength(1);
    expect(trend[0].rating).toBe(1005);
  });

  it("returns an empty series when the player has never played that type", () => {
    expect(buildEloTrend([rec("WIN", { type: "DOUBLES" })], "SINGLES")).toEqual([]);
  });

  it("builds a readable label from the opponents and score", () => {
    const [p] = buildEloTrend(
      [rec("WIN", { type: "SINGLES", opponentNames: ["김정환", "전인성"], scoreLabel: "6:3" })],
      "SINGLES"
    );
    expect(p.label).toBe("김정환·전인성 6:3");
  });
});
