"use client";

import { useMemo, useState } from "react";
import { UI_BADGE, UI_META, UI_STAT } from "@/lib/ui";
import type { EloTrendPoint } from "@/lib/profileInsights";

const VIEW_W = 300;
const VIEW_H = 96;
const PAD_X = 6;
const PAD_Y = 10;

type Mode = "SINGLES" | "DOUBLES";

export interface EloTrendSeries {
  points: EloTrendPoint[];
  currentRating: number;
  /** 배치 중이면 현재 점수 대신 "배치 중"을 보여준다(ELO 카드와 같은 규칙). */
  placement: boolean;
}

const MODE_LABEL: Record<Mode, string> = { SINGLES: "단식", DOUBLES: "복식" };

/**
 * ELO 추이 카드 — 단식/복식을 카드 두 장으로 나누지 않고 한 장 안에서
 * 세그먼트 토글로 전환한다.
 *
 * 카드를 둘로 두면 세로로 350px 넘게 먹는데, 실제로는 한 번에 한 종목만
 * 보게 되므로 절반은 늘 스크롤 낭비였다. 토글로 합치면 높이가 반으로 줄고
 * 두 종목을 같은 자리에서 바로 비교할 수 있다.
 *
 * 차트 라이브러리를 쓰지 않고 인라인 SVG로 그리는 이유: 선 하나 + 점 몇 개가
 * 전부인데 Recharts 같은 걸 들이면 번들이 수십 KB 늘고, 민트/그린 토큰과
 * 폰트를 다시 맞춰야 한다. viewBox 기반이라 폭은 부모를 따라가고
 * preserveAspectRatio="none"으로 세로만 고정한다.
 */
