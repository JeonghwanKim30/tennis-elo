import { TeamBadges, type TeamPlayer } from "@/components/TeamBadges";
import type { MatchType } from "@/generated/prisma/client";
import type { Tier } from "@/lib/tier";

export function MatchupRow({
  type,
  teamA1,
  teamA2,
  teamB1,
  teamB2,
  eloChangeByPlayer,
  teamA1Tier,
  teamA2Tier,
  teamB1Tier,
  teamB2Tier,
  teamASideControl,
  teamBSideControl,
  resultLabel,
  scoreLabel,
}: {
  type: MatchType;
  teamA1: TeamPlayer;
  teamA2?: TeamPlayer | null;
  teamB1: TeamPlayer;
  teamB2?: TeamPlayer | null;
  /** 완료된 경기에서만 전달 — userId 기준 실제 개인별 ELO 변동량(EloHistory).
   *  복식은 distributeDoublesDelta로 팀원별 차등 배분된 값이라 두 선수가 다를 수 있다. */
  eloChangeByPlayer?: Record<string, number>;
  /** 이 경기 종목(단식/복식) 기준, 각 선수의 현재 티어. */
  teamA1Tier?: Tier;
  teamA2Tier?: Tier;
  teamB1Tier?: Tier;
  teamB2Tier?: Tier;
  /** ELO 배지와 같은 자리(팀 바깥쪽)에 대신 넣는 컨트롤 — 예정된 경기의 점수 스테퍼. */
  teamASideControl?: React.ReactNode;
  teamBSideControl?: React.ReactNode;
  /** "A팀 승" 등 승패 결과 한 줄. */
  resultLabel?: string;
  /** "(3:2)" 등 스코어 한 줄. */
  scoreLabel?: string;
}) {
  // [A팀] : [B팀] 가로 대칭 구조. 양 팀 칸을 1fr로 똑같이 나누고 가운데만
  // 내용 폭을 차지하게 둬서, 한쪽 이름이 길어도 반대쪽 칸을 잠식하지 않는다.
  //
  // 점수 스테퍼(sideControl)는 팀 칸이 아니라 가운데 영역에 둔다 — 팀 칸은
  // 1fr로 폭이 고정돼 있어서, 거기에 스테퍼까지 넣으면 아바타/이름이 칸 밖으로
  // 밀려난다. 가운데에 두면 스코어판처럼도 읽힌다.
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
      <TeamBadges
        type={type}
        side="A"
        player1={teamA1}
        player2={teamA2}
        eloChangeByPlayer={eloChangeByPlayer}
        player1Tier={teamA1Tier}
        player2Tier={teamA2Tier}
      />
      <div className="flex shrink-0 items-center justify-center gap-1">
        {teamASideControl}
        {/* 점수 스테퍼 두 개 사이에만 콜론을 둔다 — 입력칸 두 개가 맞붙어 있으면
            스코어판으로 안 읽힌다. 완료된 경기는 스코어가 "(6:0)"처럼 이미
            콜론을 품고 있어서, 여기에 또 넣으면 한 칸에 콜론이 두 번 보이고
            그만큼 카드도 높아졌다. */}
        {teamASideControl && teamBSideControl && (
          <span className="text-sm leading-none font-bold text-muted-foreground">:</span>
        )}
        {(resultLabel || scoreLabel) && (
          <div className="flex shrink-0 flex-col items-center px-0.5 text-center">
            {resultLabel && (
              <span className="text-[11px] leading-tight font-semibold whitespace-nowrap">{resultLabel}</span>
            )}
            {scoreLabel && (
              <span className="text-[11px] leading-tight whitespace-nowrap text-muted-foreground">{scoreLabel}</span>
            )}
          </div>
        )}
        {teamBSideControl}
      </div>
      <TeamBadges
        type={type}
        side="B"
        player1={teamB1}
        player2={teamB2}
        eloChangeByPlayer={eloChangeByPlayer}
        player1Tier={teamB1Tier}
        player2Tier={teamB2Tier}
      />
    </div>
  );
}
