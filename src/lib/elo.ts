// 신규 가입자 기준 점수. ELO는 "차이"만 쓰므로 절대값 자체에는 의미가 없고,
// 1000이 티어 구간(70점 간격)과 맞물렸을 때 사람이 읽기 가장 직관적이라 채택했다.
export const INITIAL_RATING = 1000;

// 경기 수가 이 값 이하이면 레이팅이 아직 불안정하다고 보고 K를 높게(더 유동적으로) 잡는다.
// 리더보드/프로필의 "배치 중(Placement)" 표시도 이 값을 공유한다(lib/tier.ts의
// isPlacement 참고) — 배치 완료 기준(정식 랭킹 부여)은 K-Factor가 안정화되는
// 시점과 같은 기준(완료 경기 5회)을 쓰는 게 자연스럽다.
export const PROVISIONAL_GAMES_THRESHOLD = 5;

// 배치 구간은 빠르게 제자리를 찾도록 K를 크게 잡고, 그 뒤로는 한 번에 확
// 떨어뜨리지 않고 K_DECAY_END_GAMES까지 선형으로 낮춘다 — 예전엔 5경기
// 경계에서 32 -> 24로 뚝 떨어져, 6번째 경기부터 체감이 갑자기 둔해졌다.
const K_FACTOR_PROVISIONAL = 40;
const K_FACTOR_ESTABLISHED = 26;
const K_DECAY_END_GAMES = 15;

// 한 경기로 움직일 수 있는 최대/최소 폭. MOV에 상한이 없던 탓에 배치 중
// 6:0 같은 경기가 60점대까지 튈 수 있었다.
//
// 주의: 이 캡은 "팀 단위 델타"에 걸린다. 복식은 그 델타를 팀원에게 0.7~1.3배로
// 차등 배분하므로 개인 변동은 최대 MAX_DELTA_PER_MATCH * 1.3까지 나올 수 있다.
// 개인 몫까지 따로 자르면 두 사람 합이 팀 델타와 어긋나 제로섬이 깨지므로,
// 합 보존을 우선하고 개인 상한은 배분 클램프로만 제한한다.
export const MAX_DELTA_PER_MATCH = 40;
export const MIN_DELTA_PER_MATCH = 2;
const MAX_MOV_MULTIPLIER = 1.8;

export type MatchOutcome = "WIN" | "LOSS" | "DRAW";
export type PlayerGender = "MALE" | "FEMALE";

// 남/녀 단식·복식 매치 특성을 반영한 보정 배율. 표본이 상대적으로 적은
// 여성부 매치는 레이팅이 더 빨리 수렴하도록 배율을 살짝 높이고, 성별이
// 섞인 단식(혼성 단식)은 변동성을 다소 완화한다. 동성 매치(남 vs 남,
// 남복/여복)는 기존과 동일하게 1.0(기준)을 유지한다.
const SINGLES_GENDER_MULTIPLIER = {
  MALE_MALE: 1.0,
  FEMALE_FEMALE: 1.1,
  MIXED: 0.9,
} as const;

const DOUBLES_GENDER_MULTIPLIER = {
  MALE_DOUBLES: 1.0,
  FEMALE_DOUBLES: 1.1,
  MIXED_DOUBLES: 1.0,
} as const;

export function singlesGenderMultiplier(genderA: PlayerGender, genderB: PlayerGender): number {
  if (genderA === genderB) {
    return genderA === "FEMALE" ? SINGLES_GENDER_MULTIPLIER.FEMALE_FEMALE : SINGLES_GENDER_MULTIPLIER.MALE_MALE;
  }
  return SINGLES_GENDER_MULTIPLIER.MIXED;
}

export function doublesGenderMultiplier(genders: PlayerGender[]): number {
  if (genders.every((g) => g === "FEMALE")) return DOUBLES_GENDER_MULTIPLIER.FEMALE_DOUBLES;
  if (genders.every((g) => g === "MALE")) return DOUBLES_GENDER_MULTIPLIER.MALE_DOUBLES;
  return DOUBLES_GENDER_MULTIPLIER.MIXED_DOUBLES;
}

/** 남녀 단식(성별이 다른 단식) 여부. */
export function isCrossGenderSingles(genderA: PlayerGender, genderB: PlayerGender): boolean {
  return genderA !== genderB;
}

