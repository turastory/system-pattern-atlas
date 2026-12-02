import type { Locale } from "@/shared/i18n/locale";

/** Words on the timeout stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "타임아웃 시뮬레이션",
    client: "클라이언트",
    envoy: "Envoy",
    service: "서비스",
    rejected: (count: number) => `거절 ${count}`,
    routeTimeout: (ms: string) => `timeout ${ms}`,
    noRouteTimeout: "timeout 0, 상한 없음",
    serviceState: {
      healthy: "정상",
      hang: "응답 없음",
      partial: "30% 응답 없음",
      unreachable: "연결 안 됨",
    },
    story: {
      workers: (busy: number, total: number) => `워커 ${busy}/${total}`,
      connecting: (n: number) => `시도 ${n} 연결 중`,
      waiting: (n: number) => `시도 ${n} 응답 대기`,
      cut: {
        "connect-timeout": "connect_timeout, 백오프",
        "per-try-timeout": "per_try_timeout, 백오프",
      },
      ok: (n: number) => `시도 ${n}에 200`,
      failed: {
        "connect-failure": "connect_timeout, 503",
        "per-try-timeout": "per_try_timeout, 504",
        timeout: "timeout, 504",
      },
      outcome: {
        success: (n: number) => `성공 ${n}`,
        rejected: (n: number) => `거절 ${n}`,
        retries: (n: number) => `재시도 ${n}`,
      },
    },
  },
  en: {
    title: "Timeout simulation",
    client: "Client",
    envoy: "Envoy",
    service: "Service",
    rejected: (count: number) => `rejected ${count}`,
    routeTimeout: (ms: string) => `timeout ${ms}`,
    noRouteTimeout: "timeout 0, no limit",
    serviceState: {
      healthy: "Healthy",
      hang: "Hangs",
      partial: "30% hang",
      unreachable: "Unreachable",
    },
    story: {
      workers: (busy: number, total: number) => `workers ${busy}/${total}`,
      connecting: (n: number) => `attempt ${n} connecting`,
      waiting: (n: number) => `attempt ${n} waiting`,
      cut: {
        "connect-timeout": "connect_timeout, backoff",
        "per-try-timeout": "per_try_timeout, backoff",
      },
      ok: (n: number) => `200 on attempt ${n}`,
      failed: {
        "connect-failure": "connect_timeout, 503",
        "per-try-timeout": "per_try_timeout, 504",
        timeout: "timeout, 504",
      },
      outcome: {
        success: (n: number) => `ok ${n}`,
        rejected: (n: number) => `rejected ${n}`,
        retries: (n: number) => `retries ${n}`,
      },
    },
  },
} as const satisfies Record<Locale, unknown>;
