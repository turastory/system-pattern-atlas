import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/time-ordered-id.tsv
// PostgreSQL 동작은 research/verify/time-ordered-id의 실제 실행 결과입니다 (postgres:18, 18.7).
export const guide: PatternGuide = {
  origin:
    '2010년 Twitter의 Snowflake는 앞자리에 밀리초 시각을 넣어 대략 시간순으로 정렬되는 64비트 ID를 만들었습니다. ULID, KSUID 같은 비슷한 형식도 여럿 나왔고, 2024년 RFC 9562는 Snowflake와 ULID를 포함한 16개 구현을 분석해 UUIDv7을 표준으로 정했습니다. Snowflake README는 이런 ID를 "(Roughly) Time Ordered", k-sorted라고 표현합니다.',
  whenToUse: [
    "여러 노드가 서로 묻지 않고 ID를 만들어야 할 때. Snowflake README는 가용성을 위해 ID를 만드는 머신끼리 조율하지 않아야 한다고 요구합니다. UUIDv7은 시각과 무작위 비트만으로 만들고, Snowflake는 머신 ID로 노드를 나눕니다.",
    "B-트리 인덱스의 기본 키로 쓸 때. RFC 9562는 UUIDv4처럼 시간순이 아닌 UUID가 DB 인덱스 지역성이 나쁘고, B-트리에서 성능 영향이 클 수 있다고 설명합니다. PostgreSQL 18 실행에서 행 100만 개의 기본 키 인덱스는 uuidv7()이 31.6MB, uuidv4()가 39.3MB였고 리프 평균 밀도는 90.0%와 72.3%였습니다.",
    "ID만으로 만든 순서대로 정렬해야 할 때. Instagram은 사진 정보를 더 읽지 않고 정렬할 수 있게 ID가 시간순으로 정렬되도록 설계했습니다. Discord는 Snowflake인 메시지 ID를 Cassandra 클러스터링 키로 써, 파티션 안의 행을 그 순서로 정렬합니다.",
  ],
  whenNotToUse: [
    "범위로 나누는 분산 저장소에서 쓰기가 많은 표의 첫 키일 때. Spanner 문서는 타임스탬프처럼 단조 증가하는 키가 새 행을 모두 키 공간의 같은 범위로 보내 핫스팟을 만든다고 경고합니다. Spanner는 UUIDv4를 권하고, 순차 값은 비트를 뒤집어 쓰는 방법을 제시합니다.",
    "ID에서 만든 시각이 드러나면 안 될 때. RFC 9562는 UUID에 든 타임스탬프가 생성 순서를 알려 주는 작은 공격 표면이라고 설명합니다. 보안과 관련된 용도에는 UUIDv4를 쓰라고 권합니다.",
    "노드 사이에서도 정확한 생성 순서가 필요할 때. 노드가 다른 ID의 순서는 각 노드의 시계가 맞는 만큼만 맞습니다. Snowflake README도 순서를 k-sorted까지만 보장하고, 시계가 뒤로 가면 마지막 ID의 시각을 넘을 때까지 ID를 만들지 않습니다.",
  ],
  cases: [
    {
      title: "Twitter Snowflake: 머신마다 64비트 ID 만들기",
      scenario:
        "머신마다 서로 묻지 않고 대략 시간순인 ID를 만듭니다. ID는 41비트 밀리초 시각(자체 epoch), 10비트 머신 ID, 12비트 시퀀스로 이뤄지고, 시퀀스는 머신마다 4096에서 돌아갑니다. NTP로 시계를 맞추되, 시계가 뒤로 가면 마지막 ID의 시각이 지날 때까지 생성을 거부합니다.",
      sourceLabel: "GitHub: twitter-archive/snowflake (snowflake-2010)",
      sourceUrl: "https://github.com/twitter-archive/snowflake/tree/snowflake-2010",
    },
    {
      title: "Instagram: PostgreSQL 안에서 시간순 ID 만들기",
      scenario:
        "샤드의 표마다 PL/pgSQL로 ID를 만듭니다. 41비트 밀리초 시각, 13비트 논리 샤드 ID, 1024로 나눈 10비트 자동 증가 시퀀스를 묶습니다. 별도 ID 서비스를 운영하는 복잡도를 피하려고 Snowflake와 비슷한 방식을 PostgreSQL 안으로 가져왔습니다.",
      sourceLabel: "Instagram Engineering: Sharding & IDs at Instagram (2011)",
      sourceUrl:
        "https://instagram-engineering.tumblr.com/post/10853187575/sharding-ids-at-instagram",
    },
    {
      title: "Discord: Snowflake 메시지 ID를 클러스터링 키로 쓰기",
      scenario:
        "채널의 메시지를 ID 순서로 저장합니다. 기본 키는 (channel_id, message_id)이고 message_id는 시간순으로 정렬되는 Snowflake입니다. 클러스터링 키는 파티션 안의 기본 키이자 행을 정렬하는 기준입니다.",
      sourceLabel: "Discord Blog: How Discord Stores Billions of Messages (2017)",
      sourceUrl: "https://discord.com/blog/how-discord-stores-billions-of-messages",
    },
    {
      title: "PostgreSQL 18: uuidv7() 기본값",
      scenario:
        "DB가 기본값으로 시간순 UUID를 만듭니다. PostgreSQL 18은 밀리초 Unix 시각, 밀리초 아래 시각, 무작위 비트로 UUIDv7을 만드는 uuidv7()을 더했습니다. 소스 주석은 rand_a 12비트에 밀리초 아래 시각을 넣는 RFC의 Method 3으로, 같은 백엔드 안에서 값이 늘 커지게 한다고 설명합니다.",
      sourceLabel: "PostgreSQL 18 Docs: UUID Functions",
      sourceUrl: "https://www.postgresql.org/docs/18/functions-uuid.html",
    },
  ],
  alternatives: [
    {
      name: "하이브리드 논리 시계",
      slug: "hybrid-logical-clock",
      reason:
        "노드 사이에서도 인과 순서를 지켜야 할 때 씁니다. 받은 메시지의 시각보다 큰 값을 매기므로, 시계가 뒤처진 노드에서도 결과가 원인 뒤에 놓입니다.",
    },
    {
      name: "램포트 시계",
      slug: "lamport-clock",
      reason:
        "만든 시각은 필요 없고 인과 순서만 지키면 될 때 씁니다. 카운터만으로 순서를 정하므로 시계 오차의 영향을 받지 않습니다.",
    },
  ],
};
