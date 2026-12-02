import type { Outcome } from "@/entities/pattern/catalog/dead-letter-queue/simulation";
import type { StepId } from "@/entities/pattern/catalog/dead-letter-queue/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the dead-letter queue stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "데드 레터 큐 시뮬레이션",
    consumer: "컨슈머",
    processed: "처리 순서",
    steps: {
      receive: "수신",
      delete: "삭제",
      move: "DLQ로 이동",
      alarm: "알람",
      redrive: "재처리",
    } satisfies Record<StepId, string>,
    receiveCountTip: (count: number) => `ApproximateReceiveCount ${count}`,
    wait: "m-4 대기",
    stepN: (n: number) => `${n}단계`,
    fix: "수정 배포",
    legend: {
      processed: "처리",
      failed: "실패",
      blocked: "빈 수신, 그룹 막힘",
      empty: "빈 수신, 큐 비어 있음",
    },
    outcomes: {
      "in-order": "순서대로 처리",
      reordered: "순서 바뀜",
      parked: "DLQ에 남음",
    } satisfies Record<Outcome, string>,
    alarmOn: "DLQ 알람",
    queueTitle: "원본 큐",
    dlqTitle: "DLQ",
  },
  en: {
    title: "Dead-letter queue simulation",
    consumer: "Consumer",
    processed: "Processed",
    steps: {
      receive: "receive",
      delete: "delete",
      move: "move to DLQ",
      alarm: "alarm",
      redrive: "redrive",
    } satisfies Record<StepId, string>,
    receiveCountTip: (count: number) => `ApproximateReceiveCount ${count}`,
    wait: "m-4 wait",
    stepN: (n: number) => `step ${n}`,
    fix: "fix deployed",
    legend: {
      processed: "processed",
      failed: "failed",
      blocked: "empty, group blocked",
      empty: "empty, queue empty",
    },
    outcomes: {
      "in-order": "In order",
      reordered: "Reordered",
      parked: "Left in DLQ",
    } satisfies Record<Outcome, string>,
    alarmOn: "DLQ alarm",
    queueTitle: "Source queue",
    dlqTitle: "DLQ",
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
