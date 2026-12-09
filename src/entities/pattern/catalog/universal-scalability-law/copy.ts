import type { Locale } from "@/shared/i18n/locale";

import type { SceneId } from "@/entities/pattern/catalog/universal-scalability-law/simulation";

/** Words on the universal-scalability-law scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "범용 확장성 법칙 실행 기록",
    header: {
      free: "아무것도 나누지 않는 작업, 작업자 1개 대비 처리량",
      lock: "작업마다 sync.Mutex 하나를 거치는 작업",
      coherent: "잠금 안에서 모든 작업자의 캐시 줄을 읽고 쓰는 작업",
      extrapolate: "잠금 작업, 작업자 1에서 4개 측정만으로 맞춘 곡선",
      cause: "잠금 하나뿐인 작업에 맞춘 USL 계수",
    } satisfies Record<SceneId, string>,
    axis: "작업자 수",
    ideal: "N배",
    lastPoint: (n: number, value: string) => `작업자 ${n}개에서 ${value}배`,
    peak: (value: string) => `정점 ${value}개`,
    amdahl: (alpha: string, ceiling: string, error: string) =>
      `암달 α ${alpha}, 상한 ${ceiling}배, 오차 ${error}%`,
    usl: (alpha: string, beta: string, peak: string, error: string) =>
      `USL α ${alpha}, β ${beta}, 정점 ${peak}개, 오차 ${error}%`,
    head: (alpha: string, error: string) => `1에서 4개로 맞춘 USL α ${alpha}, 최대 오차 ${error}%`,
  },
  en: {
    title: "Universal Scalability Law runs",
    header: {
      free: "Work that shares nothing, throughput over one worker",
      lock: "Every operation goes through one sync.Mutex",
      coherent: "Lock holder touches every worker's cache lines",
      extrapolate: "The lock workload, fitted on 1 to 4 workers only",
      cause: "USL coefficients fitted to a workload with one lock",
    } satisfies Record<SceneId, string>,
    axis: "workers",
    ideal: "N times",
    lastPoint: (n: number, value: string) => `${value} times at ${n} workers`,
    peak: (value: string) => `peak ${value}`,
    amdahl: (alpha: string, ceiling: string, error: string) =>
      `Amdahl α ${alpha}, ceiling ${ceiling}x, error ${error}%`,
    usl: (alpha: string, beta: string, peak: string, error: string) =>
      `USL α ${alpha}, β ${beta}, peak ${peak}, error ${error}%`,
    head: (alpha: string, error: string) =>
      `USL fitted on 1 to 4, α ${alpha}, worst error ${error}%`,
  },
} as const satisfies Record<Locale, unknown>;
