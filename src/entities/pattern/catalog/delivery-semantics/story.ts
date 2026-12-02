import type { DeliveryScene } from "@/entities/pattern/catalog/delivery-semantics/DeliverySemanticsScene";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/delivery-semantics.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: DeliveryScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  commitFirst: {
    part: "consumer",
    params: { mode: "commit-before-process", crashAt: "after-commit" },
  },
  processFirst: {
    part: "consumer",
    params: { mode: "commit-after-process", crashAt: "after-process" },
  },
  resend: { part: "producer", params: { enableIdempotence: false, fault: "ack-lost" } },
  idempotent: { part: "producer", params: { enableIdempotence: true, fault: "ack-lost" } },
  transaction: { part: "consumer", params: { mode: "transactional", crashAt: "after-process" } },
} as const satisfies Record<string, DeliveryScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "최대 한 번",
        gloss: "at-most-once. 같은 메시지를 두 번 처리하지 않는 대신 메시지가 빠질 수 있습니다.",
      },
      {
        term: "최소 한 번",
        gloss: "at-least-once. 메시지가 빠지지 않는 대신 같은 메시지가 두 번 올 수 있습니다.",
      },
      {
        term: "멱등 컨슈머",
        gloss: "처리한 메시지 id를 효과와 함께 기록해 다시 온 메시지를 건너뜁니다.",
        slug: "idempotent-consumer",
      },
      {
        term: "멱등 프로듀서",
        gloss: "브로커가 프로듀서 id와 시퀀스 번호로 재전송된 메시지를 알아보고 한 번만 씁니다.",
      },
      {
        term: "정확히 한 번",
        gloss:
          "exactly-once. Kafka 안의 읽기와 쓰기를 트랜잭션으로 묶어, 커밋된 결과에 메시지가 한 번만 반영됩니다.",
      },
      {
        term: "read_committed",
        gloss: "커밋된 트랜잭션의 메시지만 받는 컨슈머의 isolation.level 값입니다.",
      },
    ],
    chapters: [
      {
        keyword: "최대 한 번",
        title: "처리하기 전에 커밋하기",
        scene: SCENES.commitFirst,
        body: [
          "컨슈머는 orders 파티션의 주문을 하나씩 읽어 receipts 토픽에 영수증을 쓰고 메일을 보냅니다. 죽었다 살아나면 그룹이 커밋한 오프셋부터 다시 읽습니다.",
          "Kafka 문서는 위치를 저장한 뒤 처리하면 **최대 한 번(at-most-once)**이 된다고 설명합니다. 이 시뮬레이션에서 o-2의 오프셋을 커밋한 직후 죽으면, 재시작한 컨슈머는 o-3부터 읽고 o-2 영수증은 0개입니다.",
        ],
        note: {
          kind: "limit",
          text: "커밋과 처리 사이에 죽으면 그 메시지는 다시 오지 않습니다. 자동 커밋도 처리와 상관없이 위치를 옮깁니다. enable.auto.commit 기본값은 true이고, auto.commit.interval.ms(기본 5000ms)마다 위치를 커밋합니다. 그렇다면 순서를 바꿔 처리한 뒤에 커밋하면 어떨까요?",
        },
      },
      {
        keyword: "최소 한 번",
        title: "처리하고 나서 커밋하기",
        scene: SCENES.processFirst,
        body: [
          "처리한 뒤 위치를 저장하면 **최소 한 번(at-least-once)**이 됩니다. 처리가 끝난 시점에 커밋하려면 enable.auto.commit을 끄고 commitSync를 직접 부릅니다. Kafka는 따로 설정하지 않으면 최소 한 번 전달을 보장합니다.",
          "이 시뮬레이션에서 o-2를 처리한 직후 커밋 전에 죽으면, 재시작한 컨슈머가 o-2를 다시 읽습니다. 영수증과 메일이 두 번씩 나갑니다.",
        ],
        note: {
          kind: "limit",
          text: "메시지를 잃지 않는 대신 같은 메시지를 다시 받습니다. 효과가 DB나 외부 시스템에 남으면 **멱등 컨슈머**가 처리한 메시지 id를 효과와 함께 기록해 중복을 건너뜁니다. 그런데 중복은 보내는 쪽의 재전송에서도 생깁니다. 프로듀서는 언제 다시 보낼까요?",
        },
      },
      {
        keyword: "재전송",
        title: "ack를 못 받은 프로듀서의 재전송",
        scene: SCENES.resend,
        body: [
          "브로커가 메시지를 쓰고 ack를 보내기 전에 죽으면, 프로듀서는 쓰기 실패와 구분할 수 없어 다시 보냅니다. 응답이 request.timeout.ms 안에 오지 않으면 프로듀서는 요청을 다시 보냅니다.",
          "이 장면은 enable.idempotence를 끈 상태입니다. 이 시뮬레이션에서 p-1의 ack가 오지 않으면 프로듀서가 p-1을 다시 보내고, 파티션에 p-1이 두 번 기록됩니다.",
        ],
        note: {
          kind: "limit",
          text: "브로커는 재전송된 p-1을 새 메시지로 받아 한 번 더 씁니다. 그렇다면 브로커가 재전송을 알아보게 하면 어떨까요?",
        },
      },
      {
        keyword: "멱등 프로듀서",
        title: "시퀀스 번호로 재전송 거르기",
        scene: SCENES.idempotent,
        body: [
          "Kafka 0.11부터 브로커는 프로듀서마다 id를 주고 시퀀스 번호로 중복을 거릅니다. 이렇게 동작하는 프로듀서가 **멱등 프로듀서(idempotent producer)**입니다. enable.idempotence는 충돌하는 설정이 없으면 기본으로 켜집니다.",
          "이 시뮬레이션에서 재전송된 p-1은 같은 producer id와 시퀀스 번호 0을 달고 옵니다. 브로커는 다시 쓰지 않고 ack만 보내고, p-1은 한 번 기록됩니다.",
          "멱등성은 한 세션 안에서 보낸 메시지에만 보장됩니다.",
        ],
        note: {
          kind: "cost",
          text: "acks=all, 0보다 큰 retries, 5 이하의 max.in.flight.requests.per.connection이 필요합니다. enable.idempotence=true를 명시하고 충돌하는 값을 주면 ConfigException으로 시작하지 못합니다. 명시하지 않았는데 충돌하는 값이 있으면 멱등성이 꺼진 채로 시작합니다. 멱등 프로듀서는 보내는 쪽의 중복만 막습니다. 읽고, 쓰고, 오프셋을 커밋하는 일을 한꺼번에 한 번으로 만드는 방법이 다음 장입니다.",
        },
      },
      {
        keyword: "정확히 한 번",
        title: "출력과 오프셋을 한 트랜잭션으로 커밋하기",
        scene: SCENES.transaction,
        body: [
          "Kafka 안의 읽기와 쓰기는 트랜잭션으로 **정확히 한 번(exactly-once)**이 됩니다. transactional.id를 둔 프로듀서가 출력 레코드와 입력 위치(sendOffsetsToTransaction)를 한 트랜잭션으로 커밋하고, 위치는 트랜잭션이 커밋될 때만 커밋된 것으로 칩니다. 출력을 읽는 쪽은 isolation.level=**read_committed**로 커밋된 트랜잭션의 메시지만 받습니다.",
          "이 장면의 영수증 수는 read_committed로 읽는 쪽이 보는 개수입니다. 이 시뮬레이션에서 o-2를 처리하고 커밋하기 전에 죽으면, 재시작 때 initTransactions()가 열려 있던 트랜잭션을 중단합니다. 영수증은 하나만 보이지만 메일은 두 번 나갑니다.",
          "Kafka의 정확히 한 번은 Kafka 밖의 효과를 덮지 않습니다. Kafka 문서는 다른 대상 시스템에는 그 시스템의 협조가 필요하다고 합니다.",
        ],
        note: {
          kind: "cost",
          text: "read_committed 컨슈머는 열린 트랜잭션의 첫 오프셋 앞까지만 읽고, 그 뒤 메시지는 트랜잭션이 끝날 때까지 받지 못합니다. Kafka Streams는 exactly_once_v2에서 commit.interval.ms 기본값을 30000ms에서 100ms로 줄입니다. 코디네이터는 transaction.timeout.ms(기본 60000ms)보다 오래 열린 트랜잭션을 중단합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "At-most-once",
        gloss: "No message is handled twice, but a message can go missing.",
      },
      {
        term: "At-least-once",
        gloss: "No message goes missing, but the same message can arrive twice.",
      },
      {
        term: "Idempotent consumer",
        gloss:
          "Records the ids of handled messages with the effect and skips a message that comes again.",
        slug: "idempotent-consumer",
      },
      {
        term: "Idempotent producer",
        gloss:
          "The broker recognises a resent message by its producer id and sequence number and writes it once.",
      },
      {
        term: "Exactly-once",
        gloss:
          "Reads and writes inside Kafka are tied into a transaction, so a message is applied once in the committed result.",
      },
      {
        term: "read_committed",
        gloss:
          "The consumer isolation.level that receives only messages from committed transactions.",
      },
    ],
    chapters: [
      {
        keyword: "At-most-once",
        title: "Commit before processing",
        scene: SCENES.commitFirst,
        body: [
          "The consumer reads orders from the orders partition one at a time, writes a receipt to the receipts topic, and sends an email. After it dies and comes back, it reads again from the offset the group committed.",
          "The Kafka docs explain that saving the position and then processing gives **at-most-once**. In this simulation, when the consumer dies right after committing o-2's offset, the restarted consumer reads from o-3 and o-2 has zero receipts.",
        ],
        note: {
          kind: "limit",
          text: "A crash between the commit and the processing means that message never comes again. Automatic commits also move the position regardless of processing: enable.auto.commit defaults to true and commits the position every auto.commit.interval.ms (default 5000 ms). So what if we swap the order and commit after processing?",
        },
      },
      {
        keyword: "At-least-once",
        title: "Commit after processing",
        scene: SCENES.processFirst,
        body: [
          "Processing and then saving the position gives **at-least-once**. To commit when processing is done, turn off enable.auto.commit and call commitSync yourself. Kafka guarantees at-least-once delivery unless configured otherwise.",
          "In this simulation, when the consumer dies right after processing o-2 and before committing, the restarted consumer reads o-2 again. The receipt and the email both go out twice.",
        ],
        note: {
          kind: "limit",
          text: "No message is lost, but the same message comes again. **Idempotent consumers** handle that when the effect lands in a database or another system: they record the ids of handled messages with the effect and skip duplicates. But duplicates also come from resends on the sending side. When does a producer send again?",
        },
      },
      {
        keyword: "Resend",
        title: "A producer resends without an ack",
        scene: SCENES.resend,
        body: [
          "If the broker writes a message and dies before sending the ack, the producer can't tell this from a failed write and sends again. The producer resends a request whose response doesn't arrive within request.timeout.ms.",
          "This scene runs with enable.idempotence off. In this simulation, when p-1's ack never arrives, the producer sends p-1 again and the partition holds p-1 twice.",
        ],
        note: {
          kind: "limit",
          text: "The broker takes the resent p-1 as a new message and writes it once more. So what if the broker could recognise a resend?",
        },
      },
      {
        keyword: "Idempotent producer",
        title: "Sequence numbers drop the resend",
        scene: SCENES.idempotent,
        body: [
          "Since 0.11 the broker assigns each producer an ID and deduplicates messages using a sequence number. A producer that works this way is an **idempotent producer**. Idempotence is enabled by default if no conflicting configurations are set.",
          "In this simulation the resent p-1 carries the same producer id and sequence number 0. The broker doesn't write it again and only sends the ack, so p-1 is in the log once.",
          "Idempotence is guaranteed only for messages sent within a single session.",
        ],
        note: {
          kind: "cost",
          text: "It requires acks=all, retries above 0 and max.in.flight.requests.per.connection of 5 or less. With enable.idempotence=true set explicitly, a conflicting value fails at startup with a ConfigException. Without the explicit setting, a conflicting value starts the producer with idempotence off. The idempotent producer stops only duplicates on the sending side. The next chapter makes reading, writing and committing the offset happen once together.",
        },
      },
      {
        keyword: "Exactly-once",
        title: "Output and offsets in one transaction",
        scene: SCENES.transaction,
        body: [
          "Reading from Kafka and writing to Kafka become **exactly-once** with transactions. A producer with a transactional.id commits the output records and the input position (sendOffsetsToTransaction) in one transaction, and the offsets count as committed only if the transaction commits. Readers of the output use isolation.level=**read_committed** to receive only messages from committed transactions.",
          "The receipt count in this scene is what a read_committed reader sees. In this simulation, when the consumer dies after processing o-2 and before committing, initTransactions() aborts the open transaction on restart. Only one receipt is visible, but the email goes out twice.",
          "Kafka's exactly-once doesn't cover effects outside Kafka. The Kafka docs say other destination systems generally require their cooperation.",
        ],
        note: {
          kind: "cost",
          text: "A read_committed consumer reads only up to the first offset of an open transaction, and messages after it are withheld until the transaction completes. Kafka Streams lowers the commit.interval.ms default from 30000 ms to 100 ms under exactly_once_v2. The coordinator aborts a transaction that stays open longer than transaction.timeout.ms (default 60000 ms).",
        },
      },
    ],
  },
};
