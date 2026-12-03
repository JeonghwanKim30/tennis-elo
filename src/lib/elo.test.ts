import { describe, expect, it } from "vitest";
import {
  doublesTeamRating,
  effectiveDoublesRating,
  lossShareDelta,
  applyCrossGenderSinglesBonus,
  calculateDoublesElo,
  calculateEloChange,
  calculateSinglesElo,
  distributeDoublesDelta,
  expectedScore,
  femaleBonusPoints,
  isCrossGenderSingles,
  kFactorFor,
  movMultiplier,
  outcomeFromScores,
  resolveTargetScore,
} from "./elo";

describe("expectedScore", () => {
  it("returns 0.5 for equal ratings", () => {
    expect(expectedScore(1200, 1200)).toBeCloseTo(0.5);
  });

  it("favors the higher-rated player", () => {
    expect(expectedScore(1400, 1200)).toBeGreaterThan(0.5);
    expect(expectedScore(1200, 1400)).toBeLessThan(0.5);
  });
});

describe("kFactorFor", () => {
  it("uses the provisional K while a player has 5 or fewer games", () => {
    expect(kFactorFor(0)).toBe(40);
    expect(kFactorFor(5)).toBe(40);
  });

  it("settles on the established K from 15 games on", () => {
    expect(kFactorFor(15)).toBe(26);
    expect(kFactorFor(50)).toBe(26);
  });

  // 예전엔 5 -> 6경기에서 32 -> 24로 뚝 떨어져 6번째 경기부터 체감이 갑자기 둔해졌다.
  it("decays smoothly between the provisional and established range", () => {
    const six = kFactorFor(6);
    const ten = kFactorFor(10);
    expect(six).toBeLessThan(40);
    expect(six).toBeGreaterThan(ten);
    expect(ten).toBeGreaterThan(26);
    expect(ten).toBeCloseTo(33, 0);
  });
});

describe("movMultiplier", () => {
  it("is clamped to 1.0 for a tied game score", () => {
    expect(movMultiplier(6, 6, 1200, 1200)).toBeCloseTo(1.0);
  });

  it("grows with a bigger game-score gap between equally rated players", () => {
    const close = movMultiplier(6, 4, 1200, 1200);
    const blowout = movMultiplier(6, 0, 1200, 1200);
    expect(blowout).toBeGreaterThan(close);
    expect(close).toBeCloseTo(Math.log(3));
  });

  it("dampens the multiplier when the higher-rated player wins as expected", () => {
    const expected = movMultiplier(6, 4, 1600, 1200); // winner rated well above loser
    expect(expected).toBeCloseTo(1.0); // raw value < 1, clamped up
  });

  it("amplifies the multiplier for an upset (lower-rated player wins)", () => {
    const upset = movMultiplier(6, 4, 1200, 1600); // winner rated well below loser
    expect(upset).toBeGreaterThan(Math.log(3));
  });
});

