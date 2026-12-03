import {
  calculateDoublesElo,
  calculateSinglesElo,
  doublesGenderMultiplier,
  singlesGenderMultiplier,
  applyCrossGenderSinglesBonus,
  isCrossGenderSingles,
  outcomeFromScores,
  INITIAL_RATING,
  PROVISIONAL_GAMES_THRESHOLD,
  type MatchOutcome,
  type PlayerGender,
} from "@/lib/elo";
import { Prisma } from "@/generated/prisma/client";
import type { MatchResult, MatchType } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

interface MatchPlayers {
  id: string;
  matchDayId: string;
  type: MatchType;
  teamAPlayer1: string;
  teamAPlayer2: string | null;
  teamBPlayer1: string;
  teamBPlayer2: string | null;
  teamAScore: number;
  teamBScore: number;
}

// 한 경기에 등장하는 선수의 계산 입력값 — 회원은 EloRating에서, 게스트는
// 관리자가 입력한 MMR에서 온다.
interface ResolvedPlayer {
  rating: number;
  gamesPlayed: number;
  gender: PlayerGender;
  // 회원만 EloRating/EloHistory에 기록한다(게스트는 User FK가 없어 애초에 불가).
  isMember: boolean;
  // 회원의 반영 전 레이팅 — EloHistory.ratingBefore로 쓴다.
  ratingBefore?: number;
  /**
   * 복식 경기에서만 채운다 — 이 선수의 단식 레이팅. 단식 전적이 0경기면
   * 비워두고, elo.ts가 본인 복식 레이팅으로 폴백한다.
   * 게스트는 단식/복식 구분 없이 mmr 하나뿐이라 항상 비워둔다(폴백 = mmr).
   */
  singlesRating?: number;
}

/**
 * 경기에 등장하는 모든 id를 회원/게스트로 나눠 레이팅과 성별을 해결한다.
 *
 * 특수 이벤트(MT/대회)에는 계정이 없는 외부 게스트가 섞여 들어오는데,
 * Match.teamAPlayer* 는 FK가 아닌 순수 String 컬럼이라 게스트 id가 그대로
 * 들어가 있다. 반면 EloRating/EloHistory.userId는 User FK라서 게스트에게는
 * 행을 만들 수 없다 — 그래서 게스트는 "상대 실력 추정치"로 계산에만 참여하고
 * 자신의 레이팅은 남기지 않는다.
 */
async function resolvePlayers(tx: Tx, playerIds: string[]): Promise<Map<string, ResolvedPlayer>> {
  const [userRows, guestRows] = await Promise.all([
    tx.user.findMany({ where: { id: { in: playerIds } }, select: { id: true, gender: true } }),
    tx.eventGuest.findMany({
      where: { id: { in: playerIds } },
      select: { id: true, gender: true, mmr: true },
    }),
  ]);

  const resolved = new Map<string, ResolvedPlayer>();

  for (const guest of guestRows) {
    resolved.set(guest.id, {
      rating: guest.mmr,
      // 게스트의 레이팅은 추적하지 않으므로 "배치 중"으로 둘 이유가 없다. 복식 K는
      // 팀원 중 최소 경기 수를 쓰는데(Math.min), 게스트를 0경기로 두면 같은 팀
      // 회원의 K까지 배치 구간으로 끌어올려 회원 레이팅이 과하게 흔들린다.
      gamesPlayed: PROVISIONAL_GAMES_THRESHOLD,
      gender: guest.gender,
      isMember: false,
    });
  }

  // 회원은 아래에서 EloRating 실제 값으로 덮어쓴다(여기서는 자리만 만든다).
  for (const user of userRows) {
    resolved.set(user.id, {
      rating: INITIAL_RATING,
      gamesPlayed: 0,
      gender: user.gender,
      isMember: true,
    });
  }

  const unknown = playerIds.filter((id) => !resolved.has(id));
  if (unknown.length > 0) {
    // 배정된 채로 삭제된 게스트 등 — 조용히 기본값으로 계산하면 레이팅이 잘못
    // 반영되므로 명확히 실패시킨다.
    throw new Error("경기에 존재하지 않는 참가자가 있습니다: " + unknown.join(", "));
  }

  return resolved;
}

