import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/circuit-breaker.tsv
export const guide: PatternGuide = {
  origin:
    "전기 차단기에서 온 이름입니다. 실패가 이어지는 호출을 끊어 호출하는 쪽을 지킵니다. Michael Nygard가 『Release It!』에서 연쇄 장애를 막는 방법으로 널리 알렸고, Martin Fowler의 2014년 글로 더 알려졌습니다.",
  whenToUse: [
    "네트워크 너머 의존성을 부릅니다. 원격 서비스, DB, 외부 API가 장애 나면 느린 응답이나 타임아웃 대기로 이어집니다.",
    "호출하는 쪽 자원이 한정돼 있습니다. 스레드와 커넥션 풀에 느린 실패가 쌓이면 호출하는 쪽도 멈춥니다.",
    "대체 응답을 줄 수 있습니다. 캐시 값, 기본값, 축소된 기능으로 대신 응답합니다.",
  ],
  whenNotToUse: [
    "로컬 자원에 접근합니다. 메모리 안 자료 구조 같은 애플리케이션 전용 자원에서는 오버헤드만 늘어납니다.",
    "비즈니스 예외를 처리하려 합니다. 브레이커는 비즈니스 로직의 예외 처리를 대신하지 않습니다. 입력 오류나 권한 없음은 장애가 아니므로 실패로 세지 않습니다.",
    "호출이 드뭅니다. 최소 호출 수가 거의 차지 않아 브레이커가 판단하지 못합니다. 타임아웃과 재시도 제한이 대신 일합니다.",
  ],
  tradeoffs: [
    "열린 동안 정상 요청도 거절합니다. 성공했을 요청까지 막으므로, 대체 응답이 없으면 사용자가 오류를 봅니다.",
    "윈도와 최소 호출 수가 결과를 가릅니다. 작으면 우연한 실패에 열리고, 크면 장애를 늦게 알아챕니다. Shopify는 파라미터를 잘못 정하면 장애 중 필요한 워커 사용률이 치솟아 브레이커가 없는 것과 비슷해진다고 계산식으로 보였습니다. 설정 하나로 263%를 4%로 낮춘 예도 있습니다.",
    "대상의 장애만 실패로 셉니다. 타임아웃, 연결 오류, 5xx는 세고, 4xx 같은 요청 오류는 뺍니다.",
    "느린 응답이 실패보다 위험할 때가 많습니다. Resilience4j는 느린 호출 비율로도 회로를 엽니다. 이 페이지의 시뮬레이션은 실패만 다룹니다.",
    "재시도는 브레이커 바깥에 둡니다. Resilience4j Spring Boot의 기본 순서이고 *AspectOrder 속성으로 바꿀 수 있습니다. 열린 회로가 거절한 호출(CallNotPermittedException)은 재시도하지 않습니다.",
    "Envoy와 Istio의 circuit breaking은 다른 개념입니다. 이 상태 기계가 아니라 연결 수, 대기 요청 수, 재시도 수 같은 상한입니다. 실패한 호스트를 잠시 빼는 기능은 outlier detection입니다.",
  ],
  cases: [
    {
      title: "Netflix API와 Hystrix의 전신",
      scenario:
        "2012년 Netflix API가 의존성 호출마다 회로를 걸었습니다. 의존성 호출을 DependencyCommand로 감싸, 오류율이 기준(예: 10초 동안 50%)을 넘으면 회로를 열어 요청을 거절하고 대체 응답을 줬습니다. 이 작업이 Hystrix가 됐고, Hystrix는 지금 유지 보수만 하며 README가 Resilience4j 같은 대안을 권합니다.",
      sourceLabel: "Netflix Tech Blog: Fault Tolerance in a High Volume, Distributed System",
      sourceUrl:
        "https://netflixtechblog.com/fault-tolerance-in-a-high-volume-distributed-system-91ab4faae74a",
    },
    {
      title: "Shopify Semian",
      scenario:
        "Ruby 서비스의 MySQL, Redis, HTTP 호출에 브레이커를 겁니다. Semian은 서킷 브레이커와 벌크헤드를 함께 제공하는 라이브러리입니다. 잘못된 파라미터의 영향은 계산식으로 정리했습니다.",
      sourceLabel: "Shopify Engineering: Your Circuit Breaker is Misconfigured",
      sourceUrl: "https://shopify.engineering/circuit-breaker-misconfigured",
    },
    {
      title: ".NET 마이크로서비스와 Polly",
      scenario:
        "서비스 간 HTTP 호출마다 브레이커를 겁니다. IHttpClientFactory에 Polly 정책을 붙이는 방식입니다.",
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
        "장애가 짧고 드물면 기다림에 상한만 둬도 됩니다. 브레이커도 타임아웃이 있어야 느린 실패를 셉니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "실패 대부분이 일시적일 때 씁니다. 함께 쓰되 열린 회로가 거절한 호출은 재시도하지 않습니다.",
    },
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason:
        "한 의존성이 느려도 다른 기능을 살리려면 자원을 나눕니다. 브레이커와 자주 함께 씁니다.",
    },
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason: "받는 쪽이 과부하에서 스스로를 지킵니다.",
    },
  ],
};
