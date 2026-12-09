import type { SceneId } from "@/entities/pattern/catalog/quorum/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/quorum.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/quorum에서 기록한 실행입니다
// (cassandra:5.0의 Cassandra 5.0.9, quay.io/coreos/etcd:v3.6.6).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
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
        term: "쿼럼",
        gloss:
          "읽기나 쓰기가 성립하는 데 필요한 최소 응답 수입니다. 과반으로 정하면 어떤 두 쿼럼도 한 노드 이상에서 겹칩니다.",
      },
      {
        term: "W + R > N",
        gloss:
          "쓰기 응답 수 W와 읽기 응답 수 R의 합이 복제본 수 N보다 크면 읽기 집합과 쓰기 집합이 반드시 겹칩니다.",
      },
      {
        term: "장애 허용 수",
        gloss: "쿼럼을 유지한 채 잃어도 되는 노드 수입니다. 과반 쿼럼에서는 N - (N/2 + 1)입니다.",
      },
      {
        term: "짝수 클러스터",
        gloss:
          "멤버 수가 짝수인 클러스터입니다. 하나 적은 홀수 클러스터와 장애 허용 수가 같고, 반으로 나뉘면 양쪽 모두 과반이 없습니다.",
      },
      {
        term: "느슨한 쿼럼",
        gloss:
          "정해진 복제본 대신 살아 있는 노드에 읽고 써서 장애 중에도 요청을 받는 쿼럼입니다. 읽기와 쓰기 집합이 겹친다는 보장은 약해집니다.",
      },
      {
        term: "hinted handoff",
        gloss:
          "내려간 복제본 몫의 쓰기를 다른 노드가 힌트와 함께 보관했다가, 그 복제본이 돌아오면 넘겨주는 방식입니다.",
      },
      {
        term: "선형화 가능성",
        gloss: "모든 연산이 호출과 응답 사이 한 시점에 일어난 것처럼 보이는 성질입니다.",
        slug: "linearizability",
      },
    ],
    chapters: [
      {
        keyword: "쿼럼",
        title: "과반이 응답해야 성립하기",
        scene: "overlap",
        body: [
          "**쿼럼**은 읽기나 쓰기가 성립하는 데 필요한 최소 응답 수입니다. 과반으로 정하면 어떤 두 쿼럼도 적어도 한 노드를 함께 가집니다. Lamport는 [Paxos](paxos)에서 이 성질로 하나의 값만 선택되게 합니다.",
          "Cassandra의 QUORUM은 복제본의 과반(n/2 + 1)입니다. replication_factor 3이면 2개가 응답해야 합니다.",
          "이 장면은 Cassandra 5.0 노드 3개, replication_factor 3으로 기록한 실행입니다. ALL로 v1을 쓴 뒤 c3를 멈추고 QUORUM으로 v2를 쓰자 c1과 c2가 받아 OK가 났습니다. c3를 다시 올리고 c2를 멈춘 뒤 c3를 거쳐 QUORUM으로 읽자 c3의 v1과 c1의 v2 가운데 v2가 돌아왔습니다.",
        ],
        note: {
          kind: "limit",
          text: "Dynamo 논문은 지연을 줄이려고 보통 W와 R을 N보다 작게 둔다고 설명합니다. 그렇다면 둘을 얼마나 줄여도 될까요?",
        },
      },
      {
        keyword: "W + R > N",
        title: "겹치지 않는 읽기로 옛 값 보기",
        scene: "stale",
        body: [
          "Dynamo 논문은 **W + R > N**이 되게 정하면 쿼럼과 비슷한 시스템이 된다고 설명합니다. Cassandra 문서도 복제본 집합이 겹치게 쓰기와 읽기 수준을 고르면 확인된 쓰기가 이어지는 읽기에 보인다고 설명합니다. 강한 일관성이 필요 없으면 ONE으로 처리량, 지연, 가용성을 얻을 수 있다고도 합니다.",
          "이 장면은 앞 실행에서 c1과 c2를 멈추고 c3만 남긴 순간입니다. QUORUM(W=2)으로 쓴 v2를 ONE(R=1)으로 읽자 c3는 오류 없이 v1을 돌려줬습니다. W + R = 3으로 N과 같았습니다. 같은 상태에서 QUORUM 읽기는 Unavailable로 거절됐습니다.",
          "이 실행은 c3가 돌아올 때 힌트로 v2를 받지 않도록 모든 노드의 hinted handoff를 끄고 기록했습니다.",
        ],
        note: {
          kind: "cost",
          text: "옛 값 대신 거절을 받으려면 더 많은 노드가 살아 있어야 합니다. 노드를 몇 개까지 잃어도 될까요?",
        },
      },
      {
        keyword: "장애 허용 수",
        title: "멈춘 노드 수에 따라 바뀌는 성공 수준",
        scene: "levels",
        body: [
          "쿼럼이 성립하려면 그만큼의 노드가 살아 있어야 합니다. 과반 쿼럼의 **장애 허용 수**는 N - (N/2 + 1)입니다. [Raft](raft) 논문은 과반이 살아 있으면 동작하므로 서버 다섯 대인 클러스터가 두 대의 장애를 견딘다고 설명합니다.",
          "이 장면은 같은 Cassandra 클러스터에서 노드를 하나씩 멈추며 기록한 결과입니다. 1대가 멈추자 ALL은 Unavailable이 됐고 ONE과 QUORUM은 성공했습니다. 2대가 멈추자 QUORUM도 Unavailable이 됐고 ONE만 성공했습니다.",
          "Dynamo 논문은 W를 높이면 더 많은 저장 노드가 살아 있어야 해서 요청을 거절할 가능성이 커진다고 설명합니다. 여러 Dynamo 인스턴스가 쓰던 흔한 설정은 (N, R, W) = (3, 2, 2)였습니다.",
        ],
        note: {
          kind: "limit",
          text: "더 많은 장애를 견디려면 노드를 늘려야 합니다. 그런데 노드를 하나만 더하면 어떻게 될까요?",
        },
      },
      {
        keyword: "짝수 클러스터",
        title: "하나 늘려도 더 견디지 못하는 짝수 클러스터",
        scene: "even",
        body: [
          "멤버 4개의 과반은 3개라서, **짝수 클러스터** 4개는 3개와 똑같이 1개의 장애만 견딥니다. etcd 문서는 홀수 개 멤버를 권하고, 홀수 클러스터에 하나를 더하면 쿼럼에 필요한 수만 늘어난다고 설명합니다.",
          "이 장면은 etcd 3.6.6 클러스터로 기록한 결과입니다. 3개와 4개 모두 1개를 멈춰도 put이 성공했고, 2개를 멈추자 타임아웃이 났습니다. 5개는 2개를 멈춰도 성공했습니다.",
          "4개를 둘씩 나누자 양쪽 모두 과반이 없어 두 쪽의 put이 모두 타임아웃이 났습니다. etcd 문서는 홀수 멤버면 [네트워크 파티션](network-partition)에서 늘 과반 쪽이 남는다고 설명합니다. Elasticsearch는 마스터 후보가 짝수면 하나를 투표 구성에서 빼서, 같은 크기로 나뉘어도 한쪽이 계속 동작하게 합니다. 과반이 한쪽에만 있다는 점이 [스플릿 브레인](split-brain)을 막는 근거입니다.",
        ],
        note: {
          kind: "limit",
          text: "과반 쿼럼은 살아 있는 노드가 모자라면 쓰기를 거절합니다. 장애 중에도 쓰기를 받아야 한다면 어떻게 할까요?",
        },
      },
      {
        keyword: "느슨한 쿼럼",
        title: "힌트로 쓰기를 받아 두기",
        scene: "hinted",
        body: [
          "Dynamo는 엄격한 쿼럼 대신 **느슨한 쿼럼**(sloppy quorum)을 씁니다. 읽기와 쓰기는 선호 목록에서 살아 있는 첫 N개 노드가 맡습니다. 노드 A가 내려가 있으면 A에 갈 복제본이 D로 가고, D는 원래 받을 노드를 적은 힌트와 함께 보관했다가 A가 돌아오면 넘깁니다. 이것이 **hinted handoff**입니다.",
          "Cassandra에서는 ANY 수준이 이와 비슷합니다. 문서는 ANY에서 복제본 대신 코디네이터가 힌트를 저장해도 쓰기가 성공한다고 설명합니다. 이 장면은 replication_factor 1 키스페이스에서 그 키의 유일한 복제본 c3를 멈추고 기록한 실행입니다. ONE 쓰기는 Unavailable, ANY 쓰기는 OK였고, 그 직후 ONE 읽기는 Unavailable이었습니다. c3를 다시 띄우자 힌트가 전달돼 읽기가 any를 돌려줬습니다. docker start부터 29초가 걸렸고, 이 시간에는 c3가 기동하는 시간이 들어 있습니다.",
          "이 실행에서 ANY로 확인된 쓰기는 c3가 돌아올 때까지 어떤 읽기로도 볼 수 없었습니다. Cassandra 문서는 힌트가 읽기 복구처럼 최선 노력일 뿐이고 전체 repair를 대신하지 않는다고 설명합니다.",
        ],
        note: {
          kind: "cost",
          text: "가용성을 얻는 대신, 확인된 쓰기가 원래 복제본에 닿기 전에는 읽히지 않습니다. 그렇다면 과반 쿼럼을 지키는 시스템에서는 읽기가 늘 최신 값일까요?",
        },
      },
      {
        keyword: "선형화 가능성",
        title: "쿼럼만으로는 선형화 가능성이 안 되는 경우",
        scene: "serializable",
        body: [
          "**선형화 가능성**은 모든 연산이 호출과 응답 사이 한 시점에 일어난 것처럼 보이는 성질입니다. 쓰기를 과반으로 커밋해도, 읽기가 쿼럼을 거치지 않으면 이 성질을 잃습니다.",
          "etcd는 기본으로 선형화 가능한 읽기를 하고, 이 요청은 Raft 합의를 거칩니다. 문서는 serializable 읽기가 합의를 거치지 않는 대신 쿼럼 기준으로 낡은 값을 볼 수 있다고 설명합니다. 이 장면은 etcd 멤버 3개에서 e1을 나머지 둘에서 끊고 기록한 실행입니다. 과반 쪽 e2로 x에 v2를 쓴 뒤 e1에서 serializable로 읽자 v1이 돌아왔습니다. 같은 e1에서 선형화 가능한 읽기는 타임아웃이었고, e2에서는 v2를 읽었습니다.",
          "값을 비교하고 바꾸는 연산까지 선형화 가능하게 하려면 합의가 필요합니다. Cassandra는 lightweight transaction으로 단일 파티션 compare-and-set을 제공하고, 이를 Paxos로 구현합니다. Cassandra 5.0의 기본 Paxos(v1)는 쓰기에 왕복 네 번이 들고, 4.1에 들어온 v2는 두 번으로 줄입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Quorum",
        gloss:
          "The fewest responses a read or write needs to succeed. With a majority, any two quorums share at least one node.",
      },
      {
        term: "W + R > N",
        gloss:
          "When write acknowledgements W plus read responses R exceed the replica count N, every read set meets every write set.",
      },
      {
        term: "Failure tolerance",
        gloss:
          "How many nodes can be lost while a quorum remains. For a majority quorum it is N - (N/2 + 1).",
      },
      {
        term: "Even-sized cluster",
        gloss:
          "A cluster with an even number of members. It tolerates as many failures as the odd cluster one smaller, and when split in half neither side has a majority.",
      },
      {
        term: "Sloppy quorum",
        gloss:
          "A quorum that reads and writes on whichever nodes are healthy instead of the fixed replicas, so requests succeed during failures. The overlap of read and write sets is no longer guaranteed.",
      },
      {
        term: "Hinted handoff",
        gloss:
          "Another node keeps a down replica's write with a hint and hands it over when that replica comes back.",
      },
      {
        term: "Linearizability",
        gloss:
          "Every operation appears to take effect at one instant between its call and its response.",
        slug: "linearizability",
      },
    ],
    chapters: [
      {
        keyword: "Quorum",
        title: "Succeed only when a majority answers",
        scene: "overlap",
        body: [
          "A **quorum** is the fewest responses a read or write needs to succeed. With a majority, any two quorums share at least one node. Lamport relies on this in [Paxos](paxos) so that only a single value is chosen.",
          "Cassandra's QUORUM is a majority of the replicas (n/2 + 1). With replication_factor 3, two must respond.",
          "This scene is a recorded run of three Cassandra 5.0 nodes with replication_factor 3. After v1 was written at ALL, c3 was stopped and v2 was written at QUORUM: c1 and c2 took it and the write returned OK. With c3 back and c2 stopped, a QUORUM read through c3 saw v1 on c3 and v2 on c1, and returned v2.",
        ],
        note: {
          kind: "limit",
          text: "The Dynamo paper says R and W are usually set below N for better latency. How far can they go down?",
        },
      },
      {
        keyword: "W + R > N",
        title: "A read that misses the write sees an old value",
        scene: "stale",
        body: [
          "The Dynamo paper says that setting **W + R > N** yields a quorum-like system. The Cassandra docs likewise say that picking write and read levels whose replica sets overlap makes acknowledged writes visible to subsequent reads. Without that need, ONE buys throughput, latency and availability.",
          "This scene is the moment in the previous run when c1 and c2 were stopped and only c3 was left. Reading v2, written at QUORUM (W=2), at ONE (R=1) returned v1 from c3 without an error. W + R = 3 equalled N. In the same state a QUORUM read was refused with Unavailable.",
          "This run was recorded with hinted handoff disabled on every node, so that c3 would not receive v2 as a hint when it came back.",
        ],
        note: {
          kind: "cost",
          text: "To get a refusal instead of an old value, more nodes must be alive. How many nodes can be lost?",
        },
      },
      {
        keyword: "Failure tolerance",
        title: "What succeeds as nodes stop",
        scene: "levels",
        body: [
          "A quorum needs that many live nodes. The **failure tolerance** of a majority quorum is N - (N/2 + 1). The [Raft](raft) paper says a cluster works as long as a majority is up, so a typical cluster of five servers tolerates two failures.",
          "This scene records the same Cassandra cluster with nodes stopped one at a time. With one node stopped ALL became Unavailable while ONE and QUORUM succeeded. With two stopped QUORUM was Unavailable too, and only ONE succeeded.",
          "The Dynamo paper notes that raising W means more storage hosts must be alive, which raises the chance of rejecting requests. The common (N, R, W) configuration used by several Dynamo instances was (3, 2, 2).",
        ],
        note: {
          kind: "limit",
          text: "Tolerating more failures takes more nodes. But what happens if you add just one?",
        },
      },
      {
        keyword: "Even-sized cluster",
        title: "An even-sized cluster tolerates no more",
        scene: "even",
        body: [
          "A majority of four is three, so an **even-sized cluster** of four tolerates one failure, just like three. The etcd docs recommend an odd number of members and say that adding one to an odd cluster only raises the number needed for quorum.",
          "This scene is recorded with etcd 3.6.6 clusters. With three and with four members, a put succeeded with one member stopped and timed out with two stopped. Five members still succeeded with two stopped.",
          "Splitting four members two and two left neither side a majority, and puts on both sides timed out. The etcd docs say that with an odd number of members there is always a majority side in a [network partition](network-partition). Elasticsearch leaves one master-eligible node out of the voting configuration when their number is even, so one half keeps working after an equal split. A majority on one side only is what prevents [split brain](split-brain).",
        ],
        note: {
          kind: "limit",
          text: "A majority quorum refuses writes when too few nodes are alive. What if writes must be accepted during failures?",
        },
      },
      {
        keyword: "Sloppy quorum",
        title: "Keep the write as a hint",
        scene: "hinted",
        body: [
          "Dynamo uses a **sloppy quorum** instead of a strict one: reads and writes go to the first N healthy nodes on the preference list. If node A is down, a replica meant for A goes to D, which keeps it with a hint naming A and delivers it when A recovers. This is **hinted handoff**.",
          "In Cassandra the ANY level comes close. The docs say a write at ANY succeeds when the coordinator stores a hint instead of a replica responding. This scene records a keyspace with replication_factor 1 whose key's only replica, c3, was stopped. A write at ONE was Unavailable, a write at ANY returned OK, and a read at ONE right after was Unavailable. After c3 was started again the hint was delivered and the read returned any. That took 29 s from docker start, which includes the time c3 took to boot.",
          "In this run the write acknowledged at ANY was invisible to every read until c3 came back. The Cassandra docs say hints, like read repair, are best effort and not an alternative to full repair.",
        ],
        note: {
          kind: "cost",
          text: "Availability is bought by writes that are acknowledged but unreadable until they reach their replica. Then does a system that keeps a majority quorum always read the latest value?",
        },
      },
      {
        keyword: "Linearizability",
        title: "When a quorum alone is not linearizable",
        scene: "serializable",
        body: [
          "**Linearizability** means every operation appears to take effect at one instant between its call and its response. Writes committed by a majority still lose it when reads skip the quorum.",
          "etcd reads are linearizable by default, and such requests go through Raft consensus. The docs say serializable reads skip consensus but may see data that is stale with respect to the quorum. This scene is a recorded run of three etcd members with e1 cut off from the other two. After v2 was written to x through e2 on the majority side, a serializable read on e1 returned v1. A linearizable read on the same e1 timed out, and on e2 it returned v2.",
          "Making compare-and-set linearizable as well takes consensus. Cassandra offers single-partition compare-and-set through lightweight transactions, implemented with Paxos. In Cassandra 5.0 the default Paxos (v1) takes four round trips for a write, and v2, added in 4.1, takes two.",
        ],
      },
    ],
  },
};
