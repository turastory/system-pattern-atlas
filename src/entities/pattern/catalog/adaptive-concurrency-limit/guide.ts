import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/adaptive-concurrency-limit.tsv
// Vector 설정은 research/verify/adaptive-concurrency-limit/run.sh가 vector validate(0.63.0)로 확인합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "서버 용량이 자주 바뀌어 고정 한도가 금방 낡을 때. Netflix는 성능 테스트로 정한 동시성 한도가 일부 장애, 오토스케일링, 지연을 바꾸는 배포 때문에 금방 낡는다고 말합니다. concurrency-limits는 초당 요청 수 한도도 오토스케일링하는 큰 시스템에서는 금방 맞지 않게 된다고 설명합니다.",
    "과부하에서 초과 요청을 거절하고 지연을 낮게 지켜야 할 때. Netflix는 서버 쪽 적응형 한도가 초과 요청을 거절해 지연을 낮게 유지하고, 그동안 오토스케일링 같은 다른 대응이 작동한다고 말합니다. concurrency-limits는 gRPC 서버에서 UNAVAILABLE로, 서블릿에서 429로 거절합니다.",
    "호출하는 쪽이 받는 쪽 용량에 맞춰 보내는 양을 맞춰야 할 때. Vector는 HTTP 싱크의 동시 요청 수를 응답 지연과 응답 코드로 조절합니다. concurrency-limits는 배치 애플리케이션에 둔 클라이언트 한도가 의존 서비스에 불필요한 부하를 주지 않게 하는 배압 역할을 한다고 설명합니다.",
  ],
  whenNotToUse: [
    "호출자마다 약속한 사용량을 지키게 해야 할 때. 이때는 레이트 리밋을 씁니다. 적응형 한도는 서버의 지연을 보고 정해지고, 누가 보냈는지는 보지 않습니다. 호출자별 몫이 필요하면 concurrency-limits처럼 한도를 나눠 줍니다. README의 예는 live 트래픽에 90%, batch에 10%를 보장합니다.",
    "한도를 거치지 않는 요청이 같은 자원을 쓸 때. 지연을 재는 제어 루프는 동시 처리 수를 전부 쥐고 있어야 맞게 돕니다. Envoy 문서는 adaptive_concurrency 필터가 로컬 클러스터 앞에서 의도대로 동작하고, 그 클러스터로 가는 요청이 모두 이 필터를 거쳐야 한다고 말합니다.",
    "지연의 기준이 자주 바뀌는데 다시 재는 비용을 감수하기 어려울 때. 지연 기반 한도는 큐가 없을 때의 지연을 기준으로 삼습니다. 이 기준을 다시 재는 동안 Envoy는 한도를 min_concurrency로 고정하고, 문서는 그동안 503이 눈에 띄게 늘 수 있다고 말합니다. 손실 기반 AIMD는 이 기준이 필요 없지만 타임아웃이 난 뒤에야 줄입니다.",
  ],
  cases: [
    {
      title: "Netflix: 지연 기울기로 찾는 동시성 한도",
      scenario:
        "고정 동시성 한도를 서버가 스스로 찾는 한도로 바꿨습니다. 한도는 서버마다 조율 없이 정해지고, 큐가 없을 때의 지연과 지금 지연의 비율로 newLimit = currentLimit x gradient + queueSize를 계산합니다. queueSize의 기본값은 한도의 제곱근입니다. 클라이언트 쪽 로드 밸런싱으로 한 번 재시도하면 거의 100% 여유 있는 인스턴스에 닿고, 서버는 1ms 안에 거절할 수 있습니다. servlet, executor, gRPC 통합을 담은 Java 라이브러리 concurrency-limits로 공개했습니다.",
      sourceLabel: "Netflix Tech Blog: Performance Under Load",
      sourceUrl: "https://netflixtechblog.com/performance-under-load-3e6fa9a60581",
    },
    {
      title: "Netflix concurrency-limits: AIMD, Vegas, Gradient2",
      scenario:
        "한도를 찾는 알고리즘을 TCP 혼잡 제어에서 골라 씁니다. AIMDLimit은 실패나 타임아웃에서 한도에 backoffRatio(기본 0.9)를 곱합니다. VegasLimit은 큐 길이를 L x (1 - minRTT / sampleRtt)로 어림해 한도를 1씩 고칩니다. Gradient2Limit은 장단기 지수 평균의 차이로 큐가 쌓이는 추세를 잡습니다. README는 서버에 지연 기반 Vegas를, 클라이언트에 손실 기반 AIMD를 권합니다.",
      sourceLabel: "GitHub: Netflix/concurrency-limits",
      sourceUrl: "https://github.com/Netflix/concurrency-limits",
    },
    {
      title: "Envoy adaptive_concurrency: 프록시의 gradient controller",
      scenario:
        "로컬 서비스 앞 사이드카가 동시 처리 한도를 지연으로 고칩니다. gradient는 (minRTT + B) / sampleRTT이고, 새 한도는 gradient x 이전 한도 + headroom입니다. headroom은 설정할 수 없고 한도의 제곱근으로 고정됩니다. minRTT는 한도를 min_concurrency로 고정한 채 주기적으로 다시 재고, jitter로 호스트끼리 시각을 어긋나게 합니다.",
      sourceLabel: "Envoy Docs (v1.36.4): Adaptive Concurrency",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/v1.36.4/configuration/http/http_filters/adaptive_concurrency_filter",
    },
    {
      title: "Vector: 고정 rate limit 대신 Adaptive Request Concurrency",
      scenario:
        "로그 파이프라인이 Elasticsearch, ClickHouse 같은 대상에 보내는 HTTP 동시 요청 수를 스스로 고칩니다. 0.11부터 HTTP 기반 싱크에 들어갔습니다. Netflix의 작업에서 영감을 받았지만 concurrency-limits를 쓰지 않고 Rust로 따로 구현한 AIMD입니다. 응답 시간이 안정되고 응답이 성공이면 한도를 선형으로 늘리고, 응답 시간이 늘거나 429, 503이 오면 지수적으로 줄입니다. Vector는 고정 rate limit이 성능을 80% 넘게 묶어 둔 사례를 찾았다고 말합니다.",
      sourceLabel: "Vector Blog: Adaptive request concurrency",
      sourceUrl: "https://vector.dev/blog/adaptive-request-concurrency/",
    },
  ],
  alternatives: [
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "한도 계산보다 무엇을 먼저 버릴지가 문제일 때. 큐 대기 시간 상한, 요청 중요도별 거절, Envoy adaptive_concurrency의 minRTT 측정을 다룹니다.",
    },
    {
      name: "레이트 리밋",
      slug: "rate-limiting",
      reason:
        "호출자별로 약속한 속도에서 자를 때. 서버 상태와 상관없이 정해 둔 초당 요청 수를 넘는 요청을 거절합니다.",
    },
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason:
        "의존성마다 동시 호출 수를 고정해 서로 막지 않게 할 때. 한도를 지연으로 고치지 않고, 한 의존성이 모든 자원을 쓰지 못하게 나눕니다.",
    },
    {
      name: "클라이언트 적응형 스로틀링",
      slug: "adaptive-throttling",
      reason:
        "동시 처리 수가 아니라 거절 비율로 보내는 양을 줄일 때. 클라이언트가 최근 요청 수와 백엔드가 받아 준 수를 비교해 보내기 전에 확률적으로 버립니다.",
    },
  ],
};
