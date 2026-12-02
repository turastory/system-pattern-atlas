import type { SimulationParams } from "@/entities/pattern/catalog/transactional-outbox/simulation";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/transactional-outbox.tsv (guide.ts와 같은 주장만 씁니다)

/** What the closing line of a chapter says: the limit that leads on, or the price paid. */
export type StoryNoteKind = "limit" | "cost";

export interface StoryChapter {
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
  {
    readonly noteLabel: Record<StoryNoteKind, string>;
    readonly chapters: readonly StoryChapter[];
  }
> = {
  ko: {
    noteLabel: { limit: "한계", cost: "대가" },
    chapters: [
      {
        title: "커밋하고 나서 발행하기",
        scene: SCENES.commitFirst,
        body: [
          "주문 서비스는 주문을 DB에 저장하고, 다른 서비스가 알 수 있게 브로커에 메시지를 보냅니다. 가장 단순한 방법은 COMMIT 뒤에 바로 발행하는 것입니다.",
        ],
        note: {
          kind: "limit",
          text: "COMMIT과 발행 사이에 서비스가 죽으면 주문은 있는데 메시지는 나가지 않습니다. 다시 보낼 기록도 남지 않습니다.",
        },
      },
      {
        title: "커밋하기 전에 발행하기",
        scene: SCENES.publishFirst,
        body: ["순서를 바꿔 트랜잭션 안에서 먼저 발행하면 메시지가 빠지지는 않습니다."],
        note: {
          kind: "limit",
          text: "이번에는 발행 뒤 COMMIT 전에 죽으면 트랜잭션이 롤백됩니다. 없는 주문의 메시지가 이미 나가 있고 컨슈머는 그 주문을 처리합니다. 두 쓰기를 한 트랜잭션으로 묶으려면 2PC가 필요한데, DB와 브로커가 모두 XA 같은 분산 트랜잭션을 지원해야 하고 결정이 날 때까지 잠금을 쥡니다.",
        },
      },
      {
        title: "메시지도 같은 트랜잭션으로 저장하기",
        scene: SCENES.polling,
        body: [
          "보낼 메시지를 같은 DB의 outbox 테이블에 주문과 같은 트랜잭션으로 넣습니다. 커밋되면 둘 다 있고, 롤백되면 둘 다 없습니다.",
          "별도 릴레이가 sent_at이 비어 있는 행을 폴링해 브로커에 발행하고, ack를 받으면 sent_at을 기록합니다.",
        ],
        note: {
          kind: "cost",
          text: "outbox 테이블과 릴레이 프로세스가 늘고, 메시지는 폴링 간격만큼 늦게 나갑니다. 보낸 행은 주기적으로 지워야 테이블이 커지지 않습니다.",
        },
      },
      {
        title: "릴레이가 죽으면 다시 보낸다",
        scene: SCENES.relayCrash,
        body: [
          "릴레이가 발행하고 sent_at을 기록하기 전에 죽으면, 재시작한 뒤 같은 행을 다시 발행합니다. 기록을 먼저 하면 메시지를 잃을 수 있어 순서를 바꾸지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "전달은 최소 한 번(at-least-once)입니다. 컨슈머가 받은 대로 처리하면 같은 주문을 두 번 반영합니다.",
        },
      },
      {
        title: "컨슈머가 중복을 거른다",
        scene: SCENES.dedup,
        body: [
          "컨슈머는 메시지 id를 업무 변경과 같은 트랜잭션으로 처리 기록 테이블에 넣고, 이미 있는 id면 건너뜁니다.",
          "오프셋을 커밋하기 전에 죽어도 메시지가 다시 오므로, 아웃박스가 아니어도 컨슈머에는 이 처리가 필요합니다.",
        ],
      },
      {
        title: "폴링 대신 로그 읽기",
        scene: SCENES.cdc,
        body: [
          "폴링 릴레이는 어느 SQL DB에서나 동작하지만 폴링 간격만큼 늦습니다. 동시 트랜잭션이 행 순서와 다르게 커밋될 수 있어 순서를 지키기도 어렵습니다.",
          "로그 테일링(CDC)은 Debezium 같은 릴레이가 PostgreSQL WAL이나 MySQL binlog에서 커밋된 INSERT를 커밋 순서대로 읽습니다. sent_at 대신 읽은 로그 위치를 저장하고, 위치를 저장하기 전에 죽으면 다시 보내는 것은 같습니다.",
        ],
        note: {
          kind: "cost",
          text: "DB마다 로그를 읽는 방법이 다릅니다. PostgreSQL 복제 슬롯은 커넥터가 오래 멈추면 읽지 않은 WAL을 남겨 디스크를 채웁니다.",
        },
      },
    ],
  },
  en: {
    noteLabel: { limit: "Limit", cost: "Cost" },
    chapters: [
      {
        title: "Commit, then publish",
        scene: SCENES.commitFirst,
        body: [
          "The order service saves an order in its database and sends a message to a broker so other services hear about it. The simplest way is to publish right after COMMIT.",
        ],
        note: {
          kind: "limit",
          text: "If the service dies between COMMIT and publishing, the order exists but the message never leaves. Nothing records that it still has to be sent.",
        },
      },
      {
        title: "Publish, then commit",
        scene: SCENES.publishFirst,
        body: ["Publishing first, inside the transaction, means the message can't go missing."],
        note: {
          kind: "limit",
          text: "Now a crash after publishing and before COMMIT rolls the transaction back. The message for an order that doesn't exist is already out, and the consumer handles it. Tying both writes into one transaction takes 2PC: the database and the broker must both support distributed transactions such as XA, and they hold locks until the decision.",
        },
      },
      {
        title: "Store the message in the same transaction",
        scene: SCENES.polling,
        body: [
          "The message goes into an outbox table in the same database, in the same transaction as the order. If it commits, both exist; if it rolls back, neither does.",
          "A separate relay polls for rows whose sent_at is empty, publishes them to the broker, and sets sent_at once the broker acknowledges.",
        ],
        note: {
          kind: "cost",
          text: "You run an outbox table and a relay process, and messages leave up to one poll interval late. Sent rows have to be deleted periodically or the table keeps growing.",
        },
      },
      {
        title: "A relay that dies sends again",
        scene: SCENES.relayCrash,
        body: [
          "If the relay dies after publishing but before setting sent_at, it publishes the same row again after restarting. Marking the row first could lose the message, so the order stays.",
        ],
        note: {
          kind: "limit",
          text: "Delivery is at-least-once. A consumer that handles whatever it receives applies the same order twice.",
        },
      },
      {
        title: "The consumer drops duplicates",
        scene: SCENES.dedup,
        body: [
          "The consumer records the message id in a processed-messages table in the same transaction as its own change, and skips ids it already has.",
          "A consumer that dies before committing its offset gets the message again anyway, so it needs this even without an outbox.",
        ],
      },
      {
        title: "Read the log instead of polling",
        scene: SCENES.cdc,
        body: [
          "A polling relay works on any SQL database but runs up to one poll interval late. Concurrent transactions can commit in a different order than their rows, so keeping order is hard too.",
          "With transaction log tailing (CDC), a relay such as Debezium reads committed INSERTs from the PostgreSQL WAL or MySQL binlog in commit order. It stores the log position it has read instead of sent_at, and a crash before storing it still sends again.",
        ],
        note: {
          kind: "cost",
          text: "Each database exposes its log differently. A PostgreSQL replication slot keeps unread WAL while the connector is stopped, and can fill the disk.",
        },
      },
    ],
  },
};
