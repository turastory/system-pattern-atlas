import type { SceneId } from "@/entities/pattern/catalog/cqrs/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/cqrs.tsv
// 기록한 실행: research/verify/cqrs/run.sh (results.tsv, recordedRuns.ts)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "CQS",
        gloss:
          "명령 질의 분리. 메서드는 상태를 바꾸는 명령이거나 값을 돌려주는 질의 중 하나여야 한다는 Bertrand Meyer의 원칙입니다.",
      },
      {
        term: "CQRS",
        gloss: "상태를 바꾸는 모델과 조회하는 모델을 따로 두는 패턴입니다.",
      },
      {
        term: "프로젝션",
        gloss:
          "이벤트를 차례로 적용해 읽기 모델의 행을 만들고, 어디까지 적용했는지 체크포인트로 남기는 과정입니다.",
      },
      {
        term: "최종 일관성",
        gloss:
          "새 쓰기가 멈추면 결국 모든 복사본이 같은 값에 닿지만, 그 전에는 옛 값을 읽을 수 있는 일관성입니다.",
        slug: "eventual-consistency",
      },
      {
        term: "자기 쓰기 읽기",
        gloss: "한 클라이언트가 자기가 쓴 값을 그 뒤의 읽기에서 반드시 보게 하는 보장입니다.",
        slug: "read-your-writes",
      },
      {
        term: "이벤트 소싱",
        gloss: "상태 대신 변경 이벤트를 쌓고, 상태는 이벤트를 재생해 만드는 패턴입니다.",
        slug: "event-sourcing",
      },
    ],
    chapters: [
      {
        keyword: "단일 모델",
        title: "한 모델로 쓰고 조인해서 읽기",
        scene: "join",
        body: [
          "보통은 읽기와 쓰기가 한 데이터 모델을 씁니다. 쓰기에 맞춘 정규화 테이블을 그대로 두고, 화면이 필요한 모양은 조회할 때 조인으로 맞춥니다. Azure 설계 지침은 앱이 커지면 읽기와 쓰기의 표현이 달라지고, 조회가 복잡해져 성능 문제가 생길 수 있다고 설명합니다.",
          "이 장면은 고객 한 명의 주문 목록을 orders, order_lines, products를 조인해 구합니다. 이 시뮬레이션에서 3행을 돌려주려고 테이블 3개에서 15행을 읽었습니다. PostgreSQL 17.12에 주문 200,000건, 주문 줄 600,000건을 둔 로컬 실행에서 이 조회는 인덱스 덕분에 0.097ms(버퍼 202개)였습니다. 같은 스키마로 최근 7일 상품 매출 상위 10개를 구하는 조회는 41.56ms, 버퍼 6,385개를 썼습니다.",
        ],
        note: {
          kind: "limit",
          text: "조회마다 쓰기 스키마를 조인하고 묶어서 화면 모양을 만듭니다. 그렇다면 조회할 모양 그대로 둔 모델을 따로 두면 어떨까요?",
        },
      },
      {
        keyword: "CQRS",
        title: "읽기 모델을 따로 두고 같은 트랜잭션에서 갱신하기",
        scene: "inline",
        body: [
          "Bertrand Meyer의 **CQS**는 메서드를 상태를 바꾸는 명령과 값을 돌려주는 질의로 나눕니다. **CQRS**는 이 구분을 모델로 넓혀, 정보를 바꾸는 모델과 읽는 모델을 따로 둡니다. Greg Young은 명령 쪽은 3NF에 가깝게 정규화하고, 질의 쪽은 조인을 줄이도록 비정규화하는 편이 맞다고 설명합니다.",
          "가장 단순한 형태는 한 데이터베이스 안에서 명령이 쓰기 테이블과 __order_summary__ 같은 읽기 테이블을 같은 트랜잭션에서 고치는 것입니다. 이 장면에서 새 주문은 쓰자마자 조회에 보입니다. 기록한 실행에서 읽기 테이블은 같은 결과를 냈고, 주문 목록은 0.016ms(버퍼 13개), 상품 매출 상위 10개는 2.65ms(버퍼 219개)였습니다.",
        ],
        note: {
          kind: "cost",
          text: "쓰기마다 읽기 행까지 고칩니다. 기록한 실행에서 주문 명령의 p50은 2.04ms에서 2.95ms로 늘었습니다. 읽기 모델을 다른 저장소로 떼어 내면 한 트랜잭션으로 묶을 수도 없습니다. 그렇다면 쓰기 쪽이 남긴 이벤트로 나중에 반영하면 어떨까요?",
        },
      },
      {
        keyword: "프로젝션",
        title: "이벤트를 프로젝터가 따로 반영하기",
        scene: "async",
        body: [
          "읽기 저장소를 나누면 두 저장소를 맞춰야 합니다. Azure 지침은 쓰기 모델이 데이터베이스를 고칠 때 이벤트를 발행하고 읽기 모델이 그 이벤트로 데이터를 갱신하는 방식을 흔한 패턴으로 들고, 상태 변경과 이벤트를 원자적으로 남기는 [트랜잭셔널 아웃박스](transactional-outbox)와 [멱등한 컨슈머](idempotent-consumer)를 권합니다. 이 항목의 명령은 주문과 OrderPlaced 이벤트를 같은 트랜잭션에 씁니다.",
          "프로젝터는 체크포인트 뒤의 이벤트를 차례로 읽어 읽기 행을 만들고, 같은 트랜잭션에서 체크포인트를 옮깁니다. 이것이 **프로젝션**입니다. 이 장면에서 쓴 직후의 조회는 새 주문을 놓치고, 프로젝터가 돈 뒤의 조회에서 보입니다. 기록한 실행에서 100ms마다 도는 프로젝터 뒤로 주문 50건을 쓰고 바로 읽자 50번 모두 놓쳤고, 보이기까지 p50 62.35ms, 최대 106.20ms가 걸렸습니다. 이 실행은 쓰기 하나로 돌렸고, 이 항목의 project_orders는 이벤트가 위치 순서대로 커밋된다고 가정합니다. 쓰기가 여럿이면 위치 번호를 먼저 받은 트랜잭션이 늦게 커밋될 수 있어 체크포인트가 그 이벤트를 건너뜁니다. Marten의 async daemon은 아래의 모든 이벤트가 커밋된 high water mark까지만 처리하고, 커밋 전인 번호의 빈칸에서는 멈춰 기다립니다.",
        ],
        note: {
          kind: "limit",
          text: "읽기 모델은 **최종 일관성**만 보장합니다. Greg Young은 대부분의 시스템이 질의 쪽에서 최종 일관성을 받아들일 수 있다고 하지만, 방금 주문한 사람이 목록에서 자기 주문을 못 보는 일은 남습니다. 그렇다면 자기가 쓴 것만이라도 보게 할 수 없을까요?",
        },
      },
      {
        keyword: "자기 쓰기 읽기",
        title: "명령이 돌려준 위치까지 기다렸다 읽기",
        scene: "wait",
        body: [
          "이 항목은 명령이 자기 이벤트의 위치를 돌려주게 하고, 그 사용자의 다음 조회는 프로젝션의 체크포인트가 그 위치를 지날 때까지 기다리게 했습니다. 다른 사용자의 조회는 기다리지 않습니다. 이렇게 하면 쓴 사람에게는 **자기 쓰기 읽기**를 보장하면서 읽기 모델은 따로 둡니다. Marten 문서도 비슷한 방법을 안내합니다. 저장한 뒤 LastAppendedPosition으로 자기 이벤트의 위치를 얻고, WaitForProjectionsAsync로 비동기 프로젝션이 그 위치까지 오기를 기다립니다.",
          "이 장면에서 조회는 체크포인트 3이 위치 4에 닿기를 기다렸다가 새 주문을 봅니다. 기록한 실행에서 같은 주문 50건을 이렇게 읽자 놓친 조회가 0번이었고, 기다린 시간은 p50 51.58ms, 최대 60.02ms였습니다.",
        ],
        note: {
          kind: "cost",
          text: "기다린 만큼 응답이 늦어지고, 프로젝터가 멈추면 제한 시간까지 기다린 뒤 옛 값을 보여 줄지 정해야 합니다. 프로젝션 코드를 고쳤다면 이미 만든 행은 어떻게 바로잡을까요?",
        },
      },
      {
        keyword: "재구축",
        title: "이벤트를 처음부터 재생해 읽기 모델 다시 만들기",
        scene: "rebuild",
        body: [
          "이벤트가 남아 있으면 읽기 테이블을 비우고 체크포인트를 0으로 돌린 뒤 처음부터 다시 프로젝션하면 됩니다. Azure 지침은 이벤트 저장소가 원본인 **이벤트 소싱**과 함께 쓰면 과거 이벤트를 재생해 구체화한 뷰를 다시 만들거나 바꾸기 쉽다고 설명합니다. Marten 문서도 프로젝션 코드가 바뀌면 다시 만들어야 한다고 적습니다.",
          "이 장면은 이벤트 8개를 3개씩 재생해 같은 8행을 만듭니다. 기록한 실행에서 이벤트 200,000개를 5,000개씩 41번 재생해 읽기 테이블을 4.63초에 다시 만들었고, 조인으로 구한 결과와 같았습니다. 재구축하는 동안 읽기 모델은 비어 있거나 덜 찬 상태입니다.",
        ],
        note: {
          kind: "cost",
          text: "모델 둘, 이벤트, 프로젝터, 체크포인트, 재구축 절차가 모두 운영할 대상입니다. Fowler는 대부분의 시스템에서 CQRS가 위험한 복잡성을 더한다고 경고하고, 시스템의 특정 부분에만 쓰라고 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "CQS",
        gloss:
          "Command query separation: Bertrand Meyer's principle that a method is either a command that changes state or a query that returns a value.",
      },
      {
        term: "CQRS",
        gloss: "A pattern that uses one model to update information and another to read it.",
      },
      {
        term: "Projection",
        gloss:
          "Applying events in order to build the rows of a read model, recording how far it got in a checkpoint.",
      },
      {
        term: "Eventual consistency",
        gloss:
          "Once new writes stop, every copy reaches the same value, but until then a read can return an old one.",
        slug: "eventual-consistency",
      },
      {
        term: "Read your writes",
        gloss: "A guarantee that a client's later reads always see the values that client wrote.",
        slug: "read-your-writes",
      },
      {
        term: "Event sourcing",
        gloss:
          "A pattern that stores change events instead of state and builds the state by replaying them.",
        slug: "event-sourcing",
      },
    ],
    chapters: [
      {
        keyword: "Single model",
        title: "Write one model and read it through joins",
        scene: "join",
        body: [
          "Usually reads and writes share one data model. The normalized tables built for writes stay as they are, and queries reshape them with joins. Azure's design guidance says that as applications grow, read and write representations diverge and the complexity of queries can hurt performance.",
          "This scene builds one customer's order list by joining orders, order_lines and products. In this simulation it read 15 rows from three tables to return 3. In a local run on PostgreSQL 17.12 with 200,000 orders and 600,000 order lines, that query took 0.097 ms (202 buffers) thanks to its indexes. On the same schema, the top 10 products by revenue over the last 7 days took 41.56 ms and 6,385 buffers.",
        ],
        note: {
          kind: "limit",
          text: "Every query joins and groups the write schema into the shape of the screen. So what if there were a separate model already in that shape?",
        },
      },
      {
        keyword: "CQRS",
        title: "Keep a separate read model and update it in the same transaction",
        scene: "inline",
        body: [
          "Bertrand Meyer's **CQS** splits methods into commands that change state and queries that return a value. **CQRS** takes the split to the model: you use a different model to update information than the model you use to read it. Greg Young puts it as a normalized command side, near 3NF, and a denormalized query side that minimizes joins.",
          "The simplest form stays in one database: the command updates the write tables and a read table such as __order_summary__ in the same transaction. In this scene the new order is visible to the query right after the write. In the recorded run the read tables gave the same results, the order list in 0.016 ms (13 buffers) and the top 10 products in 2.65 ms (219 buffers).",
        ],
        note: {
          kind: "cost",
          text: "Every write also updates the read rows: in the recorded run the order command's p50 went from 2.04 ms to 2.95 ms. And once the read model moves to another store, one transaction can no longer cover both. So what if the read side applied the write side's events later?",
        },
      },
      {
        keyword: "Projection",
        title: "Let a projector apply the events separately",
        scene: "async",
        body: [
          "Separate read and write stores must be kept in sync. Azure's guidance names the common pattern, the write model publishing events when it updates the database and the read model using them to refresh its data, and recommends the [transactional outbox](transactional-outbox) to persist the state change and event atomically, with an [idempotent consumer](idempotent-consumer). This entry's command writes the order and an OrderPlaced event in the same transaction.",
          "A projector reads the events after its checkpoint in order, builds the read rows and moves the checkpoint in the same transaction: a **projection**. In this scene a query right after the write misses the new order, and the query after the projector runs sees it. In the recorded run, with the projector polling every 100 ms, reading each of 50 orders right after writing it missed all 50, and they became visible after a p50 of 62.35 ms and at most 106.20 ms. That run had a single writer, and this entry's project_orders assumes events commit in position order. With several writers, a transaction that drew a smaller position can commit later, and the checkpoint skips its event. Marten's async daemon processes only up to its high water mark, below which every event is committed, and holds at a gap left by a number that hasn't committed yet.",
        ],
        note: {
          kind: "limit",
          text: "The read model offers only **eventual consistency**. Greg Young says most systems can be eventually consistent on the query side, but someone who just placed an order may not find it in the list. So can we at least let a writer see their own write?",
        },
      },
      {
        keyword: "Read your writes",
        title: "Wait for the command's position, then read",
        scene: "wait",
        body: [
          "In this entry the command returns its event's position, and that user's next query waits until the projection's checkpoint passes it. Other users' queries don't wait. The writer gets **read your writes** while the read model stays separate. The Marten docs describe a similar approach: after saving, LastAppendedPosition gives the position of your events, and WaitForProjectionsAsync waits for the asynchronous projections to get that far.",
          "In this scene the query waits for checkpoint 3 to reach position 4 and then sees the new order. In the recorded run, reading the same 50 orders this way missed none, and the wait was a p50 of 51.58 ms and at most 60.02 ms.",
        ],
        note: {
          kind: "cost",
          text: "The response is late by the wait, and when the projector stops, the query must decide after its timeout whether to show old data. And if the projection code changes, how do we fix the rows it already built?",
        },
      },
      {
        keyword: "Rebuild",
        title: "Replay the events from the start to rebuild the read model",
        scene: "rebuild",
        body: [
          "While the events are kept, empty the read tables, reset the checkpoint to 0 and project again from the start. Azure's guidance says that with **event sourcing**, where the event store is the source of truth, you can easily regenerate materialized views or adapt to changes in the read model by replaying historical events. The Marten docs likewise say projections need to be rebuilt when the code that defines them changes.",
          "This scene replays eight events three at a time and builds the same eight rows. In the recorded run, replaying 200,000 events in 41 batches of 5,000 rebuilt the read tables in 4.63 s, with results equal to the joins. During a rebuild the read model is empty or partly filled.",
        ],
        note: {
          kind: "cost",
          text: "Two models, events, a projector, checkpoints and a rebuild procedure all have to be operated. Fowler warns that for most systems CQRS adds risky complexity, and says to use it only on specific portions of a system.",
        },
      },
    ],
  },
};
