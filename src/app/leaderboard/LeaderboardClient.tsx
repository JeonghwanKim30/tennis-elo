"use client";

import { memo, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { TierBadge, PlacementBadge } from "@/components/TierBadge";
import type { Gender } from "@/generated/prisma/client";
import { getTier, isPlacement, compareForRanking } from "@/lib/tier";
import { buildMatchCountRanking, type MatchCountRow } from "@/lib/leaderboard";

type GenderFilter = "ALL" | "FEMALE" | "MALE";
const GENDER_TABS: { key: GenderFilter; label: string }[] = [
  { key: "ALL", label: "전체" },
  { key: "FEMALE", label: "여성" },
  { key: "MALE", label: "남성" },
];

// 앞의 둘은 "ELO 랭킹"(종목별), MATCHES는 단식+복식을 합친 출전 횟수 랭킹이라
// 정렬 기준 자체가 다르다.
type RankingTab = "SINGLES" | "DOUBLES" | "MATCHES";
const TYPE_TABS: { key: RankingTab; label: string }[] = [
  { key: "SINGLES", label: "단식" },
  { key: "DOUBLES", label: "복식" },
  { key: "MATCHES", label: "경기 수" },
];
const TAB_TITLE: Record<RankingTab, string> = {
  SINGLES: "단식 랭킹",
  DOUBLES: "복식 랭킹",
  MATCHES: "경기 수 랭킹",
};

// 알약 버튼 공통 클래스 — 탭/필터가 한 줄에 여러 개 늘어서므로 높이와 글자를
// 한 단계씩 줄여 상단 영역이 목록을 밀어내지 않게 한다.
const PILL_BASE =
  "tab-pill btn-press touch-target-sm rounded-full px-2.5 py-1 text-xs leading-tight font-medium whitespace-nowrap";
const PILL_ON = "bg-primary text-white shadow-sm shadow-primary/30";
const PILL_OFF = "bg-muted text-foreground/70";

export interface LeaderboardRow {
  userId: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  // profileImage(Bytes)는 서버 컴포넌트 경계를 못 넘어오므로, 서버에서 이미
  // avatarSrc 문자열로 변환해서 내려준다(leaderboard/page.tsx 참고).
  user: { name: string; gender: Gender; avatarSrc: string };
}

// 단식/복식 필터는 서버에서 두 종목 데이터를 한 번에 미리 받아두고, 성별
// 필터는 애초에 서버 왕복 없이도 계산 가능한 순수 배열 필터라 여기서 전부
// useState/useMemo로 클라이언트 메모리 안에서 처리한다 — 예전엔 필터 탭이
// <Link>였어서 단식↔복식/전체↔여성↔남성 어느 쪽을 눌러도 매번 서버에
// 새로 왕복해 원격 DB 쿼리를 다시 태웠다(왕복 1회에 1.5~3초, 필터 자체는
// 이미 갖고 있는 데이터에 대한 단순 배열 연산인데도).
export function LeaderboardClient({
  singlesRows,
  doublesRows,
}: {
  singlesRows: LeaderboardRow[];
  doublesRows: LeaderboardRow[];
}) {
  const [type, setType] = useState<RankingTab>("SINGLES");
  const [gender, setGender] = useState<GenderFilter>("ALL");

  // 원본 데이터(singlesRows/doublesRows)나 필터 조건(type/gender)이 바뀔
  // 때만 정렬+필터를 다시 계산한다. 탭 전환처럼 리렌더가 잦은 화면에서
  // 매 렌더마다 sort+filter를 새로 도는 걸 막아준다.
  const rows = useMemo(() => {
    if (type === "MATCHES") return [];
    const base = type === "SINGLES" ? singlesRows : doublesRows;
    const sorted = [...base].sort(compareForRanking);
    return gender === "ALL" ? sorted : sorted.filter((r) => r.user.gender === gender);
  }, [type, gender, singlesRows, doublesRows]);

  // 경기 수 랭킹은 두 종목을 회원 단위로 합쳐야 해서 정렬 기준이 다르다
  // (lib/leaderboard.ts). 탭을 오갈 때마다 다시 합치지 않도록 따로 메모한다.
  const matchCountRows = useMemo(() => {
    if (type !== "MATCHES") return [];
    const merged = buildMatchCountRanking(singlesRows, doublesRows);
    return gender === "ALL" ? merged : merged.filter((r) => r.user.gender === gender);
  }, [type, gender, singlesRows, doublesRows]);

  const handleTypeChange = useCallback((key: RankingTab) => setType(key), []);
  const handleGenderChange = useCallback((key: GenderFilter) => setGender(key), []);

  return (
    <>
      <div className="flex flex-row flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <h1 className="shrink-0 text-xl font-bold whitespace-nowrap">리더보드</h1>
        <div className="flex flex-wrap items-center justify-end gap-1">
          {TYPE_TABS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => handleTypeChange(key)}
              aria-current={type === key ? "page" : undefined}
              className={`${PILL_BASE} ${type === key ? PILL_ON : PILL_OFF}`}
            >
              {label}
            </button>
          ))}
          <span className="mx-0.5 h-3.5 w-px shrink-0 bg-border" aria-hidden="true" />
          {GENDER_TABS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => handleGenderChange(key)}
              aria-current={gender === key ? "page" : undefined}
              className={`${PILL_BASE} ${gender === key ? PILL_ON : PILL_OFF}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {type === "MATCHES" ? (
        <MatchCountTable title={TAB_TITLE.MATCHES} rows={matchCountRows} />
      ) : (
        <RankingTable title={TAB_TITLE[type]} rows={rows} />
      )}
    </>
  );
}

const RANK_BADGE = ["bg-gold text-accent-foreground", "bg-gray-200 text-gray-600", "bg-amber-200 text-amber-800"];

function RankingTable({ title, rows }: { title: string; rows: LeaderboardRow[] }) {
  return (
    <section>
      <h2 className="mb-2 text-base font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">등록된 선수가 없습니다.</p>
      ) : (
        <div className="surface-card min-h-[160px] divide-y divide-border">
          {rows.map((r, i) => (
            <LeaderboardRowItem key={r.userId} row={r} rank={i} />
          ))}
        </div>
      )}
    </section>
  );
}

function MatchCountTable({ title, rows }: { title: string; rows: MatchCountRow[] }) {
  return (
    <section>
      <h2 className="mb-2 text-base font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">출전 기록이 있는 선수가 없습니다.</p>
      ) : (
        <div className="surface-card min-h-[160px] divide-y divide-border">
          {rows.map((r, i) => (
            <MatchCountRowItem key={r.userId} row={r} rank={i} />
          ))}
        </div>
      )}
    </section>
  );
}

// 경기 수 랭킹은 "얼마나 많이 나왔는가"가 기준이라 배치 여부와 무관하게 1위부터
// 순번을 매긴다(ELO 랭킹은 배치 중이면 "-"로 두는 것과 다르다).
const MatchCountRowItem = memo(function MatchCountRowItem({
  row,
  rank,
}: {
  row: MatchCountRow;
  rank: number;
}) {
  return (
    <div className="flex items-center gap-x-2 px-3 py-2">
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs leading-none font-bold ${
          rank < 3 ? RANK_BADGE[rank] : "bg-muted text-muted-foreground"
        }`}
      >
        {rank + 1}
      </span>
      <Link href={`/profile/${row.userId}`} className="btn-press flex min-w-0 flex-1 items-center gap-1.5">
        <Avatar src={row.user.avatarSrc} size="sm" />
        <span className="min-w-0 truncate text-sm leading-tight font-medium">{row.user.name}</span>
        {row.bestRating === null ? (
          <PlacementBadge size="sm" />
        ) : (
          <TierBadge tier={getTier(row.bestRating)} size="sm" />
        )}
      </Link>
      {/* 수치는 오른쪽에 두 줄로 쌓는다 — 한 줄로 늘어놓으면 좁은 화면에서
          이름 칸을 잠식해 세 글자 이름까지 "김정..."으로 잘렸다. */}
      <div className="flex shrink-0 flex-col items-end leading-tight">
        <span className="font-display text-base leading-none font-semibold whitespace-nowrap text-primary">
          {row.totalMatches}
          <span className="ml-0.5 text-[11px] font-medium text-muted-foreground">경기</span>
        </span>
        <span className="text-[11px] whitespace-nowrap text-muted-foreground">
          {row.wins}승 {row.losses}패
          {row.winRate !== null && <> · {Math.round(row.winRate)}%</>}
        </span>
      </div>
    </div>
  );
});

