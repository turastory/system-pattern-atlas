import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/lb-algorithms.tsv
// 실행 기록: research/verify/lb-algorithms (nginx 1.30.8, Envoy 1.36.4; evidence/verify/lb-algorithms)
export const guide: PatternGuide = {
  whenToUse: [
    "백엔드의 성능과 요청 비용이 고를 때는 라운드 로빈. nginx, Envoy, AWS ALB 모두 라운드 로빈이 기본입니다. 진행 수를 세지 않으므로 그 숫자가 늦게 와도 영향을 받지 않습니다.",
    "백엔드마다 속도가 다르거나 요청 비용이 들쭉날쭉할 때는 최소 요청. 이 항목의 기록에서 네 백엔드 중 하나가 네 배 느리자 nginx의 p99가 라운드 로빈 131.1ms, least_conn 44.2ms였습니다. least_conn은 느린 백엔드에 요청을 덜 보냈습니다.",
    "로드 밸런서가 여럿이거나 진행 수를 늦게 알 때는 두 개 중 고르기. HAProxy가 서비스마다 사이드카 로드 밸런서 여러 개를 둔 시험의 중간 경합에서 Power of Two의 최대 연결 수는 최소 연결보다 약 4% 높았고 라운드 로빈과 무작위보다 약 30% 낮았습니다. Envoy의 LEAST_REQUEST는 가중치가 같으면 기본으로 두 호스트를 무작위로 뽑아 비교합니다.",
    "같은 키가 같은 서버에 가야 캐시나 세션이 살 때는 해시. nginx의 hash와 Envoy의 RING_HASH, MAGLEV는 키로 서버를 고릅니다. 이 항목의 기록에서 서버 4대에 1대를 더하자 nginx hash는 키의 80.07%, hash consistent는 16.79%, Envoy MAGLEV는 19.63%가 다른 서버로 갔습니다.",
  ],
  whenNotToUse: [
    "느린 백엔드가 섞였는데 라운드 로빈을 그대로 둘 때. 라운드 로빈은 느린 서버에도 같은 몫을 보내므로 그 서버의 대기열이 길어집니다. 이 항목의 기록에서 Envoy ROUND_ROBIN의 p99는 128.5ms, LEAST_REQUEST는 66.3ms였습니다.",
    "무작위 선택만 쓸 때. HAProxy는 경합이 클 때 Random의 분산이 처참하다고 썼고, Power of Two가 언제나 Random보다 낫다고 결론냅니다. 이 항목의 기록에서 Envoy RANDOM의 p99는 368.4ms였습니다.",
    "부하가 키 하나에 몰리는데 해시로 나눌 때. 해시는 키만 보고 서버의 부하는 보지 않으므로, 많이 쓰이는 키를 받은 서버만 바빠집니다. 부하 상한을 두는 방법은 일관 해싱 항목에서 다룹니다.",
  ],
  cases: [
    {
      title: "Envoy: LEAST_REQUEST의 두 개 중 고르기",
      scenario:
        "Envoy는 가중치가 모두 같으면 무작위로 고른 호스트 N개 중 진행 요청이 가장 적은 호스트를 고릅니다. N은 choice_count이고 기본 2입니다(P2C). 문서는 이 방법이 전체를 훑는 O(N) 검색과 거의 같은 결과를 낸다고 설명합니다. 가중치가 다르면 진행 요청 수가 많을수록 줄인 가중치로 가중 라운드 로빈을 돕니다.",
      sourceLabel: "Envoy docs: Supported load balancers (v1.36.4)",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/v1.36.4/intro/arch_overview/upstream/load_balancing/load_balancers",
    },
    {
      title: "nginx: least_conn, random two, hash consistent",
      scenario:
        "nginx는 upstream마다 방법을 고릅니다. 기본은 가중 라운드 로빈이고, least_conn은 활성 연결이 가장 적은 서버, random two least_conn은 무작위 두 서버 중 활성 연결이 적은 쪽에 보냅니다. hash는 서버를 더하거나 빼면 대부분의 키가 다시 배정될 수 있고, consistent를 붙이면 ketama 일관 해싱으로 일부 키만 옮깁니다.",
      sourceLabel: "nginx docs: ngx_http_upstream_module",
      sourceUrl: "https://nginx.org/en/docs/http/ngx_http_upstream_module.html",
    },
    {
      title: "HAProxy: Power of Two 시험",
      scenario:
        "서비스 앞에 사이드카 로드 밸런서가 6개, 12개씩 있는 환경에서 알고리즘을 비교했습니다. 중간 경합에서 Power of Two는 Random과 라운드 로빈보다 최대 연결 수가 약 30% 낮았고, Least Connections는 Power of Two보다 약 4% 낮았습니다. 로드 밸런서가 여럿이면 각자 같은 서버를 골라 과부하를 줄 위험이 있다고 설명합니다.",
      sourceLabel: "HAProxy blog: Test Driving Power of Two Random Choices Load Balancing",
      sourceUrl: "https://www.haproxy.com/blog/power-of-two-load-balancing",
    },
    {
      title: "Twitter Finagle: P2C가 기본 밸런서",
      scenario:
        "Finagle 클라이언트는 기본으로 P2C로 부하를 나눕니다. 엔드포인트 중 두 개를 무작위로 골라 덜 바쁜 쪽에 보냅니다. 동시 부하가 충분하지 않으면 무작위 선택에 가까워지는 문제를 줄이려고, 서버 일부에만 보내는 Aperture도 제공합니다.",
      sourceLabel: "Finagle docs: Clients, Load Balancing",
      sourceUrl: "https://twitter.github.io/finagle/guide/Clients.html",
    },
    {
      title: "Google: Maglev 해싱",
      scenario:
        "Maglev는 백엔드마다 조회 표의 선호 순서를 두고 차례로 칸을 채웁니다. 백엔드마다 차지하는 칸 수의 차이는 최대 1입니다. 웹 캐시용으로 만든 일관 해싱은 최소 이동을 우선하지만, Maglev는 고른 분산을 우선하고 약간의 이동은 받아들입니다.",
      sourceLabel:
        "Eisenbud et al.: Maglev, A Fast and Reliable Software Network Load Balancer (NSDI 2016)",
      sourceUrl: "https://www.usenix.org/system/files/conference/nsdi16/nsdi16-paper-eisenbud.pdf",
    },
  ],
  alternatives: [
    {
      name: "일관 해싱",
      slug: "consistent-hashing",
      reason:
        "같은 키를 같은 대상으로 보내는 대신 부하 균형을 일부 포기합니다. 해시 링, 가상 노드, 부하 상한은 그 항목에서 다룹니다.",
    },
    {
      name: "L4와 L7 로드 밸런서",
      slug: "l4-l7-load-balancer",
      reason:
        "함께 씁니다. 알고리즘이 무엇을 고르는지는 로드 밸런서의 계층이 정합니다. L4는 연결마다, L7은 요청마다 이 알고리즘을 돌립니다.",
    },
    {
      name: "이상치 감지",
      slug: "outlier-detection",
      reason:
        "함께 씁니다. 알고리즘은 후보 사이에서 고르고, 이상치 감지는 오류가 잦은 호스트를 후보에서 잠시 뺍니다.",
    },
    {
      name: "꼬리 지연 증폭",
      slug: "tail-latency-amplification",
      reason:
        "느린 백엔드에 같은 몫을 보내는 알고리즘은 그 백엔드의 대기열만큼 꼬리 지연을 늘립니다. 요청 하나가 여러 서버를 기다리면 그 꼬리가 더 자주 보입니다.",
    },
    {
      name: "스티키 세션",
      slug: "sticky-session",
      reason:
        "같은 사용자의 요청을 같은 서버로 계속 보낼 때 씁니다. 해시처럼 고정된 대상을 고르고, 쿠키를 쓰려면 L7 로드 밸런서가 필요합니다.",
    },
  ],
};
