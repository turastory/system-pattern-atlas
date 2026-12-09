import type { SimulationParams } from "@/entities/pattern/catalog/dual-write/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/dual-write.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  inOrder: { mode: "dual-write", writeOrder: "db-first", fault: "none" },
  reorder: { mode: "dual-write", writeOrder: "db-first", fault: "reorder" },
  versioned: { mode: "versioned", writeOrder: "db-first", fault: "reorder" },
  crash: { mode: "versioned", writeOrder: "db-first", fault: "b-crash" },
  indexFirst: { mode: "dual-write", writeOrder: "index-first", fault: "b-rollback" },
  cdc: { mode: "cdc", writeOrder: "db-first", fault: "reorder" },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "이중 쓰기",
        gloss: "요청 처리 코드가 DB에 커밋한 뒤 검색 인덱스 같은 다른 저장소에 따로 씁니다.",
      },
      {
        term: "순서 경합",
        gloss: "같은 행을 고치는 두 쓰기가 두 저장소에 서로 다른 순서로 도착합니다.",
      },
      {
        term: "외부 버전",
        gloss:
          "Elasticsearch가 version_type=external일 때 저장된 버전보다 큰 버전의 쓰기만 반영합니다.",
      },
      {
        term: "2단계 커밋",
        gloss: "여러 저장소를 분산 트랜잭션 하나로 커밋하거나 모두 롤백합니다.",
        slug: "two-phase-commit",
      },
      {
        term: "변경 데이터 캡처",
        gloss: "요청은 DB에만 쓰고, 커넥터가 커밋 로그를 읽어 다른 저장소로 옮깁니다.",
        slug: "change-data-capture",
      },
    ],
    chapters: [
      {
        keyword: "이중 쓰기",
        title: "커밋하고 인덱스에도 쓰기",
        scene: SCENES.inOrder,
        body: [
          "상품 가격을 바꾸는 요청은 DB에 커밋한 뒤 같은 값을 검색 인덱스에도 씁니다. 두 저장소에 따로 쓰는 이 방식이 **이중 쓰기(dual write)**입니다.",
          "요청 A는 가격을 100으로, 요청 B는 120으로 바꿉니다. 쓰기가 순서대로 도착하면 두 저장소 모두 120으로 끝납니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 행을 동시에 고치는 두 요청의 쓰기는 두 저장소에 서로 다른 순서로 도착할 수 있습니다. 그러면 두 저장소에는 각각 어떤 값이 남을까요?",
        },
      },
      {
        keyword: "순서 경합",
        title: "늦게 도착한 쓰기가 남는 인덱스",
        scene: SCENES.reorder,
        body: [
          "DB는 A, B 순서로 커밋했는데 A의 인덱스 쓰기가 B보다 늦게 도착합니다. 인덱스는 마지막에 도착한 값을 남깁니다. 같은 행의 쓰기가 두 저장소에 다른 순서로 도착하는 이 문제를 여기서는 **순서 경합**이라고 부릅니다.",
          "이 시뮬레이션에서 DB는 120, 인덱스는 100으로 끝납니다. Kleppmann은 이렇게 어긋난 두 저장소가 영구히 다르게 남는다고 설명합니다. 같은 행이 다시 갱신되기 전까지 틀린 값이 남습니다.",
        ],
        note: {
          kind: "limit",
          text: "인덱스는 도착 순서만 알고, 어느 쓰기가 나중에 커밋됐는지는 모릅니다. 그렇다면 쓰기마다 커밋 순서를 실어 보내면 어떨까요?",
        },
      },
      {
        keyword: "외부 버전",
        title: "커밋한 버전을 함께 보내기",
        scene: SCENES.versioned,
        body: [
          "인덱스 쓰기에 커밋된 행 버전을 실어 보냅니다. Elasticsearch는 version_type=external(**외부 버전**)일 때 저장된 버전보다 큰 버전만 반영하고, 작거나 같으면 409 충돌로 거절합니다.",
          "늦게 온 A의 쓰기는 버전 2라서, 버전 3을 가진 인덱스가 거절합니다. 이 시뮬레이션에서 순서가 뒤바뀌어도 인덱스는 120에 머뭅니다.",
        ],
        note: {
          kind: "limit",
          text: "버전은 순서 경합만 막습니다. 두 번째 쓰기가 아예 나가지 않으면 거절할 쓰기도 없습니다. 커밋 직후 프로세스가 죽으면 어떻게 될까요?",
        },
      },
      {
        keyword: "빠진 쓰기",
        title: "커밋 뒤에 죽어 빠지는 인덱스 쓰기",
        scene: SCENES.crash,
        body: [
          "B가 120을 커밋한 직후 죽어 인덱스 쓰기를 보내지 못합니다. Confluent 강의는 저장이 끝나고 발행하기 전에 애플리케이션이 죽으면 DB는 바뀌었는데 이벤트는 나가지 않는다고 설명합니다.",
          "이 시뮬레이션에서 버전을 붙여도 인덱스는 100에 머뭅니다.",
        ],
        note: {
          kind: "limit",
          text: "재시도로도 고쳐지지 않습니다. 프로세스가 죽으면 재시도할 주체가 없고, 무엇을 다시 보내야 하는지 적힌 곳도 없습니다. 그렇다면 순서를 바꿔 인덱스에 먼저 쓰면 어떨까요?",
        },
      },
      {
        keyword: "롤백된 쓰기",
        title: "인덱스에 먼저 쓰기",
        scene: SCENES.indexFirst,
        body: [
          "순서를 바꿔 인덱스에 먼저 쓰고 커밋하면, 커밋이 실패할 때 인덱스 쓰기는 이미 나가 있습니다. Confluent 강의는 DB와 메시징 플랫폼에 걸친 트랜잭션이 없어서, 발행 뒤 커밋 전에 실패하면 이벤트는 나갔는데 상태는 롤백된다고 설명합니다.",
          "이 시뮬레이션에서 B가 롤백되면 인덱스에는 DB가 가진 적 없는 120이 남습니다.",
        ],
        note: {
          kind: "limit",
          text: "그렇다면 두 쓰기를 한 트랜잭션으로 묶으면 어떨까요? 이 방법이 **2단계 커밋**입니다. 다만 두 저장소가 모두 XA 같은 분산 트랜잭션을 지원해야 하고, Kleppmann은 이를 지원하지 않는 저장소가 많다고 지적합니다. 참여자는 결정이 날 때까지 잠금을 쥐고, 그 전에는 바뀐 데이터를 내보내지 못합니다. 두 쓰기를 묶는 대신 한 곳에만 쓰는 방법이 다음 장입니다.",
        },
      },
      {
        keyword: "변경 데이터 캡처",
        title: "DB에만 쓰고 커밋 로그를 옮기기",
        scene: SCENES.cdc,
        body: [
          "Confluent 강의는 두 쓰기를 떼어 한쪽이 다른 쪽에 의존하게 만드는 것이 핵심이라고 합니다. 그 방법으로 변경 데이터 캡처, [트랜잭셔널 아웃박스](transactional-outbox), [이벤트 소싱](event-sourcing), 자기 이벤트 구독(listen to yourself)을 듭니다.",
          "**변경 데이터 캡처**에서는 요청이 DB에만 커밋하고, 커넥터가 커밋 로그를 읽어 인덱스로 옮깁니다. Kleppmann은 DB 하나에만 쓰고 그 쓰기 로그를 얻으면 로그에 직접 쓰는 것만큼 잘 동작한다고 합니다. 커밋된 변경은 로그에 남아 빠지지 않고, 같은 행의 변경은 커밋 순서대로 옵니다.",
          "Confluent Elasticsearch 싱크 커넥터는 key.ignore=false면 Kafka 오프셋을 외부 버전으로 씁니다. 이 시뮬레이션에서 싱크가 A의 레코드를 다시 보내도 인덱스가 409로 거절합니다.",
        ],
        note: {
          kind: "cost",
          text: "인덱스는 커밋보다 늦게 반영되고, 커넥터와 싱크를 따로 운영합니다. 브로커로 보낼 메시지가 테이블 구조와 다른 계약이어야 하면 [트랜잭셔널 아웃박스](transactional-outbox)를 씁니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Dual write",
        gloss:
          "Request-handling code commits to the database, then writes to another store such as a search index separately.",
      },
      {
        term: "Ordering race",
        gloss: "Two writes to the same row arrive at the two stores in different orders.",
      },
      {
        term: "External version",
        gloss:
          "With version_type=external, Elasticsearch applies only a write whose version is higher than the stored one.",
      },
      {
        term: "Two-phase commit",
        gloss: "Several stores commit as one distributed transaction, or all roll back.",
        slug: "two-phase-commit",
      },
      {
        term: "Change data capture",
        gloss:
          "Requests write only to the database, and a connector reads the commit log into the other stores.",
        slug: "change-data-capture",
      },
    ],
    chapters: [
      {
        keyword: "Dual write",
        title: "Commit, then write the index",
        scene: SCENES.inOrder,
        body: [
          "A request that changes a product's price commits it to the database and then writes the same value to the search index. Writing the two stores separately like this is a **dual write**.",
          "Request A sets the price to 100 and request B to 120. When the writes arrive in order, both stores end at 120.",
        ],
        note: {
          kind: "limit",
          text: "Two requests changing the same row at once can have their writes arrive at the two stores in different orders. Then what does each store end up with?",
        },
      },
      {
        keyword: "Ordering race",
        title: "The late write stays",
        scene: SCENES.reorder,
        body: [
          "The database commits A, then B, but A's index write arrives after B's. The index keeps whichever value arrived last. Here, writes to one row arriving at the two stores in different orders is called an **ordering race**.",
          "In this simulation the database ends at 120 and the index at 100. Kleppmann explains that two stores that drift apart like this stay different permanently. The wrong value stays until the same row is updated again.",
        ],
        note: {
          kind: "limit",
          text: "The index knows only the order of arrival, not which write was committed later. So what if each write carried its commit order?",
        },
      },
      {
        keyword: "External version",
        title: "Send the committed version",
        scene: SCENES.versioned,
        body: [
          "Each index write carries the committed row version. With version_type=external (an **external version**), Elasticsearch applies only a version higher than the stored one, and rejects a lower or equal one with a 409 conflict.",
          "A's late write carries version 2, so the index, already at version 3, rejects it. In this simulation the index stays at 120 even though the writes arrive out of order.",
        ],
        note: {
          kind: "limit",
          text: "A version stops only the ordering race. When the second write never leaves, there is nothing to reject. What happens when the process dies right after the commit?",
        },
      },
      {
        keyword: "Missing write",
        title: "A crash after the commit",
        scene: SCENES.crash,
        body: [
          "B dies right after committing 120 and never sends its index write. Confluent's course explains that if the application fails after the save but before the emit, the database has changed but the event never goes out.",
          "In this simulation the index stays at 100, versions or not.",
        ],
        note: {
          kind: "limit",
          text: "Retrying doesn't fix it. When the process dies, nothing is left to retry, and nothing records what has to be resent. So what if we swap the order and write the index first?",
        },
      },
      {
        keyword: "Rolled-back write",
        title: "Write the index first",
        scene: SCENES.indexFirst,
        body: [
          "Swap the order, writing the index before committing, and a failed commit leaves the index write already out. Confluent's course explains that no transaction spans the database and the messaging platform, so a failure after publishing and before the commit leaves the event out and the state rolled back.",
          "In this simulation, when B rolls back, the index keeps 120, a price the database never had.",
        ],
        note: {
          kind: "limit",
          text: "So what if both writes were one transaction? **Two-phase commit** does that. It needs both stores to support distributed transactions such as XA, and Kleppmann points out that many stores don't. Participants hold their locks until the decision and can't expose the changed data before it. The next chapter writes to one place instead of tying the two writes together.",
        },
      },
      {
        keyword: "Change data capture",
        title: "Write only the database and carry its log",
        scene: SCENES.cdc,
        body: [
          "Confluent's course says the key is to separate the two writes so that one depends on the other. It lists change data capture, the [transactional outbox](transactional-outbox), [event sourcing](event-sourcing) and listen to yourself as the ways to do it.",
          "With **change data capture**, requests commit only to the database and a connector reads the commit log into the index. Kleppmann says that writing to a single database and getting its log of writes works as well as writing to a log directly. Committed changes stay in the log and none is skipped, and changes to one row arrive in commit order.",
          "With key.ignore=false, Confluent's Elasticsearch sink connector uses the Kafka offset as the external version. In this simulation, when the sink sends A's record again, the index rejects it with 409.",
        ],
        note: {
          kind: "cost",
          text: "The index catches up later than the commit, and you run a connector and a sink. When the message sent to a broker needs a contract other than the table's shape, use a [transactional outbox](transactional-outbox).",
        },
      },
    ],
  },
};
