import { UI_BADGE, UI_META, UI_STAT } from "@/lib/ui";
import {
  currentStreak,
  recentFormSummary,
  streakLabel,
  type ProfileMatchRecord,
  type ProfileOutcome,
} from "@/lib/profileInsights";

const RECENT_SIZE = 5;

/**
 * 프로필 상단 "현재 폼" 요약 — 진행 중인 연승 강조 + 최근 5전 흐름.
 *
 * 기준은 **전체(단식+복식 통합)**다. 아래 탭(전체/단식/복식)을 따라가게 하면
 * 탭을 옮길 때마다 "3연승 중"이 "1연패 중"으로 바뀌어, 상단 요약이 지금 어느
 * 기준인지 매번 다시 확인해야 한다 — 상단은 한 가지 기준으로 고정하고 카드에
 * "전체 기준"이라고 적어 둔다. 종목별 흐름은 바로 아래 ELO 추이 그래프가
 * 단식/복식으로 나눠 보여준다.
 *
 * 아래 "경기 기록" 목록과 역할이 겹치지 않도록, 개별 경기 카드는 그리지 않고
 * 폼 스트립 + 합계 + 변동폭이 가장 컸던 한 경기만 한 줄로 요약한다.
 */
export function ProfileFormSummary({ records }: { records: ProfileMatchRecord[] }) {
  const streak = currentStreak(records);
  const recent = recentFormSummary(records, RECENT_SIZE);

  return (
    <section className="surface-card space-y-2 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        {/* 화면에는 "3" + "연승 중"으로 쪼개 그리지만, 스크린리더엔 한 덩어리로
            읽히도록 접근성 라벨을 따로 준다. */}
        <div className="flex items-baseline gap-1.5" aria-label={streakLabel(streak)}>
          <span className={`${UI_STAT} text-2xl leading-none font-bold ${streakTone(streak.kind)}`}>
            {streak.kind === "NONE" ? 0 : streak.count}
          </span>
          <span className="text-sm leading-tight font-semibold">
            {streakSuffix(streak.kind)}
            {streak.kind === "WIN" && " 🔥"}
          </span>
        </div>
        {/* 예전엔 여기에 streakLabel을 한 번 더 찍었는데, 바로 왼쪽의 큰 숫자와
            같은 말이라 줄만 먹었다. 이 카드가 어느 구역인지(현재 폼)와 어떤
            기준인지(전체)만 남긴다. */}
        <span className={UI_META}>현재 폼 · 전체 기준</span>
      </div>

      {recent.size === 0 ? (
        <p className={UI_META}>완료된 경기가 아직 없습니다.</p>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="flex shrink-0 gap-1" aria-label={`최근 ${recent.size}전 폼`}>
              {recent.form.map((outcome, i) => (
                <span
                  key={i}
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] leading-none font-bold ${FORM_TONE[outcome]}`}
                  title={OUTCOME_LABEL[outcome]}
                >
                  {OUTCOME_LABEL[outcome]}
                </span>
              ))}
            </div>
            <div className="flex items-baseline gap-2 text-right">
              <span className="text-xs leading-tight whitespace-nowrap">
                최근 {recent.size}전{" "}
                <span className={`${UI_STAT} font-bold`}>
                  {recent.wins}승 {recent.losses}패{recent.draws > 0 ? ` ${recent.draws}무` : ""}
                </span>
              </span>
              <span className={`${UI_STAT} text-xs leading-none text-muted-foreground`}>
                {recent.winRate}%
              </span>
              <span className={`${UI_BADGE} ${deltaTone(recent.eloChange)}`}>
                {formatDelta(recent.eloChange)}
              </span>
            </div>
          </div>

          {recent.highlight && (
            <p className={`${UI_META} truncate`}>
              주요 경기 · {recent.highlight.type === "SINGLES" ? "단식" : "복식"}
              {recent.highlight.teammateName ? ` (${recent.highlight.teammateName}와) ` : " "}
              vs {recent.highlight.opponentNames.join("·") || "상대"}
              {recent.highlight.scoreLabel ? ` ${recent.highlight.scoreLabel}` : ""}{" "}
              <span className={`${UI_STAT} font-bold ${deltaTone(recent.highlight.delta)}`}>
                {formatDelta(recent.highlight.delta)}
              </span>
            </p>
          )}
        </>
      )}
    </section>
  );
}

const OUTCOME_LABEL: Record<ProfileOutcome, string> = { WIN: "승", LOSS: "패", DRAW: "무" };

const FORM_TONE: Record<ProfileOutcome, string> = {
  WIN: "bg-primary text-white",
  LOSS: "bg-red-100 text-red-500",
  DRAW: "bg-muted text-muted-foreground",
};

function streakSuffix(kind: ProfileOutcome | "NONE"): string {
  if (kind === "WIN") return "연승 중";
  if (kind === "LOSS") return "연패 중";
  if (kind === "DRAW") return "무승부";
  return "연승";
}

function streakTone(kind: ProfileOutcome | "NONE"): string {
  if (kind === "WIN") return "text-primary";
  if (kind === "LOSS") return "text-red-500";
  return "text-muted-foreground";
}

function formatDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

function deltaTone(delta: number): string {
  if (delta > 0) return "text-sky-500";
  if (delta < 0) return "text-red-500";
  return "text-muted-foreground";
}
