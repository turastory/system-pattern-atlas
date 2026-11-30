import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/retry.tsv
// Resilience4j 설정 키는 snippets/retry/application.test.ts가 Resilience4j 소스의 속성 목록과 대조합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "실패가 잠깐 지나가는 원격 호출에 씁니다. 순간적인 연결 끊김, 서비스의 일시적인 응답 불가, 바쁜 서비스의 타임아웃은 잠시 뒤 다시 보내면 성공할 때가 많습니다. 시뮬레이션에서 2초부터 5초까지 시도 절반이 503으로 실패해도, 3번까지 시도하면 요청 대부분이 성공합니다.",
    "다시 보내도 효과가 같은 요청에 씁니다. RFC 9110은 PUT, DELETE와 GET 같은 안전한 메서드를 멱등하다고 정의하고, 멱등하지 않은 요청은 자동으로 재시도하지 말라고(SHOULD NOT) 합니다. POST는 멱등 키를 붙였거나 요청이 서버에 닿지 않았음을 알 때만 재시도합니다.",
    "실패 종류를 가려 재시도할 때 씁니다. 연결 실패, 타임아웃, 503 같은 일시적 오류만 다시 보냅니다. AWS SDK는 오류를 일시적 오류, 스로틀링, 재시도하지 않는 오류로 나눕니다. Google Cloud Storage 문서는 408, 429, 5xx와 소켓 타임아웃, TCP 연결 끊김을 재시도할 만한 오류로 꼽습니다.",
  ],
  whenNotToUse: [
    "오래 가는 장애에는 재시도가 시간만 씁니다. Azure 아키텍처 센터는 오래 갈 실패를 재시도하면 응답성이 떨어지고 자원을 낭비한다고 말합니다. 실패가 이어지면 서킷 브레이커로 바로 실패시킵니다.",
    "과부하로 난 실패에는 재시도가 부하를 더합니다. AWS Builders' Library는 과부하가 원인일 때 부하를 늘리는 재시도가 상황을 크게 악화시킨다고 말합니다. 여러 클라이언트가 함께 재시도하면 재시도 폭주가 되므로 재시도 예산으로 비율을 묶습니다.",
    "입력 오류나 권한 오류는 재시도하지 않습니다. 같은 요청에는 같은 답이 돌아옵니다. AWS SDK는 ValidationException, AccessDeniedException 같은 오류를 재시도 없이 바로 돌려줍니다.",
  ],
  tradeoffs: [
    "재시도는 호출 경로의 한 층에서만 합니다. 층마다 재시도하면 시도 수가 층마다 곱해집니다. AWS Builders' Library는 스택의 한 지점에서만 재시도하는 것을 모범 사례로 듭니다. Azure 아키텍처 센터는 아래 층은 빨리 실패해 이유를 알리고, 위 층이 자기 정책으로 처리하는 편이 나을 수 있다고 말합니다. RFC 9110도 자동 재시도가 실패한 요청을 다시 자동 재시도하지 말라고 합니다.",
    "횟수 설정이 첫 시도를 포함하는지 확인합니다. Resilience4j maxAttempts(기본 3), AWS SDK max_attempts(기본 3), gRPC maxAttempts는 첫 시도를 포함합니다. Envoy num_retries(기본 1)는 재시도만 셉니다. 같은 3이어도 Envoy에서는 시도가 4번입니다.",
    "재시도까지 합친 전체 시간에 상한을 둡니다. 시도마다 타임아웃을 두고, 호출 전체에도 데드라인을 둡니다. gRPC 데드라인과 Envoy route timeout은 모든 시도를 포함합니다. Resilience4j 재시도 설정에는 전체 시간 키가 없습니다. Spring Boot 기본 애스펙트 순서에서 @TimeLimiter는 @Retry 안쪽이라 시도마다 새로 걸리고, CompletableFuture 같은 비동기 반환 타입에만 쓸 수 있습니다. 시뮬레이션에서 maxAttempts가 남아 있어도 timeout이 지나면 호출이 끝납니다.",
    "열린 서킷 브레이커가 거절한 호출은 재시도하지 않습니다. Resilience4j Spring Boot의 기본 순서는 Retry가 CircuitBreaker를 감싸, 시도마다 브레이커를 지납니다. 거절은 CallNotPermittedException으로 오므로 ignoreExceptions에 넣습니다. 시뮬레이션에서 서비스가 5초 동안 멈추면 브레이커가 있을 때 서비스가 받은 시도가 31번, 없을 때 167번입니다.",
    "Resilience4j는 기본으로 모든 예외를 재시도합니다. retryExceptions를 비워 두면 4xx도 재시도합니다. 재시도할 예외를 retryExceptions에 적고, 재시도하지 않을 예외를 ignoreExceptions에 적습니다. 둘 다에 해당하면 ignoreExceptions가 이깁니다.",
  ],
  cases: [
    {
      title: "AWS SDK: 오류 분류와 재시도 모드",
      scenario:
        "AWS SDK는 일시적 오류와 스로틀링만 재시도합니다. 실패한 요청을 일시적 오류, 스로틀링, 재시도하지 않는 오류로 나눕니다. max_attempts는 첫 요청을 포함해 기본 3이고, standard 모드는 재시도 할당량(토큰 버킷)이 바닥나면 재시도하지 않습니다. 이 동작은 2026년 5월 AWS_NEW_RETRIES_2026=true로 켜는 옵트인으로 나왔고, AWS는 2026년 11월에 기본값으로 바꾼다고 밝혔습니다. 이전 동작은 백오프 시간, 할당량 비용, DynamoDB 기본값이 다릅니다.",
      sourceLabel: "AWS SDKs and Tools Reference Guide: Retry behavior",
      sourceUrl: "https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html",
    },
    {
      title: "Google Cloud Storage: 멱등성으로 정하는 재시도",
      scenario:
        "요청이 멱등한지에 따라 재시도 여부를 정합니다. 클라이언트 라이브러리가 요청을 멱등, 조건부 멱등, 멱등 아님으로 나눕니다. 객체 쓰기는 ifGenerationMatch 같은 조건을 붙였을 때만 재시도하고, Pub/Sub 알림 생성은 재시도하지 않습니다.",
      sourceLabel: "Google Cloud Storage docs: Retry strategy",
      sourceUrl: "https://docs.cloud.google.com/storage/docs/retry-strategy",
    },
    {
      title: "gRPC: 서버 로직에 닿지 않은 요청의 투명한 재시도",
      scenario:
        "서버 로직에 닿지 않은 RPC는 gRPC가 알아서 다시 보냅니다. 클라이언트를 떠나지 못했거나 서버 애플리케이션 로직에 닿지 않은 RPC가 대상이고, 재시도 설정과 상관없습니다. 서버 로직이 보지 않은 요청이라 언제나 안전하기 때문입니다. 이 재시도는 maxAttempts와 재시도 스로틀링에 세지 않습니다.",
      sourceLabel: "gRFC A6: gRPC Retry Design",
      sourceUrl: "https://github.com/grpc/proposal/blob/master/A6-client-retries.md",
    },
    {
      title: "Stripe API: 멱등 키로 안전하게 만드는 재시도",
      scenario:
        "멱등 키를 붙인 POST는 다시 보내도 두 번 처리되지 않습니다. 객체를 만들거나 바꾸는 요청에 Idempotency-Key를 붙이면 연결 오류 뒤 같은 요청을 안전하게 다시 보낼 수 있습니다. API v1은 같은 키의 첫 요청이 낸 상태 코드와 본문을 저장해 두었다가 재시도에 그대로 돌려줍니다.",
      sourceLabel: "Stripe API Reference: Idempotent requests",
      sourceUrl: "https://docs.stripe.com/api/idempotent_requests",
    },
  ],
  alternatives: [
    {
      name: "지수 백오프",
      slug: "exponential-backoff",
      reason:
        "재시도 간격을 정할 때. 고정 간격 대신 실패할 때마다 간격을 배수로 늘려 회복할 시간을 줍니다.",
    },
    {
      name: "멱등 키",
      slug: "idempotency-key",
      reason:
        "POST처럼 멱등하지 않은 요청을 재시도해야 할 때. 같은 키의 재요청에는 저장한 첫 결과를 돌려줍니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason: "실패가 오래 이어질 때. 실패가 쌓이면 재시도까지 멈추고 바로 실패시킵니다.",
    },
    {
      name: "재시도 예산",
      slug: "retry-budget",
      reason:
        "많은 클라이언트가 함께 재시도할 때. 전체 요청 대비 재시도 비율에 상한을 둬 재시도 폭주를 막습니다.",
    },
    {
      name: "헤지 요청",
      reason:
        "실패가 아니라 느린 응답이 문제일 때. 실패를 기다리지 않고 느린 요청의 사본을 하나 더 보냅니다.",
    },
  ],
};
