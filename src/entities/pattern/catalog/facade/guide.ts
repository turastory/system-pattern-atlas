import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/facade.tsv
// 실행 기록: research/verify/facade (Go 1.26.0, golangci-lint 2.15.0, Apple M4 Pro 한 대;
// evidence/verify/facade)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns가 구조 패턴의 하나로 정리했습니다. 의도는 하위 시스템의 여러 인터페이스에 하나로 묶인 인터페이스를 주는 것이고, 퍼사드는 하위 시스템을 쓰기 쉽게 하는 더 높은 수준의 인터페이스를 정의합니다.",
  whenToUse: [
    "복잡한 하위 시스템에 단순한 기본 입구가 필요할 때. GoF는 복잡한 하위 시스템에 단순한 인터페이스를 주고 싶을 때를 첫 적용 조건으로 들고, 퍼사드가 대부분의 클라이언트에 충분한 기본 뷰를 준다고 설명합니다. 이 항목의 기록에서 주문 클라이언트 4개의 코드는 하위 시스템을 직접 부를 때 144줄, 퍼사드를 거칠 때 20줄이었습니다.",
    "여러 클라이언트가 같은 호출 순서와 되돌리기를 반복할 때. 순서와 되돌리기를 퍼사드 한곳에 두면 테스트도 한곳에 둡니다. 이 항목의 기록에서 순서를 확인하는 테스트는 클라이언트 4곳에 12개였고, 퍼사드를 두자 한 파일에 3개였습니다. 배송 API가 바뀌었을 때 클라이언트 파일은 직접 부르는 쪽에서 8개, 퍼사드 쪽에서 0개가 바뀌었습니다.",
    "하위 시스템을 계층으로 나누고 계층 사이 입구를 정하고 싶을 때. GoF는 하위 시스템의 각 계층마다 입구를 정하는 데 퍼사드를 쓰라고 하고, 하위 시스템끼리 퍼사드로만 통신하게 해 의존을 줄일 수 있다고 설명합니다.",
  ],
  whenNotToUse: [
    "클라이언트마다 하위 시스템의 서로 다른 세부가 필요할 때. Shalloway와 Trott는 퍼사드가 완전하지 않아 클라이언트가 쓸 수 없는 기능이 생길 수 있다고 적습니다. GoF의 퍼사드는 필요한 클라이언트가 하위 시스템 클래스를 직접 쓰는 것을 막지 않습니다.",
    "관련 없는 기능까지 한 퍼사드에 모을 때. refactoring.guru는 퍼사드가 앱의 모든 클래스에 결합된 갓 오브젝트가 될 수 있다고 경고합니다. 이 항목의 기록에서 다른 화면용 메서드 4개를 측정용으로 더한 퍼사드는 메서드가 1개에서 5개가 됐습니다. 가격만 보는 클라이언트를 이 퍼사드로 옮기자 의존하는 패키지가 1개에서 5개가 됐습니다.",
    "객체 사이의 통신 자체를 새로 짜야 할 때. GoF는 중재자가 동료 객체 사이의 임의 통신을 추상화하고 어느 한 객체에도 속하지 않는 기능을 모으는 반면, 퍼사드는 하위 시스템 객체에 대한 인터페이스를 추상화해 쓰기 쉽게 할 뿐 새 기능을 정의하지 않는다고 구분합니다.",
  ],
  cases: [
    {
      title: "SLF4J: 로깅 프레임워크 앞의 퍼사드",
      scenario:
        "SLF4J는 여러 로깅 프레임워크에 대한 단순한 퍼사드, 곧 추상화입니다. 라이브러리 코드는 SLF4J API만 부르고, 최종 사용자가 배포할 때 클래스패스에 원하는 프레임워크의 바인딩을 넣어 실제 로깅 구현을 고릅니다.",
      sourceLabel: "SLF4J user manual",
      sourceUrl: "https://www.slf4j.org/manual.html",
    },
    {
      title: "API 게이트웨이: 서비스 묶음 앞의 입구",
      scenario:
        "Chris Richardson은 마이크로서비스 앞의 API 게이트웨이가 시스템 내부 구조를 감추고 클라이언트마다 맞춘 API를 준다고 설명하고, 객체 설계의 퍼사드 패턴과 비슷하다고 적습니다.",
      sourceLabel:
        "Chris Richardson, NGINX blog: Building Microservices: Using an API Gateway (2015)",
      sourceUrl:
        "https://www.f5.com/company/blog/nginx/building-microservices-using-an-api-gateway",
    },
    {
      title: "Azure 부패 방지 계층: 레거시 주문 시스템 앞의 퍼사드",
      scenario:
        "Microsoft는 의미가 다른 하위 시스템 사이에 퍼사드나 어댑터 계층을 두라고 합니다. 예시에서 API Management는 인증, 스로틀링, REST 퍼사드를 맡고, Azure Functions가 새 시스템과 레거시 주문 시스템의 모델을 번역합니다.",
      sourceLabel: "Azure Architecture Center: Anti-Corruption Layer pattern",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer",
    },
  ],
  alternatives: [
    {
      name: "어댑터",
      slug: "adapter",
      reason:
        "비교됩니다. 퍼사드는 기존 객체들에 새 인터페이스를 정의하고, 어댑터는 기존 인터페이스를 쓸 수 있게 맞춥니다.",
    },
    {
      name: "API 게이트웨이",
      slug: "api-gateway",
      reason:
        "서비스 묶음 앞에 둔 네트워크 수준의 입구입니다. Chris Richardson은 API 게이트웨이가 객체 설계의 퍼사드 패턴과 비슷하다고 설명합니다. 같은 프로세스 안의 모듈을 감출 때는 코드의 퍼사드로 충분합니다.",
    },
    {
      name: "부패 방지 계층",
      slug: "anti-corruption-layer",
      reason:
        "퍼사드를 씁니다. Microsoft는 의미가 다른 하위 시스템 사이에 퍼사드나 어댑터 계층을 두고, 그 계층이 두 시스템 사이 요청을 번역한다고 설명합니다.",
    },
    {
      name: "중재자",
      reason:
        "비교됩니다. GoF는 중재자가 동료 객체 사이의 통신을 한곳에 모으고 어느 한 객체에도 속하지 않는 기능을 맡는 반면, 퍼사드는 하위 시스템을 쓰기 쉽게 할 뿐이고 하위 시스템은 퍼사드를 모른다고 구분합니다.",
    },
  ],
};
