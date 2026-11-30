import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import type { MatchType } from "@/generated/prisma/client";
import type { Tier } from "@/lib/tier";

export interface TeamPlayer {
  id: string;
  name: string;
  avatarSrc: string;
}

// ELO 변동량 배지 — 상승은 하늘색, 하락은 빨간색으로 한눈에 구분되게 한다.
function EloChangeBadge({ value }: { value: number }) {
  const colorClass =
    value > 0
      ? "bg-sky-100 text-sky-500"
      : value < 0
        ? "bg-red-100 text-red-500"
        : "bg-muted text-muted-foreground";
  const label = value > 0 ? `+${value}` : String(value);
  return (
    <span
      className={`shrink-0 rounded-full px-1 py-0.5 text-[10px] leading-none font-bold ${colorClass}`}
    >
      {label}
    </span>
  );
}

/**
 * 팀원 아바타를 겹쳐서 보여준다(복식 2명).
 *
 * 예전엔 [아바타+이름]을 세로로 두 번 쌓아서 복식 카드가 단식의 두 배 높이로
 * 길어졌다. 아바타만 겹쳐 쌓고 이름은 옆에 두 줄로 두면 높이가 거의 그대로다.
 * 겹친 아바타는 흰 테두리로 경계를 만들고, 티어 색은 그 바깥에 링으로 둘러
 * 두 가지가 서로 덮지 않게 한다(ring 유틸리티는 box-shadow를 쓰므로 티어
 * boxShadow와 충돌한다 — 그래서 경계는 border로 준다).
 */
function AvatarStack({
  players,
  side,
}: {
  players: { player: TeamPlayer; tier?: Tier }[];
  side: "A" | "B";
}) {
  // B팀은 카드 오른쪽 끝에 붙으므로 순서를 뒤집어 좌우 대칭을 만든다.
  // flex-row-reverse + -space-x-reverse 조합을 쓰지 않는 이유: 둘이 겹치면
  // 음수 마진이 적용되는 쪽이 어긋나 B팀 아바타만 겹치지 않고 14px 더 넓어져,
  // 그만큼 카드 밖으로 삐져나왔다. 배열을 뒤집으면 그 상호작용 자체가 없다.
  const ordered = side === "B" ? [...players].reverse() : players;
  return (
    <div className="flex shrink-0 -space-x-3">
      {ordered.map(({ player, tier }) => (
        <Link
          key={player.id}
          href={`/profile/${player.id}`}
          className="btn-press rounded-full"
          aria-label={player.name}
        >
          <span
            className="block rounded-full"
            style={tier ? { boxShadow: `0 0 0 2px ${tier.color}` } : undefined}
            title={tier?.label}
          >
            <Avatar src={player.avatarSrc} size="xs" className="border-2 border-white" />
          </span>
        </Link>
      ))}
    </div>
  );
}

export function TeamBadges({
  type,
  side,
  player1,
  player2,
  eloChangeByPlayer,
  player1Tier,
  player2Tier,
}: {
  type: MatchType;
  /** A팀은 카드 왼쪽(아바타가 바깥쪽=왼쪽), B팀은 오른쪽(아바타가 바깥쪽=오른쪽). */
  side: "A" | "B";
  player1: TeamPlayer;
  player2?: TeamPlayer | null;
  /** 완료된 경기에서만 존재 — userId 기준 실제 개인별 ELO 변동량(distributeDoublesDelta로
   *  차등 배분된 값). 복식이어도 팀원 두 명이 서로 다른 값을 받을 수 있으므로 팀
   *  전체에 동일값 하나를 쓰지 않고 선수 개인별로 조회해서 보여준다. */
  eloChangeByPlayer?: Record<string, number>;
  /** 해당 경기 종목(단식/복식) 기준 각 선수의 현재 티어 — 있으면 아바타에 색 링으로 표시. */
  player1Tier?: Tier;
  player2Tier?: Tier;
}) {
  const players =
    type === "DOUBLES" && player2
      ? [
          { player: player1, tier: player1Tier },
          { player: player2, tier: player2Tier },
        ]
      : [{ player: player1, tier: player1Tier }];

  const isRight = side === "B";

  // 이름은 겹친 아바타 옆에 세로로 쌓는다. 이름 칸에 최대 너비 + truncate를 줘서
  // 긴 이름이 들어와도 카드 밖으로 밀고 나가거나 줄바꿈으로 높이를 늘리지 않는다.
  const nameStack = (
    <div className={`flex shrink-0 flex-col gap-0.5 ${isRight ? "items-end" : "items-start"}`}>
      {players.map(({ player }) => {
        const eloChange = eloChangeByPlayer?.[player.id];
        return (
          <div
            key={player.id}
            className={`flex items-center gap-0.5 ${isRight ? "flex-row-reverse" : ""}`}
          >
            {/* 이름 칸은 고정 폭이다. max-w만 주면 flex 안에서 남는 공간만큼
                계속 줄어들어 세 글자 이름까지 "김..."으로 잘렸다. 폭을 못박으면
                양 팀 이름 줄이 세로로도 가지런히 맞는다. */}
            <Link
              href={`/profile/${player.id}`}
              className={`btn-press w-11 truncate text-xs leading-tight font-medium whitespace-nowrap sm:w-20 ${
                isRight ? "text-right" : "text-left"
              }`}
            >
              {player.name}
            </Link>
            {eloChange !== undefined && <EloChangeBadge value={eloChange} />}
          </div>
        );
      })}
    </div>
  );

  // A팀은 [아바타][이름] 순, B팀은 좌우를 뒤집어 아바타가 카드 바깥쪽
  // (오른쪽 끝)에 오게 한다.
  return (
    <div className={`flex min-w-0 items-center gap-1 ${isRight ? "flex-row-reverse" : ""}`}>
      <AvatarStack players={players} side={side} />
      {nameStack}
    </div>
  );
}
