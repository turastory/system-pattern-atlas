import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/hot-partition.tsv
// 기록한 실행: research/verify/hot-partition/run.sh (Redis 7.4.12 클러스터, results.tsv)
export const guide: PatternGuide = {
  whenToUse: [
    "테이블 전체 용량은 남는데 일부 요청이 거절될 때. 파티션마다 한도가 따로 있기 때문입니다. DynamoDB는 파티션 하나가 초당 읽기 3,000건이나 쓰기 1,000건을 넘게 받으면 그 파티션에서 스로틀링합니다.",
    "노드 하나만 바쁘고 그 노드의 다른 키까지 느릴 때. Discord의 Cassandra 클러스터에서 핫 파티션이 생기면 그 노드의 다른 쿼리도 느려졌습니다. Redis 7.4.12 클러스터에서 쓰기의 70%를 키 하나에 보내자 그 마스터의 다른 키도 p50 2,628.4ms로 밀렸고, 다른 마스터의 키는 p50 0.9ms였습니다.",
    "키가 타임스탬프나 시퀀스로 시작할 때. 범위로 나누는 저장소에서는 새 쓰기가 모두 마지막 구간에 갑니다. Spanner는 단조 증가 키가 모든 삽입을 서버 한 대로 보낸다고 하고, Bigtable은 타임스탬프로 시작하는 행 키가 쓰기를 노드 하나에 몬다고 합니다.",
    "파티션 키의 값 종류가 적거나 값 하나가 유독 인기 있을 때. DynamoDB는 상태 코드처럼 값이 몇 개뿐인 키와, 기기가 많아도 한 기기가 유독 인기 있는 기기 ID를 고르지 않은 파티션 키로 꼽습니다.",
  ],
  whenNotToUse: [
    "모든 파티션이 함께 한도에 닿을 때. 테이블 전체가 모자란 것이므로 용량을 늘리거나 부하를 줄입니다. DynamoDB의 적응형 용량도 트래픽이 테이블 전체 용량을 넘지 않을 때만 핫 파티션의 처리량을 올립니다.",
    "테이블이 파티션 하나에 다 들어가고 처리량도 그 안일 때. DynamoDB는 이 경우 파티션 때문에 예상치 못한 스로틀링을 겪지 않는다고 합니다.",
    "쏠림이 짧은 급증뿐일 때. DynamoDB는 쓰지 않은 처리량을 최대 5분까지 모아 두고 급증에 씁니다. 키를 다시 설계하기 전에 쏠림이 얼마나 오래 가는지 봅니다.",
  ],
  cases: [
    {
      title: "Amazon DynamoDB: 적응형 용량과 쓰기 샤딩",
      scenario:
        "파티션 하나는 초당 읽기 3,000, 쓰기 1,000 단위까지 처리합니다. 적응형 용량은 테이블 전체 용량과 파티션 최대 안에서 트래픽을 많이 받는 파티션의 처리량을 자동으로 올리고, 자주 쓰는 항목을 다른 파티션으로 떼어 놓습니다. 그 한도를 넘는 키는 2014-07-09.1부터 .200처럼 접미사를 붙여 쓰기를 흩고, 읽을 때 모든 접미사를 쿼리해 합칩니다.",
      sourceLabel: "Amazon DynamoDB Developer Guide: Burst and adaptive capacity, Write sharding",
      sourceUrl:
        "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/burst-adaptive-capacity.html",
    },
    {
      title: "Discord: Cassandra의 핫 파티션과 요청 합치기",
      scenario:
        "메시지를 채널과 시간 버킷으로 나눠 저장했고, 트래픽이 몰린 채널과 버킷 한 쌍이 핫 파티션이 됐습니다. 그 노드의 지연이 오르면 같은 노드의 다른 쿼리도 느려졌습니다. Discord는 DB 앞에 데이터 서비스를 두고 같은 행을 동시에 찾는 요청을 하나로 합쳤고, 채널 ID로 일관 해시 라우팅을 해 합치는 효과를 높였습니다.",
      sourceLabel: "Discord Blog: How Discord Stores Trillions of Messages (2023)",
      sourceUrl: "https://discord.com/blog/how-discord-stores-trillions-of-messages",
    },
    {
      title: "Google Cloud Spanner: 단조 증가 기본 키",
      scenario:
        "Spanner는 키 범위로 데이터를 서버에 나눕니다. 타임스탬프를 첫 키로 두면 모든 삽입이 테이블 끝의 분할 하나로 가서 그 서버가 병목이 되고, 새 분할이 생겨도 다음 삽입이 다시 그 분할에 몰립니다. UUID 버전 4, 비트를 뒤집은 시퀀스, 키 순서 바꾸기를 권합니다.",
      sourceLabel: "Google Cloud: Spanner schema design best practices",
      sourceUrl: "https://docs.cloud.google.com/spanner/docs/schema-design",
    },
    {
      title: "Azure Cosmos DB: 물리 파티션의 처리량",
      scenario:
        "프로비전한 처리량은 컨테이너의 물리 파티션에 고르게 나뉘고, 물리 파티션 하나는 초당 최대 10,000 RU를 냅니다. 요청이 일부 파티션에 몰리면 그 파티션이 핫해져 처리량을 낭비하고 레이트 리밋이 걸릴 수 있습니다. 상태나 국가처럼 값이 적은 필드 대신 값이 다양한 키나 합성 키를 쓰라고 합니다.",
      sourceLabel: "Microsoft Learn: Partitioning and horizontal scaling in Azure Cosmos DB",
      sourceUrl: "https://learn.microsoft.com/en-us/azure/cosmos-db/partitioning",
    },
  ],
  alternatives: [
    {
      name: "캐시 어사이드",
      slug: "cache-aside",
      reason:
        "읽기가 몰리는 인기 키를 캐시에서 응답합니다. 그 키가 있는 파티션으로 가는 읽기가 줄지만, 쓰기 쏠림은 막지 못합니다.",
    },
    {
      name: "샤딩",
      slug: "sharding",
      reason:
        "핫 파티션이 생기는 바탕입니다. 샤드 키 분포가 치우치거나 인기 키가 몰리면 한 샤드에 부하가 집중됩니다.",
    },
    {
      name: "파티션 단위 순서 보장",
      slug: "partition-ordering",
      reason:
        "순서를 위해 같은 키를 한 파티션에 모읍니다. 인기 키의 파티션만 밀리고 컨슈머를 늘려도 빨라지지 않습니다.",
    },
    {
      name: "시간순 ID",
      slug: "time-ordered-id",
      reason:
        "시간순으로 늘어나는 키입니다. Bigtable, Spanner, HBase처럼 범위로 나누는 저장소에서는 쓰기가 마지막 구간에 몰립니다.",
    },
  ],
};
