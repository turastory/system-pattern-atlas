import type { Locale } from "@/shared/i18n/locale";

/** Words on the retry stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "재시도 시뮬레이션",
    caller: "호출 코드",
    retry: "Retry",
    service: "서비스",
    totalTimeout: (ms: string) => `timeout ${ms}`,
    serviceState: {
      healthy: "정상",
    },
    stop: {
      "attempts-exhausted": "maxAttempts",
      "budget-exhausted": "timeout",
      "not-idempotent": "POST",
      "breaker-open": "OPEN",
      "not-retryable": "4xx",
    },
    duplicate: "×2 적용",
    story: {
      sending: (n: number) => `시도 ${n} 응답 대기`,
      waiting: (n: number) => `waitDuration 뒤 시도 ${n}`,
      ok: (n: number) => `시도 ${n}에 200`,
      duplicate: "POST가 두 번 적용됨",
      stopped: {
        "attempts-exhausted": "maxAttempts를 다 씀",
        "budget-exhausted": "시도가 남았지만 timeout",
        "not-idempotent": "POST라 다시 보내지 않음",
        "breaker-open": "OPEN 브레이커가 거절",
        "not-retryable": "4xx라 다시 보내지 않음",
      },
      perRequest: (value: string) => `요청당 시도 ×${value}`,
      succeeded: (share: string) => `요청 성공 ${share}`,
      slow: (percent: number) => `시도 ${percent}% 타임아웃`,
      unavailable: (percent: number) => (percent === 100 ? "모두 503" : `시도 ${percent}% 503`),
      outcome: (ok: number, total: number, perRequest: string) =>
        `성공 ${ok}/${total}, 요청당 시도 ×${perRequest}`,
      duplicates: (count: number) => `POST 중복 ${count}`,
      breakerRejected: (count: number) => `브레이커 거절 ${count}`,
    },
  },
  en: {
    title: "Retry simulation",
    caller: "Caller",
    retry: "Retry",
    service: "Service",
    totalTimeout: (ms: string) => `timeout ${ms}`,
    serviceState: {
      healthy: "Healthy",
    },
    stop: {
      "attempts-exhausted": "maxAttempts",
      "budget-exhausted": "timeout",
      "not-idempotent": "POST",
      "breaker-open": "OPEN",
      "not-retryable": "4xx",
    },
    duplicate: "applied ×2",
    story: {
      sending: (n: number) => `attempt ${n} waiting`,
      waiting: (n: number) => `waitDuration, then attempt ${n}`,
      ok: (n: number) => `200 on attempt ${n}`,
      duplicate: "POST applied twice",
      stopped: {
        "attempts-exhausted": "maxAttempts used up",
        "budget-exhausted": "attempts left, but timeout",
        "not-idempotent": "POST, not resent",
        "breaker-open": "rejected by OPEN breaker",
        "not-retryable": "4xx, not resent",
      },
      perRequest: (value: string) => `attempts per request ×${value}`,
      succeeded: (share: string) => `ok ${share}`,
      slow: (percent: number) => `${percent}% time out`,
      unavailable: (percent: number) => (percent === 100 ? "all 503" : `${percent}% 503`),
      outcome: (ok: number, total: number, perRequest: string) =>
        `ok ${ok}/${total}, attempts per request ×${perRequest}`,
      duplicates: (count: number) => `POST duplicates ${count}`,
      breakerRejected: (count: number) => `breaker rejected ${count}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
