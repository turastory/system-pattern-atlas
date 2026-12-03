import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/token-bucket.tsv
// API Gateway 설정은 research/verify/token-bucket/run.sh가 cfn-lint 1.61.0으로 확인합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "평균 속도는 지키되 잠깐 몰리는 요청은 받아야 할 때. 충전 속도가 평균을, 버킷 크기가 한 번에 받을 양을 정합니다. AWS API Gateway는 이 두 값을 rateLimit과 burstLimit으로 받고, golang.org/x/time/rate는 r과 b로 받습니다.",
    "한도를 넘는 요청을 바로 거절하고 다시 올 시각을 알려 줄 때. 토큰 하나가 다시 찰 때까지의 시간을 계산할 수 있어 Retry-After 값으로 씁니다. API Gateway와 Envoy local_ratelimit은 토큰이 없으면 429를 돌려줍니다.",
    "보내는 쪽에서 상대 한도에 맞춰 속도를 늦출 때. 거절하지 않고 다음 토큰까지 기다리게 하면 됩니다. golang.org/x/time/rate의 Wait는 토큰을 얻을 때까지 막고, 예상 대기가 context 마감을 넘으면 바로 오류를 돌려줍니다.",
  ],
  whenNotToUse: [
    "몰림 없이 고른 간격만 내보내야 할 때. 토큰 버킷은 쉬던 클라이언트에게 버킷 크기만큼을 한꺼번에 통과시킵니다. Linux tc의 TBF처럼 버킷 앞에 큐를 두어도, peakrate를 따로 두지 않으면 버킷 크기만큼은 한 번에 나갑니다. 요청을 큐에 담아 일정 속도로만 내보내는 방식이 맞습니다.",
    "여러 인스턴스가 한도 하나를 함께 지켜야 할 때. 프로세스마다 버킷을 두면 인스턴스 수만큼 한도가 커집니다. Envoy local_ratelimit 버킷은 기본으로 Envoy 프로세스마다 하나입니다. Stripe는 버킷을 Redis에 두고 함께 씁니다.",
    "한도를 한 건도 넘기면 안 되는 계약일 때. 길이 T인 구간에서 버킷 크기 + 속도 x T까지 통과합니다. AWS는 API Gateway의 throttle을 best-effort로 적용하는 목표로 보고, 다른 요인으로 넘을 수도 있다고 밝힙니다.",
  ],
  cases: [
    {
      title: "AWS API Gateway: 계정, 스테이지, 사용량 계획의 토큰 버킷",
      scenario:
        "API 요청을 여러 단계의 토큰 버킷으로 제한합니다. 토큰 하나가 요청 하나이고, throttling rate는 초당 더하는 토큰 수, burst는 버킷 용량입니다. 적용 순서는 사용량 계획의 클라이언트별 또는 메서드별 한도, 스테이지의 메서드별 한도, 계정 한도, AWS 리전 한도입니다. 계정 기본값은 리전마다 초당 10,000건과 버킷 용량 5,000이고, 일부 리전은 2,500과 1,250입니다.",
      sourceLabel: "AWS Docs: Throttle requests to your REST APIs",
      sourceUrl:
        "https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html",
    },
    {
      title: "Stripe: Redis에 둔 버킷",
      scenario:
        "사용자별 요청 한도를 중앙 버킷으로 셉니다. 요청마다 중앙 버킷 호스트에서 토큰을 꺼내고, 버킷이 비면 거절합니다. Redis로 구현했고, 플래시 세일 같은 실시간 이벤트를 위해 잠깐 한도를 넘는 몰림을 허용하도록 바꿨습니다.",
      sourceLabel: "Stripe Blog: Scaling your API with rate limiters",
      sourceUrl: "https://stripe.com/blog/rate-limiters",
    },
    {
      title: "Envoy local_ratelimit: 타이머 충전에서 접근 시 충전으로",
      scenario:
        "같은 설정에서 토큰을 채우는 방식을 바꿨습니다. token_bucket 설정은 fill_interval마다 tokens_per_fill개를 더하고 max_tokens를 넘지 않는다고 정의합니다. v1.31.0은 타이머 기반 버킷을 버리고, 버킷에 접근할 때 토큰을 채우도록 바꿨습니다. 런타임 가드로 잠시 예전 동작으로 되돌릴 수 있습니다.",
      sourceLabel: "Envoy 1.31.0 release notes",
      sourceUrl: "https://www.envoyproxy.io/docs/envoy/v1.31.0/version_history/v1.31/v1.31.0",
    },
    {
      title: "Linux tc TBF: 토큰 버킷으로 패킷 속도 맞추기",
      scenario:
        "네트워크 인터페이스의 송신 속도를 토큰 버킷으로 맞춥니다. TBF는 만들어질 때 한 번에 보낼 수 있는 양만큼 토큰을 채우고, 토큰은 일정 속도로 찹니다. 토큰이 없으면 패킷을 큐에 두고 보낼 수 있을 때까지 기다립니다. burst가 버킷 크기이고, limit나 latency가 큐의 크기를 정합니다.",
      sourceLabel: "Linux man page: tc-tbf(8)",
      sourceUrl: "https://man7.org/linux/man-pages/man8/tc-tbf.8.html",
    },
    {
      title: "Amazon EBS gp2: I/O 크레딧",
      scenario:
        "디스크 IOPS의 몰림을 크레딧 잔고로 허용합니다. 1 TiB보다 작은 gp2 볼륨은 크레딧을 써서 3,000 IOPS까지 올라갑니다. 기준 성능 이하일 때 GiB당 초당 3크레딧을 모으고, 잔고는 540만 크레딧까지 쌓입니다. 잔고는 CloudWatch의 BurstBalance로 봅니다.",
      sourceLabel: "AWS Docs: Amazon EBS General Purpose SSD volumes",
      sourceUrl: "https://docs.aws.amazon.com/ebs/latest/userguide/general-purpose.html",
    },
  ],
  alternatives: [
    {
      name: "리키 버킷",
      slug: "leaky-bucket",
      reason:
        "몰림 없이 고른 간격으로 내보내야 할 때. 큐로 쓰는 리키 버킷은 요청을 담아 두고 일정 속도로 하나씩 내보냅니다. 미터로 쓰는 리키 버킷은 토큰 버킷과 같은 요청을 받습니다.",
    },
    {
      name: "레이트 리밋",
      slug: "rate-limiting",
      reason:
        "세는 방법보다 한도를 어디에 어떻게 걸지가 문제일 때. 고정 윈도, 슬라이딩 윈도, 토큰 버킷을 비교하고 로컬 한도와 전역 한도를 다룹니다.",
    },
    {
      name: "슬라이딩 윈도",
      slug: "sliding-window",
      reason:
        "한도를 창 단위 요청 수로 말해야 할 때. 분당 N건처럼 시간 창 안의 요청 수로 세서, 몰림 허용량을 따로 두지 않습니다.",
    },
    {
      name: "재시도 예산",
      slug: "retry-budget",
      reason:
        "모든 요청이 아니라 재시도만 제한할 때. gRPC retryThrottling은 실패한 호출마다 토큰을 1씩 빼고 성공마다 tokenRatio만큼 채우며, 토큰이 maxTokens의 절반 이하면 재시도를 멈춥니다.",
    },
  ],
};
