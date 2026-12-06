import type { SceneId } from "@/entities/pattern/catalog/consistent-hashing/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/consistent-hashing.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/consistent-hashing에서 한 머신으로 기록한 로컬 실행입니다
// (호스트의 Node 24로 ring.ts에 키 10만 개, Docker의 nginx 1.30.8에 키 1만 개).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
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
        term: "모듈로 해싱",
        gloss: "키의 해시를 노드 수 N으로 나눈 나머지로 노드를 고르는 방식입니다.",
      },
      {
        term: "해시 링",
        gloss:
          "해시 값의 범위를 원으로 보고 노드와 키를 그 위에 놓아, 키를 시계 방향으로 처음 만나는 노드에 맡기는 구조입니다.",
      },
      {
        term: "가상 노드",
        gloss:
          "물리 노드 하나가 링에 차지하는 여러 점입니다. Dynamo와 Cassandra는 token이라 부릅니다.",
      },
      {
        term: "점프 해시",
        gloss: "64비트 키에서 0부터 n-1까지의 버킷 번호를 표 없이 계산하는 일관 해시입니다.",
      },
      {
        term: "부하 상한",
        gloss:
          "노드마다 평균 부하의 (1+ε)배까지만 받게 하고, 꽉 찬 노드는 링의 다음 노드로 넘기는 규칙입니다.",
      },
    ],
    chapters: [
      {
        keyword: "모듈로 해싱",
        title: "키를 노드 수로 나눈 나머지로 고르기",
        scene: "modulo",
        body: [
          "가장 쉬운 방법은 hash(key) mod N입니다. 노드 수가 그대로인 동안에는 키가 고르게 나뉘고, 어느 클라이언트든 같은 노드를 계산합니다. 캐시 서버 그룹이나 해시 기반 [샤딩](sharding)이 이렇게 시작합니다. 이것이 **모듈로 해싱**입니다.",
          "문제는 N이 바뀔 때입니다. 이 장면은 한 머신에서 기록한 로컬 실행입니다. 키 10만 개를 노드 4개에서 5개로 옮기자 79.7%의 노드가 바뀌었습니다. nginx 1.30.8의 hash로 키 1만 개를 보낸 실행도 서버를 하나 더하자 79.95%가 다른 서버로 갔습니다. nginx 문서도 서버를 더하거나 빼면 대부분의 키가 다시 배정될 수 있다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "새 노드가 맡을 몫은 1/5뿐인데 키의 80%가 자리를 옮깁니다. 캐시라면 그만큼 미스가 납니다. 노드 수와 상관없이 키의 위치를 정해 두면 어떨까요?",
        },
      },
      {
        keyword: "해시 링",
        title: "노드와 키를 같은 링에 놓기",
        scene: "ring",
        body: [
          "Karger 외는 1997년 웹 캐싱의 핫스팟을 줄이려고 consistent hashing을 제안했습니다. 원 논문은 항목을 단위 구간에서 가장 가까운 버킷 점에 배정합니다. Dynamo 논문은 해시 값의 범위를 **해시 링**으로 보고 노드마다 링 위 위치를 줍니다. 키는 자기 해시 위치에서 시계 방향으로 처음 만나는 노드가 맡습니다. 새 노드는 링에서 자기 바로 앞 구간의 키만 가져가고, 나머지 노드 사이에서는 키가 움직이지 않습니다.",
          "노드마다 점 1개인 링에 node-4를 넣자 키의 29.5%가 옮겨졌고, 모두 node-3에서 왔습니다. 모듈로 해싱의 79.7%보다 적지만, 노드들이 맡은 구간 길이는 위치에 따라 제각각이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "Dynamo 논문도 임의 위치 하나는 데이터와 부하를 고르지 않게 나눈다고 적었습니다. 새 노드는 이웃 하나에서만 키를 받고, 빠지는 노드의 키도 이웃 하나가 다 떠안습니다. 노드 하나를 링 여러 곳에 흩어 두면 어떨까요?",
        },
      },
      {
        keyword: "가상 노드",
        title: "노드마다 링에 점 여러 개 두기",
        scene: "vnodes",
        body: [
          "물리 노드 하나에 링의 점 여러 개를 주는 것이 **가상 노드**입니다. Karger 외의 구성도 버킷마다 여러 점을 두고, Dynamo와 Cassandra는 이 점을 token이라 부릅니다. Dynamo는 가상 노드를 쓰면 빠지는 노드의 부하가 남은 노드에 고르게 흩어지고, 새 노드는 다른 노드 각각에서 비슷한 양을 받는다고 설명합니다.",
          "노드 10개에 키 10만 개를 놓았습니다. 점 1개일 때 가장 많은 노드는 평균의 2.95배, 가장 적은 노드는 0.04배를 맡았습니다. 점 100개는 1.18배와 0.73배, 점 1,000개는 1.05배와 0.95배였습니다. 노드 5개 링에서 node-1을 빼자, 점 1개일 때는 그 키가 모두 node-2로 갔고 점 100개일 때는 남은 네 노드로 나뉘었습니다.",
        ],
        note: {
          kind: "cost",
          text: "점이 많을수록 고르지만 링 표가 커집니다. 노드 10개에 점 1,000개면 표에 점이 1만 개입니다. Cassandra 문서는 2.x의 노드당 256개 token이 장애 위험과 repair 작업을 키웠다고 설명하고, 3.x부터는 결정적 할당기로 적은 token에서도 링을 고르게 유지합니다. 표 없이 고르게 나눌 수는 없을까요?",
        },
      },
      {
        keyword: "점프 해시",
        title: "표 없이 번호로 버킷 고르기",
        scene: "jump",
        body: [
          "Lamping과 Veach가 2014년 발표한 **점프 해시**는 64비트 키에서 버킷 번호를 계산만으로 고릅니다. 저장 공간이 필요 없고, 키 공간을 버킷에 더 고르게 나눕니다.",
          "노드 4개에서 5개로 늘릴 때 점프 해시는 키의 19.9%를 옮겼습니다. 점 100개인 링은 23.8%, nginx의 hash consistent는 20.15%였습니다. 노드 10개에서 점프 해시의 노드별 키 수는 평균의 0.99배에서 1.01배 사이였습니다.",
        ],
        note: {
          kind: "cost",
          text: "버킷은 0부터 차례로 번호가 매겨져야 합니다. 그래서 논문은 분산 웹 캐싱보다 데이터 저장에 맞다고 적었고, 중간 번호의 노드를 뺄 수 없습니다. 게다가 지금까지는 모두 키 수를 나눴을 뿐입니다. 키 몇 개에 요청이 몰리면 어떻게 될까요?",
        },
      },
      {
        keyword: "부하 상한",
        title: "꽉 찬 노드를 건너뛰기",
        scene: "bounded",
        body: [
          "일관 해싱은 인기 키의 요청을 그 키를 가진 노드 하나로 보냅니다. 키 1,000개에 Zipf 분포로 요청 1만 건을 보내자, 인기 키 하나가 1,353건을 받았고 가장 바쁜 노드는 평균의 2.10배를 처리했습니다. 이것이 [핫 파티션](hot-partition)이 생기는 방식입니다.",
          "Mirrokni, Thorup, Zadimoghaddam의 **부하 상한** 일관 해싱은 노드 용량을 평균 부하의 (1+ε)배로 두고, 꽉 찬 노드를 건너뛰어 시계 방향으로 여유 있는 첫 노드에 배정합니다. ε을 0.25로 두자 모든 노드가 1,250건 이하였고, 그 대가로 1,340건이 첫 노드를 지나 다음 노드로 갔습니다. Vimeo는 이 방식을 HAProxy에 구현했고, 공유 캐시 서버의 피크 대역폭이 서버당 400에서 500Mbit/s였다가 100Mbit/s 아래로 줄었습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Modulo hashing",
        gloss: "Picks a node by the hash of the key modulo the number of nodes N.",
      },
      {
        term: "Hash ring",
        gloss:
          "Treats the hash range as a circle, places nodes and keys on it, and gives each key to the first node clockwise.",
      },
      {
        term: "Virtual node",
        gloss:
          "One of several points a physical node holds on the ring. Dynamo and Cassandra call them tokens.",
      },
      {
        term: "Jump hash",
        gloss:
          "A consistent hash that computes a bucket number from 0 to n-1 from a 64-bit key with no table.",
      },
      {
        term: "Bounded loads",
        gloss:
          "A rule that lets each node take at most (1+ε) times the average load and passes a full node's work to the next node on the ring.",
      },
    ],
    chapters: [
      {
        keyword: "Modulo hashing",
        title: "Pick the node by hash mod N",
        scene: "modulo",
        body: [
          "The easiest way is hash(key) mod N. While the number of nodes stays the same, keys spread evenly and every client computes the same node. Cache server groups and hash-based [sharding](sharding) start this way. This is **modulo hashing**.",
          "The trouble comes when N changes. This scene is a local run recorded on one machine. Moving 100,000 keys from four nodes to five changed the node of 79.7% of them. A run that sent 10,000 keys through nginx 1.30.8's hash sent 79.95% to a different server after one server was added. The nginx docs also say adding or removing a server may remap most of the keys.",
        ],
        note: {
          kind: "limit",
          text: "The new node's share is only 1/5, yet 80% of the keys move. For a cache, that many misses follow. What if a key's place did not depend on the number of nodes?",
        },
      },
      {
        keyword: "Hash ring",
        title: "Put nodes and keys on one ring",
        scene: "ring",
        body: [
          "Karger et al. proposed consistent hashing in 1997 to relieve hot spots in web caching. The original paper assigns an item to the closest bucket point in the unit interval. The Dynamo paper treats the hash range as a **hash ring** and gives every node a position on it. A key belongs to the first node clockwise from its own hash position. A new node takes only the keys on the arc just before it, and no keys move between the other nodes.",
          "Adding node-4 to a ring with one point per node moved 29.5% of the keys, all of them from node-3. That is less than modulo hashing's 79.7%, but the arcs the nodes owned varied widely with their positions.",
        ],
        note: {
          kind: "limit",
          text: "The Dynamo paper also says one random position per node leads to non-uniform data and load. A new node takes keys from one neighbour only, and one neighbour takes all of a leaving node's keys. What if each node were scattered over many places on the ring?",
        },
      },
      {
        keyword: "Virtual node",
        title: "Give each node many points on the ring",
        scene: "vnodes",
        body: [
          "Giving one physical node many points on the ring is a **virtual node**. Karger et al.'s construction also gives each bucket several points, and Dynamo and Cassandra call the points tokens. Dynamo says that with virtual nodes a leaving node's load is evenly dispersed over the rest, and a new node accepts a roughly equal amount from each of the others.",
          "100,000 keys went on ten nodes. With one point per node, the fullest node held 2.95 times the mean and the emptiest 0.04 times. 100 points gave 1.18 and 0.73, and 1,000 points 1.05 and 0.95. Removing node-1 from a five-node ring sent all its keys to node-2 with one point per node, and split them over the remaining four with 100 points.",
        ],
        note: {
          kind: "cost",
          text: "More points spread keys more evenly, but the ring table grows. Ten nodes with 1,000 points each make 10,000 points. The Cassandra docs say the 256 tokens per node of 2.x raised outage risk and repair work; since 3.x a deterministic allocator keeps the ring balanced with far fewer tokens. Can keys be divided evenly with no table at all?",
        },
      },
      {
        keyword: "Jump hash",
        title: "Pick a numbered bucket with no table",
        scene: "jump",
        body: [
          "**Jump hash**, published by Lamping and Veach in 2014, computes a bucket number from a 64-bit key by arithmetic alone. It needs no storage and divides the key space among the buckets more evenly.",
          "Going from four nodes to five, jump hash moved 19.9% of the keys. The ring with 100 points moved 23.8%, and nginx's hash consistent 20.15%. On ten nodes, jump hash kept every node between 0.99 and 1.01 times the mean.",
        ],
        note: {
          kind: "cost",
          text: "Buckets must be numbered sequentially from 0. The paper therefore calls it more suitable for data storage than for distributed web caching, and a node in the middle of the numbering cannot be removed. And so far every method only divided keys. What happens when a few keys draw most of the requests?",
        },
      },
      {
        keyword: "Bounded loads",
        title: "Skip a node that is full",
        scene: "bounded",
        body: [
          "Consistent hashing sends every request for a popular key to the one node that holds it. With 10,000 requests over 1,000 keys in a Zipf distribution, one popular key drew 1,353 requests and the busiest node handled 2.10 times the mean. This is how a [hot partition](hot-partition) forms.",
          "Consistent hashing with **bounded loads**, by Mirrokni, Thorup and Zadimoghaddam, caps each node at (1+ε) times the average load and moves a request clockwise past full nodes to the first one with spare capacity. With ε at 0.25, every node stayed at or below 1,250 requests; in exchange, 1,340 requests went past their first node to the next one. Vimeo implemented it in HAProxy, and peak bandwidth on its shared cache servers fell from 400 to 500 Mbit/s each to below 100 Mbit/s.",
        ],
      },
    ],
  },
};