/**
 * 한 경기의 결과를 EloRating/EloHistory에 반영하고, 경기 자체(Match)에도
 * 팀별 ELO 변동량을 기록한다. 새 경기 승인, 그리고 삭제 후 전체
 * 재계산(replay) 양쪽에서 공용으로 사용한다.
 *
 * 특수 이벤트의 eloMode가 NONE이면 스코어/승패만 남기고 레이팅은 전혀 건드리지
 * 않는다(MT 기본값) — 재계산 replay도 같은 판정을 거치므로 결과가 일관된다.
 */
/** 한 경기의 계산 결과 — DB 접근 없이 순수하게 산출된다. */
interface MatchDeltas {
  /** userId/guestId -> 반영 후 레이팅. 게스트도 포함되지만 저장하지는 않는다. */
  newRatings: Map<string, number>;
  teamAEloChange: number;
  teamBEloChange: number;
  outcomeForTeamA: MatchOutcome;
  outcomeForTeamB: MatchOutcome;
}

/**
 * 해결된 참가자 상태(players)만으로 한 경기의 변동량을 계산한다 — DB를 건드리지
 * 않으므로 승인 경로(applyEloForMatch)와 전체 재계산(recalculateAllElo)이
 * 같은 식을 공유할 수 있다.
 */
function computeMatchDeltas(
  match: Pick<MatchPlayers, "type" | "teamAScore" | "teamBScore">,
  result: MatchResult,
  players: Map<string, ResolvedPlayer>,
  teamAIds: string[],
  teamBIds: string[]
): MatchDeltas {
  const allIds = [...teamAIds, ...teamBIds];
  const inputOf = (id: string) => {
    const p = players.get(id)!;
    return { rating: p.rating, gamesPlayed: p.gamesPlayed, singlesRating: p.singlesRating };
  };
  const genderOf = (id: string) => players.get(id)!.gender;

  // 남/녀 단식·복식 매치 특성을 반영한 보정 배율(lib/elo.ts 참고).
  const genderMultiplier =
    match.type === "SINGLES"
      ? singlesGenderMultiplier(genderOf(teamAIds[0]), genderOf(teamBIds[0]))
      : doublesGenderMultiplier(allIds.map(genderOf));

  const outcomeForTeamA: MatchOutcome =
    result === "TEAM_A_WIN" ? "WIN" : result === "TEAM_B_WIN" ? "LOSS" : "DRAW";
  const outcomeForTeamB: MatchOutcome =
    result === "TEAM_A_WIN" ? "LOSS" : result === "TEAM_B_WIN" ? "WIN" : "DRAW";

  let newRatings: Map<string, number>;
  let teamAEloChange: number;
  let teamBEloChange: number;

  if (match.type === "SINGLES") {
    const a = inputOf(teamAIds[0]);
    const b = inputOf(teamBIds[0]);
    const genderA = genderOf(teamAIds[0]);
    const genderB = genderOf(teamBIds[0]);

    // 남녀 단식이면 여성 쪽 점수에 보너스 세트를 더한다. 실제 기록은 그대로 두고
    // ELO 계산에 쓰는 스코어에만 반영하며, 보너스로 우열이 뒤집히면 승패 판정도
    // 다시 한다(그러지 않으면 MOV는 절댓값만 보므로 보너스가 무의미해진다).
    const { scoreA, scoreB } = applyCrossGenderSinglesBonus(
      match.teamAScore,
      match.teamBScore,
      genderA,
      genderB
    );
    const eloOutcomeForTeamA = isCrossGenderSingles(genderA, genderB)
      ? outcomeFromScores(scoreA, scoreB)
      : outcomeForTeamA;

    const eloResult = calculateSinglesElo(
      a.rating, a.gamesPlayed, b.rating, b.gamesPlayed,
      scoreA, scoreB, eloOutcomeForTeamA, genderMultiplier
    );
    newRatings = new Map([
      [teamAIds[0], eloResult.ratingA],
      [teamBIds[0], eloResult.ratingB],
    ]);
    teamAEloChange = eloResult.deltaA;
    teamBEloChange = eloResult.deltaB;
  } else {
    const eloResult = calculateDoublesElo(
      [inputOf(teamAIds[0]), inputOf(teamAIds[1])],
      [inputOf(teamBIds[0]), inputOf(teamBIds[1])],
      match.teamAScore, match.teamBScore, outcomeForTeamA, genderMultiplier
    );
    newRatings = new Map([
      [teamAIds[0], eloResult.teamA[0]],
      [teamAIds[1], eloResult.teamA[1]],
      [teamBIds[0], eloResult.teamB[0]],
      [teamBIds[1], eloResult.teamB[1]],
    ]);
    teamAEloChange = eloResult.deltaA;
    teamBEloChange = eloResult.deltaB;
  }

  return { newRatings, teamAEloChange, teamBEloChange, outcomeForTeamA, outcomeForTeamB };
}