describe("calculateEloChange", () => {
  it("applies the provisional K-Factor (<=5 games) for an even match", () => {
    const { deltaA, deltaB } = calculateEloChange({
      ratingA: 1200,
      ratingB: 1200,
      gamesPlayedA: 0,
      gamesPlayedB: 0,
      gameScoreA: 6,
      gameScoreB: 4,
      resultForA: "WIN",
    });
    expect(deltaA).toBe(22);
    expect(deltaB).toBe(-22);
  });

  it("applies the established K-Factor (15+ games) for the same even match", () => {
    const { deltaA } = calculateEloChange({
      ratingA: 1200,
      ratingB: 1200,
      gamesPlayedA: 20,
      gamesPlayedB: 20,
      gameScoreA: 6,
      gameScoreB: 4,
      resultForA: "WIN",
    });
    expect(deltaA).toBe(14);
  });

  it("uses the lower of the two players' game counts to pick K", () => {
    // One side still provisional (0 games) even though the other is established (20 games)
    // should keep the whole match at the provisional K.
    const { deltaA } = calculateEloChange({
      ratingA: 1200,
      ratingB: 1200,
      gamesPlayedA: 0,
      gamesPlayedB: 20,
      gameScoreA: 6,
      gameScoreB: 4,
      resultForA: "WIN",
    });
    expect(deltaA).toBe(22);
  });

  it("awards fewer points for an expected win against a much lower-rated opponent", () => {
    const { deltaA } = calculateEloChange({
      ratingA: 1600,
      ratingB: 1200,
      gamesPlayedA: 0,
      gamesPlayedB: 0,
      gameScoreA: 6,
      gameScoreB: 4,
      resultForA: "WIN",
    });
    expect(deltaA).toBe(4);
  });

  it("awards more points for an upset win against a much higher-rated opponent", () => {
    const { deltaA } = calculateEloChange({
      ratingA: 1200,
      ratingB: 1600,
      gamesPlayedA: 0,
      gamesPlayedB: 0,
      gameScoreA: 6,
      gameScoreB: 4,
      resultForA: "WIN",
    });
    // 상한(MAX_DELTA_PER_MATCH)에 걸린다 — 예전엔 캡이 없어 더 크게 튀었다.
    expect(deltaA).toBe(40);
  });

  it("gives a bigger swing for a lopsided score than a close one, all else equal", () => {
    const close = calculateEloChange({
      ratingA: 1200,
      ratingB: 1200,
      gamesPlayedA: 0,
      gamesPlayedB: 0,
      gameScoreA: 6,
      gameScoreB: 4,
      resultForA: "WIN",
    });
    const blowout = calculateEloChange({
      ratingA: 1200,
      ratingB: 1200,
      gamesPlayedA: 0,
      gamesPlayedB: 0,
      gameScoreA: 6,
      gameScoreB: 0,
      resultForA: "WIN",
    });
    expect(blowout.deltaA).toBeGreaterThan(close.deltaA);
  });

  it("keeps ratings unchanged on a draw between equally rated players", () => {
    const { deltaA, deltaB } = calculateEloChange({
      ratingA: 1200,
      ratingB: 1200,
      gamesPlayedA: 0,
      gamesPlayedB: 0,
      gameScoreA: 6,
      gameScoreB: 6,
      resultForA: "DRAW",
    });
    expect(deltaA).toBe(0);
    expect(deltaB).toBe(0);
  });
});

describe("calculateSinglesElo", () => {
  it("adds the delta to the winner and subtracts it from the loser", () => {
    const result = calculateSinglesElo(1200, 0, 1200, 0, 6, 4, "WIN");
    expect(result.ratingA).toBe(1222);
    expect(result.ratingB).toBe(1178);
  });
});

describe("isCrossGenderSingles", () => {
  it("is true only when the two singles players' genders differ", () => {
    expect(isCrossGenderSingles("MALE", "FEMALE")).toBe(true);
    expect(isCrossGenderSingles("FEMALE", "MALE")).toBe(true);
    expect(isCrossGenderSingles("MALE", "MALE")).toBe(false);
    expect(isCrossGenderSingles("FEMALE", "FEMALE")).toBe(false);
  });
});

describe("resolveTargetScore", () => {
  it("picks the higher of the two scores as the winning target", () => {
    expect(resolveTargetScore(3, 5)).toBe(5);
    expect(resolveTargetScore(4, 3)).toBe(4);
  });

  it("falls back to the tied score on a draw", () => {
    expect(resolveTargetScore(3, 3)).toBe(3);
  });
});

describe("femaleBonusPoints", () => {
  it("gives no bonus for a 1점 내기(sudden-death) match", () => {
    expect(femaleBonusPoints(1)).toBe(0);
  });

  it("gives +1 for a 2~4점 내기 match", () => {
    expect(femaleBonusPoints(2)).toBe(1);
    expect(femaleBonusPoints(4)).toBe(1);
  });

  it("gives +2 for a 5점 이상 내기 match", () => {
    expect(femaleBonusPoints(5)).toBe(2);
    expect(femaleBonusPoints(11)).toBe(2);
  });
});

