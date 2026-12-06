import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/write-behind.tsv
// 수치는 research/verify/write-behind에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (postgres:17.12, redis:7.4의 Redis 7.4.12).
export const guide: PatternGuide = {
  origin:
    "Oracle Coherence 문서는 캐시가 데이터 소스에 쓰는 방식을 라이트 스루와 라이트 비하인드로 나누고, 라이트 비하인드를 쓰기 성능을 높이는 기능으로 설명합니다. 같은 생각은 운영체제에도 있습니다. Linux 커널은 바뀐 페이지를 메모리에 두었다가 플러셔 스레드가 나중에 디스크에 씁니다.",
  whenToUse: [
    "쓰기 지연을 DB 쓰기 지연에서 떼어 내야 할 때. Coherence 문서는 사용자가 데이터 소스 쓰기를 기다리지 않아 성능이 좋아진다고 설명합니다. 기록한 로컬 실행에서 쓰기 지연 중앙값은 쓰기마다 PostgreSQL을 기다릴 때 5.10ms, 메모리 큐에 넣고 응답할 때 1.86ms였습니다.",
    "같은 키를 짧은 간격으로 자주 바꿀 때. 플러시 사이에 같은 키를 여러 번 바꾸면 마지막 값만 한 번 씁니다. Hazelcast 5.6 문서에서 이 쓰기 병합(write-coalescing)은 기본값입니다. 기록한 로컬 실행에서 키 10개에 대한 200번의 쓰기가 7개 문장, 66행 쓰기로 줄었습니다.",
    "DB가 잠시 멈춰도 쓰기를 받아야 할 때. Coherence 문서는 쓰기 실패를 큐에 다시 넣도록 설정할 수 있어, 필요한 데이터가 캐시에 있으면 DB가 내려가 있어도 애플리케이션이 계속 동작한다고 설명합니다.",
  ],
  whenNotToUse: [
    "응답한 쓰기를 하나도 잃으면 안 될 때. Coherence 문서는 라이트 비하인드가 큐를 디스크에 쓸 때까지 캐시를 기록 시스템으로 만들므로, 업무 규칙이 디스크가 아닌 클러스터 메모리의 내구성을 허용해야 한다고 설명합니다. 기록한 로컬 실행에서 플러시 사이에 앱을 죽이자 응답한 쓰기 14개가 PostgreSQL에 남지 않았습니다.",
    "다른 시스템이 같은 DB를 직접 읽거나 쓸 때. 기록한 로컬 실행에서 응답 직후 PostgreSQL을 읽으면 200번 모두 이전 값이었고, 반영까지 최대 507ms가 걸렸습니다. Coherence 문서는 다른 애플리케이션이 DB를 공유하면 라이트 비하인드 트랜잭션이 외부 갱신과 충돌하지 않는다고 보장할 방법이 없다고 설명합니다.",
    "DB 쓰기가 실패하거나 순서가 중요할 때. Coherence 문서는 DB 갱신이 캐시 트랜잭션이 끝난 뒤에 일어나므로 DB 트랜잭션이 실패하지 않아야 하고, 그럴 수 없다면 롤백을 감당해야 한다고 설명합니다. 같은 문서는 라이트 비하인드가 DB 갱신 순서를 바꿀 수 있어 참조 무결성 제약이 순서가 바뀐 갱신을 허용해야 한다고 적습니다.",
  ],
  cases: [
    {
      title: "Oracle Coherence",
      scenario:
        "캐시 항목이 바뀌면 라이트 비하인드 큐에 넣고, 정한 지연이 지나면 CacheStore로 그 항목의 최신 상태를 씁니다. 큐에 이미 있는 항목은 새로 더하지 않고 바꿉니다. 여러 항목은 storeAll로 한 DB 트랜잭션에 묶을 수 있습니다.",
      sourceLabel: "Oracle Coherence 14.1.1: Caching Data Sources",
      sourceUrl:
        "https://docs.oracle.com/en/middleware/standalone/coherence/14.1.1.2206/develop-applications/caching-data-sources.html",
    },
    {
      title: "Hazelcast MapStore",
      scenario:
        "write-delay-seconds가 0보다 크면 라이트 비하인드로 동작합니다. 장애에 대비해 바뀐 항목의 큐를 주 멤버와 백업 멤버에 함께 둡니다. 쓰기 병합을 끄고 멤버당 큐 용량에 닿으면 이후 put은 ReachedMaxSizeException으로 실패합니다.",
      sourceLabel: "Hazelcast 5.0: Working with External Data",
      sourceUrl:
        "https://docs.hazelcast.com/hazelcast/5.0/data-structures/working-with-external-data",
    },
    {
      title: "Linux 페이지 캐시",
      scenario:
        "쓰기는 메모리의 페이지를 바꾸고, 커널 플러셔 스레드가 dirty_writeback_centisecs마다 깨어나 dirty_expire_centisecs보다 오래된 페이지를 디스크에 씁니다. 바뀐 페이지가 dirty_ratio에 닿으면 쓰는 프로세스가 직접 디스크에 쓰기 시작합니다.",
      sourceLabel: "Linux kernel documentation: /proc/sys/vm",
      sourceUrl: "https://docs.kernel.org/admin-guide/sysctl/vm.html",
    },
    {
      title: "PostgreSQL 비동기 커밋",
      scenario:
        "synchronous_commit을 끄면 서버는 WAL이 디스크에 닿기 전에 커밋 성공을 돌려줍니다. 그 사이 DB가 죽으면 최근 트랜잭션을 잃고, 위험 구간은 최대 wal_writer_delay의 세 배입니다. 문서는 이것이 데이터 손상이 아닌 데이터 유실의 위험이라고 설명합니다.",
      sourceLabel: "PostgreSQL 17: Asynchronous Commit",
      sourceUrl: "https://www.postgresql.org/docs/17/wal-async-commit.html",
    },
  ],
  alternatives: [
    {
      name: "라이트 스루",
      slug: "write-through",
      reason:
        "DB 반영을 쓰기 요청 안에서 끝냅니다. 쓰기마다 DB 지연을 기다리는 대신, 응답한 쓰기는 DB에 있습니다.",
    },
    {
      name: "배칭",
      slug: "batching",
      reason:
        "여러 쓰기를 한 문장이나 한 트랜잭션으로 묶는 기법입니다. 라이트 비하인드의 플러시가 이것을 씁니다.",
    },
    {
      name: "트랜잭셔널 아웃박스",
      slug: "transactional-outbox",
      reason:
        "상태와 보낼 항목을 한 저장소에 함께 남기고 나중에 전달합니다. 라이트 비하인드의 큐를 캐시와 같은 트랜잭션으로 남기는 방법도 같은 생각입니다.",
    },
    {
      name: "복구 목표 시간과 복구 시점",
      slug: "rto-rpo",
      reason:
        "응답했지만 DB에 없는 쓰기가 장애 때 잃는 데이터 범위입니다. 그 범위를 얼마로 허용할지 정하는 기준은 그 항목에서 다룹니다.",
    },
  ],
};