/**
 * 한 경기의 결과를 EloRating/EloHistory에 반영하고, 경기 자체(Match)에도
 * 팀별 ELO 변동량을 기록한다 — 관리자가 점수를 승인하는 경로에서 쓴다.
 *
 * 특수 이벤트의 eloMode가 NONE이면 스코어/승패만 남기고 레이팅은 전혀 건드리지
 * 않는다(MT 기본값).
 */
export async function applyEloForMatch(tx: Tx, match: MatchPlayers, result: MatchResult) {
  const teamAIds = [match.teamAPlayer1, match.teamAPlayer2].filter((id): id is string => !!id);
  const teamBIds = [match.teamBPlayer1, match.teamBPlayer2].filter((id): id is string => !!id);
  const allIds = [...teamAIds, ...teamBIds];

  const matchDay = await tx.matchDay.findUniqueOrThrow({
    where: { id: match.matchDayId },
    select: { kind: true, eloMode: true },
  });
  if (matchDay.kind === "SPECIAL" && matchDay.eloMode === "NONE") return;

  const players = await resolvePlayers(tx, allIds);
  const memberIds = allIds.filter((id) => players.get(id)!.isMember);

  if (memberIds.length > 0) {
    await tx.eloRating.createMany({
      data: memberIds.map((userId) => ({ userId, type: match.type, rating: INITIAL_RATING })),
      skipDuplicates: true,
    });
    const ratingRows = await tx.eloRating.findMany({
      where: { userId: { in: memberIds }, type: match.type },
    });
    for (const row of ratingRows) {
      const player = players.get(row.userId)!;
      player.rating = row.rating;
      player.ratingBefore = row.rating;
      player.gamesPlayed = row.wins + row.losses + row.draws;
    }

    // 복식은 기대승률(실질 전력)과 패배 시 감점 분배에 단식 레이팅을 함께 쓴다.
    // 단식 행이 아예 없거나 0경기면 넘기지 않고 복식 레이팅으로 폴백시킨다 —
    // 한 번도 안 뛴 사람에게 1000을 부여하면 단식 실측이 1000 미만인 선수보다
    // 유리해지는 역진이 생긴다.
    if (match.type === "DOUBLES") {
      const singlesRows = await tx.eloRating.findMany({
        where: { userId: { in: memberIds }, type: "SINGLES" },
      });
      for (const row of singlesRows) {
        if (row.wins + row.losses + row.draws === 0) continue;
        players.get(row.userId)!.singlesRating = row.rating;
      }
    }
  }

  const { newRatings, teamAEloChange, teamBEloChange, outcomeForTeamA, outcomeForTeamB } =
    computeMatchDeltas(match, result, players, teamAIds, teamBIds);

  // 게스트는 EloRating/EloHistory에 행을 만들 수 없으므로(User FK) 회원만 기록한다.
  for (const userId of memberIds) {
    const before = players.get(userId)!.ratingBefore!;
    const after = newRatings.get(userId)!;
    const outcome = teamAIds.includes(userId) ? outcomeForTeamA : outcomeForTeamB;

    await tx.eloRating.update({
      where: { userId_type: { userId, type: match.type } },
      data: {
        rating: after,
        wins: { increment: outcome === "WIN" ? 1 : 0 },
        losses: { increment: outcome === "LOSS" ? 1 : 0 },
        draws: { increment: outcome === "DRAW" ? 1 : 0 },
      },
    });

    await tx.eloHistory.create({
      data: {
        matchId: match.id, userId, type: match.type,
        ratingBefore: before, ratingAfter: after, delta: after - before,
      },
    });
  }

  await tx.match.update({
    where: { id: match.id },
    data: { teamAEloChange, teamBEloChange },
  });
}

