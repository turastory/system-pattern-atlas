import type { JitterKind } from "@/entities/pattern/catalog/jitter/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the jitter stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "지터 시뮬레이션",
    clients: (count: number) => `클라이언트 ${count}`,
    server: (perSecond: number) => `서버 ${perSecond}/s`,
    steps: { burst: "동시 호출", reject: "거절", wait: "대기", retry: "재시도" },
    received: "이 시뮬레이션에서 받은 시도",
    left: (count: number) => `남은 ${count}`,
    allDone: (time: string) => `모두 성공 ${time}`,
    binsTitle: (bin: string) => `${bin}마다 서버에 도착한 재시도`,
    kindName: {
      none: "지터 없음",
      full: "Full jitter",
      equal: "Equal jitter",
      decorrelated: "Decorrelated jitter",
      randomized: "Resilience4j 무작위 대기",
    } satisfies Record<JitterKind, string>,
    status: { done: "두 실행 모두 끝" },
    legendAccepted: "통과한 재시도",
    legendRejected: "거절된 재시도",
    legendDone: "모두 성공한 시각",
    modelSpec: "배수 ×2  네트워크 0~10ms",
    modelTip:
      "클라이언트가 모두 0ms에 한 번에 호출합니다. 서버는 10ms마다 처리량만큼 받고 나머지는 바로 거절합니다. 거절된 클라이언트는 대기 후 성공할 때까지 다시 시도합니다. 숫자는 이 단순한 모델의 결과이고 측정값이 아닙니다.",
    variantTitle: "비교할 지터",
    kind: "방식",
    kindTip:
      "Full은 0부터 상한 사이, Equal은 상한의 절반 위쪽, Decorrelated는 waitDuration부터 직전 대기의 3배 사이에서 고릅니다. R4j는 대기를 ±randomizedWaitFactor로 흩은 뒤 상한으로 자릅니다.",
    kindOptions: {
      full: "Full",
      equal: "Equal",
      decorrelated: "Decorrelated",
      randomized: "R4j",
    } satisfies Record<Exclude<JitterKind, "none">, string>,
    policyTitle: "Resilience4j retry",
    waitDuration: "첫 대기",
    waitDurationTip: "첫 재시도 전 대기입니다. 재시도마다 2배가 됩니다.",
    maxWait: "대기 상한",
    maxWaitTip:
      "Resilience4j는 흩은 뒤에 상한으로 자릅니다. 흩은 범위가 모두 상한을 넘으면 모든 클라이언트가 상한만큼 기다려 다시 몰립니다.",
    factor: "흩는 비율",
    factorTip:
      "R4j 방식만 씁니다. 대기를 w(1-f)부터 w(1+f) 사이에서 고릅니다. Resilience4j는 1 이상을 거부합니다.",
    contentionTitle: "경합",
    contentionTip: "이 시뮬레이션의 조건입니다. 실제 설정 이름이 없습니다.",
    clientsLabel: "동시 클라이언트",
    capacityLabel: "서버 처리량",
    perSecond: (count: number) => `${count}/s`,
    story: {
      attempts: (count: number) => `받은 시도 ${count}`,
      outcome: (attempts: number, time: string) => `시도 ${attempts}, 모두 성공 ${time}`,
    },
  },
  en: {
    title: "Jitter simulation",
    clients: (count: number) => `${count} clients`,
    server: (perSecond: number) => `Server ${perSecond}/s`,
    steps: { burst: "call at once", reject: "reject", wait: "wait", retry: "retry" },
    received: "Attempts received in this run",
    left: (count: number) => `${count} left`,
    allDone: (time: string) => `all done ${time}`,
    binsTitle: (bin: string) => `Retries reaching the server per ${bin}`,
    kindName: {
      none: "No jitter",
      full: "Full jitter",
      equal: "Equal jitter",
      decorrelated: "Decorrelated jitter",
      randomized: "Resilience4j randomized wait",
    } satisfies Record<JitterKind, string>,
    status: { done: "both runs finished" },
    legendAccepted: "Retry accepted",
    legendRejected: "Retry rejected",
    legendDone: "All clients done",
    modelSpec: "multiplier ×2  network 0~10ms",
    modelTip:
      "Every client calls at 0 ms. Each 10 ms the server takes up to its capacity and rejects the rest at once. A rejected client waits and tries again until it gets in. The numbers come from this simple model, not from measurements.",
    variantTitle: "Jitter to compare",
    kind: "Kind",
    kindTip:
      "Full picks between 0 and the cap, Equal in the upper half of the cap, Decorrelated between waitDuration and three times the last wait. R4j spreads the wait by ±randomizedWaitFactor and then caps it.",
    kindOptions: {
      full: "Full",
      equal: "Equal",
      decorrelated: "Decorrelated",
      randomized: "R4j",
    } satisfies Record<Exclude<JitterKind, "none">, string>,
    policyTitle: "Resilience4j retry",
    waitDuration: "First wait",
    waitDurationTip: "The wait before the first retry. It doubles on every retry.",
    maxWait: "Wait cap",
    maxWaitTip:
      "Resilience4j caps after spreading. When the whole spread is above the cap, every client waits exactly the cap and they bunch up again.",
    factor: "Spread",
    factorTip:
      "Only R4j uses it. The wait is drawn between w(1-f) and w(1+f). Resilience4j rejects 1 or more.",
    contentionTitle: "Contention",
    contentionTip: "Conditions of this simulation. They have no real config name.",
    clientsLabel: "Clients at once",
    capacityLabel: "Server capacity",
    perSecond: (count: number) => `${count}/s`,
    story: {
      attempts: (count: number) => `attempts received ${count}`,
      outcome: (attempts: number, time: string) => `${attempts} attempts, all done ${time}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