export function EloTrendCard({
  singles,
  doubles,
}: {
  singles: EloTrendSeries;
  doubles: EloTrendSeries;
}) {
  // 기록이 있는 쪽을 먼저 보여준다 — 단식을 한 번도 안 뛴 사람이 들어왔을 때
  // 빈 카드부터 보고 토글을 눌러야 하는 건 기본값이 잘못 잡힌 것이다.
  const [mode, setMode] = useState<Mode>(
    singles.points.length === 0 && doubles.points.length > 0 ? "DOUBLES" : "SINGLES"
  );
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const series = mode === "SINGLES" ? singles : doubles;
  const { points } = series;

  const geometry = useMemo(() => {
    if (points.length === 0) return null;

    const ratings = points.map((p) => p.rating);
    const min = Math.min(...ratings);
    const max = Math.max(...ratings);
    // 경기가 1건이거나 모든 점수가 같으면 max-min이 0이라 그대로 나누면 NaN이
    // 된다. 그럴 땐 ±20점 폭을 가상으로 줘서 선이 카드 한가운데 수평으로 깔리게 한다.
    const span = max - min < 1 ? 20 : (max - min) * 0.6;
    const lo = min - span * 0.35;
    const hi = max + span * 0.35;

    const x = (i: number) =>
      points.length === 1
        ? VIEW_W / 2
        : PAD_X + (i / (points.length - 1)) * (VIEW_W - PAD_X * 2);
    const y = (rating: number) =>
      VIEW_H - PAD_Y - ((rating - lo) / (hi - lo)) * (VIEW_H - PAD_Y * 2);

    const coords = points.map((p, i) => ({ ...p, cx: x(i), cy: y(p.rating) }));
    const line = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.cx.toFixed(1)} ${c.cy.toFixed(1)}`).join(" ");
    const area = `${line} L${coords[coords.length - 1].cx.toFixed(1)} ${VIEW_H} L${coords[0].cx.toFixed(1)} ${VIEW_H} Z`;
    return { coords, line, area, min, max };
  }, [points]);

  // 토글로 종목이 바뀌면 점 개수도 달라지므로, 이전 종목에서 고른 인덱스를
  // 그대로 두면 엉뚱한 경기의 툴팁이 뜨거나 범위를 벗어난다.
  const safeIndex = activeIndex !== null && geometry && activeIndex < geometry.coords.length ? activeIndex : null;
  const active = safeIndex !== null && geometry ? geometry.coords[safeIndex] : null;
  const gradientId = "elo-trend-gradient";

  const switchMode = (next: Mode) => {
    setMode(next);
    setActiveIndex(null);
  };

  return (
    <section className="surface-card space-y-1.5 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-1.5">
          <p className={UI_META}>ELO 추이</p>
          {series.placement ? (
            <span className={`${UI_STAT} text-base leading-none text-muted-foreground`}>배치 중</span>
          ) : (
            <span className={`${UI_STAT} text-xl leading-none font-bold text-primary`}>
              {Math.round(series.currentRating)}
            </span>
          )}
        </div>

        {/* 세그먼트 토글 — 알약 두 개를 한 트랙(bg-muted) 안에 붙여 둬서
            "둘 중 하나"라는 게 바로 읽히게 한다(탭 필터와 구분). */}
        <div className="flex shrink-0 gap-0.5 rounded-full bg-muted p-0.5" role="group" aria-label="종목 전환">
          {(["SINGLES", "DOUBLES"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              aria-pressed={mode === m}
              className={`btn-press rounded-full px-2.5 py-1 text-[11px] leading-none font-semibold whitespace-nowrap transition-colors ${
                mode === m ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      </div>

      {geometry === null ? (
        // 기록이 0건이어도 카드 높이가 무너지지 않게 그래프 영역만큼 자리를 잡아둔다.
        <div className="flex h-[96px] items-center justify-center rounded-2xl bg-muted/60">
          <p className={UI_META}>아직 {MODE_LABEL[mode]} 경기 기록이 없습니다.</p>
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
          className="h-[96px] w-full touch-none"
          role="img"
          aria-label={`${MODE_LABEL[mode]} ELO 추이 ${points.length}경기`}
          onMouseLeave={() => setActiveIndex(null)}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* 경기가 1건이면 선이 그려지지 않아 점 하나만 허공에 뜬다 —
              그 점을 지나는 옅은 기준선을 깔아 "여기가 지금 위치"로 읽히게 한다. */}
          {geometry.coords.length === 1 && (
            <line
              x1={PAD_X}
              y1={geometry.coords[0].cy}
              x2={VIEW_W - PAD_X}
              y2={geometry.coords[0].cy}
              stroke="var(--primary)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              strokeOpacity="0.45"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <path d={geometry.area} fill={`url(#${gradientId})`} />
          <path
            d={geometry.line}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />

          {geometry.coords.map((c, i) => (
            <g key={c.matchId}>
              {/* 실제 점(r=3)은 손가락으로 맞히기엔 너무 작아서, 보이지 않는
                  넓은 원을 겹쳐 터치 영역을 만든다. */}
              <circle
                cx={c.cx}
                cy={c.cy}
                r="3"
                fill="var(--card)"
                stroke="var(--primary)"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                opacity={safeIndex === null || safeIndex === i ? 1 : 0.45}
              />
              <circle
                cx={c.cx}
                cy={c.cy}
                r="14"
                fill="transparent"
                onMouseEnter={() => setActiveIndex(i)}
                onTouchStart={() => setActiveIndex(i)}
                onClick={() => setActiveIndex(safeIndex === i ? null : i)}
              />
            </g>
          ))}
        </svg>
      )}

      {/* 툴팁을 SVG 안에 그리면 preserveAspectRatio="none" 때문에 글자가 가로로
          늘어난다. 차트 아래 고정 높이 한 줄로 빼서 선택 전후·토글 전후로
          카드 높이가 흔들리지 않게 한다(기록 0건일 때도 이 줄은 남는다). */}
      <div className="flex min-h-[18px] items-center justify-between gap-2">
        {active ? (
          <>
            <span className={`${UI_META} truncate`}>
              {active.date.toISOString().slice(5, 10).replace("-", "/")} · {active.label}
            </span>
            <span className={`${UI_BADGE} shrink-0 ${deltaColor(active.delta)}`}>
              {OUTCOME_LABEL[active.outcome]} {formatDelta(active.delta)}
            </span>
          </>
        ) : (
          <>
            <span className={UI_META}>
              {MODE_LABEL[mode]} {points.length}경기
              {points.length > 0 && " · 점을 누르면 상세"}
            </span>
            {geometry && (
              <span className={`${UI_STAT} shrink-0 text-[11px] leading-none text-muted-foreground`}>
                최저 {geometry.min} · 최고 {geometry.max}
              </span>
            )}
          </>
        )}
      </div>
    </section>
  );
}

const OUTCOME_LABEL = { WIN: "승", LOSS: "패", DRAW: "무" } as const;

function formatDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

function deltaColor(delta: number): string {
  if (delta > 0) return "text-sky-500";
  if (delta < 0) return "text-red-500";
  return "text-muted-foreground";
}