/**
 * 경기 삭제 등으로 이력이 바뀌었을 때, 남아있는 모든 승인 경기를 approvalSeq
 * 순서대로 처음부터 재생해 EloRating/EloHistory를 다시 만든다. ELO는 순서에
 * 의존하는 계산이라 부분 수정이 아닌 전체 재계산이 유일하게 안전한 방법이다.
 *
 * 경기마다 DB를 오가면(선수당 update+create) 원격 DB 왕복이 경기 수 x 4~8번씩
 * 쌓여, 경기가 수십 건만 돼도 트랜잭션 제한 시간을 넘긴다(실제로 55경기에서
 * 120초를 초과했다). 그래서 참조 데이터를 한 번에 읽어 메모리에서 전부 계산한
 * 뒤, 쓰기는 createMany + 일괄 UPDATE 몇 번으로 끝낸다.
 */
export async function recalculateAllElo(tx: Tx) {
  const [matches, users, guests, matchDays] = await Promise.all([
    tx.match.findMany({ where: { status: "APPROVED" }, orderBy: { approvalSeq: "asc" } }),
    tx.user.findMany({ select: { id: true, gender: true } }),
    tx.eventGuest.findMany({ select: { id: true, gender: true, mmr: true } }),
    tx.matchDay.findMany({ select: { id: true, kind: true, eloMode: true } }),
  ]);

  const genderByUser = new Map(users.map((u) => [u.id, u.gender]));
  const guestById = new Map(guests.map((g) => [g.id, g]));
  const dayById = new Map(matchDays.map((d) => [d.id, d]));

  // (userId, type) -> 누적 상태. 회원만 추적한다(게스트는 저장하지 않음).
  const key = (userId: string, type: MatchType) => `${userId}\u0000${type}`;
  const state = new Map<string, { rating: number; wins: number; losses: number; draws: number }>();
  const stateOf = (userId: string, type: MatchType) => {
    const k = key(userId, type);
    let s = state.get(k);
    if (!s) {
      s = { rating: INITIAL_RATING, wins: 0, losses: 0, draws: 0 };
      state.set(k, s);
    }
    return s;
  };

  const historyRows: {
    matchId: string; userId: string; type: MatchType;
    ratingBefore: number; ratingAfter: number; delta: number;
  }[] = [];
  const matchEloChanges: { id: string; a: number; b: number }[] = [];

  for (const match of matches) {
    const day = dayById.get(match.matchDayId);
    if (day?.kind === "SPECIAL" && day.eloMode === "NONE") continue;

    const teamAIds = [match.teamAPlayer1, match.teamAPlayer2].filter((id): id is string => !!id);
    const teamBIds = [match.teamBPlayer1, match.teamBPlayer2].filter((id): id is string => !!id);
    const allIds = [...teamAIds, ...teamBIds];

    // 참가자 상태를 메모리에서 구성한다(applyEloForMatch의 resolvePlayers와 동일 규칙).
    const players = new Map<string, ResolvedPlayer>();
    let resolvable = true;
    for (const id of allIds) {
      const gender = genderByUser.get(id);
      if (gender) {
        const s = stateOf(id, match.type);
        // replay는 approvalSeq 전역 오름차순이므로, 이 복식 경기 시점의 단식
        // 상태가 메모리에 이미 쌓여 있다 — 승인 경로가 읽는 "현재 단식 레이팅"과
        // 시점이 정확히 일치한다. 아직 단식을 안 뛴 선수는 state에 항목조차
        // 없으므로(stateOf로 만들지 않는다) 그대로 폴백된다.
        const singles = match.type === "DOUBLES" ? state.get(key(id, "SINGLES")) : undefined;
        players.set(id, {
          rating: s.rating, ratingBefore: s.rating,
          gamesPlayed: s.wins + s.losses + s.draws,
          gender, isMember: true,
          singlesRating:
            singles && singles.wins + singles.losses + singles.draws > 0 ? singles.rating : undefined,
        });
        continue;
      }
      const guest = guestById.get(id);
      if (guest) {
        players.set(id, {
          rating: guest.mmr, gamesPlayed: PROVISIONAL_GAMES_THRESHOLD,
          gender: guest.gender, isMember: false,
        });
        continue;
      }
      resolvable = false;
    }
    // 삭제된 게스트 등으로 참가자를 못 찾는 경기는 재생에서 건너뛴다 —
    // 여기서 throw하면 과거 한 건 때문에 전체 재계산이 영영 막힌다.
    if (!resolvable) continue;

    const { newRatings, teamAEloChange, teamBEloChange, outcomeForTeamA, outcomeForTeamB } =
      computeMatchDeltas(
        { type: match.type, teamAScore: match.teamAScore!, teamBScore: match.teamBScore! },
        match.result!, players, teamAIds, teamBIds
      );

    for (const id of allIds) {
      if (!players.get(id)!.isMember) continue;
      const s = stateOf(id, match.type);
      const before = s.rating;
      const after = newRatings.get(id)!;
      const outcome = teamAIds.includes(id) ? outcomeForTeamA : outcomeForTeamB;
      s.rating = after;
      if (outcome === "WIN") s.wins += 1;
      else if (outcome === "LOSS") s.losses += 1;
      else s.draws += 1;
      historyRows.push({
        matchId: match.id, userId: id, type: match.type,
        ratingBefore: before, ratingAfter: after, delta: after - before,
      });
    }
    matchEloChanges.push({ id: match.id, a: teamAEloChange, b: teamBEloChange });
  }

  // ── 쓰기 단계 ────────────────────────────────────────────────
  await tx.eloHistory.deleteMany({});
  await tx.eloRating.updateMany({
    data: { rating: INITIAL_RATING, wins: 0, losses: 0, draws: 0 },
  });
  if (historyRows.length > 0) {
    await tx.eloHistory.createMany({ data: historyRows });
  }
  // 레이팅은 (userId, type)마다 값이 달라 한 번의 updateMany로 못 쓴다 —
  // VALUES 목록과 조인하는 단일 UPDATE로 왕복을 1회로 줄인다.
  if (state.size > 0) {
    const values = Array.from(state.entries()).map(([k, s]) => {
      const [userId, type] = k.split("\u0000");
      return Prisma.sql`(${userId}::text, ${type}::"MatchType", ${s.rating}::double precision, ${s.wins}::int, ${s.losses}::int, ${s.draws}::int)`;
    });
    await tx.$executeRaw`
      UPDATE "EloRating" AS r
      SET "rating" = v.rating, "wins" = v.wins, "losses" = v.losses, "draws" = v.draws
      FROM (VALUES ${Prisma.join(values)}) AS v("userId", "type", rating, wins, losses, draws)
      WHERE r."userId" = v."userId" AND r."type" = v."type"`;
  }
  if (matchEloChanges.length > 0) {
    const values = matchEloChanges.map((m) => Prisma.sql`(${m.id}::text, ${m.a}::int, ${m.b}::int)`);
    await tx.$executeRaw`
      UPDATE "Match" AS m
      SET "teamAEloChange" = v.a, "teamBEloChange" = v.b
      FROM (VALUES ${Prisma.join(values)}) AS v(id, a, b)
      WHERE m."id" = v.id`;
  }
}
