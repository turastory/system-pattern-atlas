import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/write-through.tsv
// 수치는 research/verify/write-through에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (postgres:17.12, redis:7.4의 Redis 7.4.12).
export const guide: PatternGuide = {
  origin:
    "AWS ElastiCache 문서는 캐시를 채우는 전략으로 지연 로딩(lazy loading)과 라이트 스루를 나란히 설명합니다. Oracle Coherence 문서는 캐시가 데이터 소스에 쓰는 두 방식으로 라이트 스루와 라이트 비하인드를 구분합니다.",
  whenToUse: [
    "쓴 직후의 읽기가 캐시에서 새 값을 봐야 할 때. AWS 문서는 DB에 쓸 때마다 캐시도 갱신하므로 캐시 값이 오래되지 않는다고 설명합니다. DAX 문서도 쓴 항목을 곧바로 다시 읽는 애플리케이션에 도움이 된다고 적습니다. 기록한 로컬 실행에서 쓴 직후 읽기 100번이 모두 새 값을 받았습니다.",
    "쓰기 지연이 조금 늘어도 읽기 지연을 줄이고 싶을 때. 쓰기마다 캐시와 DB 두 곳을 거쳐 지연이 늘어납니다. AWS 문서는 사용자가 읽기보다 쓰기의 지연에 더 너그러운 편이라고 설명합니다. 기록한 로컬 실행에서 쓰기 지연 중앙값은 PostgreSQL만 쓸 때 3.35ms, 라이트 스루일 때 4.87ms였습니다.",
    "캐시 계층이 DB 쓰기를 대신 맡아 줄 때. DAX는 쓰기를 DynamoDB에 동기로 보내고, 성공한 뒤에만 항목을 캐시에 넣습니다. Hazelcast 5.6 문서에서 MapStore는 write-delay-seconds가 0이면 라이트 스루로 동작합니다.",
  ],
  whenNotToUse: [
    "쓴 데이터 대부분이 다시 읽히지 않을 때. AWS 문서는 라이트 스루의 단점으로 읽히지 않는 데이터가 캐시 자원을 차지하는 문제를 듭니다. DAX 문서는 대량 적재처럼 일부만 읽히는 쓰기는 캐시를 거치지 않고 DynamoDB에 바로 쓰라고 권합니다.",
    "같은 DB를 캐시를 거치지 않는 경로로도 바꿀 때. DAX 문서는 DynamoDB에 직접 쓴 변경이 TTL이 끝나거나 캐시에서 밀려날 때까지 DAX에 보이지 않는다고 설명합니다. 기록한 로컬 실행에서 TTL 1000ms인 키를 PostgreSQL에서 직접 바꾸자 최대 1035ms 동안 옛 값을 읽었습니다.",
    "쓰기 지연을 줄여야 할 때. Coherence 문서는 라이트 스루가 데이터 소스 쓰기 지연을 그대로 겪어 쓰기 성능을 높이지 못한다고 설명합니다. 쓰기 성능을 높이는 것은 라이트 비하인드의 목적입니다.",
  ],
  cases: [
    {
      title: "Amazon DynamoDB Accelerator (DAX)",
      scenario:
        "DynamoDB 앞에 두는 라이트 스루 캐시 서비스입니다. 쓰기 요청은 DynamoDB로 보내고, 성공 응답을 받은 뒤 항목 캐시에 쓰고 나서 요청자에게 성공을 돌려줍니다. DynamoDB 쓰기가 실패하면 항목은 캐시에 들어가지 않습니다.",
      sourceLabel: "Amazon DynamoDB Developer Guide: DAX and DynamoDB consistency models",
      sourceUrl:
        "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DAX.consistency.html",
    },
    {
      title: "Hazelcast MapStore",
      scenario:
        "Hazelcast 맵 항목을 외부 데이터 저장소에 저장하는 인터페이스입니다. write-delay-seconds가 0이면 라이트 스루, 0보다 크면 라이트 비하인드로 동작하고, 기본값은 0입니다.",
      sourceLabel: "Hazelcast 5.6: MapStore configuration guide",
      sourceUrl: "https://docs.hazelcast.com/hazelcast/5.6/mapstore/configuration-guide",
    },
    {
      title: "Oracle Coherence",
      scenario:
        "Coherence 캐시는 CacheStore를 거쳐 데이터 소스에 씁니다. 라이트 스루에서는 put이 데이터 소스 저장을 마칠 때까지 돌아오지 않습니다. 여러 캐시 서버의 CacheStore를 묶는 2단계 연산은 지원하지 않아, 두 항목 중 한쪽 DB 갱신만 성공할 수 있다고 문서는 적습니다.",
      sourceLabel: "Oracle Coherence 14.1.1: Caching Data Sources",
      sourceUrl:
        "https://docs.oracle.com/en/middleware/standalone/coherence/14.1.1.2206/develop-applications/caching-data-sources.html",
    },
  ],
  alternatives: [
    {
      name: "라이트 비하인드",
      slug: "write-behind",
      reason:
        "DB 반영을 쓰기 요청 밖으로 미룹니다. 쓰기 지연과 DB 쓰기 수가 줄어드는 대신, 반영 전에 프로세스가 죽으면 확인한 쓰기를 잃을 수 있습니다.",
    },
    {
      name: "캐시 어사이드",
      slug: "cache-aside",
      reason:
        "쓰기는 DB에만 하고 캐시는 읽을 때 채웁니다. AWS 문서는 새 노드의 빈 캐시를 메우도록 지연 로딩을 라이트 스루와 함께 쓰라고 권합니다.",
    },
    {
      name: "리드 스루",
      slug: "read-through",
      reason:
        "읽기를 캐시 계층이 채우는 구성과 짝을 이룹니다. 쓰기도 캐시를 거치게 하면 캐시와 DB를 같은 경로로 맞출 수 있습니다.",
    },
    {
      name: "이중 쓰기",
      slug: "dual-write",
      reason:
        "앱이 DB와 캐시에 따로 쓰는 라이트 스루는 두 저장소에 쓰는 이중 쓰기입니다. 한쪽만 성공하는 경우의 일반론은 그 항목에서 다룹니다.",
    },
  ],
};
