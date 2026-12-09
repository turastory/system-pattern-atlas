import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/adapter.tsv
// 실행 기록: research/verify/adapter (Go 1.26.0, golangci-lint 2.15.0, Apple M4 Pro 한 대;
// evidence/verify/adapter)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns: Elements of Reusable Object-Oriented Software가 구조 패턴의 하나로 정리했습니다. 의도는 클래스의 인터페이스를 클라이언트가 기대하는 다른 인터페이스로 바꾸는 것이고, 다른 이름은 Wrapper입니다.",
  whenToUse: [
    "쓰려는 클래스의 인터페이스가 필요한 모양과 다를 때. GoF는 기존 클래스를 쓰고 싶은데 그 인터페이스가 필요한 것과 맞지 않을 때를 첫 적용 조건으로 듭니다. Go 표준 라이브러리의 http.HandlerFunc는 보통 함수를 HTTP 핸들러로 쓰게 하는 어댑터입니다.",
    "외부 라이브러리를 바꿀 가능성이 있을 때. 이 항목의 기록에서 결제 SDK를 바꾸자, 직접 부르는 쪽은 checkout 파일 5개를 모두 고쳤습니다. 어댑터를 둔 쪽은 payments 패키지의 파일 3개만 바뀌었고 checkout 파일은 0개였습니다. SDK를 고르는 연결 코드 wire.go도 payments에 두었습니다.",
    "도메인 코드를 외부 라이브러리 없이 테스트하고 싶을 때. 도메인 코드가 자기 인터페이스만 알면 테스트는 가짜 구현을 넘기면 됩니다. 이 항목의 기록에서 어댑터 쪽 checkout 테스트 하나는 가짜 Gateway로 돌았고, SDK를 import한 checkout 파일은 테스트 파일을 포함해 0개였습니다.",
  ],
  whenNotToUse: [
    "인터페이스가 이미 맞을 때. Go에서는 필요한 메서드를 가진 타입이 선언 없이 인터페이스를 구현하고, TypeScript도 멤버만으로 타입 호환을 판단합니다. 맞는 인터페이스를 감싸면 이름만 다른 층이 하나 늘어납니다.",
    "호출 하나의 나노초가 중요한 경로일 때. 어댑터는 인터페이스를 거치는 호출 한 번을 더합니다. 이 항목의 기록에서 빈 메서드 호출이 0.76 ns에서 1.26 ns로 늘었고, 할당은 늘지 않았습니다.",
    "인터페이스가 아니라 모델의 뜻이 다를 때. GoF는 어댑터가 하는 일이 이름 바꾸기부터 전혀 다른 연산을 지원하는 것까지 다양하다고 씁니다. 상태 코드나 금액 단위처럼 의미를 옮겨야 하면 부패 방지 계층으로 번역을 한곳에 모읍니다.",
  ],
  cases: [
    {
      title: "Go net/http: HandlerFunc",
      scenario:
        'HTTP 서버는 ServeHTTP 메서드를 가진 Handler를 기대합니다. HandlerFunc 타입은 시그니처가 맞는 보통 함수를 Handler로 바꾸는 어댑터이고, ServeHTTP는 그 함수를 부를 뿐입니다. Effective Go는 http.Handle("/args", http.HandlerFunc(ArgServer))처럼 쓰는 예를 듭니다.',
      sourceLabel: "Effective Go: Interfaces and methods",
      sourceUrl: "https://go.dev/doc/effective_go#interface_methods",
    },
    {
      title: "SLF4J: 레거시 로깅 API를 받는 브리지 모듈",
      scenario:
        "의존하는 구성 요소가 SLF4J가 아닌 로깅 API를 쓰고 곧 바꾸지 않을 때, SLF4J는 log4j 1.x, JCL, java.util.logging 호출을 SLF4J 호출처럼 동작하게 돌리는 브리지 모듈을 줍니다. JCL은 commons-logging.jar를 jcl-over-slf4j.jar로 바꾸기만 하면 됩니다.",
      sourceLabel: "SLF4J: Bridging legacy APIs",
      sourceUrl: "https://www.slf4j.org/legacy.html",
    },
    {
      title: "Go log/slog: 기존 log 호출을 새 핸들러로",
      scenario:
        "slog.SetDefault를 부르면 log 패키지의 기본 Logger 출력이 slog의 Handler로 기록되어, log.Printf를 쓰는 기존 코드를 고치지 않아도 됩니다. slog.NewLogLogger는 Output 호출마다 Record를 지정한 Handler로 보내는 log.Logger를 돌려줍니다.",
      sourceLabel: "Go standard library: log/slog",
      sourceUrl: "https://pkg.go.dev/log/slog",
    },
  ],
  alternatives: [
    {
      name: "데코레이터",
      slug: "decorator",
      reason:
        "비교됩니다. 어댑터는 기존 객체에 다른 인터페이스를 주고, 데코레이터는 인터페이스를 유지하거나 넓히며 기능을 더합니다.",
    },
    {
      name: "퍼사드",
      slug: "facade",
      reason:
        "비교됩니다. 퍼사드는 하위 시스템 전체 앞에 새 인터페이스를 정의하고, 어댑터는 보통 객체 하나를 감싸 기존 인터페이스를 쓸 수 있게 합니다.",
    },
    {
      name: "부패 방지 계층",
      slug: "anti-corruption-layer",
      reason:
        "어댑터를 씁니다. 외부 시스템의 인터페이스에 더해 모델의 의미까지 내 도메인 모델로 번역하는 계층이고, Microsoft와 AWS는 이 계층을 어댑터나 퍼사드로 구현한다고 설명합니다.",
    },
    {
      name: "헥사고날 아키텍처",
      slug: "hexagonal-architecture",
      reason:
        "어댑터를 씁니다. Cockburn은 애플리케이션의 포트 바깥에 기술마다 어댑터를 두어, 바깥의 신호를 애플리케이션이 쓰는 API로 바꾸게 합니다.",
    },
  ],
};