// 경기 등록 시 별도의 "몇 점 내기"(승리 기준 세트) 입력을 받지 않으므로, 실제로
// 입력된 두 점수 중 더 큰 값을 승리 기준 세트(targetScore)로 자동 판별한다.
// 예: 3:5 -> 5, 3:4 -> 4, 3:3(무승부) -> 3.
export function resolveTargetScore(scoreA: number, scoreB: number): number {
  return Math.max(scoreA, scoreB);
}

/**
 * 남녀 단식(성별이 다른 단식) 경기에서 여성 유저의 점수에 더해주는 보너스 세트.
 * resolveTargetScore로 자동 판별한 승리 기준 세트 기준.
 * 승패 판정 자체는 바꾸지 않고, ELO 계산에 쓰이는 점수 격차(MOV)에만 반영한다.
 */
export function femaleBonusPoints(targetScore: number): number {
  if (targetScore <= 1) return 0;
  if (targetScore <= 4) return 1;
  return 2;
}

/** 두 점수를 비교해 self 기준 승/패/무를 판정한다. */
export function outcomeFromScores(scoreForSelf: number, scoreForOpponent: number): MatchOutcome {
  if (scoreForSelf > scoreForOpponent) return "WIN";
  if (scoreForSelf < scoreForOpponent) return "LOSS";
  return "DRAW";
}

/**
 * 남녀 단식이면 여성 쪽 점수에 femaleBonusPoints만큼 가상 보너스 세트를 더한
 * "ELO 계산 전용" 점수를 돌려준다. 실제 경기 기록/스코어판(teamAScore 등)에는
 * 전혀 영향을 주지 않고, calculateSinglesElo에 넘기는 입력값에만 쓰인다.
 * 동성 매치면 원래 점수를 그대로 돌려준다.
 */
export function applyCrossGenderSinglesBonus(
  scoreA: number,
  scoreB: number,
  genderA: PlayerGender,
  genderB: PlayerGender
): { scoreA: number; scoreB: number } {
  if (!isCrossGenderSingles(genderA, genderB)) return { scoreA, scoreB };

  const targetScore = resolveTargetScore(scoreA, scoreB);
  const bonus = femaleBonusPoints(targetScore);

  return {
    scoreA: genderA === "FEMALE" ? scoreA + bonus : scoreA,
    scoreB: genderB === "FEMALE" ? scoreB + bonus : scoreB,
  };
}

export function outcomeScore(outcome: MatchOutcome): number {
  if (outcome === "WIN") return 1;
  if (outcome === "LOSS") return 0;
  return 0.5;
}

/**
 * 경기 수(승+패+무) 기준 가변 K-Factor.
 * 배치 구간(5경기 이하)은 K_FACTOR_PROVISIONAL로 크게 잡고, 6~15경기 구간은
 * K_FACTOR_ESTABLISHED까지 선형으로 내린 뒤 그 아래로는 고정한다.
 */
export function kFactorFor(gamesPlayed: number): number {
  if (gamesPlayed <= PROVISIONAL_GAMES_THRESHOLD) return K_FACTOR_PROVISIONAL;
  if (gamesPlayed >= K_DECAY_END_GAMES) return K_FACTOR_ESTABLISHED;
  const progress =
    (gamesPlayed - PROVISIONAL_GAMES_THRESHOLD) / (K_DECAY_END_GAMES - PROVISIONAL_GAMES_THRESHOLD);
  return K_FACTOR_PROVISIONAL - (K_FACTOR_PROVISIONAL - K_FACTOR_ESTABLISHED) * progress;
}

/**
 * 산출된 변동량에 하한/상한을 씌운다.
 * - 하한: 이기고도 0점이면 "경기를 왜 했나" 싶으므로 최소 MIN_DELTA_PER_MATCH만큼은 움직인다.
 *   (무승부로 delta가 정확히 0인 경우는 그대로 0을 유지한다 — 방향이 없는 결과다.)
 * - 상한: 한 경기가 티어를 통째로 건너뛰게 하지 않도록 MAX_DELTA_PER_MATCH에서 자른다.
 */
export function clampDelta(delta: number): number {
  if (delta === 0) return 0;
  const sign = delta > 0 ? 1 : -1;
  const magnitude = Math.min(Math.max(Math.abs(delta), MIN_DELTA_PER_MATCH), MAX_DELTA_PER_MATCH);
  return sign * magnitude;
}

