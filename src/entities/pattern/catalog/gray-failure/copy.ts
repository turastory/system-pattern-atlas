import type { Locale } from "@/shared/i18n/locale";

/** Words on the gray failure scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "회색 장애 시뮬레이션",
    users: "사용자",
    lb: "LB",
    header: {
      ROUND_ROBIN: "라운드 로빈",
      LEAST_REQUEST: "최소 요청",
      shallow: "헬스 체크 /healthz",
      deep: "헬스 체크 /checkout",
      outlier: (count: number) => `consecutive_5xx ${count}`,
    },
    host: (probe: string, failed: number) => `헬스 ${probe}, 실패 ${failed}`,
    probe: { ok: "200", failed: "503" },
    out: { unhealthy: "빠짐", ejected: "퇴출" },
    hostOut: (reason: string, failed: number) => `${reason}, 실패 ${failed}`,
    failed: (failed: number, answered: number) => `실패 ${failed}/${answered}`,
    caption: {
      healthy: "모든 호스트 정상",
      gray: "b가 /checkout 실패, 헬스 체크는 200",
      grayDeep: (failures: number) => `b의 헬스 체크 실패 ${failures}/3`,
      unhealthy: "b 빠짐: 헬스 체크 3번 실패",
      ejected: "b 퇴출: 연속 503 3번",
    },
    outcome: {
      stays: (failed: number) => `b가 끝까지 남음, 실패 ${failed}건`,
      removed: (failed: number) => `b를 뺀 뒤 실패 없음, 실패 ${failed}건`,
    },
  },
  en: {
    title: "Gray failure simulation",
    users: "Users",
    lb: "LB",
    header: {
      ROUND_ROBIN: "round robin",
      LEAST_REQUEST: "least request",
      shallow: "health check /healthz",
      deep: "health check /checkout",
      outlier: (count: number) => `consecutive_5xx ${count}`,
    },
    host: (probe: string, failed: number) => `probe ${probe}, ${failed} failed`,
    probe: { ok: "200", failed: "503" },
    out: { unhealthy: "out", ejected: "ejected" },
    hostOut: (reason: string, failed: number) => `${reason}, ${failed} failed`,
    failed: (failed: number, answered: number) => `failed ${failed}/${answered}`,
    caption: {
      healthy: "All hosts healthy",
      gray: "b fails /checkout; its health check gets 200",
      grayDeep: (failures: number) => `b's health check failed ${failures}/3`,
      unhealthy: "b out after 3 failed health checks",
      ejected: "b ejected after 3 503s in a row",
    },
    outcome: {
      stays: (failed: number) => `b stays in to the end; ${failed} failed`,
      removed: (failed: number) => `No failures once b is out; ${failed} failed`,
    },
  },
} as const satisfies Record<Locale, unknown>;
