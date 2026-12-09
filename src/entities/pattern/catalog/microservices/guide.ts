import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/microservices.tsv
// 실행 기록: research/verify/microservices (Go 1.26.0, SQLite, loopback HTTP, 한 머신;
// evidence/verify/microservices)
export const guide: PatternGuide = {
  whenToUse: [
    "팀마다 다른 속도로 배포해야 할 때. 모놀리스는 작은 부분을 바꿔도 전체를 다시 빌드하고 배포해야 해서 변경 주기가 묶입니다. 서비스로 나누면 서비스 하나만 고쳐 배포할 수 있습니다. 이 항목의 기록에서 결제 규칙 한 줄을 바꾸자 서비스 바이너리 세 개 중 payment-svc만 바뀌었습니다.",
    "부분마다 필요한 자원이 달라 따로 늘려야 할 때. Lewis와 Fowler는 모놀리스는 자원이 더 필요한 부분만이 아니라 애플리케이션 전체를 늘려야 한다고 지적합니다. Microsoft는 서비스를 따로 늘릴 수 있어 자원이 더 필요한 하위 시스템만 늘릴 수 있다고 설명합니다.",
    "모놀리스로 다루기 어려울 만큼 시스템이 커졌을 때. Fowler는 모놀리스로 관리하기에 너무 복잡한 시스템이 아니면 마이크로서비스를 고려하지도 말라고 하고, 크기가 가장 큰 요인이라고 봅니다.",
  ],
  whenNotToUse: [
    "도메인 경계가 아직 분명하지 않을 때. Fowler는 경험 많은 설계자도 처음부터 경계를 맞히기 어렵고, 서비스 사이로 기능을 옮기는 리팩터링은 모놀리스 안보다 훨씬 어렵다고 씁니다. 그래서 MonolithFirst에서 새 애플리케이션을 먼저 모놀리스로 만들어 맞는 경계를 찾은 뒤 나누는 전략을 권합니다.",
    "두 서비스를 매번 함께 바꾸게 될 때. Lewis와 Fowler는 두 서비스를 거듭 함께 바꾸고 있다면 합쳐야 한다는 신호라고 씁니다. Microsoft도 함께 바뀌는 기능은 함께 묶어 배포하라고 하고, 따로 두면 한쪽 변경이 다른 쪽 수정을 부르는 강한 결합이 된다고 설명합니다.",
    "여러 단계를 한 트랜잭션으로 묶어야 하고 호출 지연을 아껴야 할 때. 서비스마다 DB가 따로면 변경이 ACID 트랜잭션 하나가 되기 어렵고, 호출마다 네트워크를 지납니다. 이 항목의 기록에서 p50이 11µs에서 114µs로 늘었고, 보상 단계가 없으면 주문 1,000건 중 예약 200건이 남았습니다. 한 머신에서 잰 로컬 값입니다.",
    "분산 시스템을 운영할 준비가 안 됐을 때. Microsoft는 마이크로서비스가 성숙한 DevOps 문화를 요구하고, 서비스 디스커버리, 데이터 일관성, 서비스 사이 통신 같은 문제를 함께 설계해야 한다고 설명합니다. Fowler는 이 복잡도가 프로젝트의 비용과 위험에 붙는 프리미엄이라고 부릅니다.",
  ],
  cases: [
    {
      title: "Segment: 서비스 140여 개를 하나로 합치기",
      scenario:
        "Segment는 목적지마다 서비스와 큐를 따로 두다가 서비스가 140개를 넘었습니다. 공유 라이브러리 버전이 서비스마다 갈라지고 운영 부담이 목적지 수만큼 늘어, Centrifuge가 개별 큐를 대신하는 서비스 하나로 합쳤습니다. 저장소를 하나로 모으고 의존성 120개를 버전 하나씩으로 맞췄으며, 공유 라이브러리 개선은 마이크로서비스 구조일 때 32건이었고, 1년 뒤에는 46건이었다고 밝혔습니다.",
      sourceLabel: "Segment (Twilio blog): Goodbye Microservices, 2018",
      sourceUrl:
        "https://www.twilio.com/en-us/blog/developers/best-practices/goodbye-microservices",
    },
    {
      title: "Uber: 마이크로서비스 2,200개를 도메인으로 묶기",
      scenario:
        "Uber는 핵심 마이크로서비스가 약 2,200개였고, 장애 원인 하나를 찾으려면 12개 팀의 서비스 50개쯤을 살펴야 했다고 설명합니다. 관련 서비스를 도메인으로 묶고 도메인마다 게이트웨이 하나를 입구로 두는 DOMA로 옮겨 약 70개 도메인으로 분류했고, 플랫폼의 새 기능 연동 시간이 25에서 50% 줄었다고 밝혔습니다.",
      sourceLabel: "Uber Engineering: Introducing Domain-Oriented Microservice Architecture, 2020",
      sourceUrl: "https://www.uber.com/blog/microservice-architecture/",
    },
    {
      title: "Shopify: 나누는 대신 모듈러 모놀리스로",
      scenario:
        "Shopify는 여러 배포 파이프라인, 서비스 사이 호출의 지연과 신뢰성 저하, 서비스에 걸친 리팩터링의 어려움을 들어 마이크로서비스 대신 모듈러 모놀리스를 택했습니다. 코드를 주문, 배송, 재고, 청구 같은 실제 개념의 컴포넌트로 다시 나누고, CI에서 호출 그래프를 만들어 공개 인터페이스가 아닌 컴포넌트 간 호출을 위반으로 잡았습니다.",
      sourceLabel: "Shopify Engineering: Deconstructing the Monolith, 2019",
      sourceUrl:
        "https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity",
    },
  ],
  alternatives: [
    {
      name: "바운디드 컨텍스트",
      slug: "bounded-context",
      reason:
        "서비스 경계를 바운디드 컨텍스트에 맞춥니다. Microsoft는 서비스 하나가 바운디드 컨텍스트 안의 비즈니스 기능 하나를 맡게 하라고 설명합니다.",
    },
    {
      name: "사가",
      slug: "saga",
      reason:
        "함께 씁니다. 서비스마다 DB가 따로이면 여러 서비스에 걸친 변경은 사가의 로컬 트랜잭션과 보상 단계로 맞춥니다.",
    },
    {
      name: "분산 모놀리스",
      slug: "distributed-monolith",
      reason:
        "서비스로 나눴지만 함께 배포하고 함께 장애가 나는 상태입니다. 나눈 서비스를 매번 같이 바꾸고 있다면 이쪽에 가깝습니다.",
    },
    {
      name: "API 게이트웨이",
      slug: "api-gateway",
      reason:
        "함께 씁니다. 클라이언트가 서비스 구성을 몰라도 되도록 여러 서비스 앞에 입구 하나를 둡니다.",
    },
    {
      name: "콘웨이의 법칙",
      slug: "conways-law",
      reason:
        "함께 봅니다. Lewis와 Fowler는 서비스를 비즈니스 기능으로 나누는 근거로 시스템 구조가 조직의 소통 구조를 닮는다는 이 법칙을 듭니다.",
    },
  ],
};
