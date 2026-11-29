-- ELO 기준점을 1200 -> 1000으로 내리고, 티어 구간을 70점 간격으로 좁힌다.
-- 기존 레이팅 값은 이 마이그레이션에서 건드리지 않는다 — 애플리케이션 쪽에서
-- 전체 경기를 새 공식으로 재생(recalculateAllElo)하면서 1000 기준으로 다시 쌓는다.

-- 신규 행의 기본값만 조정.
ALTER TABLE "EloRating" ALTER COLUMN "rating" SET DEFAULT 1000;
ALTER TABLE "EventGuest" ALTER COLUMN "mmr" SET DEFAULT 1000;

-- 게스트 MMR은 1200 기준으로 입력된 값이라 그대로 두면 새 기준에서 과대평가된다.
-- 기존 값에서 200을 빼 같은 상대 위치를 유지하고, 새 허용 범위(600~1600)로 자른다.
UPDATE "EventGuest" SET "mmr" = LEAST(GREATEST("mmr" - 200, 600), 1600);

-- 저장된 "마지막으로 확인한 티어"는 옛 구간 기준이라, 그대로 두면 다음 프로필
-- 방문 때 전원에게 가짜 승급/강등 안내가 뜬다. 비워서 다음 방문의 현재 티어를
-- 기준선으로 다시 잡게 한다.
UPDATE "User" SET "lastSeenTierSingles" = NULL, "lastSeenTierDoubles" = NULL;
