import type { Locale } from "@/shared/i18n/locale";

/** Words on the on-call scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "온콜 시뮬레이션: 한 달 동안 온 호출",
    thumbTitle: "시끄러운 알림과 한 사이트 당번, 다듬은 알림과 두 사이트 당번의 한 달 호출",
    pages: (n: number) => `호출 ${n}`,
    night: (n: number) => `밤 호출 ${n}`,
    over: (n: number) => `예산 넘은 교대 ${n}`,
    hour: (h: number) => `${h}시`,
    day: (d: number) => `${d}일`,
    dayN: (d: number) => `${d}일째`,
    nightBand: "서울 밤",
    budget: "예산 2",
    shiftAxis: "12시간 교대",
    legend: { night: "당번의 밤", day: "낮", other: "상파울루(낮)" },
    outcome: (pages: number, night: number) => `한 달 호출 ${pages}, 밤 ${night}`,
    outcomeShifts: (over: number, total: number) => `교대 ${total}개 중 ${over}개가 예산 초과`,
  },
  en: {
    title: "On-call simulation: a month of pages",
    thumbTitle:
      "A month of pages: noisy alerts on a single-site rotation, tuned alerts following the sun",
    pages: (n: number) => `pages ${n}`,
    night: (n: number) => `night ${n}`,
    over: (n: number) => `over budget ${n}`,
    hour: (h: number) => `${String(h).padStart(2, "0")}:00`,
    day: (d: number) => `day ${d}`,
    dayN: (d: number) => `day ${d}`,
    nightBand: "Seoul night",
    budget: "budget 2",
    shiftAxis: "12-hour shifts",
    legend: { night: "on-call's night", day: "day", other: "Sao Paulo (day)" },
    outcome: (pages: number, night: number) => `${pages} pages a month, ${night} at night`,
    outcomeShifts: (over: number, total: number) => `${over} of ${total} shifts over budget`,
  },
} as const satisfies Record<Locale, unknown>;
