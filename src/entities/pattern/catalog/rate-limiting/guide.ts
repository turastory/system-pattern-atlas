import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/rate-limiting.tsv
// Envoy 설정은 research/verify/rate-limiting/run.sh가 envoy --mode validate(v1.36.4)로 확인하고,
// 같은 설정의 사본에 API 키별 몰림 요청을 보내 429, Retry-After, 키별 버킷, 연속 충전을 확인합니다.
export const guide: PatternGuide = {
  whenToUse: [
    "한 클라이언트가 공유 용량을 다 쓰지 못하게 막습니다. 클라이언트마다 정해진 시간당 요청 수에 상한을 두고, 넘는 요청은 429로 거절합니다. Stripe는 사용자마다 초당 요청 수를 제한하고, 이 limiter가 한 달에 수백만 건을 거절했다고 밝힙니다. 대부분은 사용자가 모르고 돌린 테스트 모드 스크립트였습니다.",
    "공개 API의 사용량 약속을 명시할 때 씁니다. 한도와 남은 양을 응답 헤더로 알려 주면 클라이언트가 스스로 속도를 맞춥니다. GitHub REST API는 인증된 사용자에게 시간당 5,000건을 주고, x-ratelimit-limit, x-ratelimit-remaining, x-ratelimit-reset 헤더로 현황을 돌려줍니다.",
    "한도가 있는 서비스를 부르는 쪽에서 보낼 속도를 미리 맞춥니다. 상대의 한도를 넘겨 거절당한 요청을 다시 보내면 트래픽만 늡니다. Azure 문서의 예에서 20,000 RU를 둔 Cosmos DB에 레코드 10,000건을 한 번에 보내고 거절분을 다시 보내자, 끝날 때까지 30,000건을 보냈습니다.",
  ],
  whenNotToUse: [
    "서버 과부하를 막는 유일한 수단으로 쓰지 않습니다. 레이트 리밋은 정해 둔 한도로 자르고, 서버가 지금 얼마나 버티는지는 보지 않습니다. Stripe는 장애 중 낮은 우선순위 요청을 버리는 일을 시스템 전체 상태로 판단하는 load shedder에 따로 맡깁니다.",
    "요청 간격을 늦출 수 없는 실시간 흐름에는 맞지 않습니다. Stripe는 사용자가 요청 속도를 바꿔도 결과가 같을 때 rate limiter가 맞고, 그렇지 않으면 보통 인프라 용량이 더 필요하다고 말합니다.",
    "요청마다 비용이 크게 다르면 요청 수만 세서는 부족합니다. 가벼운 요청과 무거운 요청을 같은 1건으로 셉니다. Stripe는 비싼 엔드포인트에 동시에 처리 중인 요청 수를 20개로 제한하는 limiter를 따로 둡니다. GitHub는 REST 엔드포인트에 분당 900점이라는 점수 기반 2차 한도를 둡니다.",
  ],
  tradeoffs: [
    "토큰 버킷은 쉬던 클라이언트의 몰림을 버킷 크기만큼 허용합니다. 버킷은 가득 찬 채 시작하고, 일정 속도로 다시 찹니다. 길이 T인 어느 구간에서든 최대 max_tokens + 속도 x T까지 통과합니다. Envoy v1.36의 local_ratelimit은 tokens_per_fill / fill_interval 속도로 토큰을 연속해서 채웁니다. Go의 golang.org/x/time/rate도 크기 b, 초당 r개의 토큰 버킷입니다. 이 시뮬레이션(초당 10, max_tokens 10)에서 0.5초 동안 20건이 몰리면 토큰 버킷은 14건을 통과시키고, 이어지는 초당 20건에는 100ms마다 1건씩 고르게 통과시킵니다.",
    "윈도 방식은 경계를 다루는 법이 다릅니다. 고정 윈도는 창마다 카운터 하나라 단순하지만, 경계 직전과 직후에 한도를 한 번씩 쓰면 짧은 시간에 최대 2배까지 통과합니다. envoyproxy/ratelimit은 Unix epoch에 맞춘 고정 창(second, minute, hour, day)마다 requests_per_unit을 셉니다. Cloudflare의 슬라이딩 윈도 카운터는 직전 창의 수를 아직 겹치는 비율만큼 더해 숫자 두 개로 근사하고, 4억 건 분석에서 잘못 허용하거나 막은 요청이 0.003%였습니다. 이 시뮬레이션에서 2초 경계에 걸친 20건 중 고정 윈도는 18건, 슬라이딩 윈도 카운터는 10건을 통과시킵니다.",
    "거절할지 늦출지 정합니다. Nginx limit_req는 리키 버킷 방식으로, burst 안의 초과 요청을 rate에 맞춰 지연시키고 burst를 넘으면 거절합니다. nodelay를 주면 burst 안의 요청을 바로 통과시킵니다. 거절 상태 코드 limit_req_status의 기본값은 429가 아니라 503입니다.",
    "로컬 한도는 인스턴스 수만큼 커집니다. Envoy local_ratelimit 버킷은 기본으로 Envoy 프로세스마다 하나라, Envoy가 N개면 한 클라이언트가 최대 N배를 보냅니다. 전역 한도는 Envoy ratelimit 필터가 외부 gRPC 서비스(참조 구현 envoyproxy/ratelimit, Redis 사용)에 묻습니다. 이 호출의 기본 타임아웃은 20ms이고, 실패하면 failure_mode_deny를 켜지 않는 한 요청을 통과시킵니다. Envoy 문서는 로컬 한도를 앞에 두어 큰 몰림을 먼저 흡수하고 전역 서비스의 부하를 줄이라고 권합니다.",
    "켜기 전에 기록만 하는 단계를 둡니다. Stripe는 limiter마다 먼저 dark launch로 막았을 트래픽을 지켜보라고 권하고, limiter 오류나 Redis 장애에는 요청을 통과시키게(fail open) 만들라고 합니다. Nginx는 limit_req_dry_run, Envoy local_ratelimit은 filter_enabled만 켜고 filter_enforced를 끄는 방식으로 같은 일을 합니다. Envoy의 두 값은 기본이 0%라, 설정하지 않으면 아무 요청도 제한하지 않습니다.",
  ],
  cases: [
    {
      title: "Stripe: Redis 위의 토큰 버킷",
      scenario:
        "API 요청을 사용자마다 초당 N건으로 제한합니다. 토큰 버킷 알고리즘을 Redis로 구현했고, 플래시 세일 같은 실시간 이벤트를 위해 잠깐 한도를 넘는 몰림을 허용하도록 바꿨습니다. 같은 동작을 테스트 모드와 라이브 모드에 똑같이 적용해, 개발에서 운영으로 옮길 때 스크립트가 다르게 동작하지 않게 합니다.",
      sourceLabel: "Stripe Blog: Scaling your API with rate limiters",
      sourceUrl: "https://stripe.com/blog/rate-limiters",
    },
    {
      title: "GitHub REST API: 1차와 2차 한도",
      scenario:
        "사용자별 시간당 한도와 순간 사용을 막는 2차 한도를 함께 둡니다. 인증 사용자는 시간당 5,000건, 비인증 요청은 60건입니다. 2차 한도는 동시 요청 100개, REST 엔드포인트 분당 900점입니다. 한도를 넘으면 403이나 429를 받습니다. retry-after가 있으면 그 초만큼, x-ratelimit-remaining이 0이면 x-ratelimit-reset 시각까지, 둘 다 아니면 1분 이상 기다리라고 안내합니다.",
      sourceLabel: "GitHub Docs: Rate limits for the REST API",
      sourceUrl: "https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api",
    },
    {
      title: "Cloudflare: PoP마다 세는 슬라이딩 윈도 카운터",
      scenario:
        "고정 윈도 대신 슬라이딩 윈도 근사로 셉니다. 고정 윈도 카운터는 주기적으로 초기화돼 몰림이 그대로 통과합니다. 직전 창 수에 아직 겹치는 비율을 곱해 현재 창 수에 더합니다. 카운터는 PoP(데이터센터)마다 따로 memcache에 두고, 직전 창의 요청이 고르게 왔다고 가정합니다.",
      sourceLabel:
        "Cloudflare Blog: How we built rate limiting capable of scaling to millions of domains",
      sourceUrl: "https://blog.cloudflare.com/counting-things-a-lot-of-different-things/",
    },
    {
      title: "Envoy: 로컬 토큰 버킷과 전역 rate limit 서비스",
      scenario:
        "Envoy는 로컬 한도와 전역 한도를 둘 다 제공합니다. 로컬 한도는 프로세스 안 토큰 버킷(local_ratelimit)이고, 전역 한도는 외부 서비스에 묻습니다(ratelimit). 이 사이트가 이 페이지의 설정을 Envoy v1.36.4에 넣고 직접 측정했습니다. 한 API 키로 15건을 동시에 보내자 10건이 200, 5건이 429와 retry-after: 1을 받았습니다. 다른 키는 자기 버킷으로 통과했고, 약 0.5초 뒤 같은 키는 다시 일부가 통과했습니다.",
      sourceLabel: "Envoy docs: Local rate limit filter",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/v1.36.4/configuration/http/http_filters/local_rate_limit_filter",
    },
  ],
  alternatives: [
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "서버의 현재 처리 여력에 맞춰 잘라야 할 때. 누가 보냈는지보다 서버가 지금 버티는지를 보고 넘치는 요청을 503으로 거절합니다. 함께 자주 씁니다.",
    },
    {
      name: "적응형 동시성 제한",
      reason:
        "초당 요청 수보다 동시에 처리 중인 요청 수가 문제일 때. 지연 변화를 보고 동시 처리 한도를 스스로 조정합니다.",
    },
    {
      name: "API 게이트웨이",
      reason:
        "여러 서비스의 한도를 한곳에서 걸 때. 모든 요청이 지나가는 게이트웨이에서 클라이언트별 한도를 적용합니다.",
    },
    {
      name: "Retry-After 헤더",
      reason:
        "거절한 뒤 언제 다시 오라고 알려야 할 때. 429 응답에 기다릴 시간을 실어 클라이언트가 바로 다시 몰리지 않게 합니다.",
    },
  ],
};
