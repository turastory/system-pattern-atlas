import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/leaky-bucket.tsv
// nginx 동작은 research/verify/leaky-bucket/results.txt의 실제 실행 결과입니다 (nginx:1.29.3-alpine).
export const guide: PatternGuide = {
  origin:
    "같은 이름이 두 방식을 가리킵니다. ATM Forum의 트래픽 관리 규격(TM 4.0, 1996)은 셀이 계약을 지키는지 판정하는 GCRA를 가상 스케줄링 알고리즘, 또는 연속 상태 리키 버킷 알고리즘으로 정의합니다. 이 리키 버킷은 일정 속도로 줄어드는 카운터, 곧 미터입니다. 규격은 이 카운터를 유한한 큐의 작업량으로 볼 수도 있다고 덧붙입니다. 요청을 실제로 담아 일정 속도로 내보내는 큐의 뜻으로도 쓰입니다. uber-go/ratelimit가 그 예입니다.",
  whenToUse: [
    "뒤쪽 시스템이 고른 간격의 요청만 받을 수 있을 때. 큐로 쓰면 몰려 온 요청을 담아 두고 정해진 간격으로 하나씩 내보냅니다. uber-go/ratelimit의 Take는 다음 차례까지 잠들고, nginx limit_req는 기본으로 burst 안의 요청을 늦춰 보냅니다.",
    "몰림을 받아 주되 기다리게 하고 싶지 않을 때. 미터로 쓰면 받을 요청만 정하고 바로 보냅니다. nginx에서는 nodelay를 붙입니다. 이 사이트의 측정에서 nginx 1.29.3은 rate=5r/s burst=5 nodelay에서 동시 요청 10건 중 6건을 바로 200으로 돌려줬습니다.",
    "키마다 저장할 값을 줄여야 할 때. GCRA는 다음 요청의 예정 도착 시각 하나만 둡니다. Redis 모듈 redis-cell은 GCRA를 명령 하나로 제공합니다.",
  ],
  whenNotToUse: [
    "기다림이 응답 지연으로 곧장 드러나는 대화형 요청일 때. 큐 방식에서 받은 요청은 최대 burst / rate만큼 기다립니다. 이 사이트의 측정에서 nginx 1.29.3(rate=5r/s burst=5)의 마지막 200은 약 1초 뒤에 왔습니다.",
    "쉬던 클라이언트의 몰림을 그대로 넘겨도 될 때. 미터로 쓴다면 토큰 버킷과 같은 요청을 받습니다. AWS API Gateway나 Envoy처럼 토큰 버킷 설정을 쓰는 곳에서는 그 설정으로 충분합니다. redis-cell도 한도를 max_burst + 1로 돌려줍니다.",
    "nginx의 기본 거절 코드를 그대로 둘 때. limit_req는 거절에 기본 503을 돌려줍니다. 클라이언트가 한도 초과로 알아보게 하려면 limit_req_status 429를 둡니다.",
  ],
  cases: [
    {
      title: "nginx limit_req: 미터와 지연을 함께",
      scenario:
        "IP 같은 키마다 요청 속도를 제한합니다. 문서는 리키 버킷 방식이라 하고, burst를 넘는 요청은 오류로 끝내며, 그 안의 요청은 정해진 속도가 되도록 늦춥니다. nodelay는 늦추지 않고, delay=N(1.15.7부터)은 초과 요청 중 앞의 N건만 바로 보냅니다. 이 사이트가 이 페이지의 설정을 nginx 1.29.3에서 측정했습니다. 동시 10건에 기본 설정은 200 6건을 약 0.2초 간격으로 1초까지 보내고 429 4건을 바로 돌려줬습니다.",
      sourceLabel: "nginx docs: ngx_http_limit_req_module",
      sourceUrl: "https://nginx.org/en/docs/http/ngx_http_limit_req_module.html",
    },
    {
      title: "Shopify REST Admin API: 새는 버킷",
      scenario:
        "앱과 스토어마다 버킷 하나로 요청을 셉니다. 버킷 크기는 40건이고 초당 2건씩 샙니다. Shopify Plus 스토어는 크기와 속도가 10배입니다. 넘치면 429와 기다릴 초를 담은 Retry-After를 돌려주고, X-Shopify-Shop-Api-Call-Limit 헤더(예: 32/40)로 현재 수를 알려 줍니다. REST Admin API는 2024년 10월 1일부터 레거시 API입니다.",
      sourceLabel: "Shopify Docs: REST Admin API rate limits",
      sourceUrl: "https://shopify.dev/docs/api/admin-rest/usage/rate-limits",
    },
    {
      title: "uber-go/ratelimit: 호출 간격 맞추기",
      scenario:
        "Go 프로그램이 자기 호출을 정해진 속도로 내보냅니다. 패키지는 자신을 리키 버킷 구현이라고 소개합니다. 작업 전에 Take를 부르면 다음 차례까지 잠듭니다. 예제에서 초당 100으로 만든 limiter는 호출을 10ms 간격으로 내보냅니다. 쓰지 않은 몫을 모아 두는 slack의 기본값이 10이라, 쉬고 난 뒤 몇 건은 기다리지 않고 나갑니다. WithoutSlack을 주면 매번 간격을 지킵니다.",
      sourceLabel: "GitHub: uber-go/ratelimit",
      sourceUrl: "https://github.com/uber-go/ratelimit",
    },
    {
      title: "ATM Forum TM 4.0: GCRA",
      scenario:
        "ATM 연결의 셀이 트래픽 계약을 지키는지 판정합니다. GCRA(I, L)은 증분 I와 한도 L 두 값으로 정의하고, 가상 스케줄링과 연속 상태 리키 버킷 두 형태가 어떤 도착 순서에서도 같은 셀을 받습니다. 최대 셀 속도(PCR)와 지속 셀 속도(SCR)에 GCRA를 하나씩 둘 수 있습니다.",
      sourceLabel: "ATM Forum: Traffic Management Specification 4.0 (af-tm-0056.000)",
      sourceUrl: "https://www.broadband-forum.org/download/af-tm-0056.000.pdf",
    },
  ],
  alternatives: [
    {
      name: "토큰 버킷",
      slug: "token-bucket",
      reason:
        "버킷 크기와 충전 속도로 한도를 말하는 제품에 맞출 때. 미터로서의 리키 버킷과 같은 요청을 받습니다. AWS API Gateway와 Envoy가 이 이름과 설정을 씁니다.",
    },
    {
      name: "레이트 리밋",
      slug: "rate-limiting",
      reason:
        "세는 방법보다 한도를 어디에 어떻게 걸지가 문제일 때. 고정 윈도, 슬라이딩 윈도, 토큰 버킷을 비교하고 로컬 한도와 전역 한도를 다룹니다.",
    },
    {
      name: "큐 기반 부하 평준화",
      slug: "queue-based-load-leveling",
      reason:
        "몰린 작업을 몇 초가 아니라 오래 쌓아 둬야 할 때. 요청과 처리 사이에 메시지 큐를 두고, 처리하는 쪽이 자기 속도로 꺼내 갑니다.",
    },
  ],
};
