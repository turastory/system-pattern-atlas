import type { Outcome } from "@/entities/pattern/catalog/multi-az/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the multi-az scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "k3s로 흉내 낸 세 가용 영역의 실행 기록",
    load: (rps: number) => `Service web, 초당 ${rps}건`,
    cut: "끊김",
    slow: "+300ms",
    shifted: "뺌",
    failed: (n: number) => `실패 ${n}건`,
    slowCount: (n: number) => `250ms 넘음 ${n}건`,
    outAt: (s: string) => `zone-a 뺌 ${s}`,
    shiftAt: (s: string) => `영역 대피 ${s}`,
    pending: (n: number) => `Pending ${n}`,
    endpoints: (n: number) => `엔드포인트 ${n}`,
    clock: (s: string) => `t = ${s}`,
    steps: {
      steady: "세 영역 모두 응답",
      oneZone: "zone-a가 끊겨 모든 요청 실패",
      spreadCut: "zone-a로 간 요청만 시간 초과",
      spreadOut: "zone-a를 빼고 b, c가 모두 받음",
      slow: "zone-a의 응답이 300ms 늦음",
      shifted: "zone-a의 파드를 Service에서 뺌",
    },
    outcome: {
      "all-down": "한 영역과 함께 모두 멈춤",
      "two-zones-serve": "남은 두 영역이 받음",
      "pending-vs-placed": "DoNotSchedule은 Pending",
      shifted: "느린 영역을 뺌",
    } satisfies Record<Outcome, string>,
  },
  en: {
    title: "Recorded runs of three emulated Availability Zones on k3s",
    load: (rps: number) => `Service web, ${rps} requests/s`,
    cut: "cut off",
    slow: "+300 ms",
    shifted: "out",
    failed: (n: number) => `${n} failed`,
    slowCount: (n: number) => `${n} over 250 ms`,
    outAt: (s: string) => `zone-a out ${s}`,
    shiftAt: (s: string) => `shift ${s}`,
    pending: (n: number) => `Pending ${n}`,
    endpoints: (n: number) => `endpoints ${n}`,
    clock: (s: string) => `t = ${s}`,
    steps: {
      steady: "All three zones answer",
      oneZone: "zone-a is cut off: every request fails",
      spreadCut: "Only requests to zone-a time out",
      spreadOut: "zone-a is out: b and c take everything",
      slow: "zone-a answers 300 ms late",
      shifted: "zone-a's pods are out of the Service",
    },
    outcome: {
      "all-down": "Everything stops with one zone",
      "two-zones-serve": "Two zones carry it",
      "pending-vs-placed": "DoNotSchedule stays Pending",
      shifted: "The slow zone is out",
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;
