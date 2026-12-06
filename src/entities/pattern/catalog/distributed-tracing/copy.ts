import type { Locale } from "@/shared/i18n/locale";

const ms = (value: number) => `${Math.round(value * 10) / 10}ms`;
const ns = (value: number) => `${value.toLocaleString("en-US")}ns`;

/** Words on the distributed-tracing scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "분산 트레이싱 시뮬레이션",
    metrics: {
      title: "서비스별 서버 지연 (실측, 요청 2,000건)",
      p50: "p50",
      p99: "p99",
      outcome: "세 서비스 모두 p99가 약 335ms",
    },
    waterfall: {
      title: "느린 요청 하나의 트레이스",
      running: "스팬이 시작한 순서대로 쌓이는 중",
      outcome: (self: number, total: number) =>
        `fraud.check 자기 시간 ${ms(self)} / 전체 ${ms(total)}`,
    },
    broken: {
      title: "orders가 traceparent를 빠뜨린 요청",
      trace: (n: number) => `트레이스 ${n}`,
      newRoot: "새 루트",
      outcome: "요청 1건이 트레이스 2개로 나뉨",
    },
    links: {
      title: "큐를 건넌 영수증 3건과 배치 컨슈머",
      producer: (n: number) => `주문 ${n}`,
      consumer: "배치",
      waiting: "큐에서 대기 중",
      outcome: (n: number) => `스팬 링크 ${n}개가 각 트레이스를 가리킴`,
    },
    overhead: {
      title: "스팬 하나의 비용 (실측, Go SDK v1.48.0)",
      rows: {
        noop: "계측 꺼짐(noop)",
        "sdk-not-sampled": "샘플링 안 됨",
        "sdk-batch-discard": "기록, 배치 처리기",
        "sdk-simple-discard": "기록, 동기 처리기",
        "sdk-simple-otlp-http": "동기 OTLP/HTTP 전송",
      },
      value: ns,
      outcome: "동기 전송은 스팬마다 네트워크 왕복",
    },
    axis: (value: number) => ms(value),
  },
  en: {
    title: "Distributed tracing simulation",
    metrics: {
      title: "Server latency per service (recorded, 2,000 requests)",
      p50: "p50",
      p99: "p99",
      outcome: "All three show a p99 of about 335 ms",
    },
    waterfall: {
      title: "The trace of one slow request",
      running: "spans stack up in the order they start",
      outcome: (self: number, total: number) => `fraud.check self time ${ms(self)} of ${ms(total)}`,
    },
    broken: {
      title: "orders drops traceparent",
      trace: (n: number) => `trace ${n}`,
      newRoot: "new root",
      outcome: "One request split into 2 traces",
    },
    links: {
      title: "3 receipts across a queue, one batch consumer",
      producer: (n: number) => `order ${n}`,
      consumer: "batch",
      waiting: "waiting in the queue",
      outcome: (n: number) => `${n} span links point at the traces`,
    },
    overhead: {
      title: "Cost of one span (recorded, Go SDK v1.48.0)",
      rows: {
        noop: "no tracing (noop)",
        "sdk-not-sampled": "not sampled",
        "sdk-batch-discard": "recorded, batch processor",
        "sdk-simple-discard": "recorded, simple processor",
        "sdk-simple-otlp-http": "sync OTLP/HTTP export",
      },
      value: ns,
      outcome: "Sync export: a network round trip per span",
    },
    axis: (value: number) => ms(value),
  },
} as const satisfies Record<Locale, unknown>;
