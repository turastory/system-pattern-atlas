import type { SceneId } from "@/entities/pattern/catalog/feature-flag/simulation";
import type { Mark } from "@/entities/pattern/catalog/feature-flag/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the feature-flag scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "피처 플래그 실행 기록",
    header: {
      release: "1.5초에 percent 0에서 100으로",
      kill: "새 경로 10개 중 3개 실패, 1.5초에 끄기",
      random: "percent=20, 요청마다 무작위",
      sticky: "percent=20, 사용자 ID 해시",
      remote: "요청마다 원격 평가, 플래그 서비스 15ms",
      local: "250ms마다 규칙을 받아 로컬 평가",
    } satisfies Record<SceneId, string>,
    action: {
      release: "percent=100",
      kill: "enabled=0",
      remote: "플래그 서비스 종료",
      local: "플래그 서비스 종료",
    },
    legend: { old: "옛 경로", new: "새 경로", error: "오류" } satisfies Record<Mark, string>,
    axis: { ms: "ms", end: "3초" },
    users: "사용자 200명",
    request: (n: number) => `요청 ${n}`,
    restart: "재시작",
    counter: {
      newCount: (n: number) => `새 경로 ${n}`,
      errors: (n: number) => `오류 ${n}`,
      evalMedian: (value: string) => `평가 중앙값 ${value}`,
      both: (n: number) => `둘 다 본 사용자 ${n}`,
    },
    outcome: {
      release: (n: number, of: number) => `변경 뒤 새 경로 ${n}/${of}`,
      kill: (before: number, after: number) => `끄기 전 오류 ${before}번, 끈 뒤 ${after}번`,
      remote: (before: number, after: number) => `새 기능 사용자 ${before}명에서 ${after}명`,
      local: (before: number, after: number) => `새 기능 사용자 ${before}명에서 ${after}명`,
      both: (n: number) => `둘 다 본 사용자 ${n}명`,
    },
  },
  en: {
    title: "Feature flag runs",
    header: {
      release: "percent 0 to 100 at 1.5 s",
      kill: "New path fails 3 in 10, off at 1.5 s",
      random: "percent=20, a coin flip per request",
      sticky: "percent=20, hash of the user ID",
      remote: "Remote evaluation per request, 15 ms",
      local: "Rules fetched every 250 ms, local",
    } satisfies Record<SceneId, string>,
    action: {
      release: "percent=100",
      kill: "enabled=0",
      remote: "flag service killed",
      local: "flag service killed",
    },
    legend: { old: "old path", new: "new path", error: "error" } satisfies Record<Mark, string>,
    axis: { ms: "ms", end: "3 s" },
    users: "200 users",
    request: (n: number) => `request ${n}`,
    restart: "restart",
    counter: {
      newCount: (n: number) => `new path ${n}`,
      errors: (n: number) => `errors ${n}`,
      evalMedian: (value: string) => `median eval ${value}`,
      both: (n: number) => `users who saw both ${n}`,
    },
    outcome: {
      release: (n: number, of: number) => `new path ${n}/${of} after the change`,
      kill: (before: number, after: number) => `${before} errors before, ${after} after`,
      remote: (before: number, after: number) => `users on new: ${before} to ${after}`,
      local: (before: number, after: number) => `users on new: ${before} to ${after}`,
      both: (n: number) => `${n} users saw both`,
    },
  },
} as const satisfies Record<Locale, unknown>;
