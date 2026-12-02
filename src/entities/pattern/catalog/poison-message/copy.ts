import type { PoisonFate, StepId } from "@/entities/pattern/catalog/poison-message/stage";
import { VERIFIED } from "@/entities/pattern/catalog/poison-message/verifiedRuns";
import type { Locale } from "@/shared/i18n/locale";

/** The recorded run the tooltips quote (research/verify/poison-message). */
const ON = `Kafka Connect ${VERIFIED.image.split(":")[1]}`;

/** Words on the poison message stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "독 메시지 시뮬레이션",
    partition: "orders 파티션 0",
    offset: (offset: number) => `offset ${offset}`,
    lag: "컨슈머 지연",
    counters: (failures: number, restarts: number) => `실패 ${failures}  재시작 ${restarts}`,
    sink: "싱크",
    written: "싱크에 쓴 주문",
    logTitle: "Connect 로그",
    logEmpty: "없음",
    steps: {
      poll: "poll",
      report: "DLQ에 쓰기",
      put: "put()",
    } satisfies Record<StepId, string>,
    status: {
      pending: "",
      failed: "태스크 FAILED",
      parked: "o-3은 orders-dlq에",
      logged: "o-3 로그만 남기고 건너뜀",
      lost: "o-3 기록 없이 빠짐",
    } satisfies Record<PoisonFate, string>,
    legend: {
      handled: "위치를 지남",
      failed: "변환 실패",
      waiting: "o-3 뒤에서 대기",
    },
    modelSpec: "1건/0.5s  tasks.max=1",
    modelTip:
      "이 시뮬레이션에서 생산자는 0.5초마다 주문 1건을 넣고, 태스크는 위치부터 로그 끝까지를 한 배치로 읽습니다. 위치는 단계마다 커밋된다고 보고 지연을 셉니다. Kafka Connect는 싱크 오프셋을 offset.flush.interval.ms마다 커밋합니다.",
    errorsTitle: "orders-sink 오류 처리",
    errorsTip:
      "Kafka는 파티션마다 다음에 읽을 위치만 기억하므로 커넥터 설정이 실패한 레코드를 어떻게 할지 정합니다. SQS는 redrive policy의 maxReceiveCount, RabbitMQ 쿼럼 큐는 delivery-limit으로 브로커가 시도 횟수를 셉니다. RabbitMQ 4.3부터 basic.nack의 requeue는 delivery-limit에 세지 않습니다.",
    tolerance: "오류 허용",
    toleranceTip: `none(기본값)은 오류 하나로 태스크를 FAILED로 만들고, all은 실패한 레코드를 건너뜁니다. ${ON} 실측에서 none인 태스크는 "Tolerance exceeded in error handler"로 FAILED가 됐습니다.`,
    deadLetter: "DLQ 토픽",
    deadLetterTip: `${ON} 실측: errors.tolerance=none이어도 레코드를 DLQ에 쓴 다음 태스크가 FAILED가 됐고, 재시작할 때마다 사본이 하나씩 늘었습니다. errors.deadletterqueue.context.headers.enable=true이면 원래 토픽, 파티션, 오프셋, 실패 단계가 __connect.errors.* 헤더로 붙습니다.`,
    errorLog: "오류 로그",
    errorLogTip:
      "실패한 레코드마다 오류를 로그에 남깁니다. 싱크 커넥터는 errors.log.include.messages=true여도 레코드의 키와 값을 남기지 않습니다.",
    operatorTitle: "운영자",
    restart: "태스크 재시작",
    restartTip: (seconds: number) =>
      `${seconds}초에 FAILED 태스크를 REST API로 재시작합니다. ${ON} 실측에서도 재시작한 태스크는 같은 오프셋에서 다시 FAILED가 됐습니다.`,
    related: "관련 항목",
    links: {
      "dead-letter-queue": "데드 레터 큐",
      "delivery-semantics": "전달 보장 수준",
      "duplicate-processing": "중복 처리",
    },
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
    offset: (offset: number) => `offset ${offset}`,
    lag: "Consumer lag",
    counters: (failures: number, restarts: number) => `failures ${failures}  restarts ${restarts}`,
    sink: "Sink",
    written: "Written to the sink",
    logTitle: "Connect log",
    logEmpty: "empty",
    steps: {
      poll: "poll",
      report: "to DLQ",
      put: "put()",
    } satisfies Record<StepId, string>,
    status: {
      pending: "",
      failed: "Task FAILED",
      parked: "o-3 is in orders-dlq",
      logged: "o-3 skipped, logged only",
      lost: "o-3 dropped without a trace",
    } satisfies Record<PoisonFate, string>,
    legend: {
      handled: "past the position",
      failed: "conversion failed",
      waiting: "waiting behind o-3",
    },
    modelSpec: "1 record/0.5s  tasks.max=1",
    modelTip:
      "In this simulation the producer adds one order every 0.5 s, and the task reads everything from its position to the end of the log as one batch. Lag counts from the position as if it were committed every step. Kafka Connect commits sink offsets every offset.flush.interval.ms.",
    errorsTitle: "orders-sink error handling",
    errorsTip:
      "Kafka only remembers the next position to read in each partition, so the connector's settings decide what happens to a failed record. SQS counts attempts on the broker with the redrive policy's maxReceiveCount, RabbitMQ quorum queues with delivery-limit. Since RabbitMQ 4.3 a basic.nack requeue doesn't count toward delivery-limit.",
    tolerance: "Error tolerance",
    toleranceTip: `none (the default) fails the task on one error; all skips the failed record. Observed on ${ON}: with none the task went FAILED with "Tolerance exceeded in error handler".`,
    deadLetter: "Dead-letter topic",
    deadLetterTip: `Observed on ${ON}: with errors.tolerance=none the record still went to the DLQ before the task failed, and each restart added a copy. With errors.deadletterqueue.context.headers.enable=true the original topic, partition, offset and failed stage come along as __connect.errors.* headers.`,
    errorLog: "Error log",
    errorLogTip:
      "Logs an error line for each failed record. A sink connector never logs the record's key or value, even with errors.log.include.messages=true.",
    operatorTitle: "Operator",
    restart: "Restart the task",
    restartTip: (seconds: number) =>
      `At ${seconds} s the FAILED task is restarted through the REST API. Observed on ${ON}: the restarted task failed again at the same offset.`,
    related: "Related",
    links: {
      "dead-letter-queue": "Dead letter queue",
      "delivery-semantics": "Delivery semantics",
      "duplicate-processing": "Duplicate processing",
    },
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

export type StageCopy = (typeof COPY)[Locale];