describe("applyCrossGenderSinglesBonus", () => {
  it("leaves scores untouched for a same-gender singles match", () => {
    expect(applyCrossGenderSinglesBonus(3, 5, "MALE", "MALE")).toEqual({ scoreA: 3, scoreB: 5 });
    expect(applyCrossGenderSinglesBonus(3, 5, "FEMALE", "FEMALE")).toEqual({ scoreA: 3, scoreB: 5 });
  });

  it("adds the bonus to whichever side is FEMALE, regardless of A/B position", () => {
    // 3:5 -> targetScore 5 -> bonus +2, female is side B
    expect(applyCrossGenderSinglesBonus(3, 5, "MALE", "FEMALE")).toEqual({ scoreA: 3, scoreB: 7 });
    // same match, female is side A instead
    expect(applyCrossGenderSinglesBonus(5, 3, "FEMALE", "MALE")).toEqual({ scoreA: 7, scoreB: 3 });
  });

  it("applies no bonus for a 1점 내기 mixed match", () => {
    expect(applyCrossGenderSinglesBonus(0, 1, "MALE", "FEMALE")).toEqual({ scoreA: 0, scoreB: 1 });
  });

  it("applies +1 for a 4점 내기 mixed match", () => {
    expect(applyCrossGenderSinglesBonus(3, 4, "MALE", "FEMALE")).toEqual({ scoreA: 3, scoreB: 5 });
  });
});

describe("outcomeFromScores", () => {
  it("judges WIN/LOSS/DRAW purely from the two scores", () => {
    expect(outcomeFromScores(5, 4)).toBe("WIN");
    expect(outcomeFromScores(4, 5)).toBe("LOSS");
    expect(outcomeFromScores(3, 3)).toBe("DRAW");
  });

  it("flips to LOSS once a bonus-adjusted score overtakes the raw leader (5:4 -> 5:6)", () => {
    // 이게 이번에 고친 버그의 핵심 시나리오: 원 스코어는 5:4로 A가 앞섰지만,
    // 보너스(+2)가 더해진 6이 A의 5를 넘어서면 ELO 판정은 A의 LOSS가 되어야 한다.
    const { scoreA, scoreB } = applyCrossGenderSinglesBonus(5, 4, "MALE", "FEMALE");
    expect(outcomeFromScores(scoreA, scoreB)).toBe("LOSS");
  });
});

