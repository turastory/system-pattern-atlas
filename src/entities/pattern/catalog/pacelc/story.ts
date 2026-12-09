import type { SceneId } from "@/entities/pattern/catalog/pacelc/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/pacelc.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 지연을 고정한 모델 실행이고, 수는 research/verify/pacelc에서 기록한 실행(recordedRuns.ts)입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed model run the chapter's animation replays. */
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
        term: "PACELC",
        gloss:
          "분할(P)이 있으면 가용성(A)과 일관성(C) 사이에서, 그렇지 않으면(E) 지연(L)과 일관성(C) 사이에서 고른다는 Abadi의 정리 방식입니다.",
      },
      {
        term: "비동기 복제",
        gloss: "갱신이 복제본에 전파되기 전에 쓰기를 끝난 것으로 취급하는 복제입니다.",
      },
      {
        term: "리더 읽기",
        gloss: "모든 읽기를 갱신 순서를 정하는 리더에서 처리해 옛 값을 피하는 방법입니다.",
      },
      {
        term: "동기 복제",
        gloss: "리더가 모든 복제본에 갱신이 닿을 때까지 기다린 뒤 쓰기에 응답하는 복제입니다.",
      },
      {
        term: "R + W > N",
        gloss:
          "읽기가 기다리는 복제본 수와 쓰기가 기다리는 복제본 수의 합이 전체 복제본 수보다 커서 둘이 반드시 겹치는 조건입니다.",
        slug: "quorum",
      },
    ],
    chapters: [
      {
        keyword: "PACELC",
        title: "분할이 없을 때도 지연과 일관성 중 고르기",
        scene: "replicate",
        body: [
          "**PACELC**는 Abadi가 2012년 IEEE Computer 글에서 CAP을 고쳐 쓴 표현입니다. 분할(P)이 있으면 가용성(A)과 일관성(C) 사이에서, 그렇지 않으면(E) 지연(L)과 일관성(C) 사이에서 어떻게 고르는지를 묻습니다.",
          "Abadi는 [CAP 정리](cap-theorem)가 분할이 났을 때만 제약을 두므로, 분할이 없을 때 일관성을 낮춘 설계를 CAP 탓으로 보는 것은 잘못이라고 씁니다. 가용성을 높이려면 데이터를 복제해야 하고, 데이터를 복제하는 순간 일관성과 지연 사이의 맞바꿈이 생깁니다. 이 맞바꿈은 WAN으로 복제할 때 커집니다.",
          "이 장면은 모델입니다. 리더 A가 적용한 쓰기는 B에 15 ms, C에 60 ms 뒤에 반영됩니다. 이 지연은 이 항목이 정한 값이고 실제 네트워크를 잰 값이 아닙니다.",
        ],
        note: {
          kind: "limit",
          text: "분할이 없어도 C는 60 ms 동안 옛 값을 들고 있습니다. 그렇다면 쓰기는 언제 응답하고, C 근처 클라이언트는 어디서 읽어야 할까요?",
        },
      },
      {
        keyword: "비동기 복제",
        title: "리더만 반영하고 응답한 뒤 가까운 복제본에서 읽기",
        scene: "asyncNearest",
        body: [
          "**비동기 복제**는 갱신이 복제본에 전파되기 전에 쓰기를 끝난 것으로 취급합니다. Abadi는 어느 노드에서나 읽게 하면 읽기 지연은 훨씬 좋아지지만, 전파 중에는 위치마다 버전이 달라 일관되지 않은 읽기가 생긴다고 씁니다. [읽기 복제본](read-replica)이 이 구성이고, 복제본이 늦는 현상이 [복제 지연](replication-lag)입니다.",
          "기록한 실행은 이 모델의 모든 메시지 지연을 0에서 20%까지 늘려 가며 20초 동안 돌렸습니다. 쓰기는 200 ms마다 A 근처에서, 읽기는 10 ms마다 C 근처에서 보냈습니다. 이 구성에서 쓰기와 읽기 지연의 중앙값은 모두 2.2 ms였고, 읽기 2,000개 중 662개(33.1%)가 이미 응답받은 쓰기를 놓쳤습니다.",
        ],
        note: {
          kind: "limit",
          text: "C는 리더보다 늘 늦게 반영합니다. 그렇다면 읽기를 모두 리더로 보내면 어떨까요?",
        },
      },
      {
        keyword: "리더 읽기",
        title: "모든 읽기를 리더로 보내기",
        scene: "asyncLeader",
        body: [
          "Abadi는 비동기 복제라도 모든 읽기를 리더에서 처리하는 **리더 읽기**라면 일관성은 줄지 않는다고 씁니다. 대신 가까운 복제본을 두고도 먼 리더까지 가야 하고, 리더가 바쁘거나 고장 나면 다른 노드가 대신 답할 수 없습니다.",
          "기록한 실행에서 옛 값 읽기는 0개였습니다. 읽기 지연 중앙값은 131.9 ms였고, 최솟값 120.6 ms도 C와 A 사이 왕복 120 ms 위에 있었습니다.",
        ],
        note: {
          kind: "cost",
          text: "C 근처 클라이언트의 모든 읽기가 WAN을 왕복합니다. 그렇다면 쓰기 쪽에서 기다려서 C가 늘 최신이게 하면 어떨까요?",
        },
      },
      {
        keyword: "동기 복제",
        title: "모든 복제본이 반영한 뒤 응답하기",
        scene: "syncAllNearest",
        body: [
          "**동기 복제**는 리더가 모든 복제본에 갱신이 닿을 때까지 기다린 뒤 응답합니다. Abadi는 이렇게 하면 복제본이 일관되게 남지만, 특히 WAN에서는 메시지를 주고받느라 지연이 늘고 가장 느린 노드에 묶인다고 씁니다.",
          "기록한 실행에서 C의 읽기는 중앙값 2.2 ms로 빠르면서 옛 값이 0개였습니다. 쓰기 지연 중앙값은 132.3 ms였고, 최솟값 123.1 ms는 가장 먼 복제본까지의 왕복과 지역 안 왕복을 더한 하한 122 ms 위에 있었습니다. MySQL Group Replication의 __group_replication_consistency__ = AFTER가 이쪽으로, 쓰기 트랜잭션이 다른 모든 멤버에 적용될 때까지 기다립니다.",
        ],
        note: {
          kind: "cost",
          text: "쓰기마다 가장 먼 복제본을 기다립니다. 그렇다면 일부만 기다리고, 읽기가 그 일부와 겹치게 하면 어떨까요?",
        },
      },
      {
        keyword: "R + W > N",
        title: "일부만 기다리고 읽기와 겹치게 하기",
        scene: "quorum",
        body: [
          "Abadi는 일부 복제본만 동기로 갱신할 때, 읽기가 동기로 갱신된 노드를 적어도 하나 만나면 일관성을 지킬 수 있다고 씁니다. 쿼럼 프로토콜에서 **R + W > N**인 경우이고, 지연은 줄어들 뿐 사라지지 않습니다.",
          "기록한 실행에서 쓰기는 리더와 팔로워 1개(W = 2)를, 읽기는 C와 B 두 곳(R = 2)을 기다려 N = 3을 넘겼습니다. 쓰기 지연 중앙값은 35.1 ms, 읽기는 109.9 ms였고 옛 값은 0개였습니다. 같은 쓰기에 읽기를 C 한 곳에서만 하자(R + W = 3) 읽기는 2.2 ms였지만 2,000개 중 264개(13.2%)가 옛 값이었습니다. [반동기 복제](semi-sync-replication)가 이렇게 일부 복제본만 기다리는 예입니다.",
          "Abadi는 쿼럼 프로토콜만으로는 Gilbert와 Lynch가 정의한 일관성을 다 보장하지 못한다고 덧붙입니다. 이 항목의 검사도 읽기 시작 전에 응답받은 쓰기를 놓쳤는지만 셉니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "PACELC",
        gloss:
          "Abadi's formulation: if there is a partition (P), how does the system trade off availability (A) and consistency (C); else (E), how does it trade off latency (L) and consistency (C)?",
      },
      {
        term: "Asynchronous replication",
        gloss:
          "Replication that treats a write as complete before the update has reached the replicas.",
      },
      {
        term: "Leader reads",
        gloss: "Serving every read at the leader that orders the updates, to avoid stale values.",
      },
      {
        term: "Synchronous replication",
        gloss:
          "Replication in which the leader waits until the update has reached every replica before answering the write.",
      },
      {
        term: "R + W > N",
        gloss:
          "The replicas a read waits for plus the replicas a write waits for exceed the number of replicas, so the two always overlap.",
        slug: "quorum",
      },
    ],
    chapters: [
      {
        keyword: "PACELC",
        title: "Trade latency against consistency even without a partition",
        scene: "replicate",
        body: [
          "**PACELC** is Abadi's rewrite of CAP in a 2012 IEEE Computer article. If there is a partition (P), how does the system trade off availability (A) and consistency (C); else (E), how does it trade off latency (L) and consistency (C)?",
          "Abadi writes that the [CAP theorem](cap-theorem) only constrains a system during a partition, so it is wrong to blame CAP for designs that reduce consistency when there is none. High availability requires replicating data, and as soon as data is replicated a trade-off between consistency and latency arises. It is magnified when data is replicated over a WAN.",
          "This scene is a model. A write the leader A has applied reaches B 15 ms later and C 60 ms later. These delays are values this entry chose, not measurements of a real network.",
        ],
        note: {
          kind: "limit",
          text: "Even with no partition, C holds the old value for 60 ms. So when should the write be acknowledged, and where should a client near C read?",
        },
      },
      {
        keyword: "Asynchronous replication",
        title: "Acknowledge once the leader applies it, read the nearest replica",
        scene: "asyncNearest",
        body: [
          "**Asynchronous replication** treats a write as complete before the update has reached the replicas. Abadi writes that serving reads from any node makes read latency much better, but while updates propagate different locations hold different versions, so reads can be inconsistent. A [read replica](read-replica) works this way, and the delay is [replication lag](replication-lag).",
          "The recorded run replayed this model for 20 simulated seconds, stretching every message's delay by 0 to 20%. Writes came every 200 ms from near A and reads every 10 ms from near C. In this configuration both write and read latency had a median of 2.2 ms, and 662 of 2,000 reads (33.1%) missed a write that had already been acknowledged.",
        ],
        note: {
          kind: "limit",
          text: "C always applies later than the leader. So what if every read went to the leader?",
        },
      },
      {
        keyword: "Leader reads",
        title: "Send every read to the leader",
        scene: "asyncLeader",
        body: [
          "Abadi writes that even with asynchronous replication, routing all reads to the leader keeps consistency intact: **leader reads**. In exchange a read goes to a distant leader even when a replica is close, and if the leader is overloaded or has failed, no other node can serve it.",
          "In the recorded run there were 0 stale reads. Read latency had a median of 131.9 ms, and even the minimum, 120.6 ms, was above the 120 ms round trip between C and A.",
        ],
        note: {
          kind: "cost",
          text: "Every read from near C crosses the WAN and back. So what if the write side waited instead, so that C is always up to date?",
        },
      },
      {
        keyword: "Synchronous replication",
        title: "Acknowledge after every replica has applied it",
        scene: "syncAllNearest",
        body: [
          "With **synchronous replication** the leader waits until the update has reached every replica before answering. Abadi writes that this keeps the replicas consistent, but synchronous messages across independent entities, especially over a WAN, increase latency, and latency is limited by the slowest one.",
          "In the recorded run reads on C stayed fast, with a median of 2.2 ms, and 0 were stale. Write latency had a median of 132.3 ms, and the minimum, 123.1 ms, was above the 122 ms floor of the round trip to the farthest replica plus the round trip within a region. MySQL Group Replication's __group_replication_consistency__ = AFTER is this choice: a read/write transaction waits until its changes are applied on all other members.",
        ],
        note: {
          kind: "cost",
          text: "Every write waits for the farthest replica. So what if writes waited for only some replicas, and reads overlapped with them?",
        },
      },
      {
        keyword: "R + W > N",
        title: "Wait for some replicas, and make reads overlap them",
        scene: "quorum",
        body: [
          "Abadi writes that when only some replicas are updated synchronously, consistency can be preserved if reads reach at least one synchronously updated node, as when **R + W > N** in a quorum protocol. Latency shrinks, but doesn't go away.",
          "In the recorded run writes waited for the leader and one follower (W = 2) and reads for C and B (R = 2), exceeding N = 3. Write latency had a median of 35.1 ms and reads 109.9 ms, with 0 stale reads. With the same writes and reads from C alone (R + W = 3), reads took 2.2 ms but 264 of 2,000 (13.2%) were stale. [Semi-synchronous replication](semi-sync-replication) is one way to wait for only some replicas.",
          "Abadi adds that a quorum protocol alone is not sufficient for consistency as Gilbert and Lynch define it. This entry's check, too, only counts reads that missed a write acknowledged before they began.",
        ],
      },
    ],
  },
};
