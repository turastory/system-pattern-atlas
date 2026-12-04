import { DEFAULT_PARAMS, type Params } from "@/entities/pattern/catalog/vector-clock/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/vector-clock.tsv (guide.ts와 같은 주장만 씁니다)
// 다섯째 장면은 research/verify/vector-clock에서 Riak KV로 기록한 실행이고, 나머지는 모델입니다.

/** A model run of the versioned store, or the recorded Riak run. */
export type StoryScene = Params | "riak";

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: StoryScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  lww: { ...DEFAULT_PARAMS, scenario: "lww" },
  descend: { ...DEFAULT_PARAMS, scenario: "descend" },
  concurrent: { ...DEFAULT_PARAMS, merge: false },
  merged: DEFAULT_PARAMS,
  riak: "riak",
  truncated: { ...DEFAULT_PARAMS, scenario: "truncate", maxEntries: 2 },
} as const satisfies Record<string, StoryScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "마지막 쓰기 승리",
        gloss: "같은 키에 온 쓰기 가운데 타임스탬프가 가장 늦은 것만 남기는 규칙입니다.",
      },
      {
        term: "램포트 시계",
        gloss:
          "사건마다 카운터 하나를 올리고 받은 값보다 크게 맞추는 논리 시계입니다. 카운터가 작다고 먼저 일어난 것은 아닙니다.",
        slug: "lamport-clock",
      },
      {
        term: "벡터 시계",
        gloss:
          "노드마다 카운터를 하나씩 둔 벡터입니다. 자기 항목을 올리고, 받을 때는 항목별 최댓값을 취합니다.",
      },
      {
        term: "동시 쓰기",
        gloss:
          "두 시계 가운데 어느 쪽도 다른 쪽의 모든 항목보다 작거나 같지 않은 쓰기입니다. 서로를 모르고 한 쓰기입니다.",
      },
      {
        term: "형제",
        gloss:
          "동시 쓰기라서 하나로 정리하지 못하고 함께 남긴 버전들입니다. Riak은 sibling이라 부르고 읽기에 모두 돌려줍니다.",
      },
      {
        term: "시계 자르기",
        gloss:
          "벡터의 항목이 임계값에 이르면 가장 오래 갱신되지 않은 항목을 지우는 방법입니다. 후손 관계를 잃을 수 있습니다.",
      },
    ],
    chapters: [
      {
        keyword: "마지막 쓰기 승리",
        title: "늦은 쓰기만 남기기",
        scene: SCENES.lww,
        body: [
          "Alice와 Bob이 milk가 든 장바구니를 읽습니다. Alice는 r1에서 eggs를, Bob은 r2에서 bread를 더해 씁니다. 이 장면부터 넷째 장면까지는 실제 저장소가 아니라 시뮬레이션 모델입니다.",
          "이 장면의 저장소는 **마지막 쓰기 승리**로 타임스탬프가 늦은 쓰기만 남깁니다. 이 시뮬레이션에서 Bob의 쓰기가 0.7초 늦어 eggs가 사라집니다. Cassandra는 열마다 변경 타임스탬프를 붙여 이 규칙으로 정리하고, 정확성이 노드 시계에 달려 있다고 밝힙니다.",
        ],
        note: {
          kind: "limit",
          text: "저장소는 Bob이 Alice의 쓰기를 보고 썼는지 알 수 없습니다. **램포트 시계**를 써도 카운터가 작다고 먼저 일어난 것은 아닙니다. 그렇다면 노드마다 카운터를 따로 두면 어떨까요?",
        },
      },
      {
        keyword: "벡터 시계",
        title: "노드마다 카운터를 하나씩 두기",
        scene: SCENES.descend,
        body: [
          "**벡터 시계**는 노드마다 카운터를 하나씩 둡니다. Mattern의 규칙에서 노드는 사건마다 자기 항목을 올리고, 메시지에 벡터 전체를 실으며, 받는 쪽은 항목별 최댓값을 취합니다. Fidge도 같은 시기에 따로 제안했습니다.",
          "Dynamo는 객체 버전마다 (노드, 카운터) 쌍 목록을 붙이고, 쓰기는 앞서 읽은 컨텍스트를 싣습니다. 이 시뮬레이션에서 Bob은 r1:1인 milk를 읽고 r2에서 쓰므로 새 버전은 r1:1 r2:1입니다. 이 시계가 r1:1을 덮으므로 옛 버전은 버려집니다.",
        ],
        note: {
          kind: "limit",
          text: "이번에는 Bob이 앞선 버전을 읽고 썼습니다. 그렇다면 Alice와 Bob이 같은 버전을 읽고 따로 쓰면 어떻게 될까요?",
        },
      },
      {
        keyword: "동시 쓰기",
        title: "어느 쪽도 덮지 못하는 두 시계",
        scene: SCENES.concurrent,
        body: [
          "두 벡터는 모든 항목이 작거나 같을 때만 앞뒤가 정해집니다. Mattern은 사건 e가 e′보다 먼저일 때와 C(e) < C(e′)일 때가 정확히 같고, 비교할 수 없는 두 벡터는 **동시 쓰기**를 뜻한다는 것을 보였습니다.",
          "이 시뮬레이션에서 Alice의 쓰기는 r1:2, Bob의 쓰기는 r1:1 r2:1입니다. r1은 Alice가, r2는 Bob이 커서 어느 쪽도 다른 쪽을 덮지 못합니다. 저장소는 둘을 모두 남깁니다.",
        ],
        note: {
          kind: "cost",
          text: "저장소는 동시 쓰기를 찾을 뿐 합치지는 못합니다. Dynamo는 이때 클라이언트가 조정해야 한다고 설명합니다. 그렇다면 남은 두 버전은 누가 어떻게 정리할까요?",
        },
      },
      {
        keyword: "형제",
        title: "형제를 읽어 합친 쓰기로 정리하기",
        scene: SCENES.merged,
        body: [
          "함께 남은 버전들을 **형제**라 부릅니다. 이 시뮬레이션에서 Carol이 읽으면 두 값과 함께 두 시계의 항목별 최댓값 r1:2 r2:1을 받습니다. Carol이 milk,eggs,bread를 r1에서 쓰면 r1:3 r2:1이 되어 두 형제를 모두 덮습니다.",
          "Dynamo의 장바구니는 이렇게 버전을 합쳐 장바구니 담기가 사라지지 않게 합니다. 대신 지운 물건이 다시 나타날 수 있습니다. 24시간 동안 장바구니 요청의 99.94%는 버전을 하나만 받았습니다.",
        ],
        note: {
          kind: "cost",
          text: "합치는 규칙은 애플리케이션이 정해야 합니다. 그렇다면 실제 저장소는 형제를 어떻게 돌려줄까요?",
        },
      },
      {
        keyword: "allow_mult",
        title: "Riak이 300으로 돌려준 두 버전",
        scene: SCENES.riak,
        body: [
          "이 장면은 Riak KV 2.2.3 노드 하나로 기록한 실행입니다. carts 버킷 타입은 설정 예시대로 __allow_mult__ true, dvv_enabled false라서 동시 쓰기를 형제로 남기고 벡터 시계로 버전을 매깁니다.",
          "milk를 읽어 받은 X-Riak-Vclock을 Alice와 Bob이 똑같이 실어 milk,eggs와 milk,bread를 썼습니다. 다음 GET은 300 Multiple Choices로 두 값을 돌려줬고, 그 응답의 vclock을 실어 milk,eggs,bread를 쓰자 GET은 200으로 한 값을 돌려줬습니다. vclock을 풀어 보면 항목은 actor 하나였고 카운터는 1, 3, 4로 올랐습니다. Riak은 1.0부터 클라이언트가 아니라 쓰기를 조정한 vnode를 actor로 씁니다. allow_mult가 false인 버킷 타입에서 같은 순서로 쓰자 GET은 milk,bread만 돌려줬습니다.",
        ],
        note: {
          kind: "cost",
          text: "Riak 문서는 컨텍스트 없이 쓰면 형제가 생기기 쉽고, 정리하지 않은 형제가 쌓이면 거대한 객체를 읽다가 노드 전체가 멈출 수 있다고 경고합니다. 그렇다면 벡터 자체는 얼마나 커질까요?",
        },
      },
      {
        keyword: "시계 자르기",
        title: "항목이 늘면 오래된 항목 지우기",
        scene: SCENES.truncated,
        body: [
          "벡터는 쓰기를 처리한 노드마다 항목이 늘어납니다. Dynamo는 쌍마다 그 노드가 마지막으로 갱신한 시각을 두고, 항목 수가 임계값(예: 10)에 이르면 가장 오래된 쌍을 지웁니다. 이것이 **시계 자르기**입니다.",
          "이 시뮬레이션에서 한도는 2입니다. v1, v2, v3가 n1, n2, n3를 거쳐 차례로 쓰이면 v3의 시계에서 n1 항목이 지워집니다. v1만 가진 뒤처진 복제본은 v3를 받아도 v1을 덮는지 알 수 없어 둘을 동시로 남깁니다.",
        ],
        note: {
          kind: "cost",
          text: "Dynamo는 자르기 때문에 후손 관계를 정확히 알 수 없지만 운영에서 문제가 드러나지 않았다고 밝힙니다. Riak은 2.0에서 벡터 시계 대신 dotted version vector를 고를 수 있게 했고, 새로 만든 버킷 타입은 이를 기본으로 씁니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Last write wins",
        gloss: "Keep only the write with the latest timestamp among the writes to one key.",
      },
      {
        term: "Lamport clock",
        gloss:
          "A logical clock with one counter that increments per event and jumps past received values. A smaller counter does not mean an earlier event.",
        slug: "lamport-clock",
      },
      {
        term: "Vector clock",
        gloss:
          "A vector with one counter per node. A node increments its own entry, and on receipt takes the entrywise maximum.",
      },
      {
        term: "Concurrent writes",
        gloss:
          "Writes whose clocks are not less than or equal to each other in every entry: writes made without knowing each other.",
      },
      {
        term: "Siblings",
        gloss:
          "Versions kept together because they are concurrent and can't be reduced to one. Riak returns all of them on a read.",
      },
      {
        term: "Clock truncation",
        gloss:
          "Dropping the entry updated longest ago once a vector reaches a threshold. Descendant relationships can be lost.",
      },
    ],
    chapters: [
      {
        keyword: "Last write wins",
        title: "Keep only the later write",
        scene: SCENES.lww,
        body: [
          "Alice and Bob read a cart holding milk. Alice adds eggs through r1, and Bob adds bread through r2. This scene and the next three are a simulation model, not a real store.",
          "The store in this scene uses **last write wins** and keeps only the write with the later timestamp. In this simulation Bob's write is 0.7 s later, so eggs is lost. Cassandra resolves each column this way with mutation timestamps, and says its correctness depends on the nodes' clocks.",
        ],
        note: {
          kind: "limit",
          text: "The store cannot tell whether Bob had seen Alice's write. A **Lamport clock** doesn't help either: a smaller counter does not mean an earlier event. So what if every node kept its own counter?",
        },
      },
      {
        keyword: "Vector clock",
        title: "Keep one counter per node",
        scene: SCENES.descend,
        body: [
          "A **vector clock** keeps one counter per node. In Mattern's rules a node increments its own entry for each event, a message carries the whole vector, and the receiver takes the entrywise maximum. Fidge proposed the same idea independently at about the same time.",
          "Dynamo attaches a list of (node, counter) pairs to every version of an object, and a write carries the context its client read. In this simulation Bob reads milk at r1:1 and writes through r2, so the new version is r1:1 r2:1. That clock covers r1:1, so the old version is dropped.",
        ],
        note: {
          kind: "limit",
          text: "This time Bob read the earlier version before writing. So what happens when Alice and Bob read the same version and write separately?",
        },
      },
      {
        keyword: "Concurrent writes",
        title: "Two clocks, neither covering the other",
        scene: SCENES.concurrent,
        body: [
          "Two vectors are ordered only when every entry of one is less than or equal to the other's. Mattern showed that e happened before e′ exactly when C(e) < C(e′), and that two vectors that can't be compared mean **concurrent writes**.",
          "In this simulation Alice's write has r1:2 and Bob's has r1:1 r2:1. Alice is ahead on r1 and Bob on r2, so neither covers the other. The store keeps both.",
        ],
        note: {
          kind: "cost",
          text: "The store finds concurrent writes but cannot merge them. Dynamo says the client must reconcile them. So who cleans up the two versions, and how?",
        },
      },
      {
        keyword: "Siblings",
        title: "Read the siblings and write the merge",
        scene: SCENES.merged,
        body: [
          "The versions kept together are called **siblings**. In this simulation Carol's read returns both values with the entrywise maximum of their clocks, r1:2 r2:1. Carol then writes milk,eggs,bread through r1, which makes r1:3 r2:1 and covers both siblings.",
          "Dynamo's shopping cart merges versions this way, so an add to cart is never lost. Deleted items can resurface instead. Over 24 hours, 99.94% of shopping cart requests saw exactly one version.",
        ],
        note: {
          kind: "cost",
          text: "The application has to define the merge. So how does a real store hand siblings back?",
        },
      },
      {
        keyword: "allow_mult",
        title: "Riak returns both versions with a 300",
        scene: SCENES.riak,
        body: [
          "This scene was recorded on one Riak KV 2.2.3 node. Bucket type carts follows the config example: __allow_mult__ true and dvv_enabled false, so concurrent writes stay as siblings and versions carry vector clocks.",
          "Alice and Bob both sent the X-Riak-Vclock from one read of milk, writing milk,eggs and milk,bread. The next GET answered 300 Multiple Choices with both values; writing milk,eggs,bread with that response's vclock made the next GET answer 200 with one value. Decoded, the vclock had one entry, one actor, with its counter at 1, 3 and 4. Since Riak 1.0 the actor is the vnode that coordinates the write, not the client. On a bucket type with allow_mult false, the same writes left a GET returning only milk,bread.",
        ],
        note: {
          kind: "cost",
          text: "Riak's docs warn that writes without context are very likely to create siblings, and that unreconciled siblings piling up can make reads of the enormous object crash the entire node. So how large can the vector itself grow?",
        },
      },
      {
        keyword: "Clock truncation",
        title: "Drop the oldest entry when the clock grows",
        scene: SCENES.truncated,
        body: [
          "A vector gains an entry for every node that handles a write. Dynamo stores, with each pair, the last time that node updated the item, and when the pairs reach a threshold (say 10) it removes the oldest one. This is **clock truncation**.",
          "In this simulation the limit is 2. When v1, v2 and v3 are written in turn through n1, n2 and n3, n1's entry is dropped from v3's clock. A lagging replica that only has v1 receives v3, cannot tell that it covers v1, and keeps both as concurrent.",
        ],
        note: {
          kind: "cost",
          text: "Dynamo notes that truncation means descendant relationships cannot be derived accurately, but that the problem has not surfaced in production. Riak 2.0 added the option of dotted version vectors instead of vector clocks, and bucket types created since use them by default.",
        },
      },
    ],
  },
};
