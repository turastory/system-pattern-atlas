import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/anti-corruption-layer.tsv
// 실행 기록: research/verify/anti-corruption-layer (TypeScript 6.0.3 컴파일러, ESLint 10.15.0,
// Node v24.21.0, 한 머신; evidence/verify/anti-corruption-layer)
export const guide: PatternGuide = {
  origin:
    "Eric Evans가 책 Domain-Driven Design: Tackling Complexity in the Heart of Software에서 처음 설명한 패턴입니다. Evans의 DDD Reference는 이 패턴을 컨텍스트 맵 패턴의 하나로, 공유 커널이나 컨포미스트와 나란히 정리합니다.",
  whenToUse: [
    "외부 시스템의 모델이 내 모델과 맞지 않을 때. Evans는 레거시 시스템의 모델이 대개 약하고, 잘 설계된 모델도 지금 프로젝트에 맞지 않아 따르기 어렵지만 통합은 꼭 필요할 수 있다고 씁니다. Microsoft도 의미가 다른 두 하위 시스템이 통신해야 할 때 이 패턴을 쓰라고 합니다.",
    "레거시에서 기능을 단계적으로 옮기는 동안 둘을 이어야 할 때. Microsoft는 여러 단계에 걸친 이전 중 새 시스템과 레거시의 통합을 유지해야 할 때를 첫 사용 조건으로 듭니다. AWS는 모놀리스에서 떼어 낸 서비스의 인터페이스가 달라졌을 때 호출하는 쪽을 고치지 않도록 이 계층을 둡니다.",
    "외부 API의 변경을 한곳에서 받아야 할 때. 이 항목의 기록에서 레거시 API가 상태 필드 이름을 바꾸자, 직접 읽는 변형은 서비스 파일 4개에 오류 5개가 났습니다. 번역 계층을 둔 변형은 서비스 파일 0개였고, 오류 4개가 모두 계층과 그 테스트 데이터에 났습니다.",
  ],
  whenNotToUse: [
    "두 모델의 의미 차이가 거의 없을 때. Microsoft는 새 시스템과 레거시 사이에 큰 의미 차이가 없으면 이 패턴이 맞지 않을 수 있다고 합니다. Evans는 상위 모델을 그대로 따르는 컨포미스트가 번역의 복잡함을 없애고 통합을 크게 단순하게 만든다고 씁니다.",
    "번역 말고 업무 규칙까지 계층에 넣게 될 때. Microsoft는 계층을 번역 로직에 집중하고 업무 규칙이나 오케스트레이션을 넣지 말라고 합니다. 규칙이 계층에 쌓이면 내 도메인 모델 밖에 또 하나의 모델이 생깁니다.",
    "호출 지연과 운영 부담을 감당할 수 없을 때. Microsoft는 계층이 두 시스템 사이 호출에 지연을 더하고, 관리하고 확장해야 할 서비스를 하나 더 만든다고 적습니다. AWS는 계층이 장애 단일 지점이 될 수 있어 재시도와 서킷 브레이커를 두라고 합니다.",
  ],
  cases: [
    {
      title: "AWS: 모놀리스에서 떼어 낸 사용자 서비스 앞의 ACL",
      scenario:
        "모놀리스의 장바구니 서비스가 사용자 서비스를 부르는데, 사용자 서비스는 마이크로서비스로 옮겨지며 인터페이스가 달라졌습니다. AWS 예시는 모놀리스 안에 UserServiceACL 클래스를 두어 주소 두 줄을 한 필드로 합치고 문자열 우편번호를 정수로 바꾼 뒤 API Gateway 뒤의 새 서비스를 부르게 해, 장바구니 쪽 코드는 바꾸지 않습니다.",
      sourceLabel: "AWS Prescriptive Guidance: Anti-corruption layer pattern",
      sourceUrl:
        "https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/acl.html",
    },
    {
      title: "Microsoft: 레거시 주문 시스템 앞의 Azure Functions",
      scenario:
        "클라이언트는 API Management를 거쳐 Azure Functions의 ProcessOrderFunction을 부르고, 이 함수가 REST DTO를 도메인 모델로, 도메인 모델을 레거시 DTO로 바꿔 레거시 주문 시스템에 넘깁니다. Azure Monitor와 Application Insights가 번역의 성공과 지연을 추적합니다.",
      sourceLabel: "Microsoft Azure Architecture Center: Anti-Corruption Layer pattern",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer",
    },
    {
      title: "Patterns of Legacy Displacement: 남는 계층과 걷어 낼 계층",
      scenario:
        "판매, 물류, 실적 업무를 지원하던 모놀리스를 대체하는 예에서, 새 시스템은 외부 물류 파트너 시스템과 계속 통합해야 해서 그 앞에 부패 방지 계층을 둡니다. 저자들은 이전 중에만 쓰는 구성 요소와 달리 이 계층은 대상 아키텍처에 남으므로 과도기 구성 요소로 보지 않습니다.",
      sourceLabel: "Cartwright, Horn, Lewis: Legacy Mimic (martinfowler.com), 2022",
      sourceUrl: "https://martinfowler.com/articles/patterns-legacy-displacement/legacy-mimic.html",
    },
  ],
  alternatives: [
    {
      name: "바운디드 컨텍스트",
      slug: "bounded-context",
      reason:
        "함께 씁니다. 부패 방지 계층은 내 바운디드 컨텍스트와 다른 컨텍스트나 레거시 시스템이 만나는 경계에 둡니다. Evans는 컨텍스트 사이 관계의 한 형태로 정리합니다.",
    },
    {
      name: "스트랭글러 피그",
      slug: "strangler-fig",
      reason:
        "함께 씁니다. 옛 시스템에서 기능을 하나씩 옮기는 동안 새 시스템이 옛 시스템을 불러야 할 때, 이 계층이 옛 모델이 새 코드로 스며드는 것을 막습니다.",
    },
    {
      name: "어댑터",
      slug: "adapter",
      reason:
        "계층 안에서 씁니다. Microsoft와 AWS는 이 계층을 어댑터나 퍼사드로 구현한다고 설명합니다. 어댑터는 인터페이스를 맞추고, 부패 방지 계층은 그 위에서 모델의 의미까지 번역합니다.",
    },
    {
      name: "퍼사드",
      slug: "facade",
      reason:
        "계층 안에서 씁니다. 복잡한 외부 시스템 호출을 내 도메인에 맞는 단순한 입구 하나로 감쌉니다.",
    },
  ],
};
