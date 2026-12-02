import {
  DEFAULT_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/idempotent-consumer/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/idempotent-consumer.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** Redelivery takes 1.2 s; the short retention purges an id before that. */
const SHORT_RETENTION_MS = 800;

const SCENES = {
  plain: { ...DEFAULT_PARAMS, mode: "none", crashAfter: "none" },
  redelivered: { ...DEFAULT_PARAMS, mode: "none", crashAfter: "apply" },
  recordAfter: { ...DEFAULT_PARAMS, mode: "dedup-after-commit", crashAfter: "apply" },
  recordWith: { ...DEFAULT_PARAMS, mode: "dedup-table", crashAfter: "apply" },
  purged: {
    ...DEFAULT_PARAMS,
    mode: "dedup-table",
    crashAfter: "apply",
    retentionMs: SHORT_RETENTION_MS,
  },
  conditional: { ...DEFAULT_PARAMS, mode: "conditional-update", crashAfter: "apply" },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "ack",
        gloss:
          "컨슈머가 메시지를 처리했다고 브로커에 알리는 것으로, Kafka에서는 오프셋 커밋, SQS에서는 DeleteMessage입니다.",
      },
      {
        term: "최소 한 번",
        gloss: "at-least-once. 메시지가 빠지지 않는 대신 같은 메시지가 두 번 올 수 있습니다.",
        slug: "delivery-semantics",
      },
      {
        term: "처리 기록",
        gloss: "컨슈머가 처리한 메시지 id를 남겨 두고, 다시 온 id를 건너뛰는 데 씁니다.",
      },
      {
        term: "멱등 컨슈머",
        gloss: "같은 메시지를 여러 번 받아도 한 번 처리한 것과 결과가 같은 컨슈머입니다.",
      },
      {
        term: "보관 기간",
        gloss:
          "처리 기록을 지우기 전까지 두는 시간으로, 메시지가 재시도될 수 있는 최대 시간보다 길어야 합니다.",
      },
      {
        term: "조건부 UPDATE",
        gloss: "버전이 커질 때만 갱신해서, 다시 온 메시지는 0행 갱신으로 끝납니다.",
      },
    ],
    chapters: [
      {
        keyword: "ack",
        title: "반영하고 나서 ack 보내기",
        scene: SCENES.plain,
        body: [
          "컨슈머는 파티션의 메시지를 순서대로 받아 잔액에 더하고 커밋한 뒤 **ack**를 보냅니다. Kafka에서는 오프셋 커밋, SQS에서는 DeleteMessage가 ack입니다. 메시지 세 개를 반영하면 잔액은 180입니다.",
          "Kafka 문서는 위치를 먼저 저장하고 처리하면 최대 한 번, 처리하고 위치를 저장하면 최소 한 번이 된다고 설명합니다. 앞의 순서는 처리 전에 죽은 메시지를 잃으므로 ack는 효과를 커밋한 뒤에 보냅니다.",
        ],
        note: {
          kind: "limit",
          text: "커밋과 ack 사이에 컨슈머가 죽으면 브로커는 그 메시지를 다시 보냅니다. 그러면 잔액은 어떻게 될까요?",
        },
      },
      {
        keyword: "재전달",
        title: "커밋 뒤 ack 전에 죽어 다시 받는 메시지",
        scene: SCENES.redelivered,
        body: [
          "Kafka는 기본으로 **최소 한 번** 전달을 보장하고, 처리 뒤 위치를 저장하기 전에 죽으면 새 프로세스가 이미 처리한 메시지를 다시 받습니다. Amazon SQS 표준 큐도 같은 메시지를 두 번 이상 줄 수 있으니 애플리케이션을 멱등하게 만들라고 합니다.",
          "이 시뮬레이션에서 m-2를 커밋한 뒤 ack 전에 죽으면, 재시작한 컨슈머가 m-2를 다시 받아 한 번 더 더합니다. 잔액은 180이 아니라 230입니다.",
        ],
        note: {
          kind: "limit",
          text: "포인트 적립처럼 더하는 변경은 두 번 하면 결과가 달라집니다. 컨슈머가 이미 처리한 메시지를 알아봐야 합니다. 그렇다면 처리한 메시지 id를 적어 두면 어떨까요?",
        },
      },
      {
        keyword: "처리 기록",
        title: "처리한 id를 따로 기록하기",
        scene: SCENES.recordAfter,
        body: [
          "컨슈머가 처리한 메시지 id를 __processed_messages__에 남기고, 받은 id가 이미 있으면 건너뜁니다. 여기서는 효과를 먼저 커밋하고 id를 두 번째 트랜잭션으로 기록합니다.",
          "이 시뮬레이션에서 m-2의 효과를 커밋한 직후 죽으면 id는 기록되지 않았습니다. 다시 온 m-2를 알아보지 못해 잔액은 230입니다.",
        ],
        note: {
          kind: "limit",
          text: "효과와 기록을 따로 커밋하면 두 커밋 사이에 죽을 때 중복이 남습니다. 그렇다면 둘을 한 트랜잭션으로 커밋하면 어떨까요?",
        },
      },
      {
        keyword: "멱등 컨슈머",
        title: "효과와 같은 트랜잭션에 기록하기",
        scene: SCENES.recordWith,
        body: [
          "microservices.io는 트랜잭션을 시작한 뒤 메시지 id를 PROCESSED_MESSAGE 테이블에 넣으라고 합니다. (subscriberId, messageID) 기본 키 때문에 이미 처리한 메시지는 INSERT가 실패합니다. 효과와 기록이 함께 커밋되거나 함께 사라집니다. 같은 메시지를 여러 번 받아도 한 번 처리한 것과 결과가 같은 이런 컨슈머를 **멱등 컨슈머(idempotent consumer)**라고 합니다.",
          "이 시뮬레이션에서 다시 온 m-2는 기록에 걸려 건너뛰고, 잔액은 180입니다. 두 컨슈머가 같은 메시지를 함께 받아도 유일 키 때문에 하나만 반영되고, PostgreSQL에서 뒤 트랜잭션은 앞 트랜잭션이 끝날 때까지 기다렸다가 0행을 넣습니다.",
        ],
        note: {
          kind: "limit",
          text: "기록은 언젠가 지워야 하고, 지운 id의 메시지가 다시 오면 새 메시지로 처리됩니다. 그렇다면 기록은 얼마나 둬야 할까요?",
        },
      },
      {
        keyword: "보관 기간",
        title: "기록이 지워진 뒤 다시 온 메시지",
        scene: SCENES.purged,
        body: [
          "이 시뮬레이션에서 기록을 0.8초만 두고 재전송이 1.2초 뒤에 오면, 처리 기록이 있어도 잔액이 230이 됩니다.",
          "NServiceBus 문서는 **보관 기간**이 메시지가 재시도될 수 있는 최대 시간보다 길어야 한다고 하며, SQL 영속성은 기본으로 7일 동안 두고 1분마다 지웁니다. 컨슈머 오프셋을 과거로 되돌려 다시 읽을 계획이 있으면 그 범위도 보관 기간에 넣습니다.",
        ],
        note: {
          kind: "cost",
          text: "보관 기간 동안 처리한 모든 id가 테이블에 남고, 오래된 기록을 지우는 작업을 따로 돌립니다. 그렇다면 효과 자체가 멱등하면 기록 없이 처리할 수 있을까요?",
        },
      },
      {
        keyword: "조건부 UPDATE",
        title: "효과가 멱등하면 기록 없이 처리하기",
        scene: SCENES.conditional,
        body: [
          "이벤트가 더할 양 대신 새 잔액과 버전을 담으면, 버전이 커질 때만 갱신하는 **조건부 UPDATE**로 충분합니다. Kafka 문서도 메시지에 기본 키가 있으면 같은 메시지를 두 번 받아도 같은 값으로 덮어쓸 뿐이라고 합니다.",
          "이 시뮬레이션에서 다시 온 m-2는 버전이 크지 않아 0행 갱신으로 끝나고, 잔액은 180입니다.",
        ],
        note: {
          kind: "cost",
          text: "생산자가 메시지에 결과 상태와 버전을 실어야 합니다. 포인트 적립처럼 더할 양만 담은 메시지에는 쓸 수 없습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Ack",
        gloss:
          "The consumer telling the broker it has handled a message: committing the offset in Kafka, DeleteMessage in SQS.",
      },
      {
        term: "At-least-once",
        gloss: "No message goes missing, but the same message can arrive twice.",
        slug: "delivery-semantics",
      },
      {
        term: "Processed record",
        gloss: "The ids of handled messages, kept so the consumer can skip an id that comes again.",
      },
      {
        term: "Idempotent consumer",
        gloss: "A consumer whose result is the same however many times a message arrives.",
      },
      {
        term: "Retention period",
        gloss:
          "How long processed records stay before deletion. It has to be longer than the longest time a message can be retried.",
      },
      {
        term: "Conditional UPDATE",
        gloss: "Applies only a higher version, so a message that comes again updates 0 rows.",
      },
    ],
    chapters: [
      {
        keyword: "Ack",
        title: "Apply, then ack",
        scene: SCENES.plain,
        body: [
          "The consumer takes a partition's messages in order, adds each to the balance, commits, then sends an **ack**. In Kafka the ack is committing the offset; in SQS it is DeleteMessage. After three messages the balance is 180.",
          "The Kafka docs explain that saving the position before processing gives at-most-once, and processing before saving it gives at-least-once. The first order loses a message the consumer died on before processing it, so the ack goes out after the effect is committed.",
        ],
        note: {
          kind: "limit",
          text: "If the consumer dies between the commit and the ack, the broker delivers that message again. What happens to the balance then?",
        },
      },
      {
        keyword: "Redelivery",
        title: "A crash after the commit, before the ack",
        scene: SCENES.redelivered,
        body: [
          "**At-least-once** delivery is Kafka's default guarantee, and when a consumer dies after processing but before saving its position, the new process receives messages that were already processed. Amazon SQS standard queues may also deliver a message more than once, and AWS says to make the application idempotent.",
          "In this simulation, when the consumer dies after committing m-2 and before acking it, the restarted consumer gets m-2 again and adds it once more. The balance ends at 230 instead of 180.",
        ],
        note: {
          kind: "limit",
          text: "A change that adds, such as earning points, gives a different result when done twice. The consumer has to recognise messages it already handled. So what if it wrote down the ids of handled messages?",
        },
      },
      {
        keyword: "Processed record",
        title: "Record handled ids separately",
        scene: SCENES.recordAfter,
        body: [
          "The consumer keeps the ids of handled messages in __processed_messages__ and skips an id it already has. Here it commits the effect first and records the id in a second transaction.",
          "In this simulation, when the consumer dies right after committing m-2's effect, the id was never recorded. It doesn't recognise m-2 when it comes back, and the balance ends at 230.",
        ],
        note: {
          kind: "limit",
          text: "Committing the effect and the record separately leaves a duplicate when the consumer dies between the two commits. So what if both were committed in one transaction?",
        },
      },
      {
        keyword: "Idempotent consumer",
        title: "Record in the effect's transaction",
        scene: SCENES.recordWith,
        body: [
          "Microservices.io says to insert the message id into a PROCESSED_MESSAGE table after starting the transaction. The (subscriberId, messageID) primary key makes the INSERT fail for a message already handled. The effect and the record commit together or not at all. A consumer whose result is the same however many times a message arrives is an **idempotent consumer**.",
          "In this simulation the returning m-2 hits the record and is skipped, and the balance is 180. When two consumers get the same message at once, the unique key lets only one apply it; in PostgreSQL the later transaction waits for the earlier one to end and then inserts 0 rows.",
        ],
        note: {
          kind: "limit",
          text: "Records have to be deleted at some point, and a message whose id is gone is handled as a new one. So how long should records stay?",
        },
      },
      {
        keyword: "Retention period",
        title: "A redelivery after the record is gone",
        scene: SCENES.purged,
        body: [
          "In this simulation, with records kept for 0.8 s and the redelivery coming 1.2 s later, the balance ends at 230 even with the record.",
          "The NServiceBus docs say the **retention period** must be longer than the longest time a message can be retried, and SQL persistence keeps records for 7 days by default, cleaning up every minute. If you plan to rewind consumer offsets and read again, the retention period has to cover that range too.",
        ],
        note: {
          kind: "cost",
          text: "Every id handled within the retention period stays in the table, and a separate job deletes old records. So when the effect itself is idempotent, can the consumer do without the record?",
        },
      },
      {
        keyword: "Conditional UPDATE",
        title: "No record when the effect is idempotent",
        scene: SCENES.conditional,
        body: [
          "When an event carries the new balance and a version instead of an amount to add, a **conditional UPDATE** that applies only a higher version is enough. The Kafka docs also say that when a message has a primary key, receiving it twice only overwrites the record with the same value.",
          "In this simulation the returning m-2 has no higher version and updates 0 rows, and the balance is 180.",
        ],
        note: {
          kind: "cost",
          text: "The producer has to put the resulting state and a version in the message. A message that carries only an amount to add, such as earned points, can't use it.",
        },
      },
    ],
  },
};
