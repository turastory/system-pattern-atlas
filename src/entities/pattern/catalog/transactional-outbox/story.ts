import type { SimulationParams } from "@/entities/pattern/catalog/transactional-outbox/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/transactional-outbox.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const POLL_MS = 1000;

const SCENES = {
  commitFirst: {
    mode: "dual-write-commit-first",
    crashAfter: "commit",
    pollIntervalMs: POLL_MS,
    idempotentConsumer: false,
  },
  publishFirst: {
    mode: "dual-write-publish-first",
    crashAfter: "publish-direct",
    pollIntervalMs: POLL_MS,
    idempotentConsumer: false,
  },
  polling: {
    mode: "outbox-polling",
    crashAfter: "none",
    pollIntervalMs: POLL_MS,
    idempotentConsumer: false,
  },
  relayCrash: {
    mode: "outbox-polling",
    crashAfter: "publish",
    pollIntervalMs: POLL_MS,
    idempotentConsumer: false,
  },
  dedup: {
    mode: "outbox-polling",
    crashAfter: "publish",
    pollIntervalMs: POLL_MS,
    idempotentConsumer: true,
  },
  cdc: {
    mode: "outbox-cdc",
    crashAfter: "none",
    pollIntervalMs: POLL_MS,
    idempotentConsumer: true,
  },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "이중 쓰기",
        gloss: "DB와 브로커에 따로 씁니다. 둘 중 하나만 성공할 수 있습니다.",
        slug: "dual-write",
      },
      {
        term: "2PC",
        gloss: "2단계 커밋. 여러 참여자를 분산 트랜잭션 하나로 커밋하거나 모두 롤백합니다.",
        slug: "two-phase-commit",
      },
      {
        term: "트랜잭셔널 아웃박스",
        gloss:
          "메시지를 업무 데이터와 같은 로컬 트랜잭션으로 DB에 저장하고, 릴레이가 따로 발행합니다.",
      },
      {
        term: "최소 한 번 전달",
        gloss: "at-least-once. 메시지가 빠지지 않는 대신 같은 메시지가 두 번 올 수 있습니다.",
        slug: "delivery-semantics",
      },
      {
        term: "멱등 컨슈머",
        gloss: "처리한 메시지 id를 기록해 다시 온 메시지를 건너뜁니다.",
        slug: "idempotent-consumer",
      },
      {
        term: "CDC",
        gloss: "변경 데이터 캡처. DB의 커밋 로그를 읽어 변경을 내보냅니다.",
        slug: "change-data-capture",
      },
    ],
    chapters: [
      {
        keyword: "이중 쓰기",
        title: "커밋하고 나서 발행하기",
        scene: SCENES.commitFirst,
        body: [
          "주문 서비스는 주문을 DB에 저장하고, 다른 서비스가 알 수 있게 브로커에 메시지를 보냅니다. DB와 브로커에 따로 쓰는 이 방식을 **이중 쓰기(dual write)**라고 합니다.",
          "가장 단순한 순서는 COMMIT 뒤에 바로 발행하는 것입니다.",
        ],
        note: {
          kind: "limit",
          text: "COMMIT과 발행 사이에 서비스가 죽으면 주문은 있는데 메시지는 나가지 않습니다. 다시 보낼 기록도 남지 않습니다. 그렇다면 순서를 바꿔 먼저 발행하면 어떨까요?",
        },
      },
      {
        keyword: "이중 쓰기",
        title: "커밋하기 전에 발행하기",
        scene: SCENES.publishFirst,
        body: [
          "트랜잭션 안에서 먼저 발행하고 나서 COMMIT합니다. 이러면 메시지가 빠지지는 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "이번에는 발행 뒤 COMMIT 전에 죽으면 트랜잭션이 롤백됩니다. 없는 주문의 메시지가 이미 나가 있고, 컨슈머가 그 주문을 처리하는 문제가 생깁니다. 그렇다면 DB 쓰기와 발행을 한 트랜잭션으로 묶으면 어떨까요? 이 아이디어가 **2PC(2단계 커밋)**입니다. 다만 DB와 브로커가 모두 XA 같은 분산 트랜잭션을 지원해야 하고, 결정이 날 때까지 잠금을 쥡니다. 브로커를 트랜잭션에 넣는 대신, 메시지를 DB에 함께 쓰는 방법이 다음 장입니다.",
        },
      },
      {
        keyword: "트랜잭셔널 아웃박스",
        title: "메시지도 같은 트랜잭션으로 저장하기",
        scene: SCENES.polling,
        body: [
          "보낼 메시지를 같은 DB의 __아웃박스(outbox) 테이블__에 주문과 같은 트랜잭션으로 넣습니다. 로컬 트랜잭션 하나라서 커밋되면 둘 다 있고, 롤백되면 둘 다 없습니다.",
          "별도 __릴레이__가 sent_at이 비어 있는 행을 폴링해 브로커에 발행하고, ack를 받으면 sent_at을 기록합니다. 이렇게 테이블을 폴링하는 릴레이를 __폴링 퍼블리셔(polling publisher)__라고 합니다.",
        ],
        note: {
          kind: "cost",
          text: "outbox 테이블과 릴레이 프로세스가 늘고, 메시지는 폴링 간격만큼 늦게 나갑니다. 보낸 행은 주기적으로 지워야 테이블이 커지지 않습니다. 그리고 이제는 릴레이가 죽는 경우를 생각해야 합니다.",
        },
      },
      {
        keyword: "최소 한 번 전달",
        title: "릴레이가 죽으면 다시 보내기",
        scene: SCENES.relayCrash,
        body: [
          "릴레이가 발행하고 sent_at을 기록하기 전에 죽으면, 재시작한 뒤 같은 행을 다시 발행합니다. 기록을 먼저 하면 메시지를 잃을 수 있어 순서를 바꾸지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "그래서 전달은 **최소 한 번(at-least-once)**입니다. 컨슈머가 받은 대로 처리하면 같은 주문을 두 번 반영합니다. 보내는 쪽에서 중복을 없앨 수 없다면, 받는 쪽에서 걸러야 합니다.",
        },
      },
      {
        keyword: "멱등 컨슈머",
        title: "컨슈머에서 중복 거르기",
        scene: SCENES.dedup,
        body: [
          "컨슈머는 메시지 id를 업무 변경과 같은 트랜잭션으로 처리 기록 테이블에 넣고, 이미 있는 id면 건너뜁니다. 같은 메시지를 여러 번 받아도 한 번 처리한 것과 결과가 같은 이런 컨슈머를 **멱등 컨슈머(idempotent consumer)**라고 합니다.",
          "오프셋을 커밋하기 전에 죽어도 메시지가 다시 오므로, 아웃박스가 아니어도 컨슈머에는 이 처리가 필요합니다.",
        ],
        note: {
          kind: "limit",
          text: "남은 문제는 폴링입니다. 폴링 릴레이는 폴링 간격만큼 늦고, 동시 트랜잭션이 행 순서와 다르게 커밋될 수 있어 순서를 지키기도 어렵습니다. 그렇다면 테이블을 묻는 대신 DB가 커밋한 기록을 직접 따라 읽으면 어떨까요?",
        },
      },
      {
        keyword: "CDC",
        title: "폴링 대신 로그 읽기",
        scene: SCENES.cdc,
        body: [
          "**CDC(변경 데이터 캡처)**는 DB의 커밋 로그를 읽어 변경을 내보냅니다. 아웃박스에서는 __로그 테일링(transaction log tailing)__이라고도 부릅니다.",
          "Debezium 같은 릴레이가 PostgreSQL WAL이나 MySQL binlog에서 커밋된 INSERT를 커밋 순서대로 읽고, sent_at 대신 읽은 로그 위치를 저장합니다. 위치를 저장하기 전에 죽으면 다시 보내는 것은 같아서, 멱등 컨슈머는 그대로 필요합니다.",
        ],
        note: {
          kind: "cost",
          text: "DB마다 로그를 읽는 방법이 다릅니다. PostgreSQL 복제 슬롯은 커넥터가 오래 멈추면 읽지 않은 WAL을 남겨 디스크를 채웁니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Dual write",
        gloss: "Writing to the database and the broker separately. Either one can succeed alone.",
        slug: "dual-write",
      },
      {
        term: "2PC",
        gloss:
          "Two-phase commit. Several participants commit as one distributed transaction, or all roll back.",
        slug: "two-phase-commit",
      },
      {
        term: "Transactional outbox",
        gloss:
          "The message is stored in the database in the same local transaction as the business data, and a relay publishes it.",
      },
      {
        term: "At-least-once",
        gloss: "No message goes missing, but the same message can arrive twice.",
        slug: "delivery-semantics",
      },
      {
        term: "Idempotent consumer",
        gloss: "Records the ids it has handled and skips a message that comes again.",
        slug: "idempotent-consumer",
      },
      {
        term: "CDC",
        gloss: "Change data capture. Reads the database's commit log and sends the changes on.",
        slug: "change-data-capture",
      },
    ],
    chapters: [
      {
        keyword: "Dual write",
        title: "Commit, then publish",
        scene: SCENES.commitFirst,
        body: [
          "The order service saves an order in its database and sends a message to a broker so other services hear about it. Writing to the two separately is called a **dual write**.",
          "The simplest order is to publish right after COMMIT.",
        ],
        note: {
          kind: "limit",
          text: "If the service dies between COMMIT and publishing, the order exists but the message never leaves. Nothing records that it still has to be sent. So what if we publish first?",
        },
      },
      {
        keyword: "Dual write",
        title: "Publish, then commit",
        scene: SCENES.publishFirst,
        body: ["Publish inside the transaction, then COMMIT. Now the message can't go missing."],
        note: {
          kind: "limit",
          text: "Now a crash after publishing and before COMMIT rolls the transaction back. The message for an order that doesn't exist is already out, and the consumer handles it. So what if the database write and the publish were one transaction? That idea is **2PC (two-phase commit)**. It needs both the database and the broker to support distributed transactions such as XA, and they hold locks until the decision. The next chapter keeps the broker out of the transaction and writes the message to the database instead.",
        },
      },
      {
        keyword: "Transactional outbox",
        title: "Store the message in the same transaction",
        scene: SCENES.polling,
        body: [
          "The message goes into an __outbox table__ in the same database, in the same transaction as the order. It is one local transaction: if it commits, both exist; if it rolls back, neither does.",
          "A separate __relay__ polls for rows whose sent_at is empty, publishes them to the broker, and sets sent_at once the broker acknowledges. A relay that polls the table like this is a __polling publisher__.",
        ],
        note: {
          kind: "cost",
          text: "You run an outbox table and a relay process, and messages leave up to one poll interval late. Sent rows have to be deleted periodically or the table keeps growing. And now the relay can die too.",
        },
      },
      {
        keyword: "At-least-once",
        title: "A relay that dies sends again",
        scene: SCENES.relayCrash,
        body: [
          "If the relay dies after publishing but before setting sent_at, it publishes the same row again after restarting. Marking the row first could lose the message, so the order stays.",
        ],
        note: {
          kind: "limit",
          text: "So delivery is **at-least-once**. A consumer that handles whatever it receives applies the same order twice. If the sender can't remove duplicates, the receiver has to.",
        },
      },
      {
        keyword: "Idempotent consumer",
        title: "The consumer drops duplicates",
        scene: SCENES.dedup,
        body: [
          "The consumer records the message id in a processed-messages table in the same transaction as its own change, and skips ids it already has. A consumer whose result is the same however many times a message arrives is an **idempotent consumer**.",
          "A consumer that dies before committing its offset gets the message again anyway, so it needs this even without an outbox.",
        ],
        note: {
          kind: "limit",
          text: "What remains is polling. A polling relay runs up to one poll interval late, and concurrent transactions can commit in a different order than their rows, so keeping order is hard. So what if the relay followed what the database has committed instead of querying the table?",
        },
      },
      {
        keyword: "CDC",
        title: "Read the log instead of polling",
        scene: SCENES.cdc,
        body: [
          "**CDC (change data capture)** reads the database's commit log and sends the changes on. For an outbox it is also called __transaction log tailing__.",
          "A relay such as Debezium reads committed INSERTs from the PostgreSQL WAL or MySQL binlog in commit order, and stores the log position it has read instead of sent_at. A crash before storing it still sends again, so the idempotent consumer stays.",
        ],
        note: {
          kind: "cost",
          text: "Each database exposes its log differently. A PostgreSQL replication slot keeps unread WAL while the connector is stopped, and can fill the disk.",
        },
      },
    ],
  },
};