describe("distributeDoublesDelta", () => {
  it("splits evenly when both teammates have the same rating", () => {
    expect(distributeDoublesDelta([1200, 1200], 16)).toEqual([16, 16]);
  });

  it("returns [0, 0] when the team delta is zero", () => {
    expect(distributeDoublesDelta([1400, 1000], 0)).toEqual([0, 0]);
  });

  it("on a gain (win), gives the below-average teammate more and the above-average teammate less", () => {
    const [aboveAvg, belowAvg] = distributeDoublesDelta([1400, 1000], 20);
    expect(aboveAvg).toBeLessThan(20);
    expect(belowAvg).toBeGreaterThan(20);
    // alpha 0.4에서 격차 400은 16:24 — 예전(alpha 1.0)엔 10:30까지 벌어져
    // 에이스가 이겨도 패배 손실을 메우지 못했다.
    expect(aboveAvg).toBe(16);
    expect(belowAvg).toBe(24);
    expect(aboveAvg + belowAvg).toBe(40); // 팀 델타*2로 합 보존
  });

  // 패배 분배는 복식 편차가 아니라 "단식 격차" 기준으로 바뀌었다. 단식이
  // 높은 쪽이 감점을 덜 받는다(약한 쪽이 공략당한 책임을 더 진다).
  it("on a loss, the teammate with the higher singles rating loses less", () => {
    const [higherSingles, lowerSingles] = distributeDoublesDelta([1200, 1200], -20, [1100, 1000]);
    expect(Math.abs(higherSingles)).toBeLessThan(Math.abs(lowerSingles));
    // 격차 100 -> delta = 100/150*0.08 = 0.0533 -> share 0.4467/0.5533
    expect(higherSingles).toBe(-18);
    expect(lowerSingles).toBe(-22);
    expect(higherSingles + lowerSingles).toBe(-40);
  });

  it("on a loss with no singles record, falls back to the doubles ratings", () => {
    // 폴백은 "복식 레이팅을 단식 자리에 넣는 것"과 같아야 한다.
    expect(distributeDoublesDelta([1400, 1000], -20)).toEqual(
      distributeDoublesDelta([1400, 1000], -20, [1400, 1000])
    );
  });

  // 패배 분배 캡: 단식 격차가 아무리 벌어져도 개인 몫이 균등분배의
  // 0.84~1.16배(share 42~58%)를 넘지 않아야 한다.
  it("clamps each loss share to 0.84~1.16x of an even split no matter how large the singles gap", () => {
    for (const gap of [200, 400, 800, 2000]) {
      const [higher, lower] = distributeDoublesDelta([1200, 1200], -20, [1000 + gap / 2, 1000 - gap / 2]);
      expect(Math.abs(higher)).toBeGreaterThanOrEqual(Math.round(20 * 0.84));
      expect(Math.abs(lower)).toBeLessThanOrEqual(Math.round(20 * 1.16));
      expect(higher + lower).toBe(-40);
    }
  });

  // 포화점이 150이므로, 현재 로스터 폭(최대 155) 안에서는 캡에 거의 닿지 않고
  // 격차가 커질수록 단조롭게 벌어져야 한다(2단계 on/off가 아니어야 한다).
  it("scales smoothly across the club's actual singles spread instead of saturating", () => {
    const spreads = [30, 60, 90, 120].map((gap) => {
      const [higher] = distributeDoublesDelta([1200, 1200], -20, [1000 + gap, 1000]);
      return Math.abs(higher);
    });
    expect(spreads).toEqual([...spreads].sort((a, b) => b - a)); // 격차가 클수록 덜 잃음
    expect(new Set(spreads).size).toBeGreaterThan(2);
  });

  // 승리 분배는 기존 그대로 — 복식 편차 기준이고 단식은 쓰지 않는다.
  it("ignores singles ratings entirely on a win", () => {
    expect(distributeDoublesDelta([1400, 1000], 20, [1000, 1400])).toEqual(
      distributeDoublesDelta([1400, 1000], 20)
    );
  });

  it("still produces a visibly different split for a realistic club-level gap (140) instead of rounding away to identical values", () => {
    // 실제 버그 리포트 시나리오 재현: 140점 격차의 두 선수가 팀 델타 10을
    // 나눠 가질 때 예전 공식(팀 평균으로 나눔)은 둘 다 10으로 반올림돼버렸다.
    const [higherRated, lowerRated] = distributeDoublesDelta([1340, 1200], 10);
    expect(higherRated).not.toBe(lowerRated);
    expect(lowerRated).toBeGreaterThan(higherRated);
  });

  it("matches the spec formula exactly for the A(1250)/B(1150) vs C(1200)/D(1200) win example", () => {
    // alpha=0.4 기준: Diff_A=+50 → Weight_A=1-0.4*50/400=0.95, Weight_B=1.05
    // FinalDelta_A = round(20*2*0.95/2.0)=19, FinalDelta_B = 40-19=21
    const [deltaA, deltaB] = distributeDoublesDelta([1250, 1150], 20);
    expect(deltaA).toBe(19);
    expect(deltaB).toBe(21);
    expect(deltaA).toBeLessThan(20);
    expect(deltaB).toBeGreaterThan(20);
    expect(deltaA + deltaB).toBe(40);
  });

  it("matches the spec formula exactly for the same matchup on a loss", () => {
    // 패배: delta = clamp((1250-1150)/150*0.08) = 0.0533
    // share_A = 0.4467 -> round(-40*0.4467) = -18, share_B 나머지 = -22
    const [deltaA, deltaB] = distributeDoublesDelta([1250, 1150], -20);
    expect(deltaA).toBe(-18);
    expect(deltaB).toBe(-22);
    expect(deltaA).toBeGreaterThan(deltaB); // 단식 상위(A)가 덜 잃음
    expect(deltaA + deltaB).toBe(-40);
  });
});

