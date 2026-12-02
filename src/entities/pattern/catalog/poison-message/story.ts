import type { SimulationParams } from "@/entities/pattern/catalog/poison-message/simulation";
import type { StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/poison-message.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  stuck: {
    errorsTolerance: "none",
    deadLetterQueue: false,
    errorsLogEnable: false,
    restart: false,
  },
  restart: {
    errorsTolerance: "none",
    deadLetterQueue: false,
    errorsLogEnable: false,
    restart: true,
  },
  skip: { errorsTolerance: "all", deadLetterQueue: false, errorsLogEnable: false, restart: false },
  logged: { errorsTolerance: "all", deadLetterQueue: false, errorsLogEnable: true, restart: false },
  copyAndFail: {
    errorsTolerance: "none",
    deadLetterQueue: true,
    errorsLogEnable: false,
    restart: true,
  },
  parked: { errorsTolerance: "all", deadLetterQueue: true, errorsLogEnable: true, restart: false },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<Locale, readonly StoryChapter[]> = {
  ko: [
    {
      title: "깨진 레코드 하나에서 멈춘다",
      scene: SCENES.stuck,
      body: [
        "Kafka Connect 싱크 커넥터가 orders 토픽의 파티션 0을 읽어 싱크에 씁니다. 이 시뮬레이션에서 주문은 0.5초마다 1건씩 들어오고, 세 번째 레코드 o-3은 깨진 JSON입니다.",
        "Kafka는 파티션마다 컨슈머 위치를 다음에 읽을 오프셋 하나로만 기억합니다. errors.tolerance=none(기본값)이면 오류 하나로 태스크가 바로 FAILED가 되고, 위치는 o-3 앞에 머뭅니다.",
      ],
      note: {
        kind: "limit",
        text: "뒤에 들어온 레코드는 처리되지 않은 채 쌓입니다. 이 시뮬레이션에서 컨슈머 지연은 단계마다 1씩 늘어 16단계에 14가 됩니다.",
      },
    },
    {
      title: "재시작해도 같은 자리에서 다시 실패한다",
      scene: SCENES.restart,
      body: [
        "이 장면은 운영자가 4.5초에 FAILED 태스크를 REST API로 재시작합니다. 태스크는 같은 위치부터 다시 읽고, o-3에서 다시 FAILED가 됩니다. Kafka Connect 4.1.1에서도 재시작한 태스크는 같은 오프셋에서 다시 FAILED가 됐습니다.",
        "재시작한 태스크는 밀린 레코드를 한 배치로 받습니다. Kafka Connect는 배치를 모두 변환한 뒤 커넥터에 넘기므로, o-3 하나의 실패로 같은 배치의 다른 레코드도 쓰이지 않습니다.",
      ],
      note: {
        kind: "limit",
        text: "실패한 레코드를 건너뛰지 않는 한 이 파티션은 앞으로 가지 못합니다.",
      },
    },
    {
      title: "errors.tolerance=all로 건너뛴다",
      scene: SCENES.skip,
      body: [
        "errors.tolerance=all이면 실패한 레코드를 건너뛰고 나머지 배치를 씁니다. 태스크는 RUNNING을 유지하고 뒤 레코드도 계속 흐릅니다.",
      ],
      note: {
        kind: "limit",
        text: "errors.log.enable(기본 false)과 errors.deadletterqueue.topic.name(기본 빈 값)을 두지 않으면 건너뛴 레코드는 기록 없이 빠집니다. 이 시뮬레이션에서 o-3은 sink에도 로그에도 남지 않습니다. Spring Kafka의 DefaultErrorHandler도 기본으로 10번 실패한 레코드를 ERROR 로그만 남기고 넘어갑니다.",
      },
    },
    {
      title: "건너뛰면서 로그를 남긴다",
      scene: SCENES.logged,
      body: [
        "errors.log.enable=true를 더하면 실패한 레코드마다 오류가 로그에 남습니다. Kafka Connect 4.1.1에서 errors.tolerance=all이면 o-3만 빠지고 나머지가 쓰였으며, 오류 로그가 1줄 남았습니다.",
      ],
      note: {
        kind: "limit",
        text: "싱크 커넥터의 오류 로그에는 errors.log.include.messages=true여도 레코드의 토픽, 파티션, 오프셋, 타임스탬프만 들어가고 키와 값은 들어가지 않습니다. 로그에는 다시 처리할 값이 남지 않습니다.",
      },
    },
    {
      title: "DLQ 토픽만 붙이면 사본이 쌓인다",
      scene: SCENES.copyAndFail,
      body: [
        "errors.deadletterqueue.topic.name을 지정하면 실패한 레코드의 사본이 DLQ 토픽에 갑니다. 이 장면은 errors.tolerance를 none으로 둡니다.",
        "Kafka Connect 4.1.1에서 이 설정은 깨진 레코드를 DLQ에 쓴 다음 태스크를 FAILED로 만들었고, 재시작하자 같은 레코드의 사본이 하나 더 쌓였습니다. 4.1.1 소스의 RetryWithToleranceOperator는 실패한 레코드를 로그와 DLQ 리포터에 보낸 뒤 errors.tolerance를 판정합니다.",
      ],
      note: {
        kind: "limit",
        text: "태스크는 여전히 멈춰 있습니다. DLQ 건수만 보고 독 메시지 수를 세면 재시작 횟수만큼 부풀려집니다.",
      },
    },
    {
      title: "건너뛰고 DLQ 토픽에 옮긴다",
      scene: SCENES.parked,
      body: [
        "errors.tolerance=all에 errors.log.enable과 errors.deadletterqueue.topic.name을 함께 켭니다. o-3은 orders-dlq로 가고 태스크는 뒤 레코드를 계속 씁니다.",
        "Kafka Connect 4.1.1에서 errors.deadletterqueue.context.headers.enable=true로 두자 DLQ 레코드에 원래 토픽, 파티션, 오프셋, 실패 단계(VALUE_CONVERTER), 예외 클래스가 __connect.errors.* 헤더로 붙었습니다.",
      ],
      note: {
        kind: "cost",
        text: "옮긴 메시지는 원인을 고친 뒤 다시 처리해야 합니다. 그 방법은 데드 레터 큐 항목에 있습니다.",
      },
    },
  ],
  en: [
    {
      title: "One broken record stops the partition",
      scene: SCENES.stuck,
      body: [
        "A Kafka Connect sink connector reads partition 0 of the orders topic and writes to a sink. In this simulation one order arrives every 0.5 s, and the third record, o-3, is broken JSON.",
        "Kafka remembers only one position per partition: the next offset to read. With errors.tolerance=none (the default), one error fails the task right away, and the position stays in front of o-3.",
      ],
      note: {
        kind: "limit",
        text: "The records behind it pile up unprocessed. In this simulation the consumer lag grows by one each step and reaches 14 at step 16.",
      },
    },
    {
      title: "A restart fails at the same place",
      scene: SCENES.restart,
      body: [
        "In this scene an operator restarts the FAILED task through the REST API at 4.5 s. The task reads from the same position and goes FAILED again at o-3. On Kafka Connect 4.1.1, too, the restarted task failed again at the same offset.",
        "The restarted task gets the backlog as one batch. Kafka Connect converts the whole batch before handing it to the connector, so o-3's failure keeps the other records in that batch from being written too.",
      ],
      note: {
        kind: "limit",
        text: "Unless the failed record is skipped, this partition can't move forward.",
      },
    },
    {
      title: "Skip it with errors.tolerance=all",
      scene: SCENES.skip,
      body: [
        "With errors.tolerance=all the failed record is skipped and the rest of the batch is written. The task stays RUNNING and the records behind keep flowing.",
      ],
      note: {
        kind: "limit",
        text: "Without errors.log.enable (default false) and errors.deadletterqueue.topic.name (default empty), a skipped record leaves no trace. In this simulation o-3 ends up neither in the sink nor in the log. Spring Kafka's DefaultErrorHandler likewise skips a record after 10 failures by default, leaving only an ERROR log line.",
      },
    },
    {
      title: "Skip it, but log it",
      scene: SCENES.logged,
      body: [
        "Adding errors.log.enable=true logs an error for each failed record. On Kafka Connect 4.1.1 with errors.tolerance=all only o-3 was dropped, the rest were written, and one error line was logged.",
      ],
      note: {
        kind: "limit",
        text: "A sink connector's error log holds only the record's topic, partition, offset and timestamp, never its key or value, even with errors.log.include.messages=true. The log doesn't keep the value to process again.",
      },
    },
    {
      title: "A dead-letter topic alone piles up copies",
      scene: SCENES.copyAndFail,
      body: [
        "Setting errors.deadletterqueue.topic.name sends a copy of each failed record to a DLQ topic. This scene leaves errors.tolerance at none.",
        "On Kafka Connect 4.1.1 this setting wrote the broken record to the DLQ and then failed the task, and a restart added another copy of the same record. In the 4.1.1 source, RetryWithToleranceOperator sends the failed record to the log and DLQ reporters before it checks errors.tolerance.",
      ],
      note: {
        kind: "limit",
        text: "The task is still stuck. Counting poison messages by DLQ records overcounts by the number of restarts.",
      },
    },
    {
      title: "Skip it and move it to a dead-letter topic",
      scene: SCENES.parked,
      body: [
        "errors.tolerance=all goes together with errors.log.enable and errors.deadletterqueue.topic.name. o-3 goes to orders-dlq and the task keeps writing the records behind it.",
        "On Kafka Connect 4.1.1 with errors.deadletterqueue.context.headers.enable=true, the DLQ record carried the original topic, partition, offset, failed stage (VALUE_CONVERTER) and exception class as __connect.errors.* headers.",
      ],
      note: {
        kind: "cost",
        text: "Moved messages still have to be processed again once the cause is fixed. The dead letter queue entry covers how.",
      },
    },
  ],
};