export function expectedScore(ratingSelf: number, ratingOpponent: number): number {
  return 1 / (1 + 10 ** ((ratingOpponent - ratingSelf) / 400));
}

/**
 * 스코어 격차(margin of victory) 가중치.
 * 게임 스코어 차이가 클수록, 그리고 레이팅상 이변(약체의 승리)일수록 배율이 커진다.
 * 값이 1.0 미만이면 1.0으로 보정한다.
 */
export function movMultiplier(
  gameScoreA: number,
  gameScoreB: number,
  winnerRating: number,
  loserRating: number
): number {
  const gameDiff = Math.abs(gameScoreA - gameScoreB);
  const raw = Math.log(gameDiff + 1) * (2.2 / ((winnerRating - loserRating) * 0.001 + 2.2));
  // 상한을 두지 않으면 6:0 같은 큰 스코어차에서 배율이 2배 가까이 올라가,
  // 배치 중 K와 겹칠 때 한 경기로 60점대가 움직였다.
  return Math.min(Math.max(raw, 1.0), MAX_MOV_MULTIPLIER);
}

export interface EloMatchInput {
  ratingA: number;
  ratingB: number;
  /** A측 경기 수 (복식이면 두 선수 중 더 적은 쪽) — K-Factor 산출에 쓰인다. */
  gamesPlayedA: number;
  gamesPlayedB: number;
  gameScoreA: number;
  gameScoreB: number;
  resultForA: MatchOutcome;
  /** 성별 매치 카테고리 보정 배율(기본 1.0) — singlesGenderMultiplier/doublesGenderMultiplier 참고. */
  genderMultiplier?: number;
}

export interface EloMatchResult {
  deltaA: number;
  deltaB: number;
  expectedA: number;
  kFactor: number;
  movMultiplier: number;
}

/**
 * 단식/복식 공용 ELO 변동량 계산 — 승패, 게임 스코어 격차(MOV), 레이팅 차이를
 * 종합해 한 번의 델타를 산출하고, 이긴 쪽/진 쪽에 부호만 반대로 동일하게 적용한다.
 * (복식에서 팀원 두 명에게 동일한 델타를 적용해야 하므로, K-Factor도 매치당
 * 하나만 쓴다 — 두 선수 중 경기 수가 더 적어 아직 레이팅이 안정되지 않은
 * 쪽이 있으면 매치 전체를 더 유동적으로 다룬다.)
 */
export function calculateEloChange(input: EloMatchInput): EloMatchResult {
  const { ratingA, ratingB, gamesPlayedA, gamesPlayedB, gameScoreA, gameScoreB, resultForA, genderMultiplier = 1.0 } =
    input;

  const expectedA = expectedScore(ratingA, ratingB);
  const actualA = outcomeScore(resultForA);
  const kFactor = kFactorFor(Math.min(gamesPlayedA, gamesPlayedB));

  const winnerRating = resultForA === "LOSS" ? ratingB : ratingA;
  const loserRating = resultForA === "LOSS" ? ratingA : ratingB;
  const mov = movMultiplier(gameScoreA, gameScoreB, winnerRating, loserRating);

  // 0에 -1을 곱하면 -0이 나와 이후 정수 비교/직렬화에서 미묘한 문제를 일으킬 수 있으므로 정규화한다.
  const raw = Math.round(kFactor * mov * genderMultiplier * (actualA - expectedA)) || 0;
  const deltaA = clampDelta(raw);

  return { deltaA, deltaB: deltaA === 0 ? 0 : -deltaA, expectedA, kFactor, movMultiplier: mov };
}

export function calculateSinglesElo(
  ratingA: number,
  gamesPlayedA: number,
  ratingB: number,
  gamesPlayedB: number,
  gameScoreA: number,
  gameScoreB: number,
  resultForA: MatchOutcome,
  genderMultiplier = 1.0
): { ratingA: number; ratingB: number } & EloMatchResult {
  const eloChange = calculateEloChange({
    ratingA,
    ratingB,
    gamesPlayedA,
    gamesPlayedB,
    gameScoreA,
    gameScoreB,
    resultForA,
    genderMultiplier,
  });

  return {
    ratingA: ratingA + eloChange.deltaA,
    ratingB: ratingB + eloChange.deltaB,
    ...eloChange,
  };
}

