import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/proxy.tsv
// 실행 기록: research/verify/proxy (Go 1.26.0, ESLint 10.15.0, Apple M4 Pro 한 대;
// evidence/verify/proxy)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns: Elements of Reusable Object-Oriented Software가 구조 패턴의 하나로 정리했습니다. 의도는 다른 객체에 대한 접근을 통제하려고 그 객체를 대신하는 대리 객체를 두는 것이고, 다른 이름은 Surrogate입니다.",
  whenToUse: [
    "만들기 비싼 객체를 일부 요청만 쓸 때. GoF는 비싼 객체를 필요할 때 만드는 가상 프록시를 듭니다. 이 항목의 기록에서 저장소를 시작할 때 만들면 요청 전에 28.6 ms와 힙 53.0 MB를 썼고, 가상 프록시를 두자 0.003 ms와 0.0 MB였습니다. 그 비용은 첫 Get(29.0 ms)으로 옮겨 갔습니다.",
    "같은 읽기가 자주 반복될 때. 이 항목의 기록에서 고정 시드로 생성한 요청 20,000건을 캐시 크기 100의 프록시로 보내자 61.2%를 프록시가 답했고, 요청당 시간은 12.55 µs에서 4.97 µs가 됐습니다.",
    "호출하는 코드를 고치지 않고 권한 검사를 더할 때. GoF는 객체마다 접근 권한이 달라야 할 때 보호 프록시를 쓴다고 적습니다. 이 항목의 기록에서 Guard는 호출 6개 중 3개를 거절했고, 호출당 0.51 ns가 더 들었습니다.",
    "다른 주소 공간의 객체를 로컬 객체처럼 부를 때. GoF는 이를 원격 프록시라고 부릅니다. gRPC 클라이언트의 스텁은 서비스와 같은 메서드를 가진 로컬 객체이고 호출을 서버로 보내므로, 이 항목은 스텁을 원격 프록시의 예로 봅니다.",
  ],
  whenNotToUse: [
    "실제 대상이 자기 메서드를 부르는 경로에도 검사가 걸려야 할 때. 프록시는 자기를 거친 호출만 봅니다. 이 항목의 기록에서 저장소의 Purge가 자기 Delete를 178번 불렀고, Guard의 감사 로그에는 한 줄도 남지 않았습니다. Spring 문서도 프록시 기반 AOP에서 자기 호출은 어드바이스를 건너뛴다고 적습니다.",
    "첫 요청의 지연을 감당할 수 없을 때. 가상 프록시는 비용을 없애지 않고 첫 호출로 옮깁니다. 이 항목의 기록에서 첫 Get이 0.022 ms에서 29.0 ms가 됐습니다.",
    "객체 정체성이나 내부 상태에 기대는 객체를 감쌀 때. MDN은 JavaScript 프록시가 원래 객체와 다른 정체성을 가진 다른 객체이고, Map처럼 내부 슬롯을 가진 객체는 빈 핸들러로 그대로 넘길 수 없다고 적습니다. GoF도 Smalltalk 프록시에서 프록시의 정체성이 실제 대상의 정체성과 같다고 기대할 수 없다고 씁니다.",
  ],
  cases: [
    {
      title: "JavaScript Proxy 객체",
      scenario:
        "new Proxy(target, handler)는 원래 객체 대신 쓸 수 있는 객체를 만들고, handler의 트랩이 속성 읽기, 쓰기, 정의 같은 기본 동작을 가로채 바꿉니다. MDN은 속성 접근 로그, 입력 검증, 형식 맞추기에 흔히 쓴다고 적습니다.",
      sourceLabel: "MDN: Proxy",
      sourceUrl:
        "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Proxy",
    },
    {
      title: "gRPC 클라이언트 스텁",
      scenario:
        "gRPC 클라이언트는 서비스와 같은 메서드를 구현한 로컬 객체인 스텁을 씁니다. 스텁의 메서드는 인자를 프로토콜 버퍼 메시지로 감싸 서버에 요청을 보내고, 서버의 응답을 돌려줍니다.",
      sourceLabel: "gRPC: Core concepts",
      sourceUrl: "https://grpc.io/docs/what-is-grpc/core-concepts/",
    },
    {
      title: "Spring AOP 프록시",
      scenario:
        "Spring AOP는 대상 객체에 JDK 동적 프록시나 CGLIB 프록시를 만들어 어드바이스를 겁니다. 대상 객체가 인터페이스를 하나라도 구현하면 JDK 동적 프록시를, 아니면 대상 타입의 하위 클래스를 런타임에 만드는 CGLIB 프록시를 씁니다. 대상 안에서 this로 부르는 자기 호출은 프록시를 거치지 않아 어드바이스가 실행되지 않습니다.",
      sourceLabel: "Spring Framework: Proxying Mechanisms",
      sourceUrl: "https://docs.spring.io/spring-framework/reference/core/aop/proxying.html",
    },
  ],
  alternatives: [
    {
      name: "데코레이터",
      slug: "decorator",
      reason:
        "비교됩니다. 같은 인터페이스로 다른 객체를 감싸지만, GoF는 데코레이터가 책임을 더하고 프록시가 접근을 통제한다고 구분합니다. 기능을 여러 겹 조합하려면 데코레이터를 씁니다.",
    },
    {
      name: "리버스 프록시",
      slug: "reverse-proxy",
      reason:
        "비교됩니다. 같은 발상을 네트워크 수준에서 씁니다. NGINX 같은 서버가 클라이언트 요청을 받아 뒤의 서버로 보내고 응답을 돌려줍니다.",
    },
    {
      name: "어댑터",
      slug: "adapter",
      reason:
        "비교됩니다. GoF는 어댑터가 감싼 객체에 다른 인터페이스를 주고, 프록시는 실제 대상과 같은 인터페이스를 준다고 씁니다. 보호 프록시는 일부 연산을 거절하므로 실질적으로 인터페이스의 일부만 열 수 있습니다.",
    },
    {
      name: "캐시 어사이드",
      slug: "cache-aside",
      reason:
        "함께 씁니다. 이 항목의 캐시 프록시는 캐시 어사이드와 같은 순서로 읽고, 그 순서를 호출하는 코드 대신 프록시가 맡습니다. Microsoft 문서는 캐시 어사이드를 read-through 캐시를 애플리케이션에서 흉내 내는 방법으로 설명합니다.",
    },
  ],
};
