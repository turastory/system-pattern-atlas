import type { SceneId } from "@/entities/pattern/catalog/network-partition/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/network-partition.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/network-partition에서 기록한 etcd 3.6.6 실행입니다.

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
        term: "네트워크 파티션",
        gloss: "네트워크 장애로 노드들이 서로 통신하지 못하는 무리로 갈라지는 장애입니다.",
      },
      {
        term: "스플릿 브레인",
        gloss: "갈라진 양쪽이 각자 리더로 행동하며 쓰기를 받아 데이터가 갈라지는 장애입니다.",
        slug: "split-brain",
      },
      {
        term: "타임아웃",
        gloss:
          "정한 시간 안에 답이 없으면 기다리기를 멈춥니다. 클라이언트에게 분할은 타임아웃으로 보입니다.",
        slug: "timeout",
      },
      {
        term: "부분 분할",
        gloss: "두 무리는 서로 끊겼지만 세 번째 무리는 양쪽과 통신하는 분할입니다.",
      },
      {
        term: "단방향 분할",
        gloss: "한 방향으로는 패킷이 가고 반대 방향으로는 가지 않는 분할입니다.",
      },
      {
        term: "선형화 가능 읽기",
        gloss:
          "가장 최근에 커밋된 값을 돌려주는 읽기입니다. etcd에서는 Raft 합의를 거치고, 기본 읽기 방식입니다.",
        slug: "linearizability",
      },
      {
        term: "Pre-Vote",
        gloss: "term을 올리고 선거를 시작하기 전에 이길 수 있는지 먼저 묻는 Raft 확장입니다.",
      },
    ],
    chapters: [
      {
        keyword: "네트워크 파티션",
        title: "노드가 두 무리로 갈라지기",
        scene: "full",
        body: [
          "**네트워크 파티션**은 노드들이 서로 통신하지 못하는 무리로 갈라지는 장애입니다. etcd 문서는 분할이 클러스터를 과반 쪽과 소수 쪽으로 나누고, 과반 쪽만 쓸 수 있는 클러스터로 남는다고 설명합니다. 소수 쪽 리더는 물러나고 과반 쪽이 새 리더를 뽑습니다. etcd는 __CheckQuorum__을 켜 두어, 선거 타임아웃 동안 과반의 응답을 받지 못한 리더가 스스로 물러납니다.",
          "이 장면은 etcd 3.6.6 멤버 셋으로 기록한 실행입니다. 리더 e2와 나머지 둘 사이의 패킷을 iptables로 버리자 약 1초 뒤 e1이 리더가 됐습니다. e1로 보낸 PUT은 첫 시도가 1000ms 클라이언트 타임아웃에 걸렸고, 다시 보낸 시도는 3ms 만에 성공했습니다. e2로 보낸 PUT은 7.0초 동안 기다리다 request timed out을 받았습니다.",
          "e2는 e1이 리더가 된 뒤에도 약 0.3초 동안 자신을 리더라고 답했습니다. 과반 규칙이 없다면 이때 양쪽이 각자 쓰기를 받는 **스플릿 브레인**이 됩니다.",
        ],
        note: {
          kind: "limit",
          text: "e2 쪽 클라이언트가 받은 것은 7초 뒤의 시간 초과뿐입니다. 이 클라이언트는 무엇이 잘못됐는지 알 수 있을까요?",
        },
      },
      {
        keyword: "타임아웃",
        title: "끊김이 타임아웃으로만 보이기",
        scene: "clientView",
        body: [
          "클라이언트에게 분할은 **타임아웃**으로 보입니다. Brewer는 실무에서 분할이 통신에 거는 시간 제한이고, 시스템은 타임아웃이 났을 때 분할을 감지한다고 설명합니다.",
          "이 장면은 같은 멤버에 PUT을 세 번 보낸 기록입니다. 클라이언트 타임아웃은 3000ms입니다. 다른 멤버와 끊겼을 때와 docker pause로 멈췄을 때 모두 3000ms에 타임아웃이 났습니다. 프로세스를 종료했을 때만 0.9ms 만에 연결 거부가 왔습니다.",
          "타임아웃은 쓰기가 반영됐는지도 알려 주지 않습니다. etcd 문서는 리더가 바뀌는 동안 옛 리더에 보냈지만 커밋되지 않은 쓰기는 사라질 수 있고, 클라이언트는 타임아웃을 볼 수 있다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "끊긴 노드와 멈춘 노드를 클라이언트는 구별하지 못합니다. 그런데 연결이 모두 끊기지 않고 일부만 끊기면 어떻게 될까요?",
        },
      },
      {
        keyword: "부분 분할",
        title: "일부 연결만 끊기기",
        scene: "partial",
        body: [
          "**부분 분할**은 두 무리가 서로 끊겼지만 세 번째 무리는 양쪽과 통신하는 분할입니다. Alquraan 등(OSDI 2018)이 분석한 분할 장애 136건 중 29%가 부분 분할로 일어났습니다. 논문은 부분 분할에서 노드들이 어떤 서버가 살아 있는지 서로 다르게 판단한다고 설명합니다.",
          "이 장면은 리더 e1과 팔로워 e2 사이만 끊은 실행입니다. e3는 둘 다와 통신합니다. e2는 약 1.6초 뒤 리더를 잃었지만, e1과 e3는 리더 e1을 그대로 유지했습니다. e3로 보낸 PUT은 5ms 만에 성공했고, e2로 보낸 PUT은 7초 클라이언트 타임아웃까지 답이 없었습니다.",
          "클러스터는 과반이 정상이라 커밋을 계속합니다. 장애는 e2에 붙은 클라이언트에게만 보입니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 클러스터를 두고 e2와 e3가 서로 다른 상태를 봅니다. 그런데 연결이 한 방향만 끊기면 어떨까요?",
        },
      },
      {
        keyword: "단방향 분할",
        title: "한 방향만 끊기기",
        scene: "simplex",
        body: [
          "**단방향 분할**은 한 방향으로는 패킷이 가고 반대 방향으로는 가지 않는 분할입니다. 같은 연구에서 2%로 가장 드물었고, 주로 UDP 기반 프로토콜을 혼란스럽게 했습니다. HDFS에서는 [하트비트](heartbeat)는 보내지만 요청은 받지 못하는 데이터 노드가 정상으로 취급됐습니다.",
          "이 장면은 리더 e1이 e2에서 오는 패킷만 버린 실행입니다. e1이 보내는 패킷은 e2에 닿습니다. 그래도 e2는 약 1.3초 뒤 리더를 잃었고, e2로 보낸 PUT은 7초 타임아웃까지 답이 없었습니다. 차단을 풀고도 e2가 리더를 다시 찾기까지 5.2초가 걸렸습니다.",
          "etcd 멤버는 UDP가 아니라 TCP 위의 HTTP로 서로 통신합니다. TCP는 받는 쪽의 확인 응답이 돌아와야 보낸 데이터를 전달된 것으로 봅니다. 이 실행에서는 한 방향만 막아도, 막힌 동안의 결과가 양방향을 끊은 부분 분할과 같았습니다.",
        ],
        note: {
          kind: "limit",
          text: "어느 분할이든 소수 쪽 멤버에도 클라이언트 요청은 계속 옵니다. 이 멤버는 무엇을 돌려줘야 할까요?",
        },
      },
      {
        keyword: "선형화 가능 읽기",
        title: "소수 쪽에서 거절할지 옛 값을 줄지 고르기",
        scene: "sides",
        body: [
          "Brewer는 타임아웃이 나면 연산을 취소해 가용성을 줄이거나, 진행해 불일치를 감수해야 한다고 설명합니다. etcd는 이 선택을 요청마다 맡깁니다. 기본인 **선형화 가능 읽기**는 Raft 합의를 거치고, serializable로 바꾼 읽기는 과반 기준으로 오래된 값을 줄 수 있습니다.",
          "이 장면은 첫 장면의 분할 중에 읽은 기록입니다. 과반 쪽에 새 값을 쓴 직후, 끊긴 e2의 serializable 읽기는 3.5ms 만에 이전 값 v1을 돌려줬습니다. e1의 읽기는 새 값 v2-majority를 돌려줬고, e2의 선형화 가능 읽기는 3초 타임아웃까지 답이 없었습니다. 분할을 풀고도 e2가 새 값을 돌려주기까지 5.2초가 걸렸습니다.",
        ],
        note: {
          kind: "cost",
          text: "거절하면 소수 쪽 클라이언트는 기다리다 실패하고, 응답하면 옛 값을 받습니다. 그렇다면 분할이 풀린 뒤에는 문제가 모두 끝날까요?",
        },
      },
      {
        keyword: "Pre-Vote",
        title: "돌아온 멤버가 리더를 흔들지 않게 하기",
        scene: "noPreVote",
        body: [
          "Raft에서 선거 타임아웃 동안 소식을 받지 못한 팔로워는 term을 올리고 선거를 시작합니다. 리더는 자기 term이 낡았다는 것을 알면 곧바로 팔로워가 됩니다. **Pre-Vote**는 term을 올리기 전에 이길 수 있는지 먼저 묻습니다. etcd raft 코드는 이 기능이 분할됐던 노드가 돌아올 때의 혼란을 막는다고 적고, etcd 3.6에서 __--pre-vote__의 기본값은 true입니다.",
          "이 장면은 --pre-vote=false로 띄운 클러스터에서 리더 e2와 팔로워 e1 사이만 8초 끊은 실행입니다. e1은 선거를 거듭하며 term을 올렸습니다. 연결을 되살리고 5.1초 뒤 정상이던 리더 e2가 물러났고, 3.9초 동안 리더가 없다가 e3가 term 15에서 리더가 됐습니다.",
          "같은 실험을 기본값으로 하자 끊긴 팔로워는 term 2에 머물렀고, 연결을 되살리자 바로 리더 e1을 다시 따랐습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Network partition",
        gloss: "A network failure splits nodes into groups that cannot communicate across groups.",
      },
      {
        term: "Split brain",
        gloss: "Both sides of a split act as leader and accept writes, so their data diverges.",
        slug: "split-brain",
      },
      {
        term: "Timeout",
        gloss:
          "Stops waiting when no answer arrives in time. To a client, a partition looks like a timeout.",
        slug: "timeout",
      },
      {
        term: "Partial partition",
        gloss: "Two groups are cut off from each other while a third group can reach both.",
      },
      {
        term: "Simplex partition",
        gloss: "Traffic flows in one direction but not in the other.",
      },
      {
        term: "Linearizable read",
        gloss:
          "A read that returns the latest committed value. In etcd it goes through Raft consensus and is the default.",
        slug: "linearizability",
      },
      {
        term: "Pre-Vote",
        gloss:
          "A Raft extension that asks whether it could win before raising its term and starting an election.",
      },
    ],
    chapters: [
      {
        keyword: "Network partition",
        title: "Nodes split into two groups",
        scene: "full",
        body: [
          "A **network partition** splits nodes into groups that cannot communicate with each other. The etcd docs say a partition divides the cluster into a majority side and a minority side, and the majority side becomes the available cluster. A leader on the minority side steps down and the majority elects a new one. etcd turns on __CheckQuorum__, so a leader that hears from no majority for an election timeout steps down on its own.",
          "This scene was recorded on three etcd 3.6.6 members. Once iptables dropped packets between leader e2 and the other two, e1 became leader about 1 s later. The first put through e1 hit a 1000 ms client timeout, and the retry succeeded in 3 ms. The put through e2 waited 7.0 s and got request timed out.",
          "e2 kept answering that it was leader for about 0.3 s after e1 took over. Without the majority rule, both sides would accept writes at this point: a **split brain**.",
        ],
        note: {
          kind: "limit",
          text: "All the client on e2's side got was a timeout after 7 s. Can that client tell what went wrong?",
        },
      },
      {
        keyword: "Timeout",
        title: "A cut looks like a timeout",
        scene: "clientView",
        body: [
          "To a client, a partition looks like a **timeout**. Brewer writes that, pragmatically, a partition is a time bound on communication, and a system detects a partition when it times out.",
          "This scene records three puts to the same member with a 3000 ms client timeout. Cut off from the other members, and paused with docker pause, it timed out at 3000 ms both times. Only when the process was killed did the client get connection refused, in 0.9 ms.",
          "A timeout doesn't say whether the write was applied either. The etcd docs say that during a leader change, writes sent to the old leader but not yet committed may be lost, and clients may see timeouts.",
        ],
        note: {
          kind: "limit",
          text: "The client can't tell a cut-off member from a paused one. And what if only some links are cut?",
        },
      },
      {
        keyword: "Partial partition",
        title: "Only some links are cut",
        scene: "partial",
        body: [
          "In a **partial partition** two groups are cut off from each other while a third group can reach both. Of the 136 partition failures Alquraan et al. (OSDI 2018) analyzed, 29% were caused by partial partitions. The paper says partial partitions leave nodes disagreeing on whether a server is up or down.",
          "In this scene only the link between leader e1 and follower e2 was cut; e3 reaches both. e2 lost its leader after about 1.6 s, while e1 and e3 kept e1 as leader. A put through e3 succeeded in 5 ms, and a put through e2 got no answer before the 7 s client timeout.",
          "The majority is healthy, so the cluster keeps committing. Only clients attached to e2 see the failure.",
        ],
        note: {
          kind: "limit",
          text: "e2 and e3 see the same cluster in different states. What if a link fails in one direction only?",
        },
      },
      {
        keyword: "Simplex partition",
        title: "One direction is cut",
        scene: "simplex",
        body: [
          "In a **simplex partition** traffic flows in one direction but not in the other. In the same study it was the rarest type at 2%, and it mainly confused UDP-based protocols. In HDFS, a data node that could send [heartbeats](heartbeat) but could not receive requests was still considered healthy.",
          "In this scene leader e1 dropped only the packets coming from e2. Packets from e1 still reached e2. Even so, e2 lost its leader after about 1.3 s, and a put through e2 got no answer before the 7 s timeout. After the drop was removed, e2 took 5.2 s to find its leader again.",
          "etcd members talk to each other over HTTP on TCP, not UDP. TCP counts data as delivered only when the receiver's acknowledgment comes back. In this run, while one direction was blocked, the result was the same as in the two-way partial partition.",
        ],
        note: {
          kind: "limit",
          text: "Whatever the partition, client requests keep coming to the minority member. What should it return?",
        },
      },
      {
        keyword: "Linearizable read",
        title: "Refuse or serve old data on the minority",
        scene: "sides",
        body: [
          "Brewer writes that on a timeout a system must either cancel the operation and decrease availability, or proceed and risk inconsistency. etcd leaves that choice to each request. The default **linearizable read** goes through Raft consensus; a read set to serializable may return data that is stale with respect to the quorum.",
          "This scene records reads during the first scene's partition. Right after a new value was written on the majority side, a serializable read on the cut-off e2 returned the old value v1 in 3.5 ms. The read on e1 returned the new value v2-majority, and a linearizable read on e2 got no answer before the 3 s timeout. After the partition healed, e2 took 5.2 s to return the new value.",
        ],
        note: {
          kind: "cost",
          text: "Refusing makes minority clients wait and fail; answering hands them old data. Then is everything fine once the partition heals?",
        },
      },
      {
        keyword: "Pre-Vote",
        title: "Keep a returning member from unseating the leader",
        scene: "noPreVote",
        body: [
          "In Raft, a follower that hears nothing for an election timeout raises its term and starts an election. A leader that finds its term out of date immediately reverts to follower. **Pre-Vote** asks whether it could win before raising the term. The etcd raft code says it prevents disruption when a node that has been partitioned away rejoins, and in etcd 3.6 __--pre-vote__ defaults to true.",
          "This scene was recorded on a cluster started with --pre-vote=false, with only the link between leader e2 and follower e1 cut for 8 s. e1 kept raising its term in repeated elections. 5.1 s after the link came back, the healthy leader e2 stepped down; the cluster had no leader for 3.9 s until e3 won at term 15.",
          "With the default setting, the cut-off follower stayed at term 2 and followed leader e1 again as soon as the link came back.",
        ],
      },
    ],
  },
};
