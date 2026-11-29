import { PAGE_MAIN_NARROW } from "@/lib/ui";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import type { Match } from "@/generated/prisma/client";
import { Avatar } from "@/components/Avatar";
import { buildPlayerDirectory } from "@/lib/playerDirectory";
import type { TeamPlayer } from "@/components/TeamBadges";
import { SearchForm } from "./SearchForm";
import { RecentMatchList, type RecentMatchItem } from "./RecentMatchList";

type Outcome = "WIN" | "LOSS" | "DRAW";
type MatchWithDay = Match & { matchDay: { date: Date } };

function teamOf(m: Match, userId: string): "A" | "B" | null {
  if (m.teamAPlayer1 === userId || m.teamAPlayer2 === userId) return "A";
  if (m.teamBPlayer1 === userId || m.teamBPlayer2 === userId) return "B";
  return null;
}

function opponentsOf(m: Match, selfSide: "A" | "B"): string[] {
  const other =
    selfSide === "A"
      ? [m.teamBPlayer1, m.teamBPlayer2]
      : [m.teamAPlayer1, m.teamAPlayer2];
  return other.filter((id): id is string => !!id);
}

function outcomeFor(m: Match, selfSide: "A" | "B"): Outcome {
  if (m.result === "DRAW") return "DRAW";
  if (m.result === "TEAM_A_WIN") return selfSide === "A" ? "WIN" : "LOSS";
  return selfSide === "A" ? "LOSS" : "WIN";
}

export default async function H2HPage({
  searchParams,
}: {
  searchParams: Promise<{ player?: string }>;
}) {
  const { player: playerId } = await searchParams;

  // players 목록과 matches 조회는 서로 결과를 참조하지 않는다(matches는
  // playerId만 있으면 되고, players는 검색창용 전체 목록이라 playerId와
  // 무관) — Promise.all로 동시에 보내 원격 DB 왕복을 1번으로 줄인다.
  const [players, matches, allGuests] = await Promise.all([
    prisma.user.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true, gender: true, profileImage: true, profileImageType: true },
      orderBy: { name: "asc" },
    }),
    playerId
      ? prisma.match.findMany({
          where: {
            status: "APPROVED",
            OR: [
              { teamAPlayer1: playerId },
              { teamAPlayer2: playerId },
              { teamBPlayer1: playerId },
              { teamBPlayer2: playerId },
            ],
          },
          include: { matchDay: true },
          orderBy: { approvalSeq: "desc" },
        })
      : Promise.resolve<MatchWithDay[]>([]),
    // 특수 이벤트(MT/대회) 게스트 — 회원과 같은 자리로 경기에 들어가므로 함께
    // 받아야 그 경기가 상대전적 목록에서 누락되지 않는다(lib/playerDirectory.ts).
    prisma.eventGuest.findMany({ select: { id: true, name: true, gender: true } }),
  ]);
  // 검색창(클라이언트 컴포넌트)에는 이름 검색에 필요한 최소 정보만 넘긴다.
  // profileImage(Bytes)는 서버-클라이언트 경계를 못 넘어가므로 여기서 걸러낸다.
  const searchablePlayers = players.map((p) => ({ id: p.id, name: p.name }));
  const nameById = new Map([
    ...players.map((p) => [p.id, p.name] as const),
    ...allGuests.map((g) => [g.id, g.name] as const),
  ]);
  const playerById = buildPlayerDirectory(players, allGuests);

  const totalsByOpponent = new Map<string, { wins: number; losses: number; draws: number }>();

  if (playerId) {
    for (const m of matches) {
      const selfSide = teamOf(m, playerId);
      if (!selfSide) continue;
      const outcome = outcomeFor(m, selfSide);
      for (const oppId of opponentsOf(m, selfSide)) {
        const rec = totalsByOpponent.get(oppId) ?? { wins: 0, losses: 0, draws: 0 };
        if (outcome === "WIN") rec.wins += 1;
        else if (outcome === "LOSS") rec.losses += 1;
        else rec.draws += 1;
        totalsByOpponent.set(oppId, rec);
      }
    }
  }

  const opponentRows = Array.from(totalsByOpponent.entries())
    .map(([opponentId, rec]) => ({ opponentId, ...rec, total: rec.wins + rec.losses + rec.draws }))
    .sort((a, b) => b.total - a.total || (nameById.get(a.opponentId) ?? "").localeCompare(nameById.get(b.opponentId) ?? ""));

  // "최근 경기" 목록(RecentMatchList, 클라이언트)에 필요한 표시용 데이터만
  // 미리 계산해서 넘긴다 — playerId 관점의 승/패/무 판정, 상대 목록 같은
  // 로직은 서버에서 한 번만 돌리고 클라이언트는 순수하게 자르기/렌더링만 한다.
  const recentMatches: RecentMatchItem[] = playerId
    ? matches
        .map((m): RecentMatchItem | null => {
          const selfSide = teamOf(m, playerId);
          if (!selfSide) return null;
          const outcome = outcomeFor(m, selfSide);
          const outcomeLabel = outcome === "WIN" ? "승" : outcome === "LOSS" ? "패" : "무";
          const opponents = opponentsOf(m, selfSide)
            .map((id) => playerById.get(id))
            .filter((p): p is TeamPlayer => !!p);
          return {
            id: m.id,
            typeLabel: m.type === "SINGLES" ? "단식" : "복식",
            dateLabel: m.matchDay.date.toISOString().slice(0, 10),
            outcomeLabel,
            scoreLabel:
              m.teamAScore !== null && m.teamBScore !== null ? ` (${m.teamAScore}:${m.teamBScore})` : "",
            opponents,
          };
        })
        .filter((m): m is RecentMatchItem => m !== null)
    : [];

  return (
    <main className={PAGE_MAIN_NARROW}>
      <h1 className="text-xl leading-tight font-bold">상대전적</h1>

      <SearchForm players={searchablePlayers} defaultValue={playerId} />

      {playerId && (
        <div className="space-y-8">
          <section>
            <h2 className="mb-2 text-base leading-tight font-semibold">
              {nameById.get(playerId) ?? "?"}의 상대별 전적
            </h2>
            {opponentRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">완료된 경기 기록이 없습니다.</p>
            ) : (
              // 표 대신 줄바꿈 가능한 행으로 구성해 좁은 화면에서 글자가 잘리지 않게 한다.
              <div className="surface-card divide-y divide-border">
                {opponentRows.map((row) => {
                  const opponent = playerById.get(row.opponentId);
                  return (
                    <div
                      key={row.opponentId}
                      className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        {opponent ? (
                          <Link
                            href={`/profile/${opponent.id}`}
                            className="btn-press flex min-w-0 items-center gap-2"
                          >
                            <Avatar src={opponent.avatarSrc} size="sm" />
                            <span className="min-w-0 truncate text-sm leading-tight font-medium">{opponent.name}</span>
                          </Link>
                        ) : (
                          <span>?</span>
                        )}
                      </div>
                      <span className="shrink-0 text-[11px] leading-tight whitespace-nowrap text-muted-foreground">
                        {row.wins}승 {row.draws}무 {row.losses}패 (총 {row.total}경기)
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-2 text-base leading-tight font-semibold">최근 경기</h2>
            <RecentMatchList items={recentMatches} />
          </section>
        </div>
      )}
    </main>
  );
}