export interface PlayerEloInput {
  rating: number;
  gamesPlayed: number;
  /**
   * 이 선수의 단식 레이팅 — 단식 전적이 "1경기 이상" 있을 때만 넘긴다.
   * 넘기지 않으면 본인 복식 레이팅으로 폴백한다(effectiveDoublesRating 주석 참고).
   */
  singlesRating?: number;
}

/**
 * 복식 팀 레이팅을 낼 때 "약한 쪽"에 싣는 비중.
 *
 * 단순 평균(0.5)으로 잡으면 약한 파트너가 자산처럼 계산되는데, 실제 복식에서
 * 약한 쪽은 상대가 집중 공략하는 부채에 가깝다. 그래서 팀 실력을 평균보다
 * 낮게 추정해야 "에이스+하위권" 팀의 기댓값이 현실에 맞고, 이겼을 때 보상이
 * 커지고 졌을 때 손실이 줄어든다.
 */
const DOUBLES_WEAKER_WEIGHT = 0.55;

// 팀 델타를 팀원 개인 레이팅 차이에 따라 차등 배분할 때 쓰는 보정 계수.
// 1.0에서는 격차 300일 때 에이스의 승/패 몫이 +8/-16(2배)까지 벌어져, 공정한
// 5:5 경기에서도 손익분기 승률이 68%까지 올라갔다(실력 역행). 0.4로 낮춘다.
const DOUBLES_INDIVIDUAL_WEIGHT_ALPHA = 0.4;

// 개인 몫이 균등분배 대비 벗어날 수 있는 범위. 팀 내 격차가 아무리 커져도
// 한쪽이 짊어지는 몫을 1.3배로 묶어 손익분기 승률이 무한정 올라가지 않게 한다.
const DOUBLES_SHARE_MIN = 0.7;
const DOUBLES_SHARE_MAX = 1.3;

/**
 * 복식 팀의 대표 레이팅 — 약한 쪽에 DOUBLES_WEAKER_WEIGHT만큼 가중한다.
 * 두 명이 같은 레이팅이면 평균과 동일한 값이 나온다.
 */
export function doublesTeamRating(rating1: number, rating2: number): number {
  const weak = Math.min(rating1, rating2);
  const strong = Math.max(rating1, rating2);
  return weak * DOUBLES_WEAKER_WEIGHT + strong * (1 - DOUBLES_WEAKER_WEIGHT);
}
// 레이팅 격차를 정규화하는 기준값 — expectedScore()의 /400과 같은 기준을
// 쓴다. 예전엔 팀 평균 레이팅으로 나눴는데, 그러면 흔한
// 격차(100~150점)가 평균 대비 겨우 8~12%로 작게 취급돼 가중치 차이가
// 1~2%밖에 안 나고, 그 결과 delta 10~20 같은 흔한 팀 델타에서는 0.x점
// 차이가 정수 반올림에 묻혀 둘 다 완전히 같은 값으로 나오는 버그가 있었다
// (예: 140점 격차 + 팀 델타 10 -> 실제로는 둘 다 +10으로 반올림됨).
const DOUBLES_GAP_REFERENCE = 400;

/**
 * 복식 기대승률을 낼 때 단식 레이팅을 섞는 비중.
 *
 * 실측(동호회 9명)에서 단식-복식 상관계수는 r = 0.146으로 사실상 무상관이었고,
 * 단식 표본도 1~10경기(중앙값 3)로 얇다. 그래서 단식을 "참고 신호" 수준인
 * 10%만 섞는다 — 기대승률 변화는 최대 3~4%p, 팀 델타 변화는 ±1점 수준이다.
 */
const SINGLES_INFLUENCE_WEIGHT = 0.1;

/**
 * 패배 시 감점 비중을 단식 격차로 옮길 수 있는 최대 폭(±8%p)과,
 * 그 최대치에 도달하는 단식 격차(150점).
 *
 * 150점은 현재 단식 레이팅 분포의 전체 폭(930~1085, spread 155)에서 왔다.
 * 처음 검토한 "60점당 10%p / ±15%p 캡"은 격차 90점이면 이미 캡에 닿아
 * 실제 조합 7개 중 4개가 포화됐다 — 차등이 아니라 -14/-26 2단계 on/off로
 * 작동해버린다. 포화점을 분포 전체 폭까지 넓히고 캡을 ±8%p로 낮추면
 * 현재 로스터에서 캡에 닿는 조합이 사실상 없어 전 구간이 선형으로 쓰인다.
 *
 * 개인 몫 배율로 환산하면 0.84~1.16배로, 기존 DOUBLES_SHARE_MIN/MAX(0.7~1.3)
 * 안쪽이라 기존 캡 상수는 건드릴 필요가 없다.
 */
