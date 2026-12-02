import type { PoisonFate } from "@/entities/pattern/catalog/poison-message/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the poison message stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "독 메시지 시뮬레이션",
    partition: "orders 파티션 0",
    lag: "컨슈머 지연",
    counters: (failures: number, restarts: number) => `실패 ${failures}  재시작 ${restarts}`,
    written: "싱크에 쓴 주문",
    status: {
      pending: "",
      failed: "태스크 FAILED",
      parked: "o-3은 orders-dlq에",
      logged: "o-3 로그만 남기고 건너뜀",
      lost: "o-3 기록 없이 빠짐",
    } satisfies Record<PoisonFate, string>,
    story: {
      failed: "o-3 변환 실패, 태스크 FAILED",
      restart: "운영자가 태스크 재시작",
      wrote: (count: number) => `싱크에 ${count}건 씀`,
      waiting: "FAILED, 뒤 레코드 대기",
      stuck: (lag: number) => `태스크 FAILED, 지연 ${lag}`,
      dlq: (count: number) => `orders-dlq ${count}건`,
    },
  },
  en: {
    title: "Poison message simulation",
    partition: "orders partition 0",
    lag: "Consumer lag",
    counters: (failures: number, restarts: number) => `failures ${failures}  restarts ${restarts}`,
    written: "Written to the sink",
    status: {
      pending: "",
      failed: "Task FAILED",
      parked: "o-3 is in orders-dlq",
      logged: "o-3 skipped, logged only",
      lost: "o-3 dropped without a trace",
    } satisfies Record<PoisonFate, string>,
    story: {
      failed: "o-3 fails conversion, task FAILED",
      restart: "operator restarts the task",
      wrote: (count: number) => `${count} written to the sink`,
      waiting: "FAILED, records behind wait",
      stuck: (lag: number) => `Task FAILED, lag ${lag}`,
      dlq: (count: number) => `orders-dlq ${count}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
