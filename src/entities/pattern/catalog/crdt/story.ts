import type { Params } from "@/entities/pattern/catalog/crdt/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/crdt.tsv (guide.ts와 같은 주장만 씁니다)
// 마지막 장면은 research/verify/crdt에서 Automerge로 기록한 실행이고, 나머지는 모델입니다.

/** A model run of three merging replicas, or the recorded Automerge run. */
export type StoryScene = Params | "automerge";

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: StoryScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  lww: { type: "lww-register" },
  siblings: { type: "mv-register" },
  counter: { type: "g-counter" },
  orSet: { type: "or-set" },
  automerge: "automerge",
} as const satisfies Record<string, StoryScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "마지막 쓰기 승리",
        gloss: "동시 쓰기 가운데 타임스탬프가 가장 큰 쓰기만 남기고 나머지를 버리는 규칙입니다.",
      },
      {
        term: "형제",
        gloss:
          "서로를 모르고 쓴 버전들을 버리지 않고 함께 남긴 값입니다. 하나로 합치는 일은 읽는 쪽이 맡습니다.",
      },
      {
        term: "G-Counter",
        gloss:
          "복제본마다 칸을 하나씩 두고 자기 칸만 올리는 카운터 CRDT입니다. 병합은 칸마다 큰 값을 고릅니다.",
      },
      {
        term: "강한 최종 일관성",
        gloss:
          "같은 업데이트를 받은 복제본은 받은 순서와 관계없이 같은 상태가 되고, 충돌하는 업데이트는 자동으로 병합되는 보장입니다.",
      },
      {
        term: "OR-Set",
        gloss:
          "추가마다 고유한 꼬리표를 붙이고, 삭제는 본 꼬리표만 지우는 집합 CRDT입니다. 같은 원소의 동시 추가와 삭제에서는 추가가 이깁니다.",
      },
      {
        term: "Automerge",
        gloss:
          "JSON 문서를 CRDT로 다루는 라이브러리입니다. 리스트, 텍스트, 카운터의 동시 변경은 모두 반영하고, 같은 속성의 동시 대입은 승자 하나를 고릅니다.",
      },
    ],
    chapters: [
      {
        keyword: "마지막 쓰기 승리",
        title: "타임스탬프가 큰 장바구니만 남기기",
        scene: SCENES.lww,
        body: [
          "세 복제본이 장바구니 {milk}를 들고 있습니다. Bob이 r2에서 eggs를 넣고, 그 쓰기를 아직 못 본 Alice가 r1에서 milk를 지웁니다. 복제본은 서로 조율하지 않고 쓰기를 받은 뒤, 자기 상태를 다른 복제본에 보냅니다.",
          "이 장면부터 네 장면은 실제 DB가 아니라 시뮬레이션 모델입니다. 이 장면의 복제본은 장바구니 전체를 값 하나로 저장하고, **마지막 쓰기 승리**로 타임스탬프가 큰 쓰기만 남깁니다. 이 시뮬레이션에서 0.5초에 쓴 Alice의 빈 장바구니가 이겨, 모든 복제본에서 eggs가 사라집니다.",
        ],
        note: {
          kind: "limit",
          text: "Redis 문서는 두 지역에서 동시에 집합에 원소를 넣으면 LWW로는 하나만 남는다고 설명합니다. 그렇다면 동시 쓰기를 버리지 말고 둘 다 남기면 어떨까요?",
        },
      },
      {
        keyword: "형제",
        title: "두 장바구니를 읽는 쪽에서 합치기",
        scene: SCENES.siblings,
        body: [
          "[벡터 시계](vector-clock)로 버전을 매기면 서로를 모르는 두 쓰기를 가려 둘 다 **형제**로 남길 수 있습니다. 백과사전 항목은 동시 쓰기를 모두 남기는 레지스터를 다중 값 레지스터라고 부릅니다. 이 시뮬레이션에서 세 복제본은 모두 {milk, eggs}와 {} 두 형제를 들고 끝납니다.",
          "형제를 하나로 합치는 일은 애플리케이션이 맡습니다. Amazon Dynamo 논문은 장바구니 버전들을 합쳐 담기 연산을 잃지 않지만, 지운 물건이 되살아날 수 있다고 적었습니다. 이 시뮬레이션에서 Carol이 두 형제를 합집합으로 합치면 Alice가 지운 milk가 돌아옵니다.",
        ],
        note: {
          kind: "limit",
          text: "형제의 값만 보고는 milk가 지워졌는지 원래 없었는지 알 수 없습니다. 그렇다면 합치는 규칙을 자료형이 정하면 어떨까요?",
        },
      },
      {
        keyword: "G-Counter",
        title: "복제본마다 칸을 두고 큰 값으로 합치기",
        scene: SCENES.counter,
        body: [
          "좋아요 수를 세는 **G-Counter**는 복제본마다 칸을 하나씩 둡니다. 증가는 자기 칸만 올리고, 값은 모든 칸의 합이며, 병합은 칸마다 큰 값을 고릅니다. Almeida 등은 이 병합이 교환, 결합, 멱등 법칙을 만족해 메시지 손실, 중복, 순서 바뀜에도 수렴한다고 설명합니다.",
          "이 시뮬레이션에서 Alice는 r1에서 두 번, Bob은 r2에서 3을 올립니다. r3에는 Alice의 새 상태가 옛 상태보다 먼저 오고 Bob의 상태가 두 번 오지만, 모든 복제본이 r1:2 r2:3, 합 5로 끝납니다. Gomes 등은 같은 업데이트를 받으면 순서와 관계없이 같은 상태가 되는 보장을 **강한 최종 일관성**이라 부르고, 강한 일관성과 [최종 일관성](eventual-consistency) 사이의 절충으로 소개합니다.",
        ],
        note: {
          kind: "limit",
          text: "G-Counter는 늘기만 합니다. 감소는 두 번째 G-Counter에 세는 PN-Counter로 풉니다. 그렇다면 넣고 빼는 장바구니는 어떻게 합칠까요?",
        },
      },
      {
        keyword: "OR-Set",
        title: "추가마다 꼬리표를 달아 본 것만 지우기",
        scene: SCENES.orSet,
        body: [
          "**OR-Set**은 추가마다 고유한 꼬리표를 붙이고, 삭제는 그 복제본이 본 꼬리표만 묘비로 남깁니다. 묘비가 없는 꼬리표가 하나라도 있으면 원소는 집합에 있습니다. 병합은 추가와 묘비의 합집합입니다.",
          "이 시뮬레이션에서 Alice의 삭제는 milk의 꼬리표 a0만 지우고, Bob의 eggs는 남습니다. 모든 복제본이 {eggs}로 끝나고 milk는 돌아오지 않습니다. 같은 원소를 동시에 넣고 지우면 추가가 이기며, 백과사전 항목은 이 의미를 add-wins라고 부릅니다. Riak KV 2.2.3 단일 노드 실행에서 Alice가 Bob의 milk 추가 전에 읽은 컨텍스트로 milk를 지우자, Bob이 넣은 milk가 남았습니다.",
        ],
        note: {
          kind: "cost",
          text: "묘비와 꼬리표는 지운 뒤에도 남는 메타데이터입니다. Redis Active-Active는 모든 인스턴스가 삭제를 본 뒤에야 묘비를 거둡니다. 그렇다면 장바구니, 카운터, 제목이 함께 든 문서는 어떻게 합칠까요?",
        },
      },
      {
        keyword: "Automerge",
        title: "Automerge 문서를 두 순서로 합치기",
        scene: SCENES.automerge,
        body: [
          "**Automerge**는 JSON 문서를 CRDT로 다루는 라이브러리입니다. 이 장면은 @automerge/automerge 3.5.0으로 기록한 실행입니다. 같은 문서에서 복제한 A에서 Alice는 milk를 지우고, likes와 plainLikes를 1씩 두 번 올리고, title을 Alice로 바꿨습니다. B에서 Bob은 eggs를 넣고, 두 값을 1씩 세 번 올리고, title을 Bob으로 바꿨습니다.",
          "merge(A, B)와 merge(B, A)는 같은 값과 같은 heads를 냈고, B를 한 번 더 합쳐도 heads가 그대로였습니다. cart는 eggs, Counter인 likes는 5가 됐습니다. 일반 숫자인 plainLikes는 3이었고, getConflicts는 2와 3을 함께 돌려줬습니다. title도 충돌해 연산 ID의 카운터가 큰 Bob이 이겼습니다.",
        ],
        note: {
          kind: "cost",
          text: "CRDT 안에서도 승자를 고를 뿐인 자리가 남습니다. Automerge 문서는 같은 속성의 동시 대입에는 정해진 답이 없다고 설명합니다. 동시 증가는 숫자 대입 대신 Counter처럼 연산의 뜻을 아는 자료형으로 써야 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Last writer wins",
        gloss:
          "A rule that keeps only the concurrent write with the largest timestamp and discards the rest.",
      },
      {
        term: "Siblings",
        gloss:
          "Versions written without seeing each other, kept side by side instead of discarded. The reader merges them into one.",
      },
      {
        term: "G-Counter",
        gloss:
          "A counter CRDT with one entry per replica, where each replica increments only its own entry. Merge takes the larger count per entry.",
      },
      {
        term: "Strong eventual consistency",
        gloss:
          "A guarantee that replicas which received the same updates, in any order, have the same state, with conflicting updates merged automatically.",
      },
      {
        term: "OR-Set",
        gloss:
          "A set CRDT that tags each add uniquely and removes only the tags it has seen. A concurrent add and remove of the same element ends with the element in the set.",
      },
      {
        term: "Automerge",
        gloss:
          "A library that treats a JSON document as a CRDT. Concurrent changes to lists, text and counters are all kept; concurrent assignments to the same property keep one winner.",
      },
    ],
    chapters: [
      {
        keyword: "Last writer wins",
        title: "Keep the cart with the larger timestamp",
        scene: SCENES.lww,
        body: [
          "Three replicas hold the cart {milk}. Bob adds eggs at r2; Alice, who hasn't seen that write, removes milk at r1. The replicas accept writes without coordinating, then send their state to the others.",
          "This scene and the next three are a simulation model, not a real database. The replicas in this scene store the whole cart as one value and keep only the write with the larger timestamp: **last writer wins**. In this simulation Alice's empty cart, written at 0.5 s, wins, and eggs disappears from every replica.",
        ],
        note: {
          kind: "limit",
          text: "The Redis docs note that if two regions add an element to a set at the same time, LWW keeps only one of them. So what if the replicas kept both concurrent writes?",
        },
      },
      {
        keyword: "Siblings",
        title: "Keep both carts and merge on read",
        scene: SCENES.siblings,
        body: [
          "Versioning writes with a [vector clock](vector-clock) tells two writes that didn't see each other apart, so both can be kept as **siblings**. The encyclopedia entry calls a register that keeps all concurrent writes a multi-value register. In this simulation all three replicas end with two siblings, {milk, eggs} and {}.",
          "Merging the siblings into one is up to the application. The Amazon Dynamo paper merges cart versions so that an add to cart is never lost, but notes that deleted items can resurface. In this simulation Carol merges the siblings by union, and the milk Alice removed comes back.",
        ],
        note: {
          kind: "limit",
          text: "The sibling values alone can't tell whether milk was removed or never there. So what if the data type itself defined the merge?",
        },
      },
      {
        keyword: "G-Counter",
        title: "One entry per replica, merged by the larger count",
        scene: SCENES.counter,
        body: [
          "A **G-Counter** for likes keeps one entry per replica. An increment raises only the replica's own entry, the value is the sum of the entries, and merge takes the larger count per entry. Almeida et al. explain that this merge is commutative, associative and idempotent, so replicas converge despite lost, duplicated and reordered messages.",
          "In this simulation Alice likes twice at r1 and Bob adds 3 at r2. Alice's newer state reaches r3 before her older one, and Bob's state arrives twice, yet every replica ends with r1:2 r2:3, a total of 5. Gomes et al. call the guarantee that replicas with the same updates have the same state, in any order, **strong eventual consistency**, a compromise between strong and [eventual consistency](eventual-consistency).",
        ],
        note: {
          kind: "limit",
          text: "A G-Counter only grows. A PN-Counter handles decrements by counting them in a second G-Counter. So how do you merge a cart that items go into and out of?",
        },
      },
      {
        keyword: "OR-Set",
        title: "Tag every add and remove only what you saw",
        scene: SCENES.orSet,
        body: [
          "An **OR-Set** (observed-remove set) gives each add a unique tag, and a remove turns only the tags its replica has seen into tombstones. An element is in the set while at least one of its tags has no tombstone. Merge is the union of adds and of tombstones.",
          "In this simulation Alice's remove deletes only milk's tag a0, and Bob's eggs stays. Every replica ends with {eggs}, and milk doesn't come back. A concurrent add and remove of the same element ends with the element in the set; the encyclopedia entry calls this add-wins. In the single-node Riak KV 2.2.3 run, Alice removed milk with a context she read before Bob added milk again, and Bob's milk stayed.",
        ],
        note: {
          kind: "cost",
          text: "Tags and tombstones are metadata that stay after a remove. Redis Active-Active collects a tombstone only after every instance has seen the delete. So how do you merge a document that holds a cart, a counter and a title together?",
        },
      },
      {
        keyword: "Automerge",
        title: "Merge an Automerge document in both orders",
        scene: SCENES.automerge,
        body: [
          "**Automerge** is a library that treats a JSON document as a CRDT. This scene was recorded with @automerge/automerge 3.5.0. In replica A, cloned from one document, Alice removed milk, raised likes and plainLikes by 1 twice and set title to Alice. In replica B, Bob added eggs, raised both by 1 three times and set title to Bob.",
          "merge(A, B) and merge(B, A) gave the same value and the same heads, and merging B again left the heads unchanged. The cart became eggs, and likes, a Counter, became 5. The plain number plainLikes was 3, and getConflicts returned both 2 and 3. The title conflicted too, and Bob won with the larger counter in its operation id.",
        ],
        note: {
          kind: "cost",
          text: "Even inside a CRDT some places only pick a winner. The Automerge docs say concurrent updates to the same property have no well-defined resolution. Concurrent increments belong in a type that knows the operation, such as Counter, not in an assigned number.",
        },
      },
    ],
  },
};
