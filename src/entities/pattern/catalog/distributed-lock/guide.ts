import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/distributed-lock.tsv
// Redis, etcd 동작은 research/verify/distributed-lock에서 한 머신의 Docker로 기록한 실행입니다
// (redis:7.4의 Redis 7.4.12, quay.io/coreos/etcd:v3.6.6).
export const guide: PatternGuide = {
  origin:
    "Redis 문서는 Redis 키 하나로 잡는 잠금과, 독립된 Redis 여러 대의 과반에서 잡는 Redlock 알고리즘을 설명합니다. Martin Kleppmann은 2016년 글에서 Redlock이 시간 가정에 기대고 펜싱 토큰을 만들지 못한다고 비판했고, antirez가 반론을 냈습니다. Redis 문서는 두 글을 함께 읽으라고 안내합니다.",
  whenToUse: [
    "같은 작업을 여러 프로세스가 두 번 하지 않게 하고 싶을 때. Kleppmann은 잠금을 효율 목적과 정확성 목적으로 나누고, 효율 목적이면 Redis 한 대로 충분하다고 권합니다. Redis 문서도 가끔의 경쟁 상태를 받아들일 수 있는 곳에서는 단일 인스턴스 잠금이 쓸 만하다고 설명합니다.",
    "잠금을 쥔 프로세스가 죽어도 다른 프로세스가 이어받아야 할 때. 잠금 키에 만료 시간을 두면 보유자가 죽어도 결국 풀립니다. 기록한 실행에서 만료 없이 SET NX로 잡은 A를 죽인 뒤에도 B는 8번 더 시도해 모두 nil을 받았고, 키는 PTTL -1로 남았습니다.",
    "공유 자원을 동시에 바꾸면 데이터가 깨질 때. Kleppmann은 이 경우 ZooKeeper 같은 합의 시스템을 쓰고, 저장소가 펜싱 토큰을 검사하게 하라고 권합니다. etcd의 Lock API도 리스가 끝나면 잠금을 풀어 줍니다.",
  ],
  whenNotToUse: [
    "보호할 자원이 데이터베이스 한 곳 안에 있을 때. Kleppmann은 정확성이 필요한 잠금에 합의 시스템 대신 적절한 트랜잭션 보장이 있는 데이터베이스도 쓸 수 있다고 설명합니다. 같은 DB 안이라면 그 DB의 행 잠금이나 버전 비교로 처리할 수 있습니다.",
    "잠금만으로 정확성을 지키려 할 때. 만료가 있는 잠금은 보유자가 만료보다 오래 멈추면 둘이 함께 쥔 상태가 됩니다. 기록한 Redlock 실행에서 3초 멈췄던 A가 2초 TTL이 끝난 뒤 깨어나 B의 쓰기를 덮었습니다. Redis 문서도 정확성이 중요하면 펜싱 토큰을 구현하라고 안내합니다.",
    "Redis 복제본 장애 조치로 잠금의 안전을 지키려 할 때. Redis 복제는 비동기라서, 잠금 쓰기가 복제되기 전에 primary가 죽으면 승격된 replica에는 잠금이 없습니다. 기록한 실행에서는 replica를 네트워크에서 일부러 끊어 이 순서를 만들었고, B는 승격된 replica에서 A가 쥔 잠금을 다시 얻었습니다.",
  ],
  cases: [
    {
      title: "Google Chubby",
      scenario:
        "느슨하게 연결된 분산 시스템에 굵은 단위 잠금을 주는 잠금 서비스입니다. 분산 파일 시스템과 비슷한 인터페이스에 권고 잠금(advisory lock)을 얹었습니다. 설계는 높은 성능보다 가용성과 신뢰성에 무게를 둡니다.",
      sourceLabel: "Burrows, The Chubby lock service (OSDI 2006)",
      sourceUrl:
        "https://research.google/pubs/the-chubby-lock-service-for-loosely-coupled-distributed-systems/",
    },
    {
      title: "Apache Curator InterProcessMutex",
      scenario:
        "ZooKeeper 위에서 동작하는 Curator의 잠금 레시피입니다. Curator 문서는 이 잠금을 어느 순간에도 두 클라이언트가 같은 잠금을 쥐었다고 생각하지 않는 잠금으로 소개합니다. 같은 문서는 연결 상태가 SUSPENDED면 잠금을 아직 쥐었는지 확신할 수 없고 LOST면 확실히 잃은 것이라며, 연결 상태 리스너를 달라고 권합니다. Kleppmann은 보유자가 멈추거나 쓰기가 늦게 도착할 수 있어서 어떤 잠금 서비스를 쓰든 잠금만으로는 안전하지 않다고 보고, Curator 잠금에도 펜싱 토큰을 함께 쓰라고 권합니다.",
      sourceLabel: "Apache Curator: Shared Reentrant Lock",
      sourceUrl: "https://curator.apache.org/docs/recipes-shared-reentrant-lock/",
    },
    {
      title: "HBase",
      scenario:
        "Kleppmann이 리스 만료 문제의 실제 사례로 든 시스템입니다. 그는 GC 일시 정지가 리스보다 길면 클라이언트가 만료를 모른 채 안전하지 않은 변경을 할 수 있다고 설명하고, HBase가 이 문제를 겪었다고 적습니다.",
      sourceLabel: "Martin Kleppmann: How to do distributed locking (2016)",
      sourceUrl: "https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html",
    },
  ],
  alternatives: [
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "자원이 한 DB 안에 있으면 DB 행 잠금으로 충분한 경우가 많습니다. 둘 중 무엇이 필요한지 자주 혼동됩니다.",
    },
    {
      name: "펜싱 토큰",
      slug: "fencing-token",
      reason:
        "분산 락을 대신하지 않고 보완합니다. 잠금이 끝난 뒤 멈췄다 돌아온 옛 보유자의 쓰기는 저장소가 토큰을 비교해 막습니다.",
    },
    {
      name: "리스",
      slug: "lease",
      reason:
        "분산 락이 쓰는 만료 장치입니다. 보유자가 죽어도 잠금이 영원히 남지 않게 하는 시간 계산은 그 항목에서 다룹니다.",
    },
    {
      name: "리더 선출",
      slug: "leader-election",
      reason:
        "리더 선출은 흔히 잠금 획득으로 구현해 둘이 자주 혼동됩니다. 리더 자리를 갱신하고 물려주는 과정은 그 항목에서 다룹니다.",
    },
  ],
};
