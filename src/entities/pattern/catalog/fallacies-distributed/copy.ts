import type { SceneId } from "@/entities/pattern/catalog/fallacies-distributed/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the fallacies-distributed scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "가짜 네트워크 위의 결제 호출",
    header: {
      assume: "손실 없는 네트워크, 타임아웃 없는 클라이언트",
      naive: "메시지를 잃는 네트워크, 타임아웃 없는 클라이언트",
      retry: "타임아웃 100ms, 재시도, 멱등 키 없음",
      idempotent: "타임아웃 100ms, 재시도, 멱등 키",
      latency: "항목 100개 가져오기(항목당 2KB)",
    } satisfies Record<SceneId, string>,
    call: (n: number) => `호출 ${n}`,
    ok: (ms: string) => `완료 ${ms}ms`,
    okCharged: (charges: number) => `완료, 결제 ${charges}번`,
    waiting: "응답 대기 중",
    tally: (ok: number, waiting: number, charges: number) =>
      `완료 ${ok}, 대기 ${waiting}, 결제 ${charges}`,
    legend: "위: 요청, 점: 결제, 아래: 응답",
    link: { lan: "LAN(편도 0.25ms, 1Gbit/s)", wan: "WAN(편도 20ms, 10Mbit/s)" },
    fetch: { chatty: "100번 호출", batch: "1번에 100개", all: "1번에 10,000개" },
    ms: (value: string) => `${value}ms`,
  },
  en: {
    title: "Charge calls over a fake network",
    header: {
      assume: "Lossless network, client without a timeout",
      naive: "Lossy network, client without a timeout",
      retry: "100 ms timeout, retries, no idempotency key",
      idempotent: "100 ms timeout, retries, idempotency key",
      latency: "Fetch 100 items (2 KB each)",
    } satisfies Record<SceneId, string>,
    call: (n: number) => `call ${n}`,
    ok: (ms: string) => `OK ${ms} ms`,
    okCharged: (charges: number) => `OK, charged ${charges}x`,
    waiting: "still waiting",
    tally: (ok: number, waiting: number, charges: number) =>
      `OK ${ok}, waiting ${waiting}, charges ${charges}`,
    legend: "top: request, dot: charge, bottom: reply",
    link: { lan: "LAN (0.25 ms one way, 1 Gbit/s)", wan: "WAN (20 ms one way, 10 Mbit/s)" },
    fetch: { chatty: "100 calls", batch: "1 call of 100", all: "1 call of 10,000" },
    ms: (value: string) => `${value} ms`,
  },
} as const satisfies Record<Locale, unknown>;
