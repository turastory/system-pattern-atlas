import type { Locale } from "@/shared/i18n/locale";

const x = (value: number, digits = 1) => `${value.toFixed(digits)}x`;
const pct = (s: number) => `${Math.round(s * 100)}%`;

/** Words on the amdahls-law scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    thumbTitle: "직렬 비율 20%의 속도 향상 곡선이 CPU를 늘려도 한계 5배 아래에서 휘어지는 모습",
    axis: { n: "CPU 수", speedup: "속도 향상" },
    curves: {
      title: "직렬 비율 s가 5%, 20%, 50%일 때 암달의 법칙이 예측한 속도 향상 (모델)",
      label: (s: number, value: number) => `s ${pct(s)}: ${x(value)}`,
      result: "점선: 한계 1/s",
    },
    fit: {
      title: "직렬 체인이 항목의 5%인 Job의 측정 속도 향상과 맞춘 곡선 (기록한 실행)",
      measured: "측정",
      fitted: (s: number) => `맞춘 s ${s.toFixed(2)}`,
      share: (s: number) => `시간 비율 ${s.toFixed(2)}`,
      result: (s: number, limit: number) => `맞춘 s ${s.toFixed(4)}, 한계 ${x(limit)}`,
    },
    returns: {
      title: "직렬 체인이 항목의 20%인 Job에 CPU를 더할 때 얻은 속도 향상 (기록한 실행)",
      cpus: (n: number) => `CPU ${n}`,
      value: (speedup: number, efficiency: number) =>
        `${x(speedup, 2)}, 효율 ${Math.round(efficiency * 100)}%`,
      result: (four: number, eight: number) => `4개 ${x(four, 2)}, 8개 ${x(eight, 2)}`,
    },
    flatten: {
      title: "직렬 체인이 없는 Job의 측정 속도 향상과 이상적인 직선 (기록한 실행)",
      efficiency: "효율 코어",
      label: (value: number) => x(value, 2),
      ideal: "이상",
      result: (s: number) => `직렬 코드 없이 맞춘 s ${s.toFixed(4)}`,
    },
    scaled: {
      title: "s가 5%일 때 고정 크기 속도 향상과 구스타프슨의 확장 속도 향상 (모델)",
      scaled: (value: number) => `확장 ${x(value)}`,
      fixed: (value: number) => `고정 ${x(value)}`,
      result: "같은 s, 다른 가정",
    },
  },
  en: {
    thumbTitle:
      "With a 20% serial fraction, the speedup curve bends under its limit of 5 as CPUs are added",
    axis: { n: "CPUs", speedup: "speedup" },
    curves: {
      title: "Speedup Amdahl's law predicts for serial fractions s of 5%, 20% and 50% (model)",
      label: (s: number, value: number) => `s ${pct(s)}: ${x(value)}`,
      result: "dashed: limit 1/s",
    },
    fit: {
      title:
        "Measured speedup of a Job whose chain is 5% of the items, and the fitted curve (recorded runs)",
      measured: "measured",
      fitted: (s: number) => `fit s ${s.toFixed(2)}`,
      share: (s: number) => `time share ${s.toFixed(2)}`,
      result: (s: number, limit: number) => `fitted s ${s.toFixed(4)}, limit ${x(limit)}`,
    },
    returns: {
      title: "Speedup per CPU count for a Job whose chain is 20% of the items (recorded runs)",
      cpus: (n: number) => `${n} CPU${n === 1 ? "" : "s"}`,
      value: (speedup: number, efficiency: number) =>
        `${x(speedup, 2)}, eff. ${Math.round(efficiency * 100)}%`,
      result: (four: number, eight: number) => `4: ${x(four, 2)}, 8: ${x(eight, 2)}`,
    },
    flatten: {
      title:
        "Measured speedup of a Job with no serial chain, against the ideal line (recorded runs)",
      efficiency: "E cores",
      label: (value: number) => x(value, 2),
      ideal: "ideal",
      result: (s: number) => `no serial code, fitted s ${s.toFixed(4)}`,
    },
    scaled: {
      title: "Fixed-size speedup and Gustafson's scaled speedup at s = 5% (model)",
      scaled: (value: number) => `scaled ${x(value)}`,
      fixed: (value: number) => `fixed ${x(value)}`,
      result: "same s, different assumption",
    },
  },
} as const satisfies Record<Locale, unknown>;