describe("calculateDoublesElo", () => {
  it("applies the same delta to both players on a team when they're equally rated", () => {
    const { teamA, teamB } = calculateDoublesElo(
      [
        { rating: 1200, gamesPlayed: 0 },
        { rating: 1200, gamesPlayed: 0 },
      ],
      [
        { rating: 1200, gamesPlayed: 0 },
        { rating: 1200, gamesPlayed: 0 },
      ],
      6,
      4,
      "WIN"
    );
    expect(teamA[0]).toBe(teamA[1]);
    expect(teamB[0]).toBe(teamB[1]);
    expect(teamA[0]).toBe(1222);
    expect(teamB[0]).toBe(1178);
  });

  it("uses each team's average rating to compute the expected score", () => {
    // Team A average (1400) vs Team B average (1200): A is favored, so a win nets less than an upset would.
    const { teamA, deltaA } = calculateDoublesElo(
      [
        { rating: 1500, gamesPlayed: 0 },
        { rating: 1300, gamesPlayed: 0 },
      ],
      [
        { rating: 1300, gamesPlayed: 0 },
        { rating: 1100, gamesPlayed: 0 },
      ],
      6,
      4,
      "WIN"
    );
    const teamAAvgDelta = ((teamA[0] - 1500) + (teamA[1] - 1300)) / 2;
    expect(teamAAvgDelta).toBeCloseTo(deltaA); // 개인별로 갈라져도 팀 평균 이동량은 그대로
    expect(deltaA).toBeLessThan(18); // favored winner gains less than an even match would
  });

  it("differentiates individual gains within the winning team by rating (lower-rated teammate gains more)", () => {
    const { teamA } = calculateDoublesElo(
      [
        { rating: 1400, gamesPlayed: 0 },
        { rating: 1000, gamesPlayed: 0 },
      ],
      [
        { rating: 1200, gamesPlayed: 0 },
        { rating: 1200, gamesPlayed: 0 },
      ],
      6,
      4,
      "WIN"
    );
    const higherRatedGain = teamA[0] - 1400;
    const lowerRatedGain = teamA[1] - 1000;
    expect(lowerRatedGain).toBeGreaterThan(higherRatedGain);
  });

  it("differentiates individual losses within the losing team by singles rating (higher singles loses less)", () => {
    const { teamB } = calculateDoublesElo(
      [
        { rating: 1200, gamesPlayed: 0 },
        { rating: 1200, gamesPlayed: 0 },
      ],
      [
        { rating: 1200, gamesPlayed: 0, singlesRating: 1100 },
        { rating: 1200, gamesPlayed: 0, singlesRating: 1000 },
      ],
      6,
      4,
      "WIN"
    );
    const higherSinglesLoss = teamB[0] - 1200;
    const lowerSinglesLoss = teamB[1] - 1200;
    expect(higherSinglesLoss).toBeGreaterThan(lowerSinglesLoss); // 덜 잃음(덜 음수)
    expect(higherSinglesLoss + lowerSinglesLoss).toBe(
      (teamB[0] - 1200) + (teamB[1] - 1200)
    );
  });

  it("mixes the singles rating into team power at 10% and falls back to doubles when absent", () => {
    const base = { gamesPlayed: 20 };
    const withSingles = calculateDoublesElo(
      [{ rating: 1000, ...base, singlesRating: 1200 }, { rating: 1000, ...base, singlesRating: 1200 }],
      [{ rating: 1000, ...base }, { rating: 1000, ...base }],
      6, 4, "WIN"
    );
    const withoutSingles = calculateDoublesElo(
      [{ rating: 1000, ...base }, { rating: 1000, ...base }],
      [{ rating: 1000, ...base }, { rating: 1000, ...base }],
      6, 4, "WIN"
    );
    // 단식 1200을 10% 섞으면 실질 전력 1020 -> 기대승률이 올라가 이득이 줄어든다.
    expect(withSingles.expectedA).toBeGreaterThan(withoutSingles.expectedA);
    expect(withSingles.deltaA).toBeLessThan(withoutSingles.deltaA);
    // 폴백(단식 미지정)은 복식 레이팅을 그대로 쓴 것과 같아야 한다.
    expect(effectiveDoublesRating(1000)).toBe(1000);
    expect(effectiveDoublesRating(1000, 1200)).toBeCloseTo(1020, 10);
  });
});

