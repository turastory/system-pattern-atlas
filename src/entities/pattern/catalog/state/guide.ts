import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/state.tsv
// 실행 기록: research/verify/state (Go 1.26.0, golangci-lint 2.15.0, TypeScript 6.0.3,
// Apple M4 Pro 한 대; evidence/verify/state)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns가 행동 패턴의 하나로 정리했고, 다른 이름은 Objects for States입니다. 의도는 객체의 내부 상태가 바뀌면 동작도 바뀌게 해, 객체가 클래스를 바꾼 것처럼 보이게 하는 것입니다. 책의 예는 Established, Listening, Closed 상태를 오가는 TCPConnection입니다.",
  whenToUse: [
    "같은 상태 조건문이 여러 연산에 반복될 때. GoF는 연산마다 객체의 상태에 따른 여러 갈래의 조건문이 있고 여러 연산이 같은 구조를 가질 때를 적용 조건으로 듭니다. 이 항목의 기록에서 단계마다 불리언 플래그를 둔 주문은 포장 단계를 더할 때 선언 9곳을 고쳤고, exhaustive 린터는 그중 ship과 cancel의 조건을 짚지 않았습니다.",
    "허용되지 않는 전이를 막아야 할 때. GoF는 상태를 내부 데이터 값으로만 두면 전이가 변수 대입으로만 나타나고, 상태 객체를 두면 전이가 드러나며 일관되지 않은 내부 상태를 막을 수 있다고 적습니다. 이 항목의 기록에서 길이 6 이하의 이벤트 순서 5,460개를 모두 돌리자 플래그 버전은 528개에서 규칙을 어겼고(가장 짧은 예는 결제, 취소, 배송), 전이 표 버전은 0개였습니다.",
    "상태를 더할 때 고칠 곳을 도구가 찾게 하고 싶을 때. 상태를 열거형 하나로 두면 golangci-lint의 exhaustive 린터나 TypeScript의 never 검사가 새 상태를 처리하지 않은 곳을 알려 줍니다. 이 항목의 기록에서 상수만 더한 전이 표 버전은 린터가 4곳을 짚었고, 그 4곳이 상수 선언과 이벤트 목록 말고 바뀐 선언 전부였습니다.",
  ],
  whenNotToUse: [
    "상태가 둘 셋이고 동작 차이가 작을 때. GoF는 상태 패턴이 상태별 동작을 여러 클래스에 나눠 클래스 수가 늘고 한 클래스보다 덜 간결하다고 적고, 그 분산은 상태가 많을 때 좋다고 씁니다.",
    "전이 규칙을 데이터로 바꿔 끼워야 할 때는 상태 객체보다 전이 표가 맞습니다. GoF는 Cargill의 표 방식을 소개하며, 표는 코드 대신 데이터를 바꿔 전이 기준을 바꿀 수 있지만 전이 기준이 덜 드러나고 전이에 동작을 붙이기 어렵다고 적습니다. 표 방식은 전이를 정의하는 데, 상태 패턴은 상태별 동작을 모델링하는 데 초점이 있습니다.",
    "상태 객체가 서로를 알게 되는 것이 부담일 때. GoF는 다음 상태를 상태 객체가 정하게 하면 확장이 쉬워지지만, 한 상태 클래스가 적어도 다른 하나를 알게 되어 구현 의존이 생긴다고 적습니다. 기준이 고정돼 있으면 전이를 컨텍스트에 모두 둘 수 있습니다.",
  ],
  cases: [
    {
      title: "TCP: 명세가 정한 연결 상태 머신",
      scenario:
        "RFC 9293은 TCP 연결이 LISTEN, SYN-SENT, ESTABLISHED, TIME-WAIT 같은 상태를 거친다고 정의합니다. 연결은 OPEN, SEND, CLOSE 같은 사용자 호출, SYN, ACK, RST, FIN 플래그가 든 세그먼트, 타임아웃이라는 이벤트에 따라 상태를 옮깁니다.",
      sourceLabel: "RFC 9293: Transmission Control Protocol, 3.3.2 State Machine Overview",
      sourceUrl: "https://www.rfc-editor.org/rfc/rfc9293.html#section-3.3.2",
    },
    {
      title: "Go net/http: 서버 연결의 ConnState",
      scenario:
        "http.ConnState는 클라이언트가 서버에 맺은 연결의 상태입니다. 연결은 StateNew에서 시작해 StateActive나 StateClosed로 가고, 요청을 처리한 뒤 StateIdle, StateClosed, StateHijacked로 갑니다. StateHijacked와 StateClosed는 끝 상태이고, Server.ConnState 훅이 전이를 받습니다.",
      sourceLabel: "Go standard library: net/http ConnState",
      sourceUrl: "https://pkg.go.dev/net/http#ConnState",
    },
    {
      title: "Resilience4j: 유한 상태 머신으로 만든 서킷 브레이커",
      scenario:
        "Resilience4j의 CircuitBreaker는 CLOSED, OPEN, HALF_OPEN 세 가지 일반 상태와 METRICS_ONLY, DISABLED, FORCED_OPEN 세 가지 특수 상태를 가진 유한 상태 머신으로 구현돼 있습니다.",
      sourceLabel: "Resilience4j docs: CircuitBreaker",
      sourceUrl: "https://resilience4j.readme.io/docs/circuitbreaker",
    },
  ],
  alternatives: [
    {
      name: "전략",
      slug: "strategy",
      reason:
        "구조가 비슷하지만 누가 바꾸는지가 다릅니다. 상태는 컨텍스트나 상태 객체가 다음 상태를 정하고, 전략은 보통 클라이언트가 구체 전략을 골라 컨텍스트에 넘깁니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "상태 머신으로 만드는 장애 격리 패턴입니다. Microsoft는 서킷 브레이커 프록시를 Closed, Open, Half-Open 상태를 가진 상태 머신으로 구현할 수 있다고 설명합니다.",
    },
    {
      name: "사가",
      slug: "saga",
      reason:
        "여러 서비스에 걸친 트랜잭션의 단계를 오케스트레이터가 따라갑니다. AWS 처방 가이드의 사가 오케스트레이션 예시는 Step Functions 상태 머신이 주문, 재고, 결제 서비스를 부르고 실패하면 되돌리는 흐름을 정합니다.",
    },
  ],
};
