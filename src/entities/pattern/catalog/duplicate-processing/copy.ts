import type { Role } from "@/entities/pattern/catalog/duplicate-processing/simulation";
import type { Locale } from "@/shared/i18n/locale";

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const millis = (ms: number) => ms.toLocaleString("en-US");

/** Words on the duplicate processing stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "중복 처리 시뮬레이션",
    kafka: "Kafka",
    payment: "결제 API",
    seconds,
    millis,
    committed: (offset: number) => `커밋 offset ${offset}`,
    roles: {
      owner: "파티션 소유",
      standby: "대기",
      left: "그룹에서 빠짐",
      crashed: "중단",
    } satisfies Record<Role, string>,
    status: {
      once: "주문마다 한 번 결제",
      duplicated: (n: number) => `중복 결제 ${n}건`,
      stuck: "돈은 한 번, 커밋 0",
    },
    story: {
      clock: (ms: number) => `t ${seconds(ms)}`,
      times: "주문별 결제 횟수",
      poll: (consumer: string, records: number) => `${consumer} poll() ${records}건`,
      charged: (consumer: string, order: string, again: boolean) =>
        again ? `${consumer} ${order} 다시 결제` : `${consumer} ${order} 결제`,
      replayed: (order: string) => `${order} 재요청, 첫 결과 반환`,
      left: (consumer: string) => `${consumer} 그룹 이탈, 결제는 계속`,
      crash: "c1 커밋 전에 중단",
      assigned: (consumer: string, offset: number) => `${consumer} offset ${offset}부터 읽음`,
      commit: (consumer: string, offset: number) => `${consumer} commitSync() offset ${offset}`,
      commitFailed: (consumer: string) => `${consumer} CommitFailedException`,
      noCommit: (n: number) => `중복 결제 ${n}건, 커밋 0`,
      replayedEnd: (n: number) => `중복 결제 0, 재요청 ${n}`,
    },
  },
  en: {
    title: "Duplicate processing simulation",
    kafka: "Kafka",
    payment: "Payment API",
    seconds,
    millis,
    committed: (offset: number) => `committed ${offset}`,
    roles: {
      owner: "owns partition",
      standby: "standby",
      left: "left group",
      crashed: "crashed",
    } satisfies Record<Role, string>,
    status: {
      once: "each order charged once",
      duplicated: (n: number) => `${n} duplicate charges`,
      stuck: "money once, 0 commits",
    },
    story: {
      clock: (ms: number) => `t ${seconds(ms)}`,
      times: "Charges per order",
      poll: (consumer: string, records: number) => `${consumer} poll() ${records}`,
      charged: (consumer: string, order: string, again: boolean) =>
        again ? `${consumer} charges ${order} again` : `${consumer} charges ${order}`,
      replayed: (order: string) => `${order} repeated, first result back`,
      left: (consumer: string) => `${consumer} left the group, still charging`,
      crash: "c1 stops before commit",
      assigned: (consumer: string, offset: number) => `${consumer} reads from offset ${offset}`,
      commit: (consumer: string, offset: number) => `${consumer} commitSync() offset ${offset}`,
      commitFailed: (consumer: string) => `${consumer} CommitFailedException`,
      noCommit: (n: number) => `${n} duplicate charges, 0 commits`,
      replayedEnd: (n: number) => `0 duplicate charges, ${n} replayed`,
    },
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
