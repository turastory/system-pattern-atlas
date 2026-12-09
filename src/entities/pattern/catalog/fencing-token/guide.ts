import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/fencing-token.tsv
// etcd, PostgreSQL, ZooKeeper 동작은 research/verify/fencing-token의 실제 실행 결과입니다
// (quay.io/coreos/etcd:v3.6.6, postgres:17.12, confluentinc/cp-zookeeper:7.5.0).
export const guide: PatternGuide = {
  whenToUse: [
    "잠금이나 리스로 한 번에 한 클라이언트만 쓰게 할 때. Kleppmann은 GC 일시 정지가 리스보다 길어지면 클라이언트가 잠금을 잃은 줄 모르고 공유 저장소에 쓸 수 있다고 설명합니다. 기록한 etcd 잠금 실행에서 5초 멈췄던 A가 2초 리스가 끝난 뒤 B의 쓰기를 덮었습니다.",
    "리더가 바뀐 뒤에도 옛 리더가 요청을 보낼 수 있을 때. Raft는 서버마다 커지기만 하는 term을 두고, 낡은 term이 붙은 요청을 거절합니다. 세대 번호(generation clock) 패턴도 같은 방식으로 물러난 리더의 요청을 알아봅니다.",
    "같은 역할의 옛 인스턴스가 다시 살아나 쓸 수 있을 때. Kafka 트랜잭션 프로듀서는 같은 transactional.id로 새 인스턴스가 시작하면 epoch를 올려 옛 인스턴스를 막습니다.",
  ],
  whenNotToUse: [
    "보호할 저장소가 토큰을 비교할 수 없을 때. 기록한 파일 저장소 실행에서 클라이언트가 직접 토큰을 확인했지만, 확인 직후 멈췄던 A가 B의 쓰기를 덮고 fence를 11에서 10으로 되돌렸습니다. etcd 문서는 외부 자원을 지키려면 자원이 버전 번호 검증을 직접 제공해야 한다고 설명합니다.",
    "잠금이 중복 작업을 줄이는 효율 목적일 때. Kleppmann은 잠금이 효율을 위한 것인지 정확성을 위한 것인지 먼저 분명히 하라고 하고, 효율을 위한 잠금에는 Redis 하나면 된다고 권합니다.",
  ],
  cases: [
    {
      title: "Kafka 트랜잭션 프로듀서",
      scenario:
        "같은 transactional.id의 옛 인스턴스를 epoch로 막습니다. 프로듀서가 같은 transactional.id로 다시 시작하면 코디네이터가 epoch를 올리고, 그 전에 시작한 좀비 인스턴스는 더 진행하지 못합니다. 한 transactional.id에는 활성 프로듀서가 하나만 남습니다.",
      sourceLabel: "Apache Kafka KIP-98: Exactly Once Delivery and Transactional Messaging",
      sourceUrl:
        "https://cwiki.apache.org/confluence/spaces/KAFKA/pages/66854913/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging",
    },
    {
      title: "Google Chubby sequencer",
      scenario:
        "잠금 보유자는 sequencer를 받아 요청에 붙입니다. sequencer에는 잠금 이름, 모드, 잠금 세대 번호가 담깁니다. 요청을 받은 서버는 sequencer가 아직 유효한지 확인하고 아니면 거절합니다.",
      sourceLabel: "Burrows, The Chubby lock service (OSDI 2006)",
      sourceUrl:
        "https://research.google/pubs/the-chubby-lock-service-for-loosely-coupled-distributed-systems/",
    },
    {
      title: "Raft term",
      scenario:
        "Raft 서버는 커지기만 하는 term을 주고받습니다. 각 서버는 현재 term을 저장하고 통신할 때마다 함께 보냅니다. 낡은 term이 붙은 요청은 거절하고, 자기 term이 낡았다는 것을 안 리더는 곧바로 follower로 돌아갑니다.",
      sourceLabel:
        "Ongaro and Ousterhout, In Search of an Understandable Consensus Algorithm (2014)",
      sourceUrl: "https://raft.github.io/raft.pdf",
    },
  ],
  alternatives: [
    {
      name: "스플릿 브레인",
      slug: "split-brain",
      reason:
        "펜싱 토큰이 막는 장애입니다. 리스가 끝난 줄 모르는 옛 보유자와 새 보유자가 함께 쓰는 과정은 그 항목에서 다룹니다.",
    },
    {
      name: "낙관적 잠금",
      slug: "optimistic-locking",
      reason:
        "저장소가 숫자를 비교해 낡은 쓰기를 거절한다는 점이 같습니다. 낙관적 잠금은 읽을 때 본 버전과 같은지 보고, 펜싱은 이미 본 가장 큰 토큰보다 작은지 봅니다.",
    },
    {
      name: "분산 락",
      slug: "distributed-lock",
      reason:
        "펜싱 토큰은 분산 락을 대신하지 않고 보완합니다. 잠금은 동시에 일하는 클라이언트를 줄이고, 토큰은 잠금이 틀렸을 때 저장소에서 막습니다.",
    },
    {
      name: "리스",
      slug: "lease",
      reason:
        "토큰은 보통 리스를 줄 때 함께 발급합니다. 리스 만료는 시간으로 판단하므로, 만료를 모르는 보유자를 걸러내는 일은 토큰이 맡습니다.",
    },
  ],
};
