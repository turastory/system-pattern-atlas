import type { Locale } from "@/shared/i18n/locale";

import type { SceneId } from "@/entities/pattern/catalog/gustafsons-law/simulation";

/** Words on the gustafsons-law scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "구스타프슨의 법칙 실행 기록",
    header: {
      fixed: "고정 크기: 840단위를 작업자 수로 나눔",
      scaled: "키운 크기: 작업자마다 840단위",
      law: "작업자 1개 대비 속도 향상",
      "same-job": "키운 크기 작업 하나, 작업자 6개용",
    } satisfies Record<SceneId, string>,
    workers: (n: number) => `작업자 ${n}`,
    wallSpeedup: (ms: string, speedup: string) => `${ms}ms, ${speedup}배`,
    wallSerial: (ms: string, share: string) => `${ms}ms, 직렬 ${share}%`,
    amdahlTick: (share: string) => `암달의 예측(s ${share}%)`,
    serial: "직렬 단계",
    parallel: "병렬 단위",
    oneWorker: (list: string) => `작업자 1개라면 ${list}ms`,
    axis: "작업자 수",
    ideal: "N배",
    fixedLegend: (measured: string, amdahl: string) => `고정 크기 ${measured}배, 암달 ${amdahl}배`,
    scaledLegend: (measured: string, gustafson: string) =>
      `키운 크기 ${measured}배, 구스타프슨 ${gustafson}배`,
    sameJob: (sPrime: string, converted: string, measured: string) =>
      `6개에서 잰 s' ${sPrime}%, 1개로 환산 ${converted}%, 1개에서 잰 값 ${measured}%`,
  },
  en: {
    title: "Gustafson's law runs",
    header: {
      fixed: "Fixed size: 840 units split over the workers",
      scaled: "Scaled size: 840 units per worker",
      law: "Speedup over one worker",
      "same-job": "One scaled job, sized for 6 workers",
    } satisfies Record<SceneId, string>,
    workers: (n: number) => `${n} ${n === 1 ? "worker" : "workers"}`,
    wallSpeedup: (ms: string, speedup: string) => `${ms} ms, ${speedup}x`,
    wallSerial: (ms: string, share: string) => `${ms} ms, serial ${share}%`,
    amdahlTick: (share: string) => `Amdahl's prediction (s ${share}%)`,
    serial: "serial step",
    parallel: "parallel units",
    oneWorker: (list: string) => `on one worker: ${list} ms`,
    axis: "workers",
    ideal: "N times",
    fixedLegend: (measured: string, amdahl: string) => `fixed size ${measured}x, Amdahl ${amdahl}x`,
    scaledLegend: (measured: string, gustafson: string) =>
      `scaled size ${measured}x, Gustafson ${gustafson}x`,
    sameJob: (sPrime: string, converted: string, measured: string) =>
      `s' on 6 ${sPrime}%, converted to one ${converted}%, measured on one ${measured}%`,
  },
} as const satisfies Record<Locale, unknown>;
