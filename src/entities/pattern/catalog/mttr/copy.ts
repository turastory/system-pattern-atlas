import type { SceneId } from "@/entities/pattern/catalog/mttr/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the mttr scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "평균 복구 시간 모델 결과",
    header: {
      timeline: "모델 기록의 장애 하나, 시작부터 분",
      mean: "2026년 3분기 장애의 복구 시간 (로그 눈금)",
      tail: "2025년 3분기, 60시간짜리 장애 하나 포함",
      definitions: "같은 129건, R의 정의별 평균 (분)",
      quarters: "같은 분포의 8개 분기, 복구 시간 (분)",
      resample: "같은 분포에서 반씩 뽑은 두 묶음의 평균 차이",
    } satisfies Record<SceneId, string>,
    stamps: { detected: "감지", acknowledged: "확인", mitigated: "완화", recovered: "복구" },
    spans: { ttd: "TTD", tta: "TTA", ttm: "TTM", recovery: "복구 시간" },
    resolvedAfter: (days: string) => `resolve: 시작 ${days}일 뒤`,
    mean: (m: string) => `평균 ${m}분`,
    median: (m: string) => `중앙값 ${m}분`,
    incidents: (n: number) => `장애 ${n}건`,
    ticks: ["10분", "1시간", "10시간", "2.5일"],
    definitions: {
      repair: "repair",
      respond: "respond",
      recovery: "recovery",
      failed_deployment_recovery: "DORA 배포 실패",
      resolve: "resolve",
    },
    legend: { mean: "평균", median: "중앙값" },
    quarter: (q: string) => q.replace(/^20(\d\d)-Q(\d)$/, "$1Q$2"),
    size: (n: number) => `${n}건`,
    worse: (pct: string) => `나빠 보임 ${pct}%`,
  },
  en: {
    title: "MTTR model results",
    header: {
      timeline: "One incident of the model log, minutes from start",
      mean: "Recovery times in 2026-Q3 (log scale)",
      tail: "2025-Q3, with one 60-hour incident",
      definitions: "The same 129, mean by meaning of R (min)",
      quarters: "8 quarters from one distribution (min)",
      resample: "Mean difference of two halves of one distribution",
    } satisfies Record<SceneId, string>,
    stamps: {
      detected: "detect",
      acknowledged: "ack",
      mitigated: "mitigate",
      recovered: "recover",
    },
    spans: { ttd: "TTD", tta: "TTA", ttm: "TTM", recovery: "time to recovery" },
    resolvedAfter: (days: string) => `resolve: ${days} days after start`,
    mean: (m: string) => `mean ${m} min`,
    median: (m: string) => `median ${m} min`,
    incidents: (n: number) => `${n} incidents`,
    ticks: ["10 min", "1 h", "10 h", "2.5 d"],
    definitions: {
      repair: "repair",
      respond: "respond",
      recovery: "recovery",
      failed_deployment_recovery: "DORA failed deploy",
      resolve: "resolve",
    },
    legend: { mean: "mean", median: "median" },
    quarter: (q: string) => q.replace(/^20(\d\d)-Q(\d)$/, "$1Q$2"),
    size: (n: number) => `${n}`,
    worse: (pct: string) => `looks worse ${pct}%`,
  },
} as const satisfies Record<Locale, unknown>;
