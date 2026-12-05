import type { Outcome } from "@/entities/pattern/catalog/outlier-detection/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the outlier detection scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "Envoy 이상치 감지 실행 기록",
    failed: (n: number) => `실패 ${n}건`,
    healthChecks: "헬스 체크 5/5 통과",
    toB: "b로 간 요청",
    grayHeader: "b가 /work에 503, /healthz는 200",
    graySteps: {
      steady: "모든 호스트가 정상 응답",
      broken: "b가 503, 헬스 체크는 계속 통과",
    },
    ejectedAt: (s: string) => `퇴출 ${s}`,
    ejections: (n: number) => `퇴출 ${n}번`,
    unejectRow: (value: boolean) => `successful_active_health_check_uneject_host: ${value}`,
    unejectNote: (value: boolean) =>
      value ? "헬스 체크가 바로 되돌림" : "base_ejection_time까지 밖",
    backoffHeader: "base_ejection_time 2s, b는 계속 503",
    backoffLength: (s: string) => s,
    partialHeader: "b가 요청 10건 중 3건에 503, 연달아 실패하지 않음",
    partialRow: (pct: boolean) =>
      pct ? "consecutive_5xx 5 + failure_percentage_threshold 20" : "consecutive_5xx 5",
    capRow: (shared: boolean) =>
      shared
        ? "모든 호스트가 503, max_ejection_percent 20"
        : "b만 503, max_ejection_percent 10 (기본)",
    ejectedNow: (n: number, of: number) => `퇴출 ${n}/${of}`,
    outcome: {
      missed: "헬스 체크는 b를 못 봄",
      ejected: "끄면 b가 밖에 머묾",
      growing: "퇴출이 점점 길어짐",
      "ejected-by-share": "비율이 b를 뺌",
      capped: "상한이 퇴출을 막음",
    } satisfies Record<Outcome, string>,
  },
  en: {
    title: "Recorded Envoy outlier detection runs",
    failed: (n: number) => `${n} failed`,
    healthChecks: "health checks 5/5 pass",
    toB: "requests to b",
    grayHeader: "b answers /work with 503, /healthz with 200",
    graySteps: {
      steady: "Every host answers fine",
      broken: "b fails; its health check passes",
    },
    ejectedAt: (s: string) => `ejected ${s}`,
    ejections: (n: number) => `ejected ${n} times`,
    unejectRow: (value: boolean) => `successful_active_health_check_uneject_host: ${value}`,
    unejectNote: (value: boolean) =>
      value ? "the health check brings b back" : "out for base_ejection_time",
    backoffHeader: "base_ejection_time 2s; b keeps answering 503",
    backoffLength: (s: string) => s,
    partialHeader: "b fails 3 of every 10 requests, never two in a row",
    partialRow: (pct: boolean) =>
      pct ? "consecutive_5xx 5 + failure_percentage_threshold 20" : "consecutive_5xx 5",
    capRow: (shared: boolean) =>
      shared
        ? "every host answers 503, max_ejection_percent 20"
        : "only b fails, max_ejection_percent 10 (default)",
    ejectedNow: (n: number, of: number) => `ejected ${n}/${of}`,
    outcome: {
      missed: "Health checks miss b",
      ejected: "Turned off, b stays out",
      growing: "Each ejection is longer",
      "ejected-by-share": "The share takes b out",
      capped: "The cap holds ejections",
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;
