import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/fallback.tsv
export const guide: PatternGuide = {
  whenToUse: [
    "오류보다 근사한 값이 사용자에게 나을 때. Netflix는 사용자 영향이 적은 순서로 캐시의 오래된 값, 쓰기를 큐에 넣어 나중에 반영, 기본값, 빈 응답(fail silent)을 씁니다. 목표는 실제 의존성이 줄 응답에 최대한 가까운 대체 응답입니다.",
    "실패가 이어질 때 기다리지 않고 답해야 할 때. 서킷 브레이커와 함께 씁니다. Resilience4j의 fallback은 회로 상태와 상관없이 실행되어, 열린 회로가 거절한 호출도 바로 대체 응답을 받습니다. 이 시뮬레이션에서 타임아웃 600ms만 두면 장애 뒤 호출이 모두 600ms 걸리고, 회로가 열린 뒤에는 바로 답합니다.",
    "대체 값을 호출하는 쪽에서 바로 만들 수 있을 때. 코드에 넣은 기본값, 로컬 캐시, 빈 목록이 그런 값입니다. Netflix는 fallback이 호출한 스레드에서 돌고 네트워크를 부르지 않아야 한다고 정했습니다.",
  ],
  whenNotToUse: [
    "대체 경로가 다른 시스템을 부를 때. 장애가 그 시스템으로 번집니다. Amazon.com에서 캐시가 실패하면 공급망 DB를 직접 조회하던 대체 로직은, 캐시들이 함께 실패하자 DB를 멈추게 했습니다. 이 시뮬레이션에서도 DB를 대체로 부르자 DB가 과부하로 모든 조회에 실패하고, DB를 함께 쓰는 풀필먼트 조회까지 실패합니다.",
    "실패 원인이 입력 오류일 때. 대체 응답이 버그를 가립니다. Polly의 fallback은 따로 정하지 않으면 OperationCanceledException을 뺀 모든 예외를 다룹니다. Resilience4j는 예외 타입이 맞는 fallback 메서드가 없으면 원래 예외를 다시 던지므로, 장애에 해당하는 예외에만 fallback 메서드를 둡니다.",
    "대체 경로를 평소에 돌려 볼 수 없을 때. AWS는 대체 로직이 테스트하기 어렵고 운영에서 거의 실행되지 않게 되기 쉽다고 합니다. Amazon은 대체를 거의 쓰지 않고, 꼭 필요하면 운영에서 가능한 한 자주 실행합니다.",
  ],
  cases: [
    {
      title: "Netflix API: 모든 실패가 지나가는 fallback",
      scenario:
        "Netflix API는 의존성 호출을 감싼 DependencyCommand마다 fallback을 둡니다. 네트워크나 스레드 타임아웃, 스레드 풀이나 세마포어 거절, 회로 차단 중 무엇이 실패를 일으켜도 응답은 fallback을 거칩니다. fallback은 호출한 스레드에서 돌고 네트워크를 부르면 안 되며, 이를 어긴 fallback이 앱 전체를 멈추지 못하게 세마포어로 묶습니다.",
      sourceLabel: "Netflix Tech Blog: Fault Tolerance in a High Volume, Distributed System",
      sourceUrl:
        "https://netflixtechblog.com/fault-tolerance-in-a-high-volume-distributed-system-91ab4faae74a",
    },
    {
      title: "Amazon: 대체 대신 페일오버와 미리 밀어 넣기",
      scenario:
        "Amazon은 대체 전략을 거의 쓰지 않습니다. 대체 경로가 필요하면 주 경로와 늘 함께 돌려 페일오버로 바꿉니다. EC2 인스턴스의 IAM 역할 자격 증명은 모든 인스턴스에 미리 밀어 넣고 여러 시간 유효하게 둬, 요청 시점에 가져오다 실패할 일을 없앱니다.",
      sourceLabel: "Amazon Builders' Library: Avoiding fallback in distributed systems",
      sourceUrl:
        "https://builder.aws.com/content/3EuS9Sakq7L3VLQIF3qzfMfke1Y/avoiding-fallback-in-distributed-systems",
    },
    {
      title: "Resilience4j Spring Boot: fallbackMethod",
      scenario:
        "@CircuitBreaker 같은 애너테이션에 fallbackMethod를 적으면 모든 예외가 fallback 실행기로 갑니다. fallback 메서드는 같은 클래스에 두고, 원래 메서드와 같은 시그니처에 예외 파라미터 하나를 더합니다. 여러 개면 예외 타입이 가장 가까운 메서드를 부릅니다.",
      sourceLabel: "Resilience4j docs: Getting Started with Spring Boot, Fallback methods",
      sourceUrl: "https://resilience4j.readme.io/docs/getting-started-3",
    },
    {
      title: "Spring Cloud Circuit Breaker: run과 fallback 함수",
      scenario:
        "CircuitBreakerFactory로 만든 CircuitBreaker의 run은 감쌀 코드(Supplier)와 fallback 함수(Function)를 받습니다. fallback 함수는 실패를 일으킨 Throwable을 받아 대체 값을 돌려줍니다. 구현체로 Resilience4J와 Spring Retry 등을 고를 수 있습니다.",
      sourceLabel: "Spring Cloud Commons docs: Spring Cloud Circuit Breaker",
      sourceUrl:
        "https://docs.spring.io/spring-cloud-commons/reference/spring-cloud-circuitbreaker.html",
    },
    {
      title: "Polly: Fallback 전략",
      scenario:
        "Polly는 fallback을 실행이 실패하면 대신할 값을 주는 반응형 전략으로 둡니다. ShouldHandle로 다룰 결과와 예외를 고르고, FallbackAction으로 대체 값을 계산합니다. 문서는 재시도로 보조 엔드포인트를 부르는 것을 안티패턴으로 꼽고, 그런 경우 fallback을 쓰라고 합니다.",
      sourceLabel: "Polly docs: Fallback resilience strategy",
      sourceUrl: "https://www.pollydocs.org/strategies/fallback.html",
    },
  ],
  alternatives: [
    {
      name: "단계적 기능 축소",
      slug: "graceful-degradation",
      reason:
        "서비스가 어떤 기능을 줄여 운영할지 정해야 할 때. 대체 응답은 호출 하나가 실패했을 때 그 결과를 무엇으로 바꿀지 정하는 호출 단위의 처리이고, 기능 축소는 서비스가 어떤 기능을 줄여 운영할지 정한 상태입니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "실패가 이어지는 동안 호출 자체를 멈춰야 할 때. 함께 쓰면 열린 회로가 거절한 호출이 기다리지 않고 바로 대체 응답을 받습니다.",
    },
    {
      name: "빠른 실패",
      slug: "fail-fast",
      reason:
        "오류를 숨기지 않고 드러내는 편이 나을 때. 원인을 빨리 찾고, 호출한 쪽이 재시도나 다른 처리를 고를 수 있습니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "실패가 일시적이라 다시 보내면 성공할 때. AWS는 대체 경로를 두는 대신 호출한 쪽이 재시도로 오류를 처리하게 하는 방법을 듭니다.",
    },
  ],
};
