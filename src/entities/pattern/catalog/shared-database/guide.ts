import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/shared-database.tsv
// 실행 기록: research/verify/shared-database (SQLite 3.53.4 in Node.js 24.21.0, Go 1.26.0, Apple M4
// Pro 한 대의 로컬 실행; evidence/verify/shared-database). 질의와 데이터는 직접 만든 예시입니다.
export const guide: PatternGuide = {
  origin:
    "Martin Fowler는 2004년에 여러 애플리케이션이 데이터를 함께 저장하는 DB를 통합 DB(integration database)라 부르고 피해야 한다고 썼습니다. microservices.io는 서비스 여럿이 DB 하나를 공유하는 방식을 Shared database로 정리하고, 그 대안으로 Database per service를 둡니다.",
  whenToUse: [
    "다른 팀의 배포 뒤에 우리 질의가 깨질 때. 로그에 no such column 같은 오류가 다른 팀의 마이그레이션 직후에 나타납니다. 직접 만든 예시의 로컬 실행(SQLite)에서 열 이름 하나를 바꾸자 질의 7개 중 3개가 실패했고, 그중 2개는 다른 팀의 질의였습니다.",
    "오류 없이 다른 팀의 결과가 바뀔 때. 같은 로컬 실행에서 열 타입을 정수에서 문자열로 바꾸자 오류는 0건이었지만 질의 3개가 다른 행을 돌려줬고, 한도 검사가 한도를 넘는 주문을 허용했습니다.",
    "스키마를 바꿀 때마다 여러 팀의 일정을 맞춰야 할 때. Microsoft는 스키마가 바뀌면 그 DB에 기대는 모든 서비스가 변경을 조율해야 한다고 설명합니다. Datadog은 업그레이드 같은 일상 정비에도 회사 전체의 조율이 필요했다고 씁니다.",
    "한 서비스의 무거운 작업에 다른 서비스가 느려지거나 막힐 때. Stitch Fix는 한 애플리케이션의 오래 걸리는 작업이 다른 애플리케이션을 느리게 하고, DB 장애가 거의 모든 애플리케이션을 멈출 수 있다고 씁니다. 로컬 실행에서 고객 팀의 트랜잭션이 열린 동안 다른 테이블에 쓴 INSERT 20번이 모두 잠겼습니다.",
    "누가 어떤 테이블을 읽는지 아무도 모를 때. 서비스별 DB 사용자나 질의 표본으로 테이블마다 접근하는 서비스를 세어 봅니다. Datadog은 Database Monitoring의 질의 표본으로 30개가 넘는 팀과 데이터 도메인을 확인했습니다.",
  ],
  whenNotToUse: [
    "한 팀이 한 애플리케이션으로 쓰는 DB일 때. Fowler는 통합 DB를 애플리케이션 하나가 쓰는 애플리케이션 DB와 구분합니다. 스키마를 바꾸는 팀과 질의를 고치는 팀이 같으면 협상할 상대가 없습니다.",
    "DB 서버만 함께 쓰고 스키마와 테이블은 나눌 때. Microsoft는 서비스들이 같은 물리 DB 서버를 써도 안전하고, 같은 스키마나 같은 테이블을 읽고 쓸 때 문제가 생긴다고 설명합니다. 다만 서버 자원은 계속 나눠 씁니다.",
    "작은 조직이 아직 서비스를 나눌 이유가 없을 때. Datadog은 제품 시장 적합성을 서둘러 찾는 작은 회사에서는 워크로드가 작아 격리가 덜 중요하다고 씁니다. microservices.io는 익숙한 ACID 트랜잭션과 쉬운 운영을 이 방식의 장점으로 꼽습니다.",
  ],
  cases: [
    {
      title: "GitHub: mysql1을 스키마 도메인으로 나누기",
      scenario:
        "주요 기능의 데이터 상당 부분이 mysql1 클러스터 하나에 있었습니다. GitHub은 함께 쓰이는 테이블 묶음을 스키마 도메인으로 정해 db/schema-domains.yml에 적고, 한 질의가 같은 도메인의 테이블만 쓰는지 보는 질의 린터를 개발, 테스트 환경과 CI에, 트랜잭션 린터를 운영에 표본으로 붙였습니다. 나눈 뒤 mysql1에 있던 데이터를 맡은 호스트의 부하가 50% 줄었다고 밝혔습니다.",
      sourceLabel: "GitHub Blog: Partitioning GitHub's relational databases to handle scale (2021)",
      sourceUrl:
        "https://blog.github.com/engineering/infrastructure/partitioning-githubs-relational-databases-scale/",
    },
    {
      title: "Datadog: 공유 Postgres를 세 단계로 나누기",
      scenario:
        "팀들이 같은 DB 사용자로 접속하던 공유 DB를 도메인별로 나눕니다. 깨지기 쉬운 스키마 관리, 예측하기 어려운 시끄러운 이웃, 회사 전체가 맞춰야 하는 정비를 이유로 들었습니다. 도메인별 스키마 약 30개를 만들고 도메인 사이 외래 키를 없앤 뒤, 프록시와 권한으로 직접 접근을 줄이고 새 인스턴스로 옮깁니다. 2023년 12월부터 2025년 4월 초까지 테이블이 326개에서 257개로 줄었고, 쓰기 전환의 중단은 5초 미만이었습니다.",
      sourceLabel:
        "Datadog Engineering: Breaking up a monolith: How we're unwinding a shared database at scale (2025)",
      sourceUrl: "https://www.datadoghq.com/blog/engineering/unwinding-shared-database/",
    },
    {
      title: "Stitch Fix: 인터페이스부터 세워 DB 공유 풀기",
      scenario:
        "공유 DB를 팀 사이의 결합점이자 단일 장애점으로 보고 단계적으로 풉니다. 먼저 호출하는 쪽에 의미 있는 서비스 인터페이스를 만들어 공유 테이블에 직접 접근하는 코드를 그 뒤로 모으고, 원격 서비스로 바꾼 다음, 테이블을 그 서비스만 쓰는 비공개 DB로 옮깁니다.",
      sourceLabel: "Stitch Fix Technology: Unsharing the Database (Randy Shoup, 2016)",
      sourceUrl: "https://multithreaded.stitchfix.com/blog/2016/05/03/un-sharing-the-database/",
    },
  ],
  alternatives: [
    {
      name: "바운디드 컨텍스트",
      slug: "bounded-context",
      reason:
        "테이블의 주인을 정하는 기준입니다. 문맥마다 자기 데이터를 소유하게 해 다른 서비스가 테이블을 직접 읽고 쓰지 않게 합니다.",
    },
    {
      name: "마이크로서비스",
      slug: "microservices",
      reason:
        "함께 봅니다. Lewis와 Fowler는 마이크로서비스가 서비스마다 자기 DB를 관리하는 쪽을 선호한다고 쓰고, microservices.io는 Database per service가 이 구조에서 필요해진다고 설명합니다.",
    },
    {
      name: "변경 데이터 캡처",
      slug: "change-data-capture",
      reason:
        "다른 도메인의 데이터 사본이 필요할 때 씁니다. Datadog은 도메인 사이 일관성을 변경 데이터 캡처나 Postgres 복제로 맞춥니다.",
    },
    {
      name: "사가",
      slug: "saga",
      reason:
        "DB를 나눈 뒤 여러 서비스에 걸친 변경을 맞출 때 씁니다. microservices.io는 사가를 최종 일관성 트랜잭션을 구현하는 방법으로 듭니다.",
    },
    {
      name: "분산 모놀리스",
      slug: "distributed-monolith",
      reason:
        "공유 DB가 이어질 수 있는 구조입니다. Microsoft는 서비스 결합의 원인으로 공유 DB 스키마를 들고, 스키마가 바뀌면 그 DB에 기대는 모든 서비스가 변경을 조율해야 한다고 설명합니다.",
    },
  ],
};
