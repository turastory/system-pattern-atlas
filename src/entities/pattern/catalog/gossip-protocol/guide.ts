import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/gossip-protocol.tsv
// 실행 기록: research/verify/gossip-protocol (hashicorp/memberlist v0.5.4, Go 1.26, tc netem; evidence/verify/gossip-protocol)
export const guide: PatternGuide = {
  origin:
    "Demers 외가 1987년 PODC 논문에서 복제 데이터베이스 유지를 위한 감염식(epidemic) 알고리즘을 정리했고, 1989년 Xerox PARC 보고서(CSL-89-1)로 확장했습니다. Das, Gupta, Motivala가 2002년 SWIM에서 이 방식을 멤버십과 장애 감지에 썼고, HashiCorp memberlist가 SWIM에 Lifeguard를 더해 구현합니다.",
  whenToUse: [
    "노드 수백 대 이상이 서로의 멤버십과 장애를 알아야 할 때. SWIM은 첫 감지까지의 기대 시간과 노드당 메시지 부하가 그룹 크기와 상관없이 일정합니다. Consul은 LAN 가십 풀로 서버를 찾고 장애 감지를 클러스터 전체에 나눕니다.",
    "중앙 조정자 없이 상태를 퍼뜨려야 할 때. 각 노드가 임의의 노드와 주고받기만 하면 갱신이 노드 수의 로그에 비례하는 시간에 전체로 퍼집니다. Cassandra는 매초 각 노드가 임의의 다른 노드 하나와 상태를 주고받습니다.",
    "멤버 목록이 잠깐 노드마다 달라도 괜찮을 때. 갱신이 퍼지는 동안 노드마다 보는 목록이 다릅니다. SWIM은 약한 일관성(weakly-consistent)의 멤버십 프로토콜입니다.",
  ],
  whenNotToUse: [
    "모든 노드가 같은 순간에 같은 목록을 봐야 할 때. 소문 퍼뜨리기는 일부 노드에 닿지 못할 수 있습니다. 이 항목의 기록(한 프로세스, 루프백)에서는 15번 중 2번 노드 하나가 8초 안에 메시지를 받지 못했고, 원인은 확인하지 않았습니다.",
    "죽은 노드를 몇 초 안에 모두가 알아야 할 때. memberlist는 클러스터가 클수록 의심 타임아웃을 늘립니다. 이 항목의 기록에서 노드 128개는 노드 하나가 내려간 뒤 10.3초에 죽었다고 선언했습니다.",
    "노드가 몇 개뿐일 때. 노드 5개가 모두에게 하트비트를 보내도 간격마다 20개 메시지입니다. Unmesh Joshi는 노드 3개에서 5개로 도는 ZAB, Raft 같은 합의 구현은 고정 시간 창 기반 장애 감지를 쓴다고 설명합니다.",
  ],
  cases: [
    {
      title: "HashiCorp memberlist: SWIM과 Lifeguard",
      scenario:
        "SWIM을 바탕으로 하고, 메시지 처리가 느린 상황(CPU 부족, 네트워크 지연이나 손실)에 강하도록 Lifeguard 확장을 더했습니다. LAN 기본값은 ProbeInterval 1초, ProbeTimeout 500ms, IndirectChecks 3, GossipInterval 200ms, GossipNodes 3, SuspicionMult 4입니다.",
      sourceLabel: "GitHub: hashicorp/memberlist",
      sourceUrl: "https://github.com/hashicorp/memberlist",
    },
    {
      title: "Consul: LAN과 WAN 가십 풀",
      scenario:
        "Serf로 멤버십을 관리하고 메시지를 클러스터에 방송합니다. LAN 가십 풀은 서버를 자동으로 찾고 장애 감지를 클러스터 전체에 나누며, WAN 가십 풀은 데이터센터 사이의 서버를 잇습니다.",
      sourceLabel: "Consul docs: Gossip protocol",
      sourceUrl: "https://developer.hashicorp.com/consul/docs/concept/gossip",
    },
    {
      title: "Apache Cassandra: 노드 상태 가십",
      scenario:
        "매초 모든 노드가 자기 하트비트 상태를 갱신하고, 임의의 다른 노드 하나와 엔드포인트 상태를 주고받습니다. 도달할 수 없는 노드와도 확률적으로 가십을 시도하고, 앞에서 고른 노드가 시드 노드가 아니었으면 시드 노드와도 주고받습니다.",
      sourceLabel: "Apache Cassandra docs: Dynamo (Gossip)",
      sourceUrl: "https://cassandra.apache.org/doc/stable/cassandra/architecture/dynamo.html",
    },
    {
      title: "Amazon S3: 2008년 가십 메시지 손상",
      scenario:
        "S3는 서버 상태 정보를 가십 프로토콜로 퍼뜨렸습니다. 비트 하나가 깨진 메시지가 시스템 전체에 퍼져, 서버 사이 통신을 모두 끊고 상태를 지운 뒤 다시 켜야 했습니다. 이후 가십 양을 줄이는 변경을 배포했고, 상태 메시지에 체크섬을 더하겠다고 밝혔습니다.",
      sourceLabel: "AWS: Amazon S3 Availability Event, July 20, 2008",
      sourceUrl:
        "https://web.archive.org/web/20210704032358/https://status.aws.amazon.com/s3-20080720.html",
    },
  ],
  alternatives: [
    {
      name: "하트비트",
      slug: "heartbeat",
      reason:
        "노드가 적거나 한 쌍만 감시할 때 씁니다. 감시하는 쪽이 하트비트를 직접 받아 판단하므로 소식을 퍼뜨리는 단계가 없습니다.",
    },
  ],
};