// ── 에이스 역행 방지 회귀 테스트 ────────────────────────────────────
//
// 이 블록이 이번 개선의 핵심 보증이다. "에이스 + 하위권" 팀이 팀 실력이 대등한
// 상대와 붙는 공정한 경기에서, 에이스가 점수를 지키기 위해 요구받는 승률이
// 50%에서 크게 벗어나면 안 된다. 개선 전에는 격차 300에서 67.6%, 400에서
// 73.5%까지 올라가 "이겨도 본전이 안 되는" 실력 역행이 발생했다.
describe("복식 에이스 손익분기 승률", () => {
  function breakevenWinRate(ace: number, weak: number): number {
    const gp = { gamesPlayed: 20 };
    const opp = doublesTeamRating(ace, weak); // 팀 실력이 대등한 상대
    const win = calculateDoublesElo(
      [{ rating: ace, ...gp }, { rating: weak, ...gp }],
      [{ rating: opp, ...gp }, { rating: opp, ...gp }],
      6, 3, "WIN"
    );
    const loss = calculateDoublesElo(
      [{ rating: ace, ...gp }, { rating: weak, ...gp }],
      [{ rating: opp, ...gp }, { rating: opp, ...gp }],
      3, 6, "LOSS"
    );
    const gain = win.teamA[0] - ace;
    const drop = loss.teamA[0] - ace;
    return (-drop / (gain - drop)) * 100;
  }

  // 실측 기준선(개선 전 -> 개선 후): 격차 200은 61.8% -> 55.6%,
  // 300은 67.6% -> 58.3%, 400은 73.5% -> 61.1%.
  // 동호회 실제 레이팅 폭이 130점 남짓이라 현실 구간(<=200)이 특히 중요하다.
  it("keeps the ace's break-even win rate fair at realistic club gaps", () => {
    expect(breakevenWinRate(1000, 1000)).toBe(50);
    for (const gap of [100, 200]) {
      const rate = breakevenWinRate(1000 + gap / 2, 1000 - gap / 2);
      expect(rate).toBeLessThanOrEqual(56);
    }
  });

  it("stays bounded even at gaps far beyond what the club actually has", () => {
    for (const gap of [300, 400, 600, 1000]) {
      const rate = breakevenWinRate(1000 + gap / 2, 1000 - gap / 2);
      // 개선 전에는 격차 400에서 이미 73.5%였고 더 벌어질수록 끝없이 올라갔다.
      expect(rate).toBeLessThan(65);
    }
  });

  it("is symmetric: the weaker partner is not over-rewarded either", () => {
    const gp = { gamesPlayed: 20 };
    const ace = 1200, weak = 900;
    const opp = doublesTeamRating(ace, weak);
    const win = calculateDoublesElo(
      [{ rating: ace, ...gp }, { rating: weak, ...gp }],
      [{ rating: opp, ...gp }, { rating: opp, ...gp }],
      6, 3, "WIN"
    );
    const aceGain = win.teamA[0] - ace;
    const weakGain = win.teamA[1] - weak;
    // 하위권이 더 받되, 에이스의 두 배를 넘지는 않는다.
    expect(weakGain).toBeGreaterThan(aceGain);
    expect(weakGain).toBeLessThan(aceGain * 2);
  });

  it("values a team by its weaker player, not the plain average", () => {
    // 같은 평균(1000)이어도 격차가 큰 팀이 더 약하게 평가돼야 한다.
    expect(doublesTeamRating(1200, 800)).toBeLessThan(doublesTeamRating(1000, 1000));
    expect(doublesTeamRating(1000, 1000)).toBe(1000);
  });
});

