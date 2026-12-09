import {
  DEFAULT_PARAMS,
  type Params,
} from "@/entities/pattern/catalog/causal-consistency/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/causal-consistency.tsv (guide.ts와 같은 주장만 씁니다)
// 마지막 장면은 research/verify/causal-consistency에서 MongoDB로 기록한 실행이고, 나머지는 모델입니다.

/** A model run of the causal store, or the recorded MongoDB session run. */
export type StoryScene = Params | "mongo";

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: StoryScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  inTime: { ...DEFAULT_PARAMS, checkDependencies: false, slowPost: false },
  onArrival: { ...DEFAULT_PARAMS, checkDependencies: false },
  held: DEFAULT_PARAMS,
  concurrent: { ...DEFAULT_PARAMS, scenario: "concurrent", conflict: "arrival-order" },
  converged: { ...DEFAULT_PARAMS, scenario: "concurrent" },
  mongo: "mongo",
} as const satisfies Record<string, StoryScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "잠재적 인과 관계",
        gloss:
          "같은 흐름에서 앞선 연산, 읽은 값을 쓴 쓰기, 그리고 이 둘을 이어 붙인 관계입니다. 한 연산이 다른 연산에 영향을 줄 수 있었는지를 나타냅니다.",
      },
      {
        term: "인과적 일관성",
        gloss: "인과 관계가 있는 연산을 모든 프로세스가 같은 순서로 보게 하는 일관성 모델입니다.",
      },
      {
        term: "의존성 목록",
        gloss:
          "쓰기에 붙여 보내는, 그 쓰기보다 먼저 보여야 할 쓰기들의 목록입니다. 받는 복제본은 목록이 채워질 때까지 쓰기를 보류합니다.",
      },
      {
        term: "동시 쓰기",
        gloss:
          "서로를 보지 못한 채 같은 키에 한 쓰기입니다. 인과적 일관성은 이 둘의 순서를 정하지 않습니다.",
      },
      {
        term: "causal+",
        gloss:
          "인과적 일관성에 수렴하는 충돌 처리를 더한 모델입니다. 모든 복제본이 동시 쓰기를 같은 규칙으로 처리해 같은 값이 됩니다.",
      },
      {
        term: "인과적 세션",
        gloss:
          "MongoDB에서 읽기와 쓰기에 operationTime과 clusterTime을 실어 보내, 다른 멤버에서도 앞선 연산 이후 상태를 읽게 하는 세션입니다.",
      },
    ],
    chapters: [
      {
        keyword: "잠재적 인과 관계",
        title: "질문을 읽고 쓴 답글",
        scene: SCENES.inTime,
        body: [
          "Alice가 r1에 질문을 쓰고, Bob이 r2에서 그 질문을 읽은 뒤 답글을 씁니다. COPS 논문은 **잠재적 인과 관계**를 세 규칙으로 정의합니다. 같은 흐름에서 앞선 연산, 읽은 값을 쓴 쓰기, 그리고 둘을 이어 붙인 관계입니다. Bob이 질문을 읽었으므로 답글은 질문에 의존합니다.",
          "이 장면부터 다섯 장면은 실제 DB가 아니라 시뮬레이션 모델입니다. 이 장면의 복제본은 받은 쓰기를 도착하는 대로 적용해, [최종 일관성](eventual-consistency)만 지키는 저장소와 같습니다. 이 시뮬레이션에서 질문이 r3에 먼저 도착하므로 Carol은 질문과 답글을 차례로 봅니다.",
        ],
        note: {
          kind: "limit",
          text: "복제본은 쓰기가 무엇에 의존하는지 모르고, 순서는 우연히 맞았을 뿐입니다. 그렇다면 질문이 r3에 늦게 도착하면 어떻게 될까요?",
        },
      },
      {
        keyword: "인과적 일관성",
        title: "질문보다 먼저 보이는 답글",
        scene: SCENES.onArrival,
        body: [
          "이 장면에서는 질문이 r3에 답글보다 늦게 도착합니다. 이 시뮬레이션에서 2.4초에 Carol이 r3에서 읽으면 질문 없이 답글만 봅니다.",
          "**인과적 일관성**은 인과 관계가 있는 연산을 모든 프로세스가 같은 순서로 보게 합니다. COPS 논문은 사진을 올린 뒤 앨범에 그 사진의 참조를 넣는 예를 듭니다. 인과적 일관성에서는 참조만 보이고 사진은 없는 상태를 볼 수 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "도착 순서는 네트워크가 정하므로 복제본이 순서를 따로 지켜야 합니다. 그렇다면 각 쓰기가 무엇에 의존하는지 함께 보내면 어떨까요?",
        },
      },
      {
        keyword: "의존성 목록",
        title: "의존하는 쓰기가 올 때까지 보류하기",
        scene: SCENES.held,
        body: [
          "COPS의 클라이언트 라이브러리는 세션에서 읽거나 쓴 값을 컨텍스트로 들고 있다가, 다음 쓰기에 **의존성 목록**으로 붙여 보냅니다. 다른 데이터센터의 노드는 그 의존성이 로컬 클러스터에 반영될 때까지 기다린 뒤 쓰기를 커밋합니다. COPS 이전 시스템들은 복제본의 로그에 버전 벡터를 붙여 잠재적 인과 관계를 세우고 동시 연산을 찾았습니다.",
          "이 시뮬레이션에서 답글은 2.0초에 r3에 도착해 질문이 오는 3.0초까지 대기합니다. 2.4초에 Carol은 둘 다 보지 못하고, 3.5초에는 둘 다 봅니다. 질문 없는 답글은 한 번도 보이지 않습니다.",
        ],
        note: {
          kind: "cost",
          text: "쓰기마다 의존성을 싣고 확인해야 하며, 이미 도착한 쓰기도 늦게 보입니다. COPS는 가장 가까운 의존성만 확인해 이 비용을 줄입니다. 그렇다면 서로를 모르고 같은 키에 쓴 두 쓰기는 어떤 순서로 보일까요?",
        },
      },
      {
        keyword: "동시 쓰기",
        title: "순서가 정해지지 않은 동시 쓰기",
        scene: SCENES.concurrent,
        body: [
          "Alice는 r1에서 제목을 a로, Bob은 r2에서 b로 바꿉니다. 둘은 서로의 쓰기를 읽지 않았으므로 **동시 쓰기**이고, 인과적 일관성은 둘의 순서를 정하지 않습니다.",
          "이 장면의 복제본은 늦게 도착한 쓰기로 덮어씁니다. 이 시뮬레이션에서 r1과 r3는 b, r2는 a로 끝납니다. COPS 논문은 put(x,1)과 put(x,2)가 충돌하면 한 복제본은 영원히 1을, 다른 복제본은 영원히 2를 돌려줄 수 있다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "인과적 일관성만으로는 복제본이 영원히 갈라질 수 있습니다. 그렇다면 모든 복제본이 같은 규칙으로 하나를 고르면 어떨까요?",
        },
      },
      {
        keyword: "causal+",
        title: "같은 규칙으로 수렴하기",
        scene: SCENES.converged,
        body: [
          "COPS 논문은 인과적 일관성에 수렴하는 충돌 처리를 더한 모델을 **causal+**라고 불렀습니다. 모든 복제본이 충돌하는 쓰기를 같은 처리 함수로 다루고, 이 함수는 결합 법칙과 교환 법칙을 만족해야 합니다.",
          "흔한 규칙은 마지막 쓰기 승리입니다. COPS는 [램포트 타임스탬프](lamport-clock)(카운터, 노드 ID)로 버전을 매겨 기본으로 이 규칙을 씁니다. 이 시뮬레이션에서 두 쓰기의 카운터가 같아 노드 이름이 큰 r2의 b가 이기고, 세 복제본이 모두 b가 됩니다.",
        ],
        note: {
          kind: "cost",
          text: "마지막 쓰기 승리는 한쪽 쓰기를 버립니다. 두 사람이 같은 장바구니에 동시에 넣은 물건을 모두 남겨야 하면 따로 충돌을 해결하는 절차가 필요합니다. 지금까지는 클라이언트가 한 복제본에만 붙어 있었습니다. 그렇다면 다른 복제본에서 읽으면 어떻게 될까요?",
        },
      },
      {
        keyword: "인과적 세션",
        title: "뒤처진 멤버에서 자기 답글 기다리기",
        scene: SCENES.mongo,
        body: [
          "MongoDB의 **인과적 세션**은 [자기 쓰기 읽기](read-your-writes), [단조 읽기](monotonic-reads), 단조 쓰기, 쓰기 뒤 읽기를 보장합니다. 읽기와 쓰기에 read concern과 write concern majority를 써야 장애 중에도 네 보장이 모두 지켜집니다. 드라이버는 세션의 읽기에 afterClusterTime을 넣고, 멤버의 oplog가 그 시간에 이르지 않았으면 기다립니다.",
          "이 장면은 mongo:8.0 멤버 셋으로 기록한 실행입니다. m3를 db.fsyncLock()으로 멈춘 뒤 Bob이 답글을 쓰고 m1과 m2가 확인했습니다. 세션 없이 m3에서 읽으면 바로 답했지만 답글이 없었습니다. 세션으로 읽으면 maxTimeMS 2000에서는 시간 초과로 실패했고, 10000으로 기다리는 중 m3를 풀자 답글을 돌려줬습니다. 단계마다 mongosh를 새로 띄워, 세션의 operationTime과 clusterTime은 advanceOperationTime과 advanceClusterTime으로 넘겼습니다. 기록된 시간에는 단계마다 mongosh 기동 약 0.3초가 들어 있습니다.",
        ],
        note: {
          kind: "cost",
          text: "Jepsen은 인과적 일관성이 sticky 가용하다고 정리합니다. 같은 서버에 붙어 있는 클라이언트는 분할 중에도 답을 받지만, 뒤처진 서버로 옮기면 기다리거나 실패합니다. 분할 중 일부 노드가 답하지 못하는 [선형화 가능성](linearizability)보다 약하고, 그만큼 가용합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Potential causality",
        gloss:
          "An earlier operation in the same thread, the write whose value a read returned, and chains of the two. It says whether one operation could have influenced another.",
      },
      {
        term: "Causal consistency",
        gloss:
          "A consistency model where causally related operations appear in the same order on all processes.",
      },
      {
        term: "Dependency list",
        gloss:
          "The writes sent along with a write that must become visible before it. A receiving replica holds the write back until the list is satisfied.",
      },
      {
        term: "Concurrent writes",
        gloss:
          "Writes to the same key made without seeing each other. Causal consistency doesn't order them.",
      },
      {
        term: "causal+",
        gloss:
          "Causal consistency with convergent conflict handling: every replica handles concurrent writes with the same rule and ends with the same value.",
      },
      {
        term: "Causally consistent session",
        gloss:
          "A MongoDB session that carries operationTime and clusterTime with each operation, so a read on another member sees the state after the session's earlier operations.",
      },
    ],
    chapters: [
      {
        keyword: "Potential causality",
        title: "A reply written after reading the question",
        scene: SCENES.inTime,
        body: [
          "Alice writes a question at r1; Bob reads it at r2, then writes a reply. The COPS paper defines **potential causality** with three rules: an earlier operation in the same thread of execution, the write whose value a read returned (gets from), and transitivity. Bob read the question, so the reply depends on it.",
          "This scene and the next four are a simulation model, not a real database. The replicas in this scene apply writes as they arrive, like a store that only keeps [eventual consistency](eventual-consistency). In this simulation the question reaches r3 first, so Carol sees the question, then the reply.",
        ],
        note: {
          kind: "limit",
          text: "The replicas don't know what a write depends on; the order was right by chance. So what if the question reaches r3 late?",
        },
      },
      {
        keyword: "Causal consistency",
        title: "The reply shows up before the question",
        scene: SCENES.onArrival,
        body: [
          "In this scene the question reaches r3 after the reply. In this simulation, when Carol reads at r3 at 2.4 s, she sees the reply without the question.",
          "**Causal consistency** means causally related operations appear in the same order on all processes. The COPS paper's example is a user who uploads a picture and then adds a reference to it to an album. Under causal consistency nobody sees the reference without the picture.",
        ],
        note: {
          kind: "limit",
          text: "The network decides the arrival order, so the replicas have to keep the order themselves. So what if each write carried what it depends on?",
        },
      },
      {
        keyword: "Dependency list",
        title: "Hold a write back until its dependencies arrive",
        scene: SCENES.held,
        body: [
          "The COPS client library keeps the values a session read or wrote as its context and sends them with the next write as its **dependency list**. Nodes in other datacenters wait until those dependencies are satisfied in their local cluster before committing the write. Systems before COPS marked each replica's log with version vectors to establish potential causality and detect concurrent operations.",
          "In this simulation the reply reaches r3 at 2.0 s and waits there until the question arrives at 3.0 s. At 2.4 s Carol sees neither, and at 3.5 s both. The reply never shows up without the question.",
        ],
        note: {
          kind: "cost",
          text: "Every write carries and checks its dependencies, and a write that has already arrived becomes visible later. COPS checks only the nearest dependencies to cut this cost. So in what order do two writes to the same key, made without knowing each other, show up?",
        },
      },
      {
        keyword: "Concurrent writes",
        title: "Concurrent writes have no order",
        scene: SCENES.concurrent,
        body: [
          "Alice sets the title to a at r1 and Bob sets it to b at r2. Neither read the other's write, so these are **concurrent writes**, and causal consistency leaves their order open.",
          "The replicas in this scene overwrite with whichever write arrives later. In this simulation r1 and r3 end with b, r2 with a. The COPS paper explains that if put(x,1) and put(x,2) conflict, one replica may return 1 forever and another 2 forever.",
        ],
        note: {
          kind: "limit",
          text: "Causal consistency alone lets replicas diverge forever. So what if every replica picked one write with the same rule?",
        },
      },
      {
        keyword: "causal+",
        title: "Converge with the same rule",
        scene: SCENES.converged,
        body: [
          "The COPS paper calls causal consistency with convergent conflict handling **causal+**. Every replica handles conflicting writes with the same handler function, which must be associative and commutative.",
          "A common rule is last writer wins. COPS versions writes with [Lamport timestamps](lamport-clock) (counter, node id) and uses this rule by default. In this simulation both writes have the same counter, so b from r2, the larger node name, wins and all three replicas end with b.",
        ],
        note: {
          kind: "cost",
          text: "Last writer wins throws one write away. If two people add items to the same cart at once and both items must stay, a separate conflict resolution step is needed. So far each client stayed on one replica. So what happens when it reads from another?",
        },
      },
      {
        keyword: "Causally consistent session",
        title: "Wait on a lagging member for your own reply",
        scene: SCENES.mongo,
        body: [
          "A MongoDB **causally consistent session** gives [read your writes](read-your-writes), [monotonic reads](monotonic-reads), monotonic writes and writes follow reads. Reads and writes need read concern and write concern majority for all four to hold even during failures. The driver adds afterClusterTime to the session's reads, and a member whose oplog has not reached that time waits.",
          "This scene was recorded on three mongo:8.0 members. With m3 stopped by db.fsyncLock(), Bob wrote a reply that m1 and m2 acknowledged. A read on m3 without a session answered at once, without the reply. In the session, the read with maxTimeMS 2000 failed on the time limit, and the read with 10000 returned the reply after m3 was unlocked during its wait. Each step started a new mongosh, so the session's operationTime and clusterTime were carried over with advanceOperationTime and advanceClusterTime. The recorded times include about 0.3 s of mongosh startup per step.",
        ],
        note: {
          kind: "cost",
          text: "Jepsen notes that causal consistency is sticky available: a client that stays on the same server gets answers during a partition, but one that moves to a lagging server waits or fails. It is weaker than [linearizability](linearizability), where some nodes can't answer during a partition, and more available for it.",
        },
      },
    ],
  },
};
