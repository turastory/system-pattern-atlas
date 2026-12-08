import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/contract-testing.tsv
// 실행 기록: research/verify/contract-testing (Node v24.21.0, @pact-foundation/pact 17.1.4,
// Apple M4 Pro 한 대; evidence/verify/contract-testing)
export const guide: PatternGuide = {
  origin:
    "Ian Robinson이 2006년 martinfowler.com에 쓴 글 Consumer-Driven Contracts가 소비자 주도 계약을 정리했습니다. 제공자 계약은 닫혀 있고 완전하지만, 소비자 계약은 그 소비자가 쓰는 부분만 담아 열려 있고 불완전합니다. Martin Fowler는 2011년 bliki에서 테스트 대역이 실제 서비스와 같은 답을 주는지 확인하는 테스트를 Integration Contract Test라고 불렀고, 2018년에 이름을 ContractTest로 바꿨습니다.",
  whenToUse: [
    "따로 배포하는 서비스가 서로의 API를 부를 때. Robinson은 소비자 주도 계약이 변경을 계획하는 데 필요한 세밀한 통찰과 빠른 피드백을 주고, 깨는 변경이면 제공자가 즉시 알 수 있다고 씁니다. 이 항목의 기록에서 totalCents 이름을 바꾼 릴리스는 제공자 단위 테스트와 스텁을 쓴 소비자 테스트를 모두 통과했고, Pact 검증은 제공자 빌드에서 Actual map is missing the following keys: totalCents로 실패했습니다.",
    "모든 서비스를 함께 띄우는 E2E 테스트가 느리고 불안정할 때. GOV.UK Pay 팀은 Docker Compose로 모든 마이크로서비스를 띄운 E2E 테스트가 시간과 자원을 많이 쓴다고 보고 Pact로 옮겼습니다. Practical Test Pyramid는 E2E 테스트가 불안정하기로 악명 높고, 유지보수가 많고 느리다고 씁니다.",
    "손으로 쓴 스텁이 실제 제공자와 어긋날까 걱정될 때. Spring Cloud Contract는 클라이언트가 쓰는 스텁이 서버 구현과 똑같이 동작하게 하는 것을 목적으로 듭니다. 이 항목의 TypeScript 예제는 pact 파일에서 스텁을 만들어, 소비자 단위 테스트가 제공자가 검증하는 파일과 같은 답을 쓰게 합니다.",
  ],
  whenNotToUse: [
    "소비자를 하나하나 알 수 없을 때. Pact 문서는 공개 API처럼 소비자를 식별할 수 없는 경우를 맞지 않는 곳으로 듭니다. Robinson도 이 패턴을 한 기업 안이나 서로 아는 서비스의 닫힌 공동체에 적용된다고 씁니다.",
    "제공자의 기능이나 성능을 확인하려 할 때. Pact 문서는 제공자의 기능 테스트는 제공자 자신의 테스트가 할 일이라고 적고, 성능과 부하 테스트도 맞지 않는 곳으로 듭니다. 계약은 소비자가 기대하는 응답의 모양만 확인합니다.",
    "상대 팀이 계약 파일을 받아 검증하지 않을 때. Pact 문서는 다른 쪽 팀이 Pact를 함께 쓰지 않는 API를 맞지 않는 곳으로 듭니다. Robinson은 이 패턴이 이미 복잡한 서비스 인프라에 복잡성과 프로토콜 의존을 한 층 더한다고 씁니다.",
  ],
  cases: [
    {
      title: "GOV.UK Pay: Docker Compose E2E 테스트에서 Pact로 옮기기",
      scenario:
        "모든 마이크로서비스를 Docker Compose로 띄운 E2E 테스트가 시간과 자원을 많이 써서, 소비자가 pact를 Pact Broker에 올리고 배포 전에 호환되는지 묻는 방식으로 옮겼습니다. 가장 복잡한 문제는 소비자와 제공자 빌드 사이의 순환 의존이었고, 옮기는 동안 E2E 테스트도 계속 돌렸습니다.",
      sourceLabel:
        "GOV.UK Technology blog: Lessons learnt using contract testing in GOV.UK Pay (2019)",
      sourceUrl:
        "https://technology.blog.gov.uk/2019/01/29/lessons-learnt-using-contract-testing-in-gov-uk-pay/",
    },
    {
      title: "eBay Notification Platform: Spring Cloud Contract에서 Pact로 다시 쓰기",
      scenario:
        "여러 소비자와 호환을 지키며 API를 바꾸려고 계약 테스트를 도입했고, Spring Cloud Contract로 쓴 테스트를 Pact로 다시 썼습니다. 팀은 Pact Broker가 손으로 관리하던 공유 계약 저장소의 단점을 많이 풀었다고 씁니다.",
      sourceLabel: "eBay Tech Blog: API Evolution with Confidence (2023)",
      sourceUrl:
        "https://innovation.ebayinc.com/tech/engineering/api-evolution-with-confidence-a-case-study-of-contract-testing-adoption-at-ebay/",
    },
    {
      title: "Spring Cloud Contract: 계약에서 만든 WireMock 스텁",
      scenario:
        "계약 하나에서 제공자 쪽 테스트와 소비자가 쓸 HTTP 스텁을 만듭니다. 기본 HTTP 스텁 서버는 WireMock이고, 문서는 스텁을 호출하는 서비스가 만들고 제공자 쪽에서 테스트했으므로 믿을 수 있다고 적습니다.",
      sourceLabel: "Spring Cloud Contract reference: Introducing Spring Cloud Contract",
      sourceUrl:
        "https://docs.spring.io/spring-cloud-contract/reference/getting-started/introducing-spring-cloud-contract.html",
    },
  ],
  alternatives: [
    {
      name: "테스트 대역",
      slug: "test-double",
      reason:
        "실제 제공자 대신 미리 정한 답을 주는 스텁으로 소비자를 테스트합니다. 빠르지만 스텁은 쓴 시점의 답을 그대로 들고 있어서, 이 항목의 기록에서 이름이 바뀐 필드를 놓쳤습니다.",
    },
    {
      name: "테스트 피라미드",
      slug: "test-pyramid",
      reason:
        "서비스 사이 확인을 피라미드 위쪽의 E2E 테스트에 맡기는 선택입니다. 실제 호출을 그대로 확인하지만, Practical Test Pyramid는 E2E 테스트가 불안정하고 느리며 모든 서비스를 띄워야 한다고 씁니다.",
    },
    {
      name: "확장 후 축소",
      slug: "expand-contract",
      reason:
        "깨는 변경을 확장, 이전, 축소 세 단계로 나눠 옛 필드와 새 필드를 함께 둡니다. 계약 테스트가 깨짐을 알려 주는 쪽이라면, 이 방식은 깨지 않고 바꾸는 쪽이라 함께 씁니다.",
    },
  ],
};
