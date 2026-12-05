import type { SceneId } from "@/entities/pattern/catalog/gossip-protocol/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/gossip-protocol.tsv (guide.ts와 같은 주장만 씁니다)
// 1장은 n(n-1) 계산이고, 2장부터는 research/verify/gossip-protocol에서 hashicorp/memberlist v0.5.4로 기록한 실행입니다.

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
        term: "하트비트",
        gloss: "감시받는 쪽이 정해진 간격으로 보내는 생존 신호입니다.",
        slug: "heartbeat",
      },
      {
        term: "감염식 전파",
        gloss:
          "소식을 들은 노드가 임의로 고른 다른 노드에게 다시 전해, 전염병처럼 클러스터 전체로 퍼뜨리는 방식입니다.",
      },
      {
        term: "안티 엔트로피",
        gloss: "각 노드가 주기적으로 임의의 노드 하나와 내용을 비교해 차이를 맞추는 방식입니다.",
      },
      {
        term: "간접 프로브",
        gloss:
          "ping에 답이 없는 노드를 다른 노드 몇 개에게 대신 ping하게 해 확인하는 방식입니다(SWIM의 ping-req).",
      },
      {
        term: "의심 상태",
        gloss:
          "응답이 없는 노드를 죽었다고 하기 전에 거치는 상태입니다. 정해진 시간 안에 반박이 없으면 죽었다고 선언합니다.",
      },
      {
        term: "incarnation 번호",
        gloss:
          "노드가 자기에 대한 의심을 반박할 때 올리는 번호입니다. 더 큰 번호의 alive 메시지가 의심을 덮습니다.",
      },
    ],
    chapters: [
      {
        keyword: "하트비트",
        title: "모두가 모두에게 하트비트 보내기",
        scene: "all-to-all",
        body: [
          "멤버 목록을 관리하는 가장 단순한 방법은 모든 노드가 다른 모든 노드에게 **하트비트**를 보내는 것입니다. 각 노드는 다른 노드마다 하트비트가 끊긴 시간을 재고, 타임아웃이 지나면 그 노드를 목록에서 뺍니다. 노드가 n개면 간격마다 n(n-1)개의 메시지가 오갑니다.",
          "이 장면은 그 수를 셉니다. 노드 8개는 간격마다 56개, 32개는 992개, 128개는 16256개입니다. SWIM 논문은 전통적인 하트비트 방식이 그룹 크기의 제곱으로 늘어나는 네트워크 부하를 주거나, 응답 시간이나 오탐 빈도를 희생한다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "노드 하나가 받는 하트비트도 n-1개로 늘어납니다. 그렇다면 모두에게 보내는 대신 임의로 고른 몇 노드에게만 전하고, 그 노드들이 다시 전하게 하면 어떨까요?",
        },
      },
      {
        keyword: "감염식 전파",
        title: "임의의 노드에게 옮겨 전하기",
        scene: "spread",
        body: [
          "Demers 외(1987년 PODC, 1989년 확장 보고서)는 복제 데이터베이스의 갱신을 퍼뜨리는 **감염식 전파**(epidemic) 알고리즘을 정리했습니다. **안티 엔트로피**는 각 노드가 주기적으로 임의의 노드 하나를 골라 내용을 비교하고 차이를 맞춥니다. 소문 퍼뜨리기(rumor mongering)는 새 갱신을 들은 노드가 그것을 다른 노드에게 전합니다. 한 노드에서 시작한 갱신은 노드 수의 로그에 비례하는 시간에 전체로 퍼집니다.",
          "이 장면은 hashicorp/memberlist v0.5.4로 노드 32개를 띄우고, 한 노드가 보낸 메시지를 각 노드가 처음 받을 때 한 번 다시 퍼뜨리게 한 기록입니다. memberlist는 프로브 메시지에 가십을 실어 보내고, 싣지 못한 것은 200ms마다 임의의 노드 3개에 보냅니다. 이 실행에서는 32개 노드 모두가 0.38초 안에 받았습니다(같은 크기의 다른 두 실행은 0.55초와 0.56초). 노드 8개에서 128개까지, 마지막 노드가 받기까지의 중앙값은 0.39초에서 0.56초였고 메시지가 거친 최대 hop은 3에서 10으로 늘었습니다.",
        ],
        note: {
          kind: "limit",
          text: "memberlist는 각 메시지를 RetransmitMult × ceil(log10(n+1))번만 다시 보냅니다. 이 기록의 15번 실행 중 2번은 노드 하나가 8초 안에 받지 못했고, 원인은 확인하지 않았습니다. 이 기록은 모든 노드를 한 프로세스의 루프백에서 돌리고 각 노드가 처음 받을 때 앱에서 한 번 다시 보내게 한 것이라, 실제 네트워크의 도달률을 뜻하지 않습니다. Demers 외도 소문 퍼뜨리기는 일부 노드에 닿지 못할 수 있어, 드물게 돌리는 안티 엔트로피로 받친다고 설명합니다. 소식은 이렇게 퍼뜨린다 해도, 누가 죽었는지는 누가 알아낼까요?",
        },
      },
      {
        keyword: "간접 프로브",
        title: "다른 노드에게 대신 확인 부탁하기",
        scene: "probe",
        body: [
          "SWIM(Das 외, 2002)에서 각 노드는 프로토콜 주기마다 임의의 노드 하나에 ping을 보냅니다. 정해진 시간 안에 ack가 없으면 임의의 노드 k개에 ping-req를 보내 대신 ping하게 하고, 받은 ack를 전달받습니다(**간접 프로브**). 첫 감지까지의 기대 시간과 노드당 메시지 부하는 그룹 크기와 상관없이 일정합니다. 멤버십 소식은 ping과 ack에 실려 감염식으로 퍼집니다.",
          "memberlist의 LAN 기본값은 ProbeInterval 1초, ProbeTimeout 500ms, IndirectChecks 3입니다. 이 장면은 노드 16개에 tc netem으로 패킷 손실을 넣고 60초 동안 센 의심 횟수입니다(TCP 대체 ping은 껐습니다). 손실 10%에서 간접 프로브가 없으면 157번 의심했고, 살아 있는 노드 하나를 죽었다고 선언했습니다. IndirectChecks 3에서는 의심이 5번으로 줄었고 죽음 선언은 없었습니다. 손실 25%에서는 189번에서 115번으로 줄었습니다.",
        ],
        note: {
          kind: "limit",
          text: "간접 프로브도 손실이 크면 의심을 다 막지 못합니다. 의심을 곧바로 죽음으로 처리하면 살아 있는 노드가 계속 쫓겨납니다. 의심받은 노드에게 반박할 시간을 주면 어떨까요?",
        },
      },
      {
        keyword: "의심 상태",
        title: "의심을 거쳐 죽었다고 알리기",
        scene: "suspicion",
        body: [
          "SWIM은 응답이 없는 노드를 바로 죽었다고 하지 않고 **의심 상태**로 둡니다. 의심 소식이 가십으로 퍼져 의심받은 노드에 닿으면, 그 노드는 **incarnation 번호**를 올린 alive 메시지로 반박합니다. 정해진 시간 안에 반박이 없으면 죽었다고 선언합니다. memberlist는 이 시간의 최소값을 SuspicionMult × max(1, log10(n)) × ProbeInterval로 잡아, 클러스터가 클수록 소식이 퍼질 시간을 더 줍니다.",
          "이 장면은 노드 하나를 leave 없이 내렸을 때의 기록입니다. 노드 수와 관계없이 2초 안에 첫 의심이 나왔고, 죽음 선언은 노드 8개에서 6.0초, 128개에서 10.3초에 나왔습니다. 첫 의심부터 선언까지의 간격은 위 최소값(4.0초에서 8.4초)과 같았습니다. 앞 장의 손실 25% 기록에서는 간접 프로브 없이 189번 의심했지만 108번 반박이 오갔고, 죽었다고 선언된 노드는 없었습니다.",
          "HashiCorp는 memberlist에 Lifeguard를 더했습니다. 의심 타임아웃을 최소값의 6배(SuspicionMaxTimeoutMult)에서 시작해 다른 노드의 확인이 모일수록 최소값까지 줄이고, 메시지를 늦게 처리하는 노드는 스스로 프로브를 늦춥니다. 이 기록의 죽음 선언은 모두 다른 노드 2개의 확인을 받은 뒤였습니다. Lifeguard 논문은 Consul 에이전트 128개 실험의 한 설정(α=5, β=6)에서 오탐이 50배에서 100배 줄었다고 보고합니다.",
        ],
        note: {
          kind: "cost",
          text: "클러스터가 클수록 죽음 선언은 늦어지고, 그동안 다른 노드는 죽은 노드를 살아 있다고 봅니다. 가십은 검사하지 않은 잘못된 상태도 똑같이 퍼뜨립니다. Amazon S3는 2008년 비트 하나가 깨진 서버 상태 메시지가 가십으로 시스템 전체에 퍼져 장애를 겪었고, 상태 메시지에 체크섬을 더하겠다고 밝혔습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Heartbeat",
        gloss: "A liveness signal the watched side sends at a set interval.",
        slug: "heartbeat",
      },
      {
        term: "Epidemic algorithm",
        gloss:
          "A node that heard an update passes it on to randomly chosen nodes, so it spreads through the cluster like an infection.",
      },
      {
        term: "Anti-entropy",
        gloss:
          "Each node regularly picks a random node, compares contents with it and resolves any differences.",
      },
      {
        term: "Indirect probe",
        gloss:
          "Asking a few other nodes to ping a node that did not answer a ping (SWIM's ping-req).",
      },
      {
        term: "Suspicion",
        gloss:
          "The state a node that did not answer passes through before it is declared dead. Without a refutation in time, it is declared dead.",
      },
      {
        term: "Incarnation number",
        gloss:
          "A number a node raises to refute a suspicion about itself. An alive message with a higher number overrides the suspicion.",
      },
    ],
    chapters: [
      {
        keyword: "Heartbeat",
        title: "Everyone sends heartbeats to everyone",
        scene: "all-to-all",
        body: [
          "The simplest way to keep a membership list is for every node to send a **heartbeat** to every other node. Each node times how long each peer's heartbeats have been missing and removes a peer once its timeout passes. With n nodes, n(n-1) messages cross the network every interval.",
          "This scene counts them: 56 per interval for 8 nodes, 992 for 32 and 16256 for 128. The SWIM paper says traditional heart-beating protocols either impose network loads that grow quadratically with group size, or compromise response times or false positive frequency.",
        ],
        note: {
          kind: "limit",
          text: "Each node also receives n-1 heartbeats. So what if each node told only a few randomly chosen nodes, and they passed it on?",
        },
      },
      {
        keyword: "Epidemic algorithm",
        title: "Pass it on to random nodes",
        scene: "spread",
        body: [
          "Demers et al. (PODC 1987, extended as a 1989 report) described **epidemic algorithms** for spreading updates in a replicated database. In **anti-entropy**, every node regularly chooses another node at random, compares contents and resolves any differences. In rumor mongering, a node that heard a new update passes it on to other nodes. An update starting at one node reaches all of them in time proportional to the log of the number of nodes.",
          "This scene records hashicorp/memberlist v0.5.4 running 32 nodes, where each node passed a message on once when it first heard it. memberlist piggybacks gossip on its probe messages and sends what could not be piggybacked to 3 random nodes every 200 ms. In this run all 32 nodes heard it within 0.38 s (the other two runs of that size took 0.55 s and 0.56 s). From 8 to 128 nodes, the median time until the last node heard it was 0.39 to 0.56 s, and the most hops a message took grew from 3 to 10.",
        ],
        note: {
          kind: "limit",
          text: "memberlist retransmits each message only RetransmitMult × ceil(log10(n+1)) times. In 2 of the 15 recorded runs, one node did not hear the message within 8 s; the cause was not investigated. These runs put every node in one process on loopback and had each node re-send the message once from the application on first receipt, so they do not measure delivery on a real network. Demers et al. also say rumor mongering can miss some nodes and is backed up by running anti-entropy infrequently. That spreads the news, but who finds out that a node died?",
        },
      },
      {
        keyword: "Indirect probe",
        title: "Ask other nodes to check for you",
        scene: "probe",
        body: [
          "In SWIM (Das et al., 2002) each node pings one randomly selected node every protocol period. If no ack comes in time, it sends a ping-req to k random nodes, which ping the target and forward its ack (an **indirect probe**). The expected time to first detection and the message load per node do not vary with group size. Membership news is piggybacked on pings and acks and spreads infection-style.",
          "memberlist's LAN defaults are ProbeInterval 1 s, ProbeTimeout 500 ms and IndirectChecks 3. This scene counts suspicions in 60 s among 16 nodes with tc netem dropping packets (TCP fallback pings off). At 10% loss without indirect probes there were 157 suspicions, and one living node was declared dead. With IndirectChecks 3 there were 5 and no node was declared dead. At 25% loss the count fell from 189 to 115.",
        ],
        note: {
          kind: "limit",
          text: "With heavy loss, indirect probes cannot prevent every suspicion. Treating a suspicion as death right away keeps evicting living nodes. What if a suspected node had time to refute it?",
        },
      },
      {
        keyword: "Suspicion",
        title: "Declare death only after a suspicion",
        scene: "suspicion",
        body: [
          "SWIM does not declare a node that missed its probes dead at once; it marks it suspected (**suspicion**). When the suspicion, spread by gossip, reaches the suspected node, it refutes it with an alive message carrying a higher **incarnation number**. Without a refutation in time, the node is declared dead. memberlist sets the minimum of that time to SuspicionMult × max(1, log10(n)) × ProbeInterval, giving the news more time to spread in a larger cluster.",
          "This scene records one node shut down without leaving. The first suspicion came within 2 s at every cluster size, and the node was declared dead after 6.0 s with 8 nodes and 10.3 s with 128. The gap from the first suspicion to the declaration matched that minimum (4.0 to 8.4 s). In the 25% loss recording of the previous chapter, 189 suspicions without indirect probes met 108 refutations, and no node was declared dead.",
          "HashiCorp added Lifeguard to memberlist. A suspicion timeout starts at 6 times the minimum (SuspicionMaxTimeoutMult) and shrinks to the minimum as other nodes confirm the suspicion, and a node that processes messages slowly probes less often. Every death in this recording was declared after confirmations from 2 other nodes. The Lifeguard paper reports false positives reduced by 50x to 100x in one setting (α=5, β=6) of its experiments with 128 Consul agents.",
        ],
        note: {
          kind: "cost",
          text: "The larger the cluster, the later a death is declared, and meanwhile other nodes treat the dead node as alive. Gossip spreads unchecked wrong state just as well. In 2008 Amazon S3 had an outage when server state messages with a single corrupted bit spread through the system by gossip, and it said it was adding checksums to state messages.",
        },
      },
    ],
  },
};