// ── 단식 연동 복식 보정 ─────────────────────────────────────────────
describe("lossShareDelta", () => {
  it("caps at ±0.08 and saturates only at a 150-point singles gap", () => {
    expect(lossShareDelta(1000, 1000)).toBe(0);
    expect(lossShareDelta(1150, 1000)).toBeCloseTo(0.08, 10);
    expect(lossShareDelta(1000, 1150)).toBeCloseTo(-0.08, 10);
    expect(lossShareDelta(2000, 1000)).toBe(0.08);
    expect(lossShareDelta(1000, 2000)).toBe(-0.08);
  });

  it("stays below the cap across the club's real spread (930~1085)", () => {
    // 실제 최대 격차 155점에서만 겨우 캡에 닿는다 — 처음 검토한
    // 60점당 10%p / ±15%p 안은 격차 90점이면 이미 포화였다.
    expect(Math.abs(lossShareDelta(1085, 1069))).toBeLessThan(0.01);
    expect(Math.abs(lossShareDelta(1069, 939))).toBeCloseTo(0.0693, 3);
    expect(Math.abs(lossShareDelta(1085, 930))).toBe(0.08);
  });

  it("is antisymmetric", () => {
    for (const [a, b] of [[1085, 930], [1014, 973], [983, 1069]]) {
      expect(lossShareDelta(a, b)).toBeCloseTo(-lossShareDelta(b, a), 10);
    }
  });
});

describe("단식 미보유 폴백", () => {
  // 1000 고정 폴백을 쓰지 않는 이유에 대한 회귀 테스트: 단식을 한 번도 안 뛴
  // 선수가 단식 실측이 1000 미만인 선수보다 유리해지면 안 된다.
  it("does not let a player with no singles record out-rank a measured sub-1000 singles player", () => {
    // 실제 로스터: 이동준(단식 983 실측) + 김지원(단식 0경기, 복식 918).
    const measured = 983;
    const noRecordDoubles = 918;

    // 폴백 = 본인 복식(918) -> 실측 983보다 낮으므로 김지원이 더 잃는다(정상).
    const [withFallback, fallbackPartner] = distributeDoublesDelta(
      [1067, noRecordDoubles],
      -30,
      [measured, noRecordDoubles]
    );
    expect(Math.abs(withFallback)).toBeLessThan(Math.abs(fallbackPartner));
    expect(withFallback + fallbackPartner).toBe(-60);

    // 1000 고정이었다면 단식을 한 번도 안 뛴 김지원(가상 1000)이 단식 983
    // 실측인 이동준보다 덜 잃는 역진이 생긴다.
    const [withFixed, fixedPartner] = distributeDoublesDelta(
      [1067, noRecordDoubles],
      -30,
      [measured, 1000]
    );
    expect(Math.abs(withFixed)).toBeGreaterThan(Math.abs(fixedPartner));
  });
});
