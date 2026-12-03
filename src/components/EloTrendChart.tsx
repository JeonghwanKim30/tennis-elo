"use client";

import { useMemo, useState } from "react";
import { UI_BADGE, UI_META, UI_STAT } from "@/lib/ui";
import type { EloTrendPoint } from "@/lib/profileInsights";

const VIEW_W = 300;
const VIEW_H = 96;
const PAD_X = 6;
const PAD_Y = 10;

/**
 * 종목 하나의 ELO 추이 카드(단식/복식을 각각 한 칸씩 그린다).
 *
 * 차트 라이브러리를 쓰지 않고 인라인 SVG로 그리는 이유: 선 하나 + 점 몇 개가
 * 전부인데 Recharts 같은 걸 들이면 번들이 수십 KB 늘고, 민트/그린 토큰과
 * 폰트를 다시 맞춰야 한다. viewBox 기반이라 폭은 부모를 따라가고
 * preserveAspectRatio="none"으로 세로만 고정한다.
 */
export function EloTrendChart({
  title,
  points,
  currentRating,
  placement,
}: {
  title: string;
  points: EloTrendPoint[];
  currentRating: number;
  /** 배치 중이면 현재 점수 대신 "배치 중"을 보여준다(ELO 카드와 같은 규칙). */
  placement: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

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

  const active = activeIndex !== null && geometry ? geometry.coords[activeIndex] : null;
  const gradientId = `elo-trend-${title}`;

  return (
    <section className="surface-card space-y-1.5 px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <p className={UI_META}>{title} ELO 추이</p>
        {placement ? (
          <span className={`${UI_STAT} text-base leading-none text-muted-foreground`}>배치 중</span>
        ) : (
          <span className={`${UI_STAT} text-xl leading-none font-bold text-primary`}>
            {Math.round(currentRating)}
          </span>
        )}
      </div>

      {geometry === null ? (
        // 기록이 0건이어도 카드 높이가 무너지지 않게 그래프 영역만큼 자리를 잡아둔다.
        <div className="flex h-[96px] items-center justify-center rounded-2xl bg-muted/60">
          <p className={UI_META}>아직 {title} 경기 기록이 없습니다.</p>
        </div>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            preserveAspectRatio="none"
            className="h-[96px] w-full touch-none"
            role="img"
            aria-label={`${title} ELO 추이 ${points.length}경기`}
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
                  opacity={activeIndex === null || activeIndex === i ? 1 : 0.45}
                />
                <circle
                  cx={c.cx}
                  cy={c.cy}
                  r="14"
                  fill="transparent"
                  onMouseEnter={() => setActiveIndex(i)}
                  onTouchStart={() => setActiveIndex(i)}
                  onClick={() => setActiveIndex(activeIndex === i ? null : i)}
                />
              </g>
            ))}
          </svg>

          {/* 툴팁을 SVG 안에 그리면 preserveAspectRatio="none" 때문에 글자가
              가로로 늘어난다. 차트 아래 고정 높이 한 줄로 빼서 선택 전후에
              카드 높이가 흔들리지 않게 한다. */}
          <div className="flex min-h-[18px] items-center justify-between gap-2">
            {active ? (
              <>
                <span className={UI_META}>
                  {active.date.toISOString().slice(5, 10).replace("-", "/")} · {active.label}
                </span>
                <span className={`${UI_BADGE} ${deltaColor(active.delta)}`}>
                  {OUTCOME_LABEL[active.outcome]} {formatDelta(active.delta)}
                </span>
              </>
            ) : (
              <>
                <span className={UI_META}>
                  최근 {points.length}경기 · 점을 누르면 상세
                </span>
                <span className={`${UI_STAT} text-[11px] leading-none text-muted-foreground`}>
                  {geometry.min}~{geometry.max}
                </span>
              </>
            )}
          </div>
        </>
      )}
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
