import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/jitter.tsv
// Resilience4j 설정은 research/verify/jitter/run.sh가 resilience4j 2.4.0에 넣어 대기 시간을 뽑아 보고,
// 상한이 지터를 없애는 경우도 확인합니다.
export const guide: PatternGuide = {
  origin:
    "Sally Floyd와 Van Jacobson은 1994년 논문에서 서로 독립인 라우터의 주기적 메시지가 저절로 같은 시각에 맞춰지는 현상을 분석했습니다. 라우터 하나만 더해도 동기화되지 않은 트래픽이 완전히 동기화될 수 있고, 주기에 충분히 큰 무작위 값을 더하면 막을 수 있다고 보였습니다. 재시도 백오프의 지터 방식은 Marc Brooker가 2015년 AWS Architecture Blog 글에서 시뮬레이션으로 비교했습니다.",
  whenToUse: [
    "많은 클라이언트가 같은 순간에 실패할 때 씁니다. 같은 공식으로 백오프를 계산하면 재시도 시각도 같아집니다. Brooker는 지수 백오프만 쓰면 호출이 점점 드물어져도 여전히 묶음으로 몰린다고 보였습니다. 이 시뮬레이션에서 지터가 없으면 재시도가 100, 300, 700, 1500, 3100ms 무렵에만 몰리고, 클라이언트 100개가 모두 끝나는 데 3.15초가 걸립니다. full jitter는 0.4초입니다.",
    "경합으로 실패하는 작업을 다시 시도할 때 씁니다. 낙관적 동시성 제어(OCC)처럼 한 번에 하나만 성공하는 쓰기가 예입니다. Brooker의 시뮬레이션에서 클라이언트 100개가 경합할 때 full jitter는 호출 수를 절반 넘게 줄이고 완료 시간도 지터 없는 지수 백오프보다 크게 줄였습니다.",
    "여러 호스트가 같은 주기로 도는 작업에 씁니다. 1분 같은 주기로 도는 요청은 매분 첫 몇 초나 자정 직후에 몰릴 수 있습니다. AWS Builders' Library는 모든 타이머와 주기 작업, 지연 작업에 지터를 넣는 것을 검토한다고 말합니다.",
  ],
  whenNotToUse: [
    "재시도 총량을 줄여야 하면 지터로는 부족합니다. 서버가 계속 실패하면 지터를 넣어도 클라이언트마다 재시도 횟수는 그대로입니다. 지터로 호출이 줄어드는 것은 경합처럼 몰림 자체가 실패 원인일 때입니다. Brooker도 어떤 지터도 경합하는 일의 N² 성격을 바꾸지 못한다고 적었습니다. 긴 과부하에는 재시도 예산으로 재시도 비율을 묶습니다.",
    "서버가 재시도 시각을 알려 주면 다시 흩지 않습니다. AWS SDK의 2026년 재시도 동작은 x-amz-retry-after 값을 쓸 때 지터를 붙이지 않고, 서버가 그 값에 지터를 넣는다고 봅니다. grpc-go도 grpc-retry-pushback-ms를 받으면 그 시간만큼 그대로 기다립니다.",
    "원인을 추적해야 하는 예약 작업에는 매번 새 난수를 뽑지 않습니다. AWS는 예약 작업의 지터를 호스트마다 같은 값이 나오는 방법으로 정합니다. 과부하나 경쟁 조건이 같은 패턴으로 다시 나야 사람이 원인을 찾기 쉽기 때문입니다.",
  ],
  tradeoffs: [
    "full jitter는 대기가 0에 가까울 수 있습니다. equal jitter는 계산한 간격의 절반을 항상 남겨 이를 막습니다. Brooker의 비교에서는 equal jitter가 full jitter보다 일을 조금 더 하고 시간은 훨씬 오래 걸렸습니다. 이 시뮬레이션에서도 equal은 252번 시도에 0.55초, full은 239번 시도에 0.4초입니다.",
    "decorrelated jitter는 직전 대기에서 다음 범위를 정합니다. 다음 대기는 min(상한, random(처음 간격, 직전 대기 × 3))입니다. Brooker의 비교에서는 full jitter보다 호출이 많고 시간은 조금 짧았습니다. 이 시뮬레이션에서는 반대로 호출이 가장 적습니다(195번). 완료 시간은 난수 시드에 따라 full jitter보다 짧기도 하고 길기도 합니다. 모델이 다르면 순위도 달라질 수 있습니다.",
    "제품마다 지터의 폭이 다릅니다. AWS SDK와 Envoy는 0부터 계산한 간격 사이에서 고릅니다. gRPC는 재시도 간격에 0.8에서 1.2 사이 값을 곱하고, 연결 백오프에는 ±20%를 씁니다. Resilience4j randomizedWaitFactor는 기본 0.5로 ±50%입니다. Polly는 고정 간격과 선형 간격에 ±25%를 씁니다.",
    "Resilience4j는 지터를 넣은 뒤에 상한을 적용합니다. 늘어난 간격의 (1 - randomizedWaitFactor)배가 exponentialMaxWaitDuration을 넘으면 모든 클라이언트가 정확히 상한만큼 기다립니다. resilience4j 2.4.0에 상한 300ms를 넣어 보니 세 번째 재시도의 75%가 300ms였고, 네 번째 재시도는 전부 300ms였습니다. 상한은 마지막 재시도 간격의 (1 + randomizedWaitFactor)배보다 크게 둡니다.",
  ],
  cases: [
    {
      title: "AWS SDK: standard 모드의 full jitter",
      scenario:
        "AWS SDK는 0부터 계산한 간격 사이에서 대기를 고릅니다. 이 2026년 재시도 동작은 기본값이 되기 전까지 AWS_NEW_RETRIES_2026=true로 켜야 합니다. 문서의 예에서 클라이언트 1,000개가 같은 순간 503을 받으면, 첫 재시도가 모두 50ms에 오지 않고 50ms 구간에 고르게 퍼집니다.",
      sourceLabel: "AWS SDKs and Tools Reference Guide: Retry behavior",
      sourceUrl: "https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html",
    },
    {
      title: "Amazon EBS, AWS Lambda: 주기 작업의 정렬",
      scenario:
        "여러 서버의 주기 요청이 같은 시각에 맞춰졌습니다. 한 클라이언트가 여러 서버에서 1분 같은 주기로 요청을 보내면, 매분 첫 몇 초나 자정 직후에 요청이 몰렸습니다. AWS는 초 단위 부하를 보고 클라이언트와 함께 주기 작업에 지터를 넣어, 같은 일을 더 적은 서버 용량으로 처리했습니다.",
      sourceLabel: "Amazon Builders' Library: Timeouts, retries, and backoff with jitter",
      sourceUrl:
        "https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter",
    },
    {
      title: "gRPC: 연결 재시도와 RPC 재시도",
      scenario:
        "gRPC는 연결 재시도와 RPC 재시도에 다른 지터를 씁니다. 연결이 실패하면 1초에서 시작해 1.6배씩, 최대 120초까지 늘린 간격에 ±20% 지터를 더해 다시 연결합니다. RPC 재시도는 계산한 간격에 0.8에서 1.2 사이 값을 곱하므로, 대기가 initialBackoff보다 조금 짧거나 maxBackoff보다 조금 길 수 있습니다.",
      sourceLabel: "gRPC: Connection Backoff Protocol",
      sourceUrl: "https://github.com/grpc/grpc/blob/master/doc/connection-backoff.md",
    },
    {
      title: "Envoy: 재시도 백오프",
      scenario:
        "Envoy는 재시도 간격을 지터를 가득 넣은 지수 백오프로 정합니다. 기본 base_interval은 25ms이고 max_interval은 그 10배입니다. v1.36 구현은 0부터 현재 간격 사이의 값을 고르고, 간격은 재시도마다 max_interval까지 두 배가 됩니다.",
      sourceLabel: "Envoy source: backoff_strategy.cc (v1.36.4)",
      sourceUrl:
        "https://github.com/envoyproxy/envoy/blob/v1.36.4/source/common/common/backoff_strategy.cc",
    },
  ],
  alternatives: [
    {
      name: "지수 백오프",
      slug: "exponential-backoff",
      reason:
        "재시도 간격의 크기를 정할 때. 지터는 그 간격 안에서 어느 시각에 보낼지를 흩습니다. 둘은 함께 씁니다.",
    },
    {
      name: "재시도 예산",
      slug: "retry-budget",
      reason: "재시도 횟수 자체를 줄여야 할 때. 전체 요청 대비 재시도 비율에 상한을 둡니다.",
    },
    {
      name: "썬더링 허드",
      slug: "thundering-herd",
      reason: "지터가 막는 장애입니다. 같은 계기로 깨어난 클라이언트가 한순간에 몰립니다.",
    },
    {
      name: "캐시 스탬피드",
      slug: "cache-stampede",
      reason:
        "캐시 만료 시각이 겹칠 때. TTL에 무작위 값을 섞어 많은 키가 같은 시각에 만료되지 않게 합니다.",
    },
    {
      name: "Retry-After 헤더",
      reason:
        "서버가 회복 시점을 알 때. 클라이언트가 고른 시각 대신 서버가 알려 준 시각 이후에 다시 보냅니다.",
    },
  ],
};
