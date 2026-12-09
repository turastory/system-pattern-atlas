import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/retry-after.tsv
// Envoy 설정은 research/verify/retry-after/run.sh가 envoy --mode validate(v1.36.4)로 확인하고,
// 같은 설정의 사본을 429와 Retry-After를 돌려주는 업스트림 앞에 두고 대기 시간과 재시도 횟수를 기록합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "429나 503으로 거절하면서 언제 다시 받을지 알 때. 429 응답은 Retry-After를 포함할 수 있고(RFC 6585), 503과 함께 보내면 서비스를 쓸 수 없을 것으로 예상하는 시간을 뜻합니다(RFC 9110). GitHub REST API는 2차 한도를 넘은 응답에 retry-after가 있으면 그 초가 지나기 전에 재시도하지 말라고 안내합니다.",
    "거절당한 클라이언트가 바로 다시 보내면 회복이 늦어질 때. Microsoft Graph는 스로틀링 중에도 사용량을 계속 기록하므로, Retry-After만큼 물러나는 것이 가장 빨리 회복하는 방법이라고 설명합니다. GitHub는 제한 중에 요청을 계속 보내면 통합이 차단될 수 있다고 적습니다.",
    "점검처럼 끝나는 시각이 정해진 사용 불가를 알릴 때. 값은 초 단위 정수(delay-seconds)뿐 아니라 HTTP 날짜로도 보낼 수 있습니다. 503은 일시적인 과부하나 예정된 점검으로 지금 요청을 처리할 수 없다는 뜻입니다.",
  ],
  whenNotToUse: [
    "함께 거절한 클라이언트 모두에게 같은 값을 줄 때. 같은 순간에 함께 돌아와 다시 몰립니다. AWS SDK의 2026년 재시도 동작은 x-amz-retry-after 값에 지터를 붙이지 않고, 서비스가 그 값에 지터를 넣는다고 봅니다. 이 시뮬레이션에서 클라이언트 20개에 같은 값을 주면 503이 50건, 자리에 맞춰 다른 값을 주면 20건입니다.",
    "클라이언트가 헤더를 따를 것이라 믿고 서버 쪽 제한을 빼려 할 때. Retry-After는 기다려 달라는 안내이고, 따를지는 클라이언트가 정합니다. urllib3의 Retry는 기본으로 413, 429, 503 응답만 Retry-After가 있다는 이유로 재시도하고, Envoy는 reset_headers를 설정한 경로에서만 읽습니다.",
    "값이 클라이언트가 받아들이는 상한보다 길 때. Envoy는 rate_limited_retry_back_off의 max_interval(기본 300초)보다 긴 값을 버리고 지수 백오프로 재시도합니다. 이 페이지의 설정(max_interval 15s)에 Retry-After: 60을 주자 Envoy v1.36.4는 1초 안에 세 번 재시도하고 429로 끝났습니다. AWS SDK의 2026년 재시도 동작은 계산한 백오프보다 5초 넘게 길게 기다리지 않습니다.",
  ],
  cases: [
    {
      title: "GitHub REST API: retry-after와 x-ratelimit-reset",
      scenario:
        "한도를 넘은 요청에 403이나 429를 돌려줍니다. 2차 한도에서는 retry-after가 있으면 그 초만큼, x-ratelimit-remaining이 0이면 x-ratelimit-reset 시각까지, 둘 다 아니면 1분 이상 기다리라고 안내합니다. 계속 실패하면 재시도 간격을 지수로 늘리고, 정한 횟수 뒤에는 오류를 내라고 권합니다.",
      sourceLabel: "GitHub Docs: Rate limits for the REST API",
      sourceUrl: "https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api",
    },
    {
      title: "Microsoft Graph: 429와 Retry-After",
      scenario:
        "스로틀링 한도를 넘으면 429와 함께 Retry-After로 기다릴 초를 돌려줍니다. 클라이언트는 그 초만큼 기다렸다 재시도하고, 다시 429를 받으면 새 값으로 반복합니다. 헤더가 없으면 지수 백오프를 권하고, Microsoft Graph SDK는 이 처리를 이미 구현합니다.",
      sourceLabel: "Microsoft Learn: Microsoft Graph throttling guidance",
      sourceUrl: "https://learn.microsoft.com/en-us/graph/throttling",
    },
    {
      title: "AWS SDK: x-amz-retry-after",
      scenario:
        "일부 AWS 서비스는 오류 응답에 x-amz-retry-after(밀리초)를 넣습니다. 2026년 재시도 동작에서 SDK는 이 값을 계산한 백오프 이상, 그보다 5초 긴 값 이하로 잘라 쓰고, 지터는 붙이지 않습니다. 백오프 상한이 20초라서 서버가 정한 대기는 최대 25초입니다. 이 동작은 2026년 11월 10일부터 기본값입니다. 기본값으로 바꾼 버전은 Java 2.58.0, botocore 1.44.0, JavaScript 3.1166.0, Go v1.48.0, AWS CLI 2.40.0 등이고, 그 전 버전 가운데 2026년 5월 옵트인이 들어간 버전은 AWS_NEW_RETRIES_2026=true로 켜야 합니다. Kotlin SDK는 아직 옵트인입니다.",
      sourceLabel: "AWS SDKs and Tools Reference Guide: Retry behavior",
      sourceUrl: "https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html",
    },
    {
      title: "Envoy: rate_limited_retry_back_off",
      scenario:
        "응답 헤더에서 재시도 대기를 읽어 지수 백오프 대신 씁니다. 헤더는 순서대로 시도하고, 처음 읽히는 값을 쓰며, max_interval보다 길면 버립니다. 이 사이트가 이 페이지의 설정을 Envoy v1.36.4에서 측정했습니다. Retry-After: 3을 받은 요청은 업스트림 429 한 번 뒤 3.0초에서 4.5초 사이에 200을 받았고, 헤더를 읽지 않는 설정은 429를 4번 받고 끝났습니다.",
      sourceLabel: "Envoy docs: RetryPolicy.RateLimitedRetryBackOff",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/v1.36.4/api-v3/config/route/v3/route_components.proto",
    },
    {
      title: "urllib3: Retry의 Retry-After 처리",
      scenario:
        "Python urllib3 2.8.0의 Retry는 respect_retry_after_header가 기본으로 켜져 있어, 413, 429, 503 응답에 Retry-After가 있으면 재시도하고 그만큼 기다립니다. 헤더가 없으면 backoff_factor로 계산한 지수 백오프를 쓰는데, 기본값 0이면 기다리지 않습니다. retry_after_max(기본 21,600초)보다 긴 값은 버리지 않고 그 값으로 줄입니다.",
      sourceLabel: "urllib3 2.8.0 source: urllib3/util/retry.py",
      sourceUrl: "https://github.com/urllib3/urllib3/blob/2.8.0/src/urllib3/util/retry.py",
    },
  ],
  alternatives: [
    {
      name: "지수 백오프",
      slug: "exponential-backoff",
      reason:
        "서버가 언제 다시 받을지 알려 주지 않을 때. 재시도마다 기다리는 시간을 두 배로 늘려 짐작합니다. Retry-After가 없을 때의 대비책으로 함께 둡니다.",
    },
    {
      name: "지터",
      slug: "jitter",
      reason:
        "클라이언트 쪽에서 재시도 시각을 흩어야 할 때. 대기 시간에 무작위 값을 섞습니다. Envoy v1.36.4는 Retry-After 값 v에도 [v, 1.5v) 범위의 지터를 붙입니다. 문서와 소스(JitteredLowerBoundBackOffStrategy)에 모두 나옵니다.",
    },
    {
      name: "재시도 예산",
      slug: "retry-budget",
      reason:
        "재시도 자체의 양을 묶어야 할 때. 서버가 기다릴 시간을 알려 줘도 재시도가 쌓이면, 전체 요청 중 재시도 비율에 상한을 둡니다.",
    },
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "서버가 지금 받을 수 있는 양을 넘는 요청을 먼저 버려야 할 때. 버리는 503 응답에 Retry-After를 실어 함께 씁니다.",
    },
  ],
};
