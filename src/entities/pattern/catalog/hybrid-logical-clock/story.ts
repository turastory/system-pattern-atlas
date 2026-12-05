import {
  DEFAULT_PARAMS,
  type Params,
} from "@/entities/pattern/catalog/hybrid-logical-clock/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/hybrid-logical-clock.tsv (guide.ts와 같은 주장만 씁니다)
// 마지막 장면은 research/verify/hybrid-logical-clock에서 CockroachDB로 기록한 실행이고, 나머지는 모델입니다.

/** A model run of the three clocks, or the recorded CockroachDB run. */
export type StoryScene = Params | "crdb";

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: StoryScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  physical: { ...DEFAULT_PARAMS, mode: "physical" },
  lamport: { ...DEFAULT_PARAMS, mode: "lamport" },
  hlc: DEFAULT_PARAMS,
  refused: { ...DEFAULT_PARAMS, scenario: "fastClock", maxOffset: 250 },
  crdb: "crdb",
} as const satisfies Record<string, StoryScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "시계 오차",
        gloss: "노드마다 물리 시계가 서로 다른 시각을 가리키는 차이입니다.",
        slug: "clock-skew",
      },
      {
        term: "램포트 시계",
        slug: "lamport-clock",
        gloss:
          "사건마다 카운터를 올리고 받은 메시지의 값보다 크게 맞춰, 앞선 사건이 작은 값을 받게 하는 논리 시계입니다.",
      },
      {
        term: "HLC 타임스탬프",
        gloss:
          "가장 큰 물리 시각 l과, 같은 l 안에서 일어난 사건 수 c로 이뤄진 값입니다. l을 먼저, c를 다음으로 비교합니다.",
      },
      {
        term: "최대 시계 오차",
        gloss:
          "클러스터가 허용하는 노드 사이 시계 차이의 상한입니다. CockroachDB의 기본값은 500ms입니다.",
      },
      {
        term: "불확실성 구간",
        gloss:
          "트랜잭션 타임스탬프부터 최대 시계 오차를 더한 시각까지의 구간입니다. 이 안의 값은 읽기보다 먼저 쓰였는지 알 수 없습니다.",
      },
      {
        term: "AS OF SYSTEM TIME",
        gloss:
          "CockroachDB에서 주어진 시각의 데이터를 읽는 절입니다. HLC 타임스탬프를 DECIMAL로 받습니다.",
      },
    ],
    chapters: [
      {
        keyword: "시계 오차",
        title: "각 노드의 시계로 사건 찍기",
        scene: SCENES.physical,
        body: [
          "가장 단순한 방법은 사건마다 그 노드의 물리 시계 값을 붙이는 것입니다. 노드 시계는 NTP로 맞추지만 똑같이 맞출 수는 없고, 이 차이를 **시계 오차**라고 합니다. HLC 논문은 NTP가 공용 인터넷에서 보통 수십 ms 안으로 맞추지만, 비대칭 경로나 혼잡 때문에 100ms 넘게 틀리기도 한다고 설명합니다.",
          "이 장면부터 네 장면은 실제 DB가 아니라 시뮬레이션 모델입니다. 이 장면에서 B의 시계는 40만큼 늦습니다. 이 시뮬레이션에서 A가 시계 120에 보낸 m1을 B는 시계 110에 받아, 받은 사건이 보낸 사건보다 작은 값을 받습니다.",
        ],
        note: {
          kind: "limit",
          text: "물리 시계 값만으로는 결과가 원인보다 앞선 것처럼 보일 수 있습니다. HLC 논문은 윤초와 시계 조정 때문에 값이 뒤로 가기도 한다고 지적합니다. 그렇다면 시계를 버리고 사건 순서만 세면 어떨까요? 이 아이디어가 **램포트 시계**입니다.",
        },
      },
      {
        keyword: "램포트 시계",
        title: "카운터로 순서만 세기",
        scene: SCENES.lamport,
        body: [
          "**램포트 시계**는 노드마다 카운터를 두고 사건 사이마다 올립니다. 메시지에는 보낼 때의 카운터를 싣고, 받은 노드는 자기 카운터를 그 값보다 크게 맞춥니다. 램포트의 1978년 논문은 이 두 규칙으로, a가 b보다 먼저 일어났으면 C(a)가 C(b)보다 작다는 시계 조건을 지킵니다.",
          "이 시뮬레이션에서 B는 m1을 받아 3을 매기고, 이 값은 보낸 사건의 2보다 큽니다. 그런데 C의 c1은 A가 m1을 보낸 뒤에 일어났는데도 1을 받습니다.",
        ],
        note: {
          kind: "limit",
          text: "카운터 값은 물리 시각과 관계가 없습니다. HLC 논문은 논리 시계로는 물리 시각을 기준으로 사건을 찾을 수 없다고 지적합니다. 그렇다면 물리 시각을 그대로 쓰되, 시계가 뒤처질 때만 카운터를 보태면 어떨까요?",
        },
      },
      {
        keyword: "HLC 타임스탬프",
        title: "물리 시각에 카운터 보태기",
        scene: SCENES.hlc,
        body: [
          "**HLC 타임스탬프**는 (l, c) 두 값입니다. l은 그 노드가 읽거나 전해 들은 가장 큰 물리 시각이고, c는 같은 l 안에서 일어난 사건을 셉니다. 사건이 생기면 l을 자기 시계, 지금의 l, 받은 메시지의 l 가운데 가장 큰 값으로 올립니다. l이 지금의 l이나 받은 l과 같으면 c를 그 c보다 1 크게 매기고, 자기 시계에서 왔으면 c를 0으로 되돌립니다.",
          "이 시뮬레이션에서 B는 시계가 110일 때 120,0이 찍힌 m1을 받아 120,1을 매깁니다. B의 다음 사건에서는 시계 135가 l을 넘었으므로 135,0으로 돌아갑니다. HLC 논문은 앞선 사건이 늘 더 작은 (l, c)를 받고, l이 물리 시계보다 시계 동기화 오차 ε 넘게 앞서지 않는다고 증명합니다.",
        ],
        note: {
          kind: "cost",
          text: "이 경계는 모든 시계가 ε 안에서 맞는다는 가정에 기댑니다. 그렇다면 한 노드의 시계가 크게 앞서 있으면 어떻게 될까요?",
        },
      },
      {
        keyword: "최대 시계 오차",
        title: "너무 앞선 타임스탬프 거부하기",
        scene: SCENES.refused,
        body: [
          "이 장면에서 C의 시계는 300만큼 빠릅니다. C가 보낸 m3에는 420이 찍혀 있고, A가 받을 때 A의 시계는 150입니다. 검사 없이 받으면 A의 l은 420으로 끌려갑니다. 이 시뮬레이션에서는 A의 다음 사건도 420,2를 받아, l이 A의 시계보다 220 앞섭니다.",
          "이를 막으려고 **최대 시계 오차**를 정해 두고 그보다 앞선 메시지를 받지 않습니다. HLC 논문은 l을 물리 시계에서 너무 멀리 떨어뜨리는 메시지를 무시합니다. CockroachDB는 기본 500ms의 최대 오차를 두고, 다른 노드 절반 이상과 그 80% 넘게 어긋난 노드는 스스로 종료합니다. 이 시뮬레이션에서 maxOffset을 250으로 두면 A는 m3를 거부합니다.",
        ],
        note: {
          kind: "cost",
          text: "최대 오차는 읽기에도 비용을 남깁니다. CockroachDB는 트랜잭션 타임스탬프부터 최대 오차를 더한 시각까지를 **불확실성 구간**으로 두고, 이 구간 안의 값을 만나면 타임스탬프를 올려 다시 시작합니다. 문서는 이 오차를 넘으면 단일 키 [선형화 가능성](linearizability)이 깨질 수 있다고 경고합니다. 그렇다면 실제 DB에서 HLC 타임스탬프는 어떻게 보일까요?",
        },
      },
      {
        keyword: "AS OF SYSTEM TIME",
        title: "같은 벽시계 값을 논리 성분으로 가르기",
        scene: SCENES.crdb,
        body: [
          "이 장면은 CockroachDB v25.4.22 노드 하나로 기록한 실행입니다. CockroachDB는 HLC 타임스탬프를 나노초 단위 벽시계 값, 점, 10자리 논리 카운터로 표시합니다. s2가 먼저 트랜잭션을 시작하고, 뒤에 시작한 s1이 행 a를 읽은 뒤 cluster_logical_timestamp()로 자기 타임스탬프를 확인했습니다.",
          "이어서 s2가 행 a에 쓰자, 기록된 커밋 타임스탬프는 s1과 벽시계 값이 같고 논리 카운터만 0에서 1로 올랐습니다. CockroachDB 문서는 나중 읽기를 만난 낮은 타임스탬프의 쓰기를 __타임스탬프 캐시__로 처리한다고 설명합니다. **AS OF SYSTEM TIME**으로 두 타임스탬프에서 읽자 각각 early와 late가 나왔습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Clock skew",
        gloss: "The difference between the times that nodes' physical clocks show.",
        slug: "clock-skew",
      },
      {
        term: "Lamport clock",
        slug: "lamport-clock",
        gloss:
          "A logical clock that increments a counter per event and moves past the counter in each received message, so earlier events get smaller values.",
      },
      {
        term: "HLC timestamp",
        gloss:
          "A pair of l, the largest physical time heard of, and c, the number of events at that l. Compared by l first, then c.",
      },
      {
        term: "Maximum clock offset",
        gloss:
          "The largest clock difference between nodes that a cluster tolerates. CockroachDB's default is 500ms.",
      },
      {
        term: "Uncertainty interval",
        gloss:
          "The span from a transaction's timestamp to that timestamp plus the maximum clock offset. A value in it may or may not have been written before the read.",
      },
      {
        term: "AS OF SYSTEM TIME",
        gloss:
          "A CockroachDB clause that reads data as of a given time. It takes an HLC timestamp as a DECIMAL.",
      },
    ],
    chapters: [
      {
        keyword: "Clock skew",
        title: "Stamp events with each node's clock",
        scene: SCENES.physical,
        body: [
          "The simplest way is to stamp each event with the node's physical clock. Nodes synchronize their clocks with NTP, but never exactly, and the difference is called **clock skew**. The HLC paper notes that NTP usually keeps time within tens of milliseconds over the public Internet, but asymmetric routes and congestion can cause errors of 100 ms or more.",
          "This scene and the next three are a simulation model, not a real database. In this scene B's clock is 40 behind. In this simulation A sends m1 at clock 120 and B receives it at clock 110, so the receive gets a smaller stamp than the send.",
        ],
        note: {
          kind: "limit",
          text: "With physical clock values alone, an effect can look earlier than its cause. The HLC paper adds that leap seconds and clock adjustments can make timestamps go backwards. So what if we drop the clock and only count events? That idea is the **Lamport clock**.",
        },
      },
      {
        keyword: "Lamport clock",
        title: "Count events, not time",
        scene: SCENES.lamport,
        body: [
          "A **Lamport clock** keeps a counter per node and increments it between events. A message carries the counter at sending, and the receiver sets its own counter greater than that. Lamport's 1978 paper uses these two rules to keep the Clock Condition: if a happened before b, C(a) is less than C(b).",
          "In this simulation B stamps the receive of m1 with 3, above the send's 2. Yet C's event c1 gets 1, although it happened after A sent m1.",
        ],
        note: {
          kind: "limit",
          text: "The counter has no relation to physical time. The HLC paper points out that with logical clocks it is not possible to query events in relation to physical time. So what if we keep physical time and add a counter only when the clock falls behind?",
        },
      },
      {
        keyword: "HLC timestamp",
        title: "Add a counter to physical time",
        scene: SCENES.hlc,
        body: [
          "An **HLC timestamp** is two values (l, c). l is the largest physical time the node has read or heard of, and c counts events at that l. On each event l becomes the largest of the node's clock, its current l and a received message's l. If l equals the current l or the received l, c becomes one more than that c; if l came from the clock, c goes back to 0.",
          "In this simulation B's clock reads 110 when m1 arrives stamped 120,0, so B stamps the receive 120,1. B's next event starts over at 135,0, because its clock 135 has passed l. The HLC paper proves that an earlier event always gets a smaller (l, c), and that l is never more than the clock synchronization uncertainty ε ahead of the physical clock.",
        ],
        note: {
          kind: "cost",
          text: "That bound assumes every clock stays within ε. So what happens when one node's clock is far ahead?",
        },
      },
      {
        keyword: "Maximum clock offset",
        title: "Refuse a timestamp that is too far ahead",
        scene: SCENES.refused,
        body: [
          "In this scene C's clock is 300 fast. m3 from C carries 420, and A's clock reads 150 when it arrives. Without a check, A's l is dragged to 420. In this simulation A's next event is stamped 420,2, with l 220 ahead of A's clock.",
          "To prevent this, the cluster sets a **maximum clock offset** and refuses messages further ahead than that. The HLC paper ignores messages that would push l too far from the physical clock. CockroachDB uses a 500ms maximum offset by default, and a node out of sync with at least half of the other nodes by 80% of it shuts itself down. In this simulation, with maxOffset 250, A refuses m3.",
        ],
        note: {
          kind: "cost",
          text: "The maximum offset costs reads too. CockroachDB treats the span from a transaction's timestamp to that timestamp plus the maximum offset as the **uncertainty interval**, and restarts with a higher timestamp when it meets a value inside it. Its docs warn that skew beyond the offset can break single-key [linearizability](linearizability). So what does an HLC timestamp look like in a real database?",
        },
      },
      {
        keyword: "AS OF SYSTEM TIME",
        title: "Tell apart one wall time by the logical part",
        scene: SCENES.crdb,
        body: [
          "This scene was recorded on one CockroachDB v25.4.22 node. CockroachDB prints an HLC timestamp as the wall time in nanoseconds, a dot, and a 10-digit logical counter. s2 started its transaction first; s1 started later, read row a, and got its own timestamp from cluster_logical_timestamp().",
          "When s2 then wrote row a, the recorded commit timestamp had the same wall time as s1's, with the logical counter raised from 0 to 1. CockroachDB's docs say a write with a lower timestamp that meets a later read is handled through the __timestamp cache__. Reading **AS OF SYSTEM TIME** at the two timestamps returned early and late.",
        ],
      },
    ],
  },
};