const LOSS_SHARE_CAP = 0.08;
const LOSS_SHARE_SATURATION_GAP = 150;

/**
 * 복식 기대승률 산출에 쓰는 "실질 복식 전력". 복식 레이팅에 단식 레이팅을
 * SINGLES_INFLUENCE_WEIGHT만큼 섞는다.
 *
 * 단식 전적이 없으면(singlesRating 미지정) 본인 복식 레이팅으로 폴백하므로
 * 결과가 복식 레이팅 그대로가 되어 보정 전과 완전히 같아진다(중립).
 * INITIAL_RATING(1000) 고정 폴백을 쓰지 않는 이유: 단식 실측이 1000보다 낮은
 * 선수(예: 단식 970)보다 단식을 한 번도 안 뛴 선수가 더 유리해지는 역진이
 * 생긴다 — 실제 로스터로 검증했을 때 감점이 -22 대 -18로 뒤집혔다.
 */
export function effectiveDoublesRating(doublesRating: number, singlesRating?: number): number {
  const singles = singlesRating ?? doublesRating;
  return doublesRating * (1 - SINGLES_INFLUENCE_WEIGHT) + singles * SINGLES_INFLUENCE_WEIGHT;
}

/**
 * 패배 시 팀원 사이에서 감점 비중을 옮기는 폭(share 이동량).
 * 단식이 높은 쪽이 적게 잃고, 낮은 쪽이 더 잃는다.
 *
 *   delta = clamp((Singles_A - Singles_B) / 150 * 0.08, -0.08, +0.08)
 *   share_A = 0.50 - delta,  share_B = 0.50 + delta   (42% ~ 58%)
 */
export function lossShareDelta(singlesA: number, singlesB: number): number {
  const raw = ((singlesA - singlesB) / LOSS_SHARE_SATURATION_GAP) * LOSS_SHARE_CAP;
  return Math.min(Math.max(raw, -LOSS_SHARE_CAP), LOSS_SHARE_CAP);
}

/**
 * 복식 팀 델타(teamDelta — 팀 전력 기준으로 산출된 1인분 값)를 팀원 두 명에게
 * 차등 배분한다. 두 사람 몫의 합은 항상 teamDelta * 2로 보존된다(제로섬) —
 * 두 번째 값은 공식으로 독립 반올림하지 않고 "합계 - 첫 번째 값"으로 구한다.
 *
 * 승리(teamDelta > 0) — 복식 레이팅 편차 기준(기존 방식 유지):
 *   Diff_i   = Rating_i - Team_Avg
 *   Weight_i = 1.0 - alpha * Diff_i / 400     (하위 랭커일수록 Weight 커짐)
 *   Delta_i  = round(teamDelta * 2 * Weight_i / Weight_Sum)
 *   팀 평균보다 레이팅이 낮은 쪽이 더 많이 얻는다(리스크를 더 짊어졌으므로).
 *
 * 패배(teamDelta < 0) — 단식 레이팅 격차 기준:
 *   delta   = clamp((Singles_1 - Singles_2) / 150 * 0.08, -0.08, +0.08)
 *   share_1 = 0.50 - delta,  share_2 = 0.50 + delta
 *   Delta_1 = round(teamDelta * 2 * share_1)
 *   단식이 높은 쪽이 감점을 덜 받고, 낮은 쪽이 더 받는다.
 *
 * 패배 쪽만 단식을 쓰고 승리 쪽은 기존 복식 편차를 쓰는 건 설계상 확정된
 * 비대칭이다. 패배 시 복식 편차 가중과 단식 격차 가중을 곱하지 않고 단식으로
 * "대체"하는 이유: 둘을 곱하면 실효 편차가 ±8%p를 넘어 캡이 무의미해진다.
 *
 * singlesRatings를 넘기지 않으면 복식 레이팅을 그대로 쓴다 — 단식 전적이 없는
 * 선수의 폴백과 같은 처리이며, 호출부(eloEngine)는 항상 폴백까지 적용한 값을
 * 넘긴다.
 */
