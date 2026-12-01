import type { Failure, Outcome } from "@/entities/pattern/catalog/dead-letter-queue/simulation";
import type { StepId } from "@/entities/pattern/catalog/dead-letter-queue/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the dead-letter queue stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "데드 레터 큐 시뮬레이션",
    consumer: "컨슈머",
    group: "MessageGroupId customer-42",
    processed: "처리 순서",
    receives: "ReceiveMessage 결과",
    steps: {
      receive: "수신",
      delete: "삭제",
      move: "DLQ로 이동",
      alarm: "알람",
      redrive: "재처리",
    } satisfies Record<StepId, string>,
    receiveCountTip: (count: number) => `ApproximateReceiveCount ${count}`,
    depth: "DLQ 깊이",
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
    blocked: "그룹 막힘",
    alarmOn: "DLQ 알람",
    queueTitle: "원본 큐",
    queueTip:
      "실패한 메시지는 VisibilityTimeout 동안 숨었다가 다시 보입니다. FIFO 큐는 그동안 같은 그룹의 다음 메시지를 내주지 않습니다.",
    redrive: "Redrive policy",
    maxReceive: "최대 수신",
    maxReceiveTip:
      "이 횟수만큼 받은 메시지는 다음 수신 때 DLQ로 옮겨집니다. SQS는 1~1,000을 허용합니다.",
    handlerTitle: "컨슈머",
    handlerTip: (seconds: number) =>
      `${seconds}초에 고친 핸들러가 배포되고, 그 뒤로는 m-3도 성공합니다.`,
    failure: "m-3 처리",
    failures: {
      poison: "항상 실패",
      transient: "두 번 실패",
    } satisfies Record<Failure, string>,
    dlqTitle: "DLQ",
    dlqTip:
      "알람은 DLQ의 ApproximateNumberOfMessagesVisible이 0보다 크면 울립니다. 재처리한 메시지는 원본 큐 맨 뒤로 가서 순서가 바뀝니다.",
    moveTask: "수정 후 재처리",
  },
  en: {
    title: "Dead-letter queue simulation",
    consumer: "Consumer",
    group: "MessageGroupId customer-42",
    processed: "Processed",
    receives: "ReceiveMessage results",
    steps: {
      receive: "receive",
      delete: "delete",
      move: "move to DLQ",
      alarm: "alarm",
      redrive: "redrive",
    } satisfies Record<StepId, string>,
    receiveCountTip: (count: number) => `ApproximateReceiveCount ${count}`,
    depth: "DLQ depth",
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
    blocked: "Group blocked",
    alarmOn: "DLQ alarm",
    queueTitle: "Source queue",
    queueTip:
      "A failed message stays hidden for the VisibilityTimeout, then shows again. Meanwhile a FIFO queue returns no later message of its group.",
    redrive: "Redrive policy",
    maxReceive: "Max receives",
    maxReceiveTip:
      "A message received this many times moves to the DLQ on its next receive. SQS allows 1 to 1,000.",
    handlerTitle: "Consumer",
    handlerTip: (seconds: number) =>
      `A fixed handler is deployed at ${seconds} s; from then on m-3 succeeds too.`,
    failure: "m-3 handling",
    failures: {
      poison: "Always fails",
      transient: "Fails twice",
    } satisfies Record<Failure, string>,
    dlqTitle: "DLQ",
    dlqTip:
      "The alarm fires when the DLQ's ApproximateNumberOfMessagesVisible is above 0. A redriven message goes to the back of the source queue, out of order.",
    moveTask: "Redrive after the fix",
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
