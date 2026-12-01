import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/retry-budget.tsv
// gRPC 설정은 research/verify/retry-budget/run.sh가 grpc-go v1.85.0에 넣고, 실패와 성공을 바꿔
// 가며 서버가 받은 시도 수가 토큰 규칙과 맞는지 확인합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "많은 요청이 함께 실패할 때 재시도로 부하가 불어나는 것을 막습니다. 요청마다 3번까지 시도하면 전면 장애에서 백엔드가 받는 시도는 3배 가까이 됩니다. Google SRE 책은 클라이언트별 재시도 비율 10% 미만이라는 조건을 더하면 이 증가가 보통 1.1배로 줄어든다고 설명합니다. 이 시뮬레이션(초당 100건, maxAttempts 3)에서 3초 장애 동안 호출당 시도는 예산 없이 2.9번, gRPC retryThrottling으로 1.13번, Finagle 방식 비율 예산으로 1.59번입니다.",
    "드문 일시적 실패는 그대로 재시도하고 싶을 때 씁니다. 실패가 적으면 예산이 차 있어 재시도가 평소대로 나갑니다. AWS SDK는 정상 운영 중에는 재시도 할당량이 가득 차 있어 아무 영향이 없다고 설명합니다. 이 시뮬레이션에서 시도의 5%가 실패하면 retryThrottling이 막는 재시도는 0건입니다.",
    "서킷 브레이커처럼 끊었다 붙였다 하지 않고 재시도만 줄이고 싶을 때 씁니다. AWS Builders' Library는 서킷 브레이커가 테스트하기 어려운 모드 전환을 만들고 회복을 늦출 수 있어, Amazon은 토큰 버킷으로 재시도를 로컬에서 제한한다고 말합니다. AWS는 2016년에 이 동작을 AWS SDK에 넣었습니다.",
  ],
  whenNotToUse: [
    "재시도를 빼고도 용량을 넘는 과부하는 예산으로 풀리지 않습니다. 예산은 재시도만 막고 첫 시도는 그대로 보냅니다. 받는 쪽의 부하 차단이나 보내는 쪽의 레이트 리밋이 필요합니다.",
    "클라이언트마다 요청이 적으면 예산이 늦게 반응합니다. 예산은 클라이언트 안에서 따로 셉니다. gRPC는 채널의 서버 이름별로, AWS SDK는 보통 SDK 클라이언트 인스턴스별로 세고 프로세스나 호스트끼리 나누지 않습니다. Marc Brooker의 시뮬레이션에서 같은 요청을 클라이언트 1,000개로 나누자 토큰 버킷이 충분히 줄지 않아 N번 재시도와 비슷해졌습니다.",
    "재시도하지 않을 층에는 예산 대신 재시도를 끕니다. 층마다 예산을 둬도 허용한 몫이 층마다 곱해집니다. Google SRE 책은 거절한 층의 바로 위 층만 재시도하고, 그 층이 포기하면 'overloaded; don't retry' 오류를 위로 돌려주라고 권합니다.",
  ],
  tradeoffs: [
    "gRPC retryThrottling은 실패 비율이 오르면 재시도를 거의 끕니다. 재시도할 수 있는 상태로 실패한 시도마다 토큰 1개를 쓰고, 성공한 호출마다 tokenRatio만큼 돌려받습니다. 토큰이 maxTokens의 절반 이하면 재시도하지 않습니다. maxTokens 10, tokenRatio 0.1이면 실패 대 성공 비율이 약 10%를 넘을 때 막힙니다. 다시 보냈으면 성공했을 재시도까지 막힙니다. 백엔드 용량 제한이 없는 이 시뮬레이션에서 시도의 20%가 실패하면 성공률은 예산 없이 99.1%, retryThrottling으로 79.9%입니다.",
    "비율 예산은 실패 비율과 상관없이 요청 수의 일정 몫을 재시도에 줍니다. Finagle RetryBudget은 기본으로 최근 10초 요청의 약 20%에 초당 10번을 더한 만큼 재시도를 허용합니다. 이 시뮬레이션은 Finagle RetryFilter처럼 요청마다 예산에 넣습니다. 여기서 시도의 20%가 실패해도 성공률은 99.1%로 유지되지만, 전면 장애에서도 호출당 1.3번을 보내 그 몫만큼 부하가 늡니다.",
    "토큰 버킷 예산은 토큰이 바닥나면 회복 뒤에도 한동안 재시도하지 않습니다. gRPC는 첫 시도의 실패에도 토큰을 써서 장애 중 토큰이 0까지 내려갑니다. 토큰은 성공으로만 찹니다. 이 페이지 설정(maxTokens 100, tokenRatio 0.1)에서 초당 100건이 성공하면 토큰이 초당 10개씩 늘어, 0에서 재시도가 다시 나가는 51 초과까지 5초쯤 걸립니다. AWS SDK는 성공한 재시도가 쓴 토큰을 돌려받고, 재시도 없이 성공한 요청마다 1개를 채웁니다.",
    "예산이 막은 재시도를 지표로 봅니다. 막힌 재시도가 늘면 의존성이 예산을 넘게 실패하고 있다는 뜻입니다. Envoy는 upstream_rq_retry_overflow, Finagle은 retries/budget_exhausted 카운터를 올립니다.",
  ],
  cases: [
    {
      title: "Google: 요청당 3번, 클라이언트별 재시도 비율 10%",
      scenario:
        "Google은 과부하 오류를 받은 클라이언트가 재시도할지 두 단계로 정합니다. 요청마다 3번까지 시도하고, 클라이언트가 보낸 요청 중 재시도 비율이 10% 미만일 때만 재시도합니다. 데이터센터가 요청 대부분을 거절하는 최악의 경우 3배 가까이 늘 시도가 보통 1.1배로 줄었습니다.",
      sourceLabel: "Google SRE Book: Handling Overload",
      sourceUrl: "https://sre.google/sre-book/handling-overload/",
    },
    {
      title: "AWS SDK: 재시도 할당량(토큰 버킷)",
      scenario:
        "AWS SDK standard 모드는 재시도마다 할당량에서 토큰을 씁니다. 500 토큰짜리 할당량에서 일시적 오류 재시도마다 14개, 스로틀링 재시도마다 5개를 씁니다. 할당량이 바닥나면 재시도 없이 바로 오류를 돌려줍니다. 기본 3번 시도에서는 요청의 약 22%가 일시적 오류로 계속 실패할 때부터 할당량이 줄기 시작합니다. 이 2026년 동작은 기본값이 되기 전까지 AWS_NEW_RETRIES_2026=true로 켜야 합니다.",
      sourceLabel: "AWS SDKs and Tools Reference Guide: Retry behavior",
      sourceUrl: "https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html",
    },
    {
      title: "Envoy: 클러스터의 retry_budget",
      scenario:
        "Envoy는 동시 재시도 수를 진행 중인 요청 수에 비례해 제한합니다. 진행 중이거나 대기 중인 요청 수의 budget_percent(기본 20%)까지 허용합니다. 요청이 적어도 min_retry_concurrency(기본 3)만큼은 허용합니다. Envoy 문서는 고정 상한인 max_retries(기본 3)보다 재시도 예산을 권합니다.",
      sourceLabel: "Envoy docs: Circuit breaking",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/v1.36.4/intro/arch_overview/upstream/circuit_breaking",
    },
    {
      title: "Finagle: 기본으로 켜진 RetryBudget",
      scenario:
        "Finagle 클라이언트에는 재시도 예산이 기본으로 켜져 있습니다. 기본 RetryBudget은 요청의 약 20%에 초당 10번을 더한 만큼 재시도를 허용하고, 넣은 몫은 10초 뒤 사라집니다. RetryFilter는 요청마다, RequeueFilter는 성공한 응답마다 예산에 넣고 재시도마다 꺼냅니다. 문서는 재시도 폭주를 막으려면 RetryFilter와 RequeueFilter가 예산 하나를 함께 쓰라고 권합니다.",
      sourceLabel: "Finagle User Guide: Clients, Retries",
      sourceUrl: "https://twitter.github.io/finagle/guide/Clients.html",
    },
    {
      title: "gRPC: retryThrottling",
      scenario:
        "gRPC는 서비스 설정의 retryThrottling으로 재시도를 제한합니다. maxTokens와 tokenRatio를 적으면 클라이언트 라이브러리가 서버 이름별로 토큰을 셉니다. 이 페이지의 설정을 grpc-go v1.85.0에 넣고 서버를 계속 실패시키자, 처음 16번은 호출당 3번 시도하다가 토큰이 50에 닿은 뒤로 1번만 시도했습니다. 성공 45번으로 토큰이 51.5가 되자 재시도가 다시 나갔습니다.",
      sourceLabel: "gRFC A6: gRPC Retry Design",
      sourceUrl: "https://github.com/grpc/proposal/blob/master/A6-client-retries.md",
    },
  ],
  alternatives: [
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "실패가 많을 때 재시도와 첫 시도를 모두 멈춰야 할 때. 부하를 더하지 않지만 열림과 닫힘을 오가는 모드가 생깁니다.",
    },
    {
      name: "지수 백오프",
      slug: "exponential-backoff",
      reason: "한 클라이언트의 재시도 간격을 늘릴 때. 재시도 총량은 그대로라 예산과 함께 씁니다.",
    },
    {
      name: "클라이언트 적응형 스로틀링",
      reason:
        "거절이 늘면 첫 요청까지 줄여야 할 때. 최근 요청 수와 수락 수를 비교해 보내기 전에 일부를 버립니다.",
    },
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason: "받는 쪽에서 스스로를 지켜야 할 때. 용량을 넘는 요청을 처리하기 전에 거절합니다.",
    },
    {
      name: "재시도 폭주",
      slug: "retry-storm",
      reason:
        "재시도 예산이 막는 장애입니다. 장애 중 재시도가 부하를 몇 배로 키워 회복을 막습니다.",
    },
  ],
};
