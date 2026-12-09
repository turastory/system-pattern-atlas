import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/distributed-monolith.tsv
// 실행 기록: research/verify/distributed-monolith (Go 1.26.0 go test, 시드 2020, Apple M4 Pro 한 대;
// evidence/verify/distributed-monolith). 수치는 snippets/distributed-monolith/coupling.go 모델의
// 시뮬레이션입니다.
export const guide: PatternGuide = {
  origin:
    "Sam Newman이 QCon London 2020 발표에서 모놀리스 중 최악이라고 부른 구조로, 서비스는 여럿인데 모든 것을 같은 때 배포해야 하는 시스템을 말합니다. 그는 마이크로서비스를 고르는 여러 이유 중 자신이 거듭 돌아오는 것이 독립 배포라고 말합니다.",
  whenToUse: [
    "기능 하나를 내려고 여러 서비스를 함께 배포해야 할 때. Newman은 이것을 분산 모놀리스의 정의로 듭니다. 이 시뮬레이션에서 다섯 서비스가 같은 주문 모델을 컴파일하자 변경 200개 중 87개가 다섯 서비스를 한 릴리스로 함께 내보냈습니다.",
    "배포 일정을 맞추는 사람이나 릴리스 트레인이 필요할 때. Newman은 릴리스 조율을 전담하는 역할이 있다면 분산 모놀리스일 가능성이 높다고 보고, 릴리스 트레인을 너무 오래 유지하면 모든 서비스를 함께 배포하는 데 익숙해져 분산 모놀리스가 된다고 경고합니다. 배포 기록에서 같은 시각에 함께 나간 서비스 묶음을 세면 드러납니다.",
    "두 서비스를 거듭 함께 바꿀 때. Lewis와 Fowler는 이것이 두 서비스를 합쳐야 한다는 신호라고 씁니다. Microsoft는 함께 바뀌는 기능이 다른 서비스에 있으면 한쪽 변경이 다른 쪽 수정을 불러 강하게 결합된다고 설명합니다.",
    "서비스 하나의 장애가 모든 요청을 실패시킬 때. 분산 트레이스에서 요청 하나가 동기로 거치는 서비스 수를 봅니다. 이 시뮬레이션에서 order가 네 서비스를 모두 동기로 부르자 notify 하나가 내려갔을 때 주문 10,000건이 모두 실패했습니다.",
  ],
  whenNotToUse: [
    "팀이 작아 한꺼번에 배포해도 부담이 없을 때. Fowler는 열 명에서 스무 명쯤은 깊고 비공식적으로 소통해 모놀리스를 만들게 되고 그래도 괜찮다고 씁니다. Shopify는 마이크로서비스 대신 모듈러 모놀리스를 택했습니다. 처음부터 하나로 배포하는 시스템은 분산 모놀리스가 아니라 모놀리스입니다.",
    "서비스 개수만 보고 판단할 때. Newman의 기준은 서비스가 몇 개인지가 아니라 따로 배포할 수 있는지입니다. 서비스가 많아도 각자 배포한다면 이 구조가 아닙니다.",
    "서비스 사이 계약이 하위 호환을 지키며 바뀔 때. Newman은 독립 배포를 원하면 하위 호환성이 필요하다고 말합니다. 확장 후 축소처럼 옛 필드와 새 필드를 함께 두고 차례로 배포한다면 여러 서비스가 바뀌어도 함께 배포하지는 않습니다.",
  ],
  cases: [
    {
      title: "Segment: 공유 라이브러리 때문에 서비스 140여 개를 배포하기",
      scenario:
        "목적지마다 서비스를 따로 뒀지만 공유 라이브러리로 묶여 있었습니다. Segment는 공유 라이브러리 변경을 테스트하고 배포하는 일이 모든 목적지에 영향을 줬고, 수십 개 서비스를 테스트하고 배포해야 해서 라이브러리 개선이 위험한 일이 됐다고 씁니다. 라이브러리 버전은 서비스마다 갈라졌습니다. 서비스 하나로 합친 뒤에는 공유 라이브러리 하나를 바꾸려고 140개 넘는 서비스를 배포할 필요가 없어졌습니다.",
      sourceLabel: "Segment (Twilio blog): Goodbye Microservices, 2018",
      sourceUrl:
        "https://www.twilio.com/en-us/blog/developers/best-practices/goodbye-microservices",
    },
    {
      title: "Uber: 기능 하나에 여러 서비스를 거치던 구조를 도메인으로 묶기",
      scenario:
        "간단한 기능 하나에도 여러 서비스에 걸쳐 일해야 했습니다. 회의와 설계, 코드 리뷰에 시간이 들었고, 장애 원인 하나를 찾으려면 12개 팀의 서비스 50개쯤을 살펴야 했습니다. Uber는 관련 서비스를 도메인으로 묶고 도메인마다 게이트웨이를 입구로 두는 DOMA로 핵심 서비스 약 2,200개를 도메인 70개쯤으로 분류했습니다. 제품 팀은 여러 하위 서비스 대신 하나만 부르게 됐고, 플랫폼의 새 기능 연동 시간이 25에서 50% 줄었다고 밝혔습니다.",
      sourceLabel: "Uber Engineering: Introducing Domain-Oriented Microservice Architecture, 2020",
      sourceUrl: "https://www.uber.com/blog/microservice-architecture/",
    },
    {
      title: "Shopify: 나누는 대신 모듈러 모놀리스로",
      scenario:
        "마이크로서비스 대신 모듈러 모놀리스를 택했습니다. 여러 배포 파이프라인, 서비스 사이 호출의 지연과 신뢰성 비용, 서비스에 걸친 리팩터링의 어려움을 이유로 들었습니다. 코드를 주문, 배송, 재고, 청구 같은 컴포넌트로 다시 나누고, CI의 호출 그래프로 공개 인터페이스가 아닌 컴포넌트 사이 호출을 잡습니다.",
      sourceLabel: "Shopify Engineering: Deconstructing the Monolith, 2019",
      sourceUrl:
        "https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity",
    },
  ],
  alternatives: [
    {
      name: "마이크로서비스",
      slug: "microservices",
      reason:
        "나란히 봅니다. 겉모습은 마이크로서비스지만 독립 배포와 장애 격리가 안 되는 상태가 분산 모놀리스입니다.",
    },
    {
      name: "바운디드 컨텍스트",
      slug: "bounded-context",
      reason:
        "서비스 경계를 도메인 문맥에 맞춰 나눕니다. 서비스끼리 함께 바뀌어야 하는 일이 줄어듭니다.",
    },
    {
      name: "계약 테스트",
      slug: "contract-testing",
      reason:
        "서비스 사이 계약을 테스트로 고정해 함께 배포하지 않고도 호환을 확인합니다. Pact의 can-i-deploy가 배포 직전에 이 질문에 답합니다.",
    },
    {
      name: "공유 데이터베이스",
      slug: "shared-database",
      reason:
        "서비스 사이 결합의 원인입니다. Microsoft는 서비스 결합의 원인으로 공유 DB 스키마를 들고, 스키마가 바뀌면 그 DB에 기대는 모든 서비스가 변경을 조율해야 한다고 설명합니다.",
    },
    {
      name: "연쇄 장애",
      slug: "cascading-failure",
      reason:
        "한 서비스의 장애가 다른 서비스로 번지는 현상입니다. 서비스 사이 결합이 강할수록 장애가 그대로 이어집니다.",
    },
    {
      name: "콘웨이의 법칙",
      slug: "conways-law",
      reason:
        "함께 봅니다. Fowler는 계층별로 나뉜 팀이 기능마다 계층 사이의 긴밀한 협업이 필요한 구조를 만든다고 씁니다.",
    },
  ],
};
