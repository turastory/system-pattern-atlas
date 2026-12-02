import type { Locale } from "@/shared/i18n/locale";

/** Replies under a second in ms, longer ones in seconds. */
const latency = (ms: number) => (ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`);

/** Words on the noisy neighbor stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "시끄러운 이웃 시뮬레이션",
    server: "API 서버",
    latency,
    perSecond: (value: number) => `${value}/s`,
    slowest: "다른 테넌트의 가장 느린 응답",
    colLatency: "최대 응답",
    col429: "429",
    steps: {
      noisy: (rate: number) => `tenant-a ${rate}/s`,
      queue: (length: number, limit: number) => `가장 긴 큐 ${length}/${limit}`,
      queueShort: (length: number, limit: number) => `큐 ${length}/${limit}`,
      seats: (used: number, size: number) => `자리 ${used}/${size}`,
      others: (rejected: number) => `다른 테넌트 429 ${rejected}`,
    },
    status: {
      steady: (seconds: string) => `tenant-a 급증까지 ${seconds}`,
      spreading: "다른 테넌트도 느려짐",
      contained: "tenant-a만 대기",
    },
    legendNoisy: "tenant-a 요청",
    legendQuiet: "다른 테넌트 요청",
    legendRejected: "429를 받은 테넌트",
    modelSpec: (tenants: number, rate: number, seats: number, serviceMs: number) =>
      `${tenants} × ${rate}/s  seats ${seats} × ${serviceMs}ms`,
    modelTip:
      "이 시뮬레이션에서 테넌트 8개가 동시에 4건을 처리하는 서버 하나를 함께 씁니다. 요청은 모두 100ms가 걸리고 일정한 간격으로 도착합니다. 비는 자리는 요청이 있는 큐에 차례로(라운드 로빈) 돌아가는데, Kubernetes는 가상 완료 시각이 가장 이른 큐를 고릅니다. 테넌트 이름은 Kubernetes의 SHA-256 대신 FNV-1a로 해시합니다. 큐가 하나일 때 일부 테넌트가 429만 받는 것은 도착 간격이 일정해서 생기는 모델의 현상입니다.",
    queuingTitle: "APF 큐잉",
    queuingTip:
      "Kubernetes API Priority and Fairness의 PriorityLevelConfiguration 설정입니다. 테넌트마다 큐 몇 개를 손 패로 나눠 주고, 요청은 손 패에서 가장 짧은 큐에 들어갑니다.",
    queues: "큐 수",
    queuesTip: "1이면 모든 테넌트가 큐 하나를 함께 씁니다. 공정 큐잉이 사실상 꺼집니다.",
    handSize: "손 패",
    handSizeTip:
      "테넌트마다 나눠 주는 큐 수입니다. 손 패의 큐가 모두 tenant-a의 손 패와 겹칠 때만 tenant-a 뒤에서 기다립니다.",
    queueLength: "큐 길이",
    queueLengthTip: "자리가 모두 차 있을 때 이만큼 찬 큐는 다음 요청에 429로 답합니다.",
    noisyTitle: "tenant-a",
    noisyRate: "급증 후 요청",
    noisyRateTip: "2초에 tenant-a가 이 속도로 보내기 시작합니다. 다른 테넌트는 초당 3건입니다.",
    story: {
      at: (seconds: string) => `${seconds}초`,
      neighborWait: "이웃 최대 대기",
      neighbor429: "이웃 429",
      noisy429: "tenant-a 429",
    },
    related: "관련 항목",
    links: {
      bulkhead: "벌크헤드",
      "rate-limiting": "레이트 리밋",
      "load-shedding": "부하 차단",
    },
  },
  en: {
    title: "Noisy neighbor simulation",
    server: "API server",
    latency,
    perSecond: (value: number) => `${value}/s`,
    slowest: "Other tenants' slowest reply",
    colLatency: "Slowest",
    col429: "429",
    steps: {
      noisy: (rate: number) => `tenant-a ${rate}/s`,
      queue: (length: number, limit: number) => `longest queue ${length}/${limit}`,
      queueShort: (length: number, limit: number) => `queue ${length}/${limit}`,
      seats: (used: number, size: number) => `seats ${used}/${size}`,
      others: (rejected: number) => `429s to others ${rejected}`,
    },
    status: {
      steady: (seconds: string) => `tenant-a surges in ${seconds}`,
      spreading: "neighbours slowed too",
      contained: "only tenant-a waits",
    },
    legendNoisy: "tenant-a requests",
    legendQuiet: "Other tenants' requests",
    legendRejected: "Tenant got 429s",
    modelSpec: (tenants: number, rate: number, seats: number, serviceMs: number) =>
      `${tenants} × ${rate}/s  seats ${seats} × ${serviceMs}ms`,
    modelTip:
      "In this simulation eight tenants share one server that runs 4 requests at once. Every request takes 100 ms and arrives at an even spacing. A free seat goes to the next queue with requests in turn (round robin); Kubernetes picks the queue with the earliest virtual finish time. Tenant names are hashed with FNV-1a instead of Kubernetes' SHA-256. With one queue some tenants get only 429s; that comes from the evenly spaced arrivals of the model.",
    queuingTitle: "APF queuing",
    queuingTip:
      "Settings of a Kubernetes API Priority and Fairness PriorityLevelConfiguration. Each tenant is dealt a hand of queues, and a request joins the shortest queue in its hand.",
    queues: "Queues",
    queuesTip: "With 1, every tenant shares one queue, which effectively turns fair queuing off.",
    handSize: "Hand",
    handSizeTip:
      "Queues dealt to each tenant. A tenant waits behind tenant-a only when every queue in its hand is also in tenant-a's hand.",
    queueLength: "Queue length",
    queueLengthTip:
      "When every seat is taken, a queue holding this many answers the next request with 429.",
    noisyTitle: "tenant-a",
    noisyRate: "Rate after the surge",
    noisyRateTip:
      "At 2 s tenant-a starts sending at this rate. The other tenants send 3 per second.",
    story: {
      at: (seconds: string) => `${seconds} s`,
      neighborWait: "Neighbors' max wait",
      neighbor429: "Neighbors' 429s",
      noisy429: "tenant-a 429s",
    },
    related: "Related",
    links: {
      bulkhead: "Bulkhead",
      "rate-limiting": "Rate limiting",
      "load-shedding": "Load shedding",
    },
  },
} as const satisfies Record<Locale, unknown>;
