import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/circuit-breaker.tsv
export const guide: PatternGuide = {
  origin:
    "전기 차단기에서 온 이름입니다. 차단기가 과전류를 끊어 배선을 지키듯, 실패가 이어지는 호출을 끊어 호출하는 쪽을 지킵니다. Michael Nygard가 『Release It!』에서 연쇄 장애를 막는 방법으로 널리 알렸고, Martin Fowler가 2014년에 쓴 글로 더 많이 알려졌습니다.",
  whenToUse: [
    "원격 서비스, DB, 외부 API처럼 네트워크 너머의 의존성을 부르고, 그쪽이 장애 나면 응답이 느려지거나 타임아웃까지 기다려야 할 때",
    "스레드, 커넥션 풀처럼 호출하는 쪽 자원이 한정돼 있어, 느린 실패가 쌓이면 호출하는 쪽까지 멈출 수 있을 때",
    "실패한 의존성 대신 캐시된 값, 기본값, 축소된 기능 같은 대체 응답을 줄 수 있을 때",
  ],
  whenNotToUse: [
    "메모리 안 자료 구조처럼 애플리케이션 안에서만 쓰는 로컬 자원에 접근할 때. 막을 원격 장애가 없고 오버헤드만 더해집니다",
    "비즈니스 로직의 예외 처리 대신 쓰려 할 때. 입력 오류나 권한 없음은 대상의 장애가 아니므로 실패로 세지 않습니다",
    "호출이 드물어 최소 호출 수가 거의 차지 않을 때. 브레이커는 판단을 못 하고, 타임아웃과 재시도 제한이 실제로 일을 합니다",
  ],
  tradeoffs: [
    "열려 있는 동안에는 정상일 수도 있는 요청까지 거절합니다. 대체 응답이 없으면 사용자는 오류를 그대로 봅니다.",
    "윈도가 작거나 최소 호출 수가 낮으면 우연한 실패 몇 번에 열리고, 너무 크면 장애를 늦게 알아챕니다. Shopify는 계산식으로, 파라미터를 잘못 정하면 장애 중에 필요한 워커 사용률이 크게 올라 브레이커가 없는 것과 비슷해질 수 있다고 보였습니다. 설정 하나를 바꿔 필요 사용률을 263%에서 4%로 낮춘 예가 있습니다.",
    "무엇을 실패로 셀지 정해야 합니다. 타임아웃, 연결 오류, 5xx처럼 대상의 장애를 뜻하는 것만 세고, 4xx 같은 요청 오류는 뺍니다.",
    "느린 응답이 실패보다 더 위험한 경우가 많습니다. Resilience4j는 느린 호출 비율로도 회로를 엽니다. 이 페이지의 시뮬레이션은 실패만 다룹니다.",
    "재시도와 함께 쓰면 재시도가 바깥에 옵니다. Resilience4j Spring Boot의 기본 순서이며 *AspectOrder 속성으로 바꿀 수 있습니다. 회로가 열려 거절된 호출(CallNotPermittedException)은 재시도하지 않습니다.",
    "Envoy와 Istio의 circuit breaking은 연결 수, 대기 요청 수, 재시도 수 같은 상한이라 이 상태 기계와 다릅니다. 실패한 호스트를 잠시 빼는 쪽은 outlier detection입니다.",
  ],
  cases: [
    {
      title: "Netflix API와 Hystrix의 전신",
      scenario:
        "2012년 Netflix API는 의존성 호출을 DependencyCommand로 감싸, 오류율이 기준(예: 10초 동안 50%)을 넘으면 회로를 열고 요청을 거절한 뒤 대체 응답을 돌려줬습니다. 이 작업이 Hystrix로 이어졌고, Hystrix는 지금 유지 보수만 하며 README가 Resilience4j 같은 대안을 권합니다.",
      sourceLabel: "Netflix Tech Blog: Fault Tolerance in a High Volume, Distributed System",
      sourceUrl:
        "https://netflixtechblog.com/fault-tolerance-in-a-high-volume-distributed-system-91ab4faae74a",
    },
    {
      title: "Shopify Semian",
      scenario:
        "Ruby 서비스가 MySQL, Redis, HTTP를 부를 때 서킷 브레이커와 벌크헤드를 함께 거는 라이브러리를 만들어 쓰고, 파라미터를 잘못 정하면 어떻게 되는지 계산식으로 정리했습니다.",
      sourceLabel: "Shopify Engineering: Your Circuit Breaker is Misconfigured",
      sourceUrl: "https://shopify.engineering/circuit-breaker-misconfigured",
    },
    {
      title: ".NET 마이크로서비스와 Polly",
      scenario:
        "HTTP 클라이언트 팩토리(IHttpClientFactory)에 Polly 정책을 붙여, 다른 서비스를 부르는 HTTP 호출마다 서킷 브레이커를 겁니다.",
      sourceLabel: "Microsoft Learn: Implement the Circuit Breaker pattern",
      sourceUrl:
        "https://learn.microsoft.com/en-us/dotnet/architecture/microservices/implement-resilient-applications/implement-circuit-breaker-pattern",
    },
  ],
  alternatives: [
    {
      name: "타임아웃",
      slug: "timeout",
      reason:
        "장애가 짧고 드물다면 기다림에 상한만 둬도 됩니다. 브레이커도 타임아웃이 있어야 느린 실패를 실패로 셉니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "실패 대부분이 일시적일 때. 브레이커와 함께 쓰되, 열린 회로가 거절한 호출은 재시도하지 않습니다.",
    },
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason:
        "한 의존성이 느려져도 다른 기능은 살려야 할 때 자원을 나눠 둡니다. 브레이커와 함께 쓰는 경우가 많습니다.",
    },
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason: "부르는 쪽이 아니라 받는 쪽이 과부하에서 스스로를 지켜야 할 때.",
    },
  ],
};