export function distributeDoublesDelta(
  ratings: [number, number],
  teamDelta: number,
  singlesRatings: [number, number] = ratings,
  alpha: number = DOUBLES_INDIVIDUAL_WEIGHT_ALPHA
): [number, number] {
  const [rating1, rating2] = ratings;
  if (teamDelta === 0) return [0, 0];
  const total = teamDelta * 2;

  if (teamDelta < 0) {
    const share1 = 0.5 - lossShareDelta(singlesRatings[0], singlesRatings[1]);
    const delta1 = Math.round(total * share1);
    return [delta1, total - delta1];
  }

  const teamAvg = (rating1 + rating2) / 2;
  // 가중치를 [DOUBLES_SHARE_MIN, DOUBLES_SHARE_MAX]로 묶는다. 예전엔 하한이 0이라
  // 격차가 벌어질수록 한쪽 몫이 끝없이 커져(격차 400에서 2.8배) 에이스가 공정한
  // 경기에서도 손익분기 승률 73%를 요구받았다.
  const weightOf = (rating: number) => {
    const raw = 1.0 - (alpha * (rating - teamAvg)) / DOUBLES_GAP_REFERENCE;
    return Math.min(Math.max(raw, DOUBLES_SHARE_MIN), DOUBLES_SHARE_MAX);
  };

  const weight1 = weightOf(rating1);
  const weight2 = weightOf(rating2);
  const weightSum = weight1 + weight2;
  if (weightSum === 0) return [teamDelta, teamDelta];

  const delta1 = Math.round((total * weight1) / weightSum);
  return [delta1, total - delta1]; // 나머지를 그대로 배정해 합을 정확히 보존한다.
}

/**
 * 팀 레이팅은 두 선수 레이팅의 평균으로 계산해 팀 단위 델타를 산출한 뒤,
 * distributeDoublesDelta로 개인 레이팅에 따라 차등 배분해 각 선수에게 적용한다.
 */
export function calculateDoublesElo(
  teamA: [PlayerEloInput, PlayerEloInput],
  teamB: [PlayerEloInput, PlayerEloInput],
  gameScoreA: number,
  gameScoreB: number,
  resultForTeamA: MatchOutcome,
  genderMultiplier = 1.0
): { teamA: [number, number]; teamB: [number, number] } & EloMatchResult {
  // 팀 실력은 각 선수의 "실질 복식 전력"(복식 90% + 단식 10%)을 구한 뒤,
  // 단순 평균이 아니라 약한 쪽에 가중해 추정한다(doublesTeamRating 주석 참고).
  // 평균이 아닌 가중을 유지하는 이유: 약한 파트너는 자산이 아니라 상대가
  // 집중 공략하는 부채에 가깝다는 기존 판단이 그대로 유효하다.
  const effOf = (p: PlayerEloInput) => effectiveDoublesRating(p.rating, p.singlesRating);
  const ratingA = doublesTeamRating(effOf(teamA[0]), effOf(teamA[1]));
  const ratingB = doublesTeamRating(effOf(teamB[0]), effOf(teamB[1]));
  const gamesPlayedA = Math.min(teamA[0].gamesPlayed, teamA[1].gamesPlayed);
  const gamesPlayedB = Math.min(teamB[0].gamesPlayed, teamB[1].gamesPlayed);

  const eloChange = calculateEloChange({
    ratingA,
    ratingB,
    gamesPlayedA,
    gamesPlayedB,
    gameScoreA,
    gameScoreB,
    resultForA: resultForTeamA,
    genderMultiplier,
  });

  // 패배 분배에 쓸 단식 레이팅 — 단식 전적이 없으면 본인 복식 레이팅으로 폴백한다.
  const singlesOf = (p: PlayerEloInput) => p.singlesRating ?? p.rating;
  const [teamADelta1, teamADelta2] = distributeDoublesDelta(
    [teamA[0].rating, teamA[1].rating],
    eloChange.deltaA,
    [singlesOf(teamA[0]), singlesOf(teamA[1])]
  );
  const [teamBDelta1, teamBDelta2] = distributeDoublesDelta(
    [teamB[0].rating, teamB[1].rating],
    eloChange.deltaB,
    [singlesOf(teamB[0]), singlesOf(teamB[1])]
  );

  return {
    teamA: [teamA[0].rating + teamADelta1, teamA[1].rating + teamADelta2],
    teamB: [teamB[0].rating + teamBDelta1, teamB[1].rating + teamBDelta2],
    ...eloChange,
  };
}
