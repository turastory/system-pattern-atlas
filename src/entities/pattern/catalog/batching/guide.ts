import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/batching.tsv
// 수치는 research/verify/batching에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정, 호스트의 Node 24 클라이언트).
export const guide: PatternGuide = {
  whenToUse: [
    "많은 행을 한꺼번에 넣을 때. PostgreSQL 문서는 INSERT를 여러 번 할 때 끝에 한 번만 커밋하고, 가능하면 COPY 한 번으로 실으라고 권합니다. 기록한 로컬 실행에서 5000행은 행마다 INSERT로 4.8초, 100행씩 INSERT로 121ms, COPY로 19ms가 걸렸습니다.",
    "목록의 항목마다 같은 조회를 할 때. DataLoader는 한 실행 프레임 안의 개별 load를 모아 배치 함수 한 번으로 보냅니다. 기록한 로컬 실행에서 연결 하나로 보낸 한 루프의 load 100개는 조회마다 쿼리를 보내면 417ms, IN 쿼리 하나로 모으면 6.6ms였습니다.",
    "DB나 다른 서비스까지 왕복이 길 때. libpq 문서는 왕복 300ms 떨어진 서버에서 문장 100개를 하나씩 보내면 네트워크 지연만 30초이고, 파이프라인으로 보내면 0.3초까지 줄 수 있다고 설명합니다. 기록한 로컬 실행에서 프록시로 왕복을 늘리자(측정한 p50 3.6에서 5.0ms) 행마다 INSERT는 24.5초, 100행씩 INSERT는 273ms였습니다.",
  ],
  whenNotToUse: [
    "요청이 드물고 응답 지연이 중요할 때. 배치 창은 모을 요청이 없어도 첫 요청을 기다리게 합니다. 기록한 로컬 실행에서 20ms마다 온 조회는 배칭 없이 p50 4.8ms, maxWaitMs 10에서 p50 17ms였습니다.",
    "행마다 성공과 실패를 따로 처리해야 할 때. 한 문장이나 한 COPY는 함께 실패합니다. 기록한 로컬 실행에서 잘못된 행 하나 때문에 100행짜리 문장 하나가 빠졌고, COPY는 0행을 남겼습니다. PostgreSQL 17의 ON_ERROR ignore는 text나 csv 형식의 COPY FROM에서 값의 타입 변환 오류만 건너뜁니다.",
    "다음 요청이 앞 요청의 결과에 달려 있을 때. 결과를 받아야 다음 요청을 만들 수 있으면 모을 것이 없습니다. libpq 문서는 이런 경우 파이프라인도 동기화 지점을 두고 왕복 한 번을 기다려야 한다고 설명합니다.",
  ],
  cases: [
    {
      title: "PostgreSQL 대량 적재",
      scenario:
        "문서는 INSERT를 여러 번 할 때 자동 커밋을 끄고 끝에 한 번 커밋하고, 그보다 COPY 한 번으로 싣기를 권합니다. COPY는 INSERT보다 덜 유연하지만 대량 적재의 부담이 훨씬 적고, PREPARE와 한 트랜잭션을 써도 INSERT보다 거의 항상 빠르다고 적습니다.",
      sourceLabel: "PostgreSQL 17 docs: Populating a Database",
      sourceUrl: "https://www.postgresql.org/docs/17/populate.html",
    },
    {
      title: "DataLoader (GraphQL)",
      scenario:
        "GraphQL 서버에서 리졸버가 부르는 개별 load를 한 실행 프레임 동안 모아 배치 함수 한 번으로 보냅니다. 한 번 부른 키는 캐시해 다시 묻지 않고, maxBatchSize(기본 무제한)로 배치 크기를 제한합니다.",
      sourceLabel: "graphql/dataloader README",
      sourceUrl: "https://github.com/graphql/dataloader",
    },
    {
      title: "Kafka 프로듀서",
      scenario:
        "요청 전송 사이에 도착한 레코드를 파티션별 배치 하나로 묶어 보냅니다. batch.size(기본 16384바이트)만큼 모이면 바로 보내고, 그 전에는 linger.ms만큼 기다립니다. linger.ms 기본값은 Kafka 4.0에서 0에서 5ms로 바뀌었습니다.",
      sourceLabel: "Apache Kafka 4.1 docs: Producer configs",
      sourceUrl: "https://kafka.apache.org/41/configuration/producer-configs/",
    },
    {
      title: "Oracle Coherence 라이트 비하인드",
      scenario:
        "캐시에 쓴 변경을 나중에 다른 스레드가 데이터 소스에 씁니다. CacheStore.storeAll로 여러 항목의 쓰기를 DB 트랜잭션 하나로 묶을 수 있고, 문서는 이것을 write-combining이라 부릅니다.",
      sourceLabel: "Oracle Coherence 14.1.1: Caching Data Sources",
      sourceUrl:
        "https://docs.oracle.com/en/middleware/standalone/coherence/14.1.1.2206/develop-applications/caching-data-sources.html",
    },
  ],
  alternatives: [
    {
      name: "요청 합치기",
      slug: "request-coalescing",
      reason:
        "다른 키 요청을 모으는 대신 같은 키의 동시 요청을 하나로 합칩니다. 원본 호출은 한 번이고 나머지는 그 결과를 기다립니다. DataLoader는 한 배치 안의 같은 키를 한 번만 묻는 식으로 둘 다 합니다.",
    },
    {
      name: "라이트 비하인드",
      slug: "write-behind",
      reason:
        "쓰기를 캐시에 먼저 받고 DB에는 나중에 모아 씁니다. 쓰는 쪽은 DB를 기다리지 않는 대신, 아직 쓰지 않은 변경은 캐시에만 있습니다.",
    },
  ],
};
