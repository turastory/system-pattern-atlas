import type { Locale } from "@/shared/i18n/locale";

/** Words on the partition ordering stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "파티션 단위 순서 보장 시뮬레이션",
    producer: "프로듀서",
    partition: (p: number) => `p${p}`,
    consumer: (p: number) => `c${p}`,
    processed: "처리한 순서",
    waiting: (n: number) => `대기 ${n}`,
    sendFailed: "전송 실패",
    rejected: "순서 밖 거절",
    grew: (n: number) => `파티션 ${n}개`,
    outcome: {
      inOrder: "키마다 순서대로",
      early: (n: number) => `순서 어긋남 ${n}건`,
      load: (counts: string) => `파티션별 레코드 ${counts}`,
    },
  },
  en: {
    title: "Per-partition ordering simulation",
    producer: "Producer",
    partition: (p: number) => `p${p}`,
    consumer: (p: number) => `c${p}`,
    processed: "Processed in this order",
    waiting: (n: number) => `${n} waiting`,
    sendFailed: "send failed",
    rejected: "out of sequence",
    grew: (n: number) => `${n} partitions`,
    outcome: {
      inOrder: "Every key in order",
      early: (n: number) => `${n} out of order`,
      load: (counts: string) => `Records per partition ${counts}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