// 필터가 바뀌어도 순위가 바뀌지 않은 행은 다시 그리지 않도록 React.memo로
// 감싼다 — 리더보드는 회원이 늘수록 행 개수가 그대로 늘어나는 리스트라,
// 필터 전환마다 수십~수백 행을 통째로 재렌더링하면 그 자체가 버벅임의
// 원인이 된다.
const LeaderboardRowItem = memo(function LeaderboardRowItem({ row, rank }: { row: LeaderboardRow; rank: number }) {
  const totalMatches = row.wins + row.losses + row.draws;
  const placement = isPlacement(totalMatches);
  return (
    <div className="flex items-center gap-x-2 px-3 py-2">
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs leading-none font-bold ${
          !placement && rank < 3 ? RANK_BADGE[rank] : "bg-muted text-muted-foreground"
        }`}
      >
        {placement ? "-" : rank + 1}
      </span>
      <Link href={`/profile/${row.userId}`} className="btn-press flex min-w-0 flex-1 items-center gap-1.5">
        <Avatar src={row.user.avatarSrc} size="sm" />
        <span className="min-w-0 truncate text-sm leading-tight font-medium">{row.user.name}</span>
        {placement ? <PlacementBadge size="sm" /> : <TierBadge tier={getTier(row.rating)} size="sm" />}
      </Link>
      {/* 레이팅 + 전적을 오른쪽에 두 줄로 쌓는다 — 예전엔 전적이 한 줄을
          통째로 차지해 행 높이가 두 배였고, 가로로 붙이면 이름이 잘린다.
          무승부는 있을 때만 붙인다. */}
      <div className="flex shrink-0 flex-col items-end leading-tight">
        <span
          className={`font-display leading-none font-semibold whitespace-nowrap ${
            placement ? "text-xs text-muted-foreground" : "text-base text-primary"
          }`}
        >
          {placement ? "배치 중" : Math.round(row.rating)}
        </span>
        <span className="text-[11px] whitespace-nowrap text-muted-foreground">
          {row.wins}승 {row.losses}패{row.draws > 0 && ` ${row.draws}무`}
        </span>
      </div>
    </div>
  );
});
