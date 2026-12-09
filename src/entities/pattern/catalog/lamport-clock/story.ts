import { DEFAULT_PARAMS, type Params } from "@/entities/pattern/catalog/lamport-clock/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/lamport-clock.tsv (guide.ts와 같은 주장만 씁니다)
// 마지막 장면은 research/verify/lamport-clock에서 MongoDB로 기록한 실행이고, 나머지는 모델입니다.

/** A model run of the Lamport clock, or the recorded MongoDB cluster time run. */
export type StoryScene = Params | "mongo";

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: StoryScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  physical: { ...DEFAULT_PARAMS, clock: "physical" },
  happenedBefore: { ...DEFAULT_PARAMS, clock: "none", highlight: ["a", "g"] },
  lamport: { ...DEFAULT_PARAMS, highlight: ["a", "g"] },
  total: { ...DEFAULT_PARAMS, showOrder: true },
  phone: { ...DEFAULT_PARAMS, scenario: "phone", showOrder: true, highlight: ["A"] },
  mongo: "mongo",
} as const satisfies Record<string, StoryScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "happened-before",
        gloss:
          "같은 프로세스에서 앞선 사건, 메시지를 보낸 사건과 받은 사건, 그리고 이 둘을 이어 붙인 관계입니다. 어느 쪽으로도 이어지지 않은 두 사건은 동시입니다.",
      },
      {
        term: "램포트 시계",
        gloss:
          "사건마다 카운터를 올리고, 메시지를 받으면 실린 값보다 크게 맞추는 논리 시계입니다. a가 b보다 먼저 일어났으면 C(a) < C(b)가 됩니다.",
      },
      {
        term: "전체 순서",
        gloss:
          "카운터가 같으면 프로세스 이름으로 정해, 모든 사건을 한 줄로 세운 순서입니다. 모든 프로세스가 같은 순서를 계산합니다.",
      },
      {
        term: "벡터 시계",
        gloss: "노드마다 카운터를 하나씩 둬 두 사건이 인과 순서인지 동시인지 가리는 시계입니다.",
        slug: "vector-clock",
      },
      {
        term: "클러스터 시간",
        gloss:
          "MongoDB가 연산마다 매기는 (초, 증가값) 시각입니다. 램포트 논리 시계를 바탕으로 한 하이브리드 논리 시계입니다.",
      },
    ],
    chapters: [
      {
        keyword: "물리 시계",
        title: "벽시계 시각으로 순서 매기기",
        scene: SCENES.physical,
        body: [
          "가장 단순한 방법은 사건마다 그 노드의 벽시계 시각을 적는 것입니다. 이 장면부터 다섯 장면은 실제 시스템이 아니라 시뮬레이션 모델입니다. 이 시뮬레이션에서 P2의 시계는 1.2초 늦습니다.",
          "이 시뮬레이션에서 P1이 2900에 보낸 m1을 P2는 2600에 받았다고 적습니다. 받은 사건이 보낸 사건보다 앞선 시각을 받았습니다. 램포트는 실제 시계가 완벽히 정확하지 않고 정확한 물리 시각을 지키지 못한다고 지적합니다.",
        ],
        note: {
          kind: "limit",
          text: "시계가 어긋나면 원인보다 결과가 앞서 보입니다. 그렇다면 시각 대신 사건 사이의 관계만으로 순서를 정의하면 어떨까요?",
        },
      },
      {
        keyword: "happened-before",
        title: "메시지로 이어진 사건만 순서 정하기",
        scene: SCENES.happenedBefore,
        body: [
          "램포트는 **happened-before** 관계를 세 규칙으로 정의합니다. 같은 프로세스에서 앞선 사건은 뒤 사건보다 먼저 일어났고, 메시지를 보낸 사건은 받은 사건보다 먼저 일어났으며, 이 둘은 이어 붙일 수 있습니다. a에서 b로 갈 수 있다는 것은 a가 b에 인과적으로 영향을 줄 수 있었다는 뜻입니다.",
          "어느 쪽으로도 이어지지 않은 두 사건은 동시입니다. 이 장면의 a와 g는 서로 닿는 메시지가 없어 동시입니다. 이 관계는 부분 순서라서 어떤 두 사건은 순서를 정할 수 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "관계를 알려면 전체 실행 기록을 봐야 합니다. 그렇다면 각 프로세스가 사건마다 이 관계를 거스르지 않는 숫자를 직접 매기면 어떨까요?",
        },
      },
      {
        keyword: "램포트 시계",
        title: "카운터를 올리고 받은 값보다 크게 맞추기",
        scene: SCENES.lamport,
        body: [
          "**램포트 시계**는 규칙 두 개로 됩니다. 프로세스는 사건과 사건 사이에 카운터를 올립니다. 메시지에는 보낸 시점의 카운터를 싣고, 받는 쪽은 카운터를 자기 값 이상이면서 실린 값보다 크게 맞춥니다. 그러면 a가 b보다 먼저 일어났을 때 항상 C(a) < C(b)입니다.",
          "이 시뮬레이션에서 P2는 카운터 1일 때 2가 실린 m1을 받아 3으로 건너뜁니다. P3도 4가 실린 m2를 받아 3에서 5로 건너뜁니다. 이 숫자는 실제 시각과 관계가 없고 카운터만으로 구현할 수 있습니다.",
        ],
        note: {
          kind: "cost",
          text: "거꾸로는 성립하지 않습니다. 이 시뮬레이션에서 a는 1, g는 3이지만 둘은 동시입니다. 두 사건이 동시인지 가려야 하면 **벡터 시계**가 필요합니다. 그렇다면 이 카운터로 모든 사건을 한 줄로 세울 수는 있을까요?",
        },
      },
      {
        keyword: "전체 순서",
        title: "카운터가 같으면 프로세스 이름으로 정하기",
        scene: SCENES.total,
        body: [
          "사건을 카운터 순서로 세우고, 카운터가 같으면 프로세스 사이에 정한 임의의 순서로 정하면 **전체 순서**가 됩니다. 이 순서는 happened-before를 거스르지 않습니다. 이 시뮬레이션에서 카운터 1인 a, x, e는 P1, P2, P3 순서로 섭니다.",
          "램포트는 이 순서로 요청을 정렬해 중앙 조정자 없이 상호 배제를 풉니다. 각 프로세스가 모든 명령을 같은 순서로 실행하는 상태 기계로 일반화할 수 있습니다. COPS는 버전 번호의 상위 비트를 램포트 시계로, 하위 비트를 노드 ID로 채워 동시 쓰기에서 하나를 고릅니다.",
        ],
        note: {
          kind: "limit",
          text: "시스템은 자기가 주고받은 메시지만 압니다. 그렇다면 사용자가 시스템 밖에서 전화로 순서를 이으면 어떻게 될까요?",
        },
      },
      {
        keyword: "외부 사건",
        title: "시스템 밖 전화가 뒤집은 순서",
        scene: SCENES.phone,
        body: [
          "램포트의 논문은 이런 예를 듭니다. 한 사람이 컴퓨터 A에서 요청 A를 보내고, 다른 도시의 친구에게 전화해 컴퓨터 B에서 요청 B를 보내게 합니다. 요청 B가 더 작은 타임스탬프를 받아 A보다 앞에 정렬될 수 있습니다.",
          "이 시뮬레이션에서 P1은 이미 사건 두 개를 거쳐 A에 3을, P2는 B에 1을 매깁니다. 전화는 메시지가 아니라서 시스템은 A가 먼저였다는 것을 모릅니다.",
        ],
        note: {
          kind: "limit",
          text: "램포트는 두 방법을 제시합니다. 사용자가 A의 타임스탬프를 받아 B에 그보다 큰 값을 달라고 지정하거나, 동기화된 물리 시계를 쓰는 것입니다. 그렇다면 물리 시각과 논리 카운터를 함께 쓰는 실제 시스템은 어떻게 동작할까요?",
        },
      },
      {
        keyword: "클러스터 시간",
        title: "받은 클러스터 시간을 넘겨 이어 세기",
        scene: SCENES.mongo,
        body: [
          "MongoDB는 램포트 논리 시계에 바탕한 [하이브리드 논리 시계](hybrid-logical-clock)를 구현했습니다. **클러스터 시간**은 (초, 증가값) 쌍이고, 드라이버부터 데이터 노드까지 모든 참여자가 메시지마다 자기가 아는 최신 시각을 싣습니다.",
          "이 장면은 mongo:8.0 멤버 하나로 기록한 실행입니다. 새 세션의 insert는 벽시계와 같은 초에 i=2를 받았습니다. 세션에 1시간 앞선 시각(i=7)을 실어 보내자 insert는 벽시계+3600초, i=8을 받았고, 그 시각을 모르는 새 연결의 insert도 i=9를 받았습니다. 받는 쪽이 실린 값보다 크게 맞춘다는 램포트 시계의 규칙과 같습니다.",
        ],
        note: {
          kind: "cost",
          text: "남이 보낸 시각을 따라가므로 시계가 실제보다 앞서 나갈 수 있습니다. MongoDB 8.0은 받은 시각이 노드의 벽시계보다 maxAcceptableLogicalClockDriftSecs초 넘게 앞서면 거부하고, 기본값은 1년입니다. 이 실행에서는 86400초로 두었고, 2일 앞선 시각을 실은 insert는 벽시계와 너무 멀다는 오류로 거부됐습니다. 멤버는 인증 없이 띄워 $clusterTime 서명을 검사하지 않았습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Happened-before",
        gloss:
          "An earlier event in the same process, the send of a message before its receipt, and chains of the two. Two events linked neither way are concurrent.",
      },
      {
        term: "Lamport clock",
        gloss:
          "A logical clock that increments a counter between events and, on receiving a message, sets it past the value the message carries. If a happened before b, then C(a) < C(b).",
      },
      {
        term: "Total order",
        gloss:
          "All events in one line: by counter, with ties broken by process name. Every process computes the same order.",
      },
      {
        term: "Vector clock",
        gloss:
          "A clock with one counter per node, which tells whether two events are causally ordered or concurrent.",
        slug: "vector-clock",
      },
      {
        term: "Cluster time",
        gloss:
          "The (seconds, increment) time MongoDB gives each operation: a hybrid logical clock based on the Lamport logical clock.",
      },
    ],
    chapters: [
      {
        keyword: "Physical clocks",
        title: "Order events by wall clock time",
        scene: SCENES.physical,
        body: [
          "The simplest approach stamps each event with its node's wall clock. This scene and the next four are a simulation model, not a real system. In this simulation P2's clock runs 1.2 s behind.",
          "In this simulation P1 sends m1 at 2900, and P2 records receiving it at 2600. The receive got an earlier time than the send. Lamport points out that real clocks are not perfectly accurate and do not keep precise physical time.",
        ],
        note: {
          kind: "limit",
          text: "When clocks disagree, an effect can look earlier than its cause. So what if the order were defined by the relations between events instead of by time?",
        },
      },
      {
        keyword: "Happened-before",
        title: "Order only the events linked by messages",
        scene: SCENES.happenedBefore,
        body: [
          "Lamport defines the **happened-before** relation with three rules: an earlier event in the same process happened before a later one, sending a message happened before receiving it, and the two chain. Being able to go from a to b means a could have causally affected b.",
          "Two events linked neither way are concurrent. In this scene no message connects a and g, so they are concurrent. The relation is a partial order: some pairs of events have no order.",
        ],
        note: {
          kind: "limit",
          text: "Knowing the relation takes the whole record of the run. So what if each process stamped its own events with numbers that never contradict it?",
        },
      },
      {
        keyword: "Lamport clock",
        title: "Increment the counter, and jump past received values",
        scene: SCENES.lamport,
        body: [
          "A **Lamport clock** is two rules. A process increments its counter between any two of its events. A message carries the counter at the send, and the receiver sets its counter greater than or equal to its present value and greater than the carried one. Then a happened before b always gives C(a) < C(b).",
          "In this simulation P2, at counter 1, receives m1 carrying 2 and jumps to 3. P3 receives m2 carrying 4 and jumps from 3 to 5. The numbers have no relation to physical time and can be implemented with counters alone.",
        ],
        note: {
          kind: "cost",
          text: "The converse does not hold. In this simulation a has 1 and g has 3, yet they are concurrent. Telling whether two events were concurrent takes a **vector clock**. So can these counters still put every event in one line?",
        },
      },
      {
        keyword: "Total order",
        title: "Break ties by process name",
        scene: SCENES.total,
        body: [
          "Ordering events by counter, and breaking ties with an arbitrary order of the processes, gives a **total order**. It never contradicts happened-before. In this simulation a, x and e all have counter 1 and line up as P1, P2, P3.",
          "Lamport orders requests this way to solve mutual exclusion without a central scheduler, and generalizes it to a state machine that every process runs with the same command order. COPS fills the high bits of its version numbers with a Lamport clock and the low bits with the node id to pick one of two concurrent writes.",
        ],
        note: {
          kind: "limit",
          text: "The system only knows the messages it exchanged. So what happens when users link events by a phone call outside it?",
        },
      },
      {
        keyword: "External events",
        title: "A phone call outside the system flips the order",
        scene: SCENES.phone,
        body: [
          "Lamport's paper gives this example: a person issues request A on computer A, then phones a friend in another city, who issues request B on computer B. Request B can receive a lower timestamp and be ordered before A.",
          "In this simulation P1 has already had two events and stamps A with 3, while P2 stamps B with 1. A phone call is not a message, so the system has no way of knowing that A came first.",
        ],
        note: {
          kind: "limit",
          text: "Lamport offers two ways out: the user gets A's timestamp and asks for B to be given a later one, or the system uses synchronized physical clocks. So how does a real system that mixes physical time with a logical counter behave?",
        },
      },
      {
        keyword: "Cluster time",
        title: "Count on past the cluster time it received",
        scene: SCENES.mongo,
        body: [
          "MongoDB implemented a [hybrid logical clock](hybrid-logical-clock) based on the Lamport logical clock. **Cluster time** is a (seconds, increment) pair, and every participant, from drivers to data-bearing nodes, sends the latest time it knows in every message.",
          "This scene was recorded on one mongo:8.0 member. An insert in a new session got the wall clock second with i=2. With a time one hour ahead (i=7) sent in the session, the insert got wall + 3600 s with i=8, and an insert from a new connection that knew nothing of it got i=9. That is the Lamport rule of setting the clock past the value received.",
        ],
        note: {
          kind: "cost",
          text: "Following times that others send can push the clock ahead of real time. MongoDB 8.0 refuses a received time more than maxAcceptableLogicalClockDriftSecs seconds ahead of the node's wall clock, one year by default. This run set it to 86400 s, and an insert carrying a time two days ahead was refused as too far from the wall clock. The member ran without authentication, so it did not check the $clusterTime signature.",
        },
      },
    ],
  },
};
