import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/sharding.tsv
// 수치는 research/verify/sharding에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정 5대를 샤드로, 호스트 Node 24의 snippets/sharding/router.ts로 라우팅).
export const guide: PatternGuide = {
  whenToUse: [
    "쓰기와 데이터가 DB 서버 한 대의 한계를 넘을 때. Azure 샤딩 패턴은 서버 한 대의 저장 공간, 연산, 네트워크에 끝이 있다고 설명합니다. 읽기 복제본은 쓰기 부하를 나누지 못하므로, 쓰기가 많으면 데이터를 샤드로 나눕니다.",
    "대부분의 요청이 샤드 키 하나로 끝날 때. Notion은 블록이 모두 한 워크스페이스에 속하고 사용자가 보통 한 워크스페이스 안에서 일해서 워크스페이스 ID를 샤드 키로 골랐습니다. 기록한 로컬 실행에서 id로 한 명을 찾는 조회는 샤드 하나에만 물었습니다.",
    "지역이나 테넌트별로 데이터를 떼어 놓아야 할 때. Azure 샤딩 패턴은 규정 때문에 데이터를 사용자 지역에 둬야 하거나 테넌트마다 물리적 격리가 필요할 때를 꼽습니다.",
  ],
  whenNotToUse: [
    "데이터와 처리량이 DB 한 대에 들어갈 때. Azure 샤딩 패턴은 샤딩이 개발, 운영, 테스트, 장애 복구에 영구적인 복잡도를 더한다고 설명합니다. 모니터링, 백업, 스키마 변경도 샤드마다 맞춰야 합니다.",
    "병목이 읽기일 때. 읽기 복제본과 캐시가 샤드 간 쿼리 없이 읽기를 덜어 줍니다. 한 DB 안의 테이블 파티셔닝으로 충분할 때도 여러 서버와 라우팅이 필요 없습니다.",
    "여러 행을 묶는 트랜잭션과 조인이 핵심일 때. Azure 샤딩 패턴은 대부분의 샤딩 시스템이 분산 트랜잭션을 피한다고 설명합니다. Figma는 원자적 샤드 간 트랜잭션을 지원하지 않고 부분 실패를 제품 로직에서 다룹니다. PostgreSQL의 postgres_fdw도 원격 트랜잭션을 2단계 커밋으로 묶지 않습니다.",
  ],
  cases: [
    {
      title: "Notion: 논리 샤드 480개, 물리 DB 32대",
      scenario:
        "워크스페이스 ID로 Postgres를 샤딩했습니다. 논리 샤드 480개를 물리 DB 32대에 15개씩 두고, 논리 샤드마다 Postgres 스키마를 씁니다. 480은 나누는 수가 많아 호스트를 32, 40, 48대로 늘려도 고르게 나눌 수 있습니다. 라우팅은 모두 애플리케이션에서 합니다.",
      sourceLabel:
        "Notion: Herding elephants: lessons learned from sharding Postgres at Notion (2021)",
      sourceUrl: "https://www.notion.com/blog/sharding-postgres-at-notion",
    },
    {
      title: "Instagram: 수천 개의 논리 샤드",
      scenario:
        "수천 개의 논리 샤드를 코드에서 훨씬 적은 물리 DB에 매핑합니다. 논리 샤드마다 Postgres 스키마를 쓰고, DB를 늘릴 때는 데이터를 다시 나누지 않고 논리 샤드 묶음을 옮깁니다. ID에 13비트 논리 샤드 ID를 넣어 ID만 보고 샤드를 찾습니다.",
      sourceLabel: "Instagram Engineering: Sharding & IDs at Instagram (2011)",
      sourceUrl:
        "https://instagram-engineering.tumblr.com/post/10853187575/sharding-ids-at-instagram",
    },
    {
      title: "Figma: 해시 샤드 키와 DBProxy",
      scenario:
        "2023년 9월 첫 수평 샤딩 테이블을 배포했습니다. UserID, FileID, OrgID 같은 샤드 키를 해시해 라우팅해, 자동 증가나 시간 접두 ID가 한 샤드에 몰리지 않게 했습니다. 샤드 키가 없는 쿼리는 DBProxy가 모든 샤드에 보내고 결과를 모읍니다.",
      sourceLabel: "Figma: How Figma's databases team lived to tell the scale (2024)",
      sourceUrl: "https://www.figma.com/blog/how-figmas-databases-team-lived-to-tell-the-scale/",
    },
    {
      title: "MongoDB: 해시 샤드 키와 scatter-gather",
      scenario:
        "단조 증가하는 샤드 키는 새 삽입을 한 샤드에 몹니다. 새 삽입이 모두 maxKey를 상한으로 하는 chunk로 가서 그 샤드가 쓰기 병목이 됩니다. 해시 샤드 키는 삽입을 클러스터 전체에 흩지만, 범위 쿼리는 모든 샤드에 브로드캐스트될 가능성이 커집니다. 샤드 키가 없는 쿼리도 모든 샤드에 갑니다.",
      sourceLabel: "MongoDB Manual: Choose a Shard Key",
      sourceUrl: "https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/",
    },
  ],
  alternatives: [
    {
      name: "일관 해싱",
      slug: "consistent-hashing",
      reason:
        "해시 샤딩에서 샤드가 늘거나 줄 때 옮길 행을 줄입니다. 기록한 로컬 실행에서 샤드 4개를 5개로 늘리자 hash mod N은 행의 80.0%, 해시 링은 20.1%를 옮겼습니다.",
    },
    {
      name: "핫 파티션",
      slug: "hot-partition",
      reason:
        "샤드 키 분포가 치우치거나 인기 키가 몰리면 한 샤드에 부하가 집중됩니다. 기록한 로컬 실행에서 주문의 40%를 낸 테넌트 하나 때문에 한 샤드가 평균의 2.20배를 받았습니다.",
    },
    {
      name: "읽기 복제본",
      slug: "read-replica",
      reason:
        "복제본은 읽기만 나누고, 샤딩은 쓰기까지 나눕니다. 읽기 복제본은 같은 데이터를 복사하고, 샤딩은 데이터를 나눠 담습니다. 병목이 읽기면 복제본이 더 단순합니다.",
    },
    {
      name: "셔플 샤딩",
      slug: "shuffle-sharding",
      reason:
        "이름이 비슷하지만 다른 기법입니다. 샤딩은 데이터를 나눠 저장하고, 셔플 샤딩은 고객마다 작업자 조합을 달리 줘 장애 영향 범위를 줄입니다.",
    },
    {
      name: "시간순 ID",
      slug: "time-ordered-id",
      reason:
        "Instagram은 ID에 논리 샤드 번호를 넣어 ID만 보고 샤드를 찾습니다. 시간순 ID를 범위 샤딩의 키로 쓰면 새 행이 모두 마지막 샤드로 갑니다.",
    },
    {
      name: "테이블 파티셔닝",
      slug: "table-partitioning",
      reason:
        "한 DB 안에서 테이블만 나눕니다. 여러 DB 서버와 라우팅 없이 필요한 파티션만 읽으므로, 서버 한 대로 충분하면 먼저 검토합니다.",
    },
  ],
};
