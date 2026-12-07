import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/decorator.tsv
// 실행 기록: research/verify/decorator (Go 1.26.0, golangci-lint 2.15.0, Apple M4 Pro 한 대;
// evidence/verify/decorator)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns: Elements of Reusable Object-Oriented Software가 구조 패턴의 하나로 정리했습니다. 의도는 객체에 책임을 동적으로 덧붙이는 것이고, 기능 확장에서 하위 클래스를 대신하는 유연한 방법입니다. 다른 이름은 Wrapper입니다.",
  whenToUse: [
    "객체마다 기능을 골라 붙이거나 뗄 때. GoF는 다른 객체에 영향을 주지 않고 개별 객체에 책임을 덧붙일 때와, 나중에 뗄 수 있는 책임일 때를 적용 조건으로 듭니다. Go의 http.Client는 Transport 필드에 어떤 RoundTripper든 받으므로, 클라이언트마다 다른 층을 쌓을 수 있습니다.",
    "독립적인 기능의 조합이 많을 때. 이 항목의 기록에서 조합마다 타입을 만들면 기능 3개에 7개, 4개에 15개가 필요했습니다. 데코레이터는 기능 5개에 타입 5개였습니다.",
    "상속할 수 없는 타입에 기능을 더할 때. GoF는 클래스 정의가 숨겨져 있거나 상속할 수 없을 때도 데코레이터를 쓴다고 적습니다. Go에는 타입 계층이 없으므로, http.Transport 같은 구체 타입에 기능을 더하려면 다른 RoundTripper로 감쌉니다.",
  ],
  whenNotToUse: [
    "층의 순서를 한곳에서 정하지 못할 때. 같은 층도 순서가 바뀌면 결과가 바뀝니다. 이 항목의 기록에서 Logging을 Auth 안쪽에 두자 로그 10줄 모두에 토큰이 찍혔고, Metrics를 Retry 안쪽에 두자 호출 10건 대신 시도 30건을 셌습니다.",
    "객체 정체성에 기대는 코드가 있을 때. GoF는 데코레이터로 감싼 객체가 원래 객체와 같은 객체가 아니므로 객체 정체성에 기대면 안 된다고 적습니다. 비슷한 작은 객체가 많아져 익히고 디버깅하기 어려울 수 있다는 점도 단점으로 듭니다.",
    "감쌀 컴포넌트 자체가 무거울 때. GoF는 컴포넌트 클래스가 본래 무거워 데코레이터를 쓰기에 비용이 클 때는 전략 패턴이 낫다고 씁니다. 컴포넌트가 확장 객체 목록을 들고 직접 부르는 방식이고, MacApp과 Bedrock이 이렇게 했습니다.",
  ],
  cases: [
    {
      title: "Go net/http: TimeoutHandler, StripPrefix, MaxBytesHandler",
      scenario:
        "세 함수 모두 Handler를 받아 Handler를 돌려줍니다. TimeoutHandler는 h를 시간 제한과 함께 실행하고 제한을 넘으면 503으로 답합니다. StripPrefix는 URL 경로에서 접두사를 지운 뒤 h를 부르고, MaxBytesHandler는 ResponseWriter와 Request.Body를 MaxBytesReader로 감싸 h를 실행합니다.",
      sourceLabel: "Go standard library: net/http",
      sourceUrl: "https://pkg.go.dev/net/http",
    },
    {
      title: "Go io: LimitReader와 TeeReader",
      scenario:
        "io.LimitReader는 r에서 읽되 n바이트 뒤에는 EOF로 멈추는 Reader를 돌려줍니다. io.TeeReader는 r에서 읽은 것을 w에 쓰는 Reader를 돌려줍니다. 둘 다 Reader를 받아 Reader를 돌려주므로 겹쳐 쓸 수 있습니다.",
      sourceLabel: "Go standard library: io",
      sourceUrl: "https://pkg.go.dev/io",
    },
    {
      title: "Java I/O: FilterInputStream과 BufferedInputStream",
      scenario:
        "FilterInputStream은 다른 입력 스트림을 감싸 기본 데이터 출처로 쓰고, 그 과정에서 데이터를 바꾸거나 기능을 더합니다. 하위 클래스인 BufferedInputStream은 감싼 입력 스트림에 버퍼링과 mark, reset 기능을 더합니다.",
      sourceLabel: "Java SE 21 API: java.io.FilterInputStream",
      sourceUrl:
        "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/io/FilterInputStream.html",
    },
  ],
  alternatives: [
    {
      name: "어댑터",
      slug: "adapter",
      reason:
        "비교됩니다. GoF는 데코레이터가 객체의 책임만 바꾸고 인터페이스는 바꾸지 않는 반면, 어댑터는 객체에 완전히 새 인터페이스를 준다고 구분합니다.",
    },
    {
      name: "프록시",
      slug: "proxy",
      reason:
        "비교됩니다. 구현은 비슷하지만 목적이 다릅니다. GoF는 데코레이터가 객체에 책임을 더하고, 프록시는 객체에 대한 접근을 통제한다고 씁니다.",
    },
    {
      name: "전략",
      slug: "strategy",
      reason:
        "대안입니다. GoF는 데코레이터가 객체의 겉을 바꾸고 전략이 속을 바꾼다고 설명합니다. 컴포넌트가 무거우면 전략 쪽이 낫습니다.",
    },
    {
      name: "컴포지트",
      slug: "composite",
      reason:
        "비교됩니다. 둘 다 재귀 합성 구조이고 데코레이터는 자식이 하나인 컴포지트로 볼 수 있지만, GoF는 데코레이터가 객체를 모으려는 것이 아니라 책임을 더하려는 것이라고 구분합니다.",
    },
  ],
};
