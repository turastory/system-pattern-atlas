import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/cache-stampede.tsv
// nginx.conf는 research/verify/cache-stampede/run.sh가 nginx 1.30.7에서 nginx -t로 읽고,
// 동시 요청 20개를 보내 upstream에 간 요청 수를 셉니다(results.txt).
export const guide: PatternGuide = {
  whenToUse: [
    "인기 키가 만료되는 순간 같은 쿼리가 몰립니다. Vattani 등은 미스를 보는 요청 수가 요청률과 재계산 시간에 함께 달려 있다고 설명합니다. 초당 10번 읽는 항목을 다시 계산하는 데 3초가 걸리면 30개 요청이 함께 다시 계산합니다. 이 시뮬레이션에서는 초당 200번, 재계산 0.5초로 쿼리 100개가 DB에 갑니다.",
    "캐시가 비는 순간 DB가 버티지 못합니다. 재시작, flush, 캐시 노드 교체가 계기입니다. Vattani 등은 동시 재계산이 시스템을 느리게 해 재계산마다 시간이 늘고, 그만큼 더 많은 요청이 몰린다고 설명합니다.",
    "자주 바뀌는 키를 많이 읽습니다. Facebook은 쓰기가 최근 값을 계속 무효화해 많은 읽기가 비싼 경로로 가는 키에서 이 문제를 겪었습니다. Facebook 논문은 이것을 thundering herd라 부릅니다.",
  ],
  whenNotToUse: [
    "여러 키가 같은 시각에 만료되면 썬더링 허드에 가깝습니다. AWS 캐싱 모범 사례 문서는 모든 키에 같은 TTL을 쓰면 많은 키가 같은 시간대에 만료될 수 있다며 TTL에 무작위 값을 더하라고 권합니다. 키마다 잠금을 걸어도 키 수만큼 쿼리가 가므로 만료 시각부터 흩습니다.",
    "재시도가 부하를 키우면 재시도 폭주도 함께 봅니다. 미스로 느려진 요청이 타임아웃 뒤 다시 오면 같은 키에 쿼리가 더 붙습니다. 이 경우 캐시 쪽 방어와 함께 재시도 비율을 묶습니다.",
    "드물게 읽는 키가 많아 미스가 고르면 적중률 문제입니다. 한 키에 동시 미스가 거의 없으므로 잠금이나 합치기로 줄일 쿼리가 없습니다. 캐시 크기나 키 설계를 봅니다.",
  ],
  tradeoffs: [
    "잠금은 쿼리를 하나로 줄이고 나머지를 기다리게 합니다. nginx proxy_cache_lock을 켜면 새 캐시 항목을 채우는 요청은 한 번에 하나만 upstream으로 갑니다. 이 페이지의 검증에서 nginx 1.30.7에 동시 요청 20개를 보내자 lock을 켜면 upstream 요청이 1개, 끄면 20개였습니다. upstream에 간 요청은 1.2초 뒤 MISS로, 기다린 19개는 약 1.5초 뒤 HIT으로 답을 받았습니다.",
    "잠금을 잡은 요청이 늦거나 실패하면 다른 요청도 묶입니다. Vattani 등은 잠금 방식이 쓰기를 하나 더 하고, 잠금 TTL을 정해야 하고, 잠금을 잡은 요청이 실패하면 잠금이 풀릴 때까지 값이 없거나 오래된 값만 준다고 지적합니다. nginx는 proxy_cache_lock_timeout(기본 5초)이 지나면 요청을 upstream으로 보내되 그 응답을 캐시하지 않습니다. 이 시뮬레이션에서 재계산이 7초 걸리면 기다리던 요청 399개가 직접 DB로 갑니다.",
    "만료 값 응답은 기다림을 없애는 대신 오래된 값을 줍니다. nginx proxy_cache_use_stale updating과 proxy_cache_background_update, Varnish grace, HTTP Cache-Control의 stale-while-revalidate가 이 방식입니다. 검증에서 만료 뒤 동시 요청 20개는 모두 15ms 안에 STALE이나 UPDATING으로 답했고 upstream에는 1개만 갔습니다. 빈 캐시에는 줄 값이 없으므로 잠금과 함께 씁니다.",
    "확률적 조기 갱신은 잠금 없이 만료 전에 다시 계산합니다. XFetch는 지난 재계산 시간 Δ를 값과 함께 저장하고, 요청마다 now - Δ × β × ln(rand()) ≥ 만료 시각이면 미리 다시 계산합니다. 논문은 β 기본값 1로도 충분히 막고, 재계산 10초인 실험에서 대부분의 스탬피드가 크기 1이나 2였다고 보고합니다. 값은 만료보다 조금 일찍 바뀌고, 이 시뮬레이션에서 β=1이면 조기 쿼리 5개로 미스가 없습니다.",
    "프로세스 안에서 합치면 프로세스 수만큼 쿼리가 남습니다. Go의 singleflight는 같은 키의 실행을 한 번에 하나로 두고 중복 호출자에게 같은 결과를 줍니다. 서버가 여러 대면 서버마다 하나씩 갑니다. Discord는 같은 채널 요청이 같은 인스턴스로 가도록 라우팅했고, Facebook은 lease를 memcached 서버에서 줘서 클라이언트 사이에서도 한 요청만 채우게 했습니다.",
  ],
  cases: [
    {
      title: "Facebook memcache lease, NSDI 2013",
      scenario:
        "memcached가 키마다 10초에 한 번만 lease 토큰을 줬습니다. 미스가 나면 클라이언트는 키에 묶인 64비트 lease 토큰을 받고, 그 토큰이 있어야 값을 다시 넣을 수 있습니다. 토큰을 준 지 10초 안에 같은 키를 읽은 요청은 잠시 기다렸다 다시 읽으라는 응답을 받습니다. 이 문제에 취약한 키를 1주일 관찰한 결과 최고 DB 쿼리율이 초당 17K에서 1.3K로 줄었습니다.",
      sourceLabel: "Nishtala et al., Scaling Memcache at Facebook (NSDI 2013)",
      sourceUrl:
        "https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala",
    },
    {
      title: "Discord 메시지 data service, 2023년",
      scenario:
        "같은 행을 원하는 동시 요청이 DB 조회 하나를 함께 기다립니다. 큰 서버에서 @everyone 공지가 나가면 많은 사용자가 같은 메시지를 읽어 DB 트래픽이 몰립니다. 첫 요청이 worker task를 띄워 DB를 조회하고 뒤 요청은 그 task를 구독해 같은 결과를 받습니다. 채널 ID로 consistent hash 라우팅해 같은 채널 요청을 한 인스턴스로 모았습니다.",
      sourceLabel: "Discord: How Discord Stores Trillions of Messages",
      sourceUrl: "https://discord.com/blog/how-discord-stores-trillions-of-messages",
    },
    {
      title: "Slack, 2022년 2월 22일",
      scenario:
        "캐시가 비자 미스가 DB를 눌러 캐시가 다시 차지 못했습니다. Consul agent 업그레이드로 memcached 노드가 차례로 빠지고 빈 노드로 바뀌어 적중률이 떨어졌습니다. DB 읽기 부하는 미스 비율보다 가파르게 늘었고, 쿼리 대부분이 타임아웃 나 캐시를 채우지 못했습니다. Slack은 클라이언트 부트 요청을 제한하고 미스 난 데이터만 읽도록 쿼리를 바꿔 캐시를 다시 채웠습니다.",
      sourceLabel: "Slack Engineering: Slack's Incident on 2-22-22",
      sourceUrl: "https://slack.engineering/slacks-incident-on-2-22-22/",
    },
    {
      title: "Varnish: request coalescing과 grace",
      scenario:
        "Varnish는 같은 페이지 요청을 자동으로 합칩니다. 동시 요청 중 하나만 백엔드로 보내고 나머지는 기다리게 합니다. beresp.grace를 두면 TTL이 지난 뒤에도 그 시간 동안 오래된 객체를 주면서 뒤에서 새로 받아옵니다.",
      sourceLabel: "Varnish Users Guide: Grace mode and keep",
      sourceUrl: "https://www.varnish.org/docs/users-guide/vcl-grace/",
    },
  ],
  alternatives: [
    {
      name: "요청 합치기",
      reason:
        "같은 키의 동시 미스를 하나로 합칩니다. 원본에는 한 번만 가고 나머지는 그 결과를 받습니다. nginx proxy_cache_lock, Go singleflight, Varnish의 대기 목록이 이 방식입니다.",
    },
    {
      name: "만료 값 먼저 응답",
      reason:
        "만료된 값을 바로 주고 뒤에서 한 번만 갱신합니다. 만료 순간에도 요청이 기다리지 않습니다. 빈 캐시에는 쓸 수 없습니다.",
    },
    {
      name: "지터",
      slug: "jitter",
      reason:
        "TTL에 무작위 값을 더해 만료 시각을 흩습니다. 같은 TTL로 채운 많은 키가 한꺼번에 만료되지 않습니다. 키 하나의 만료 시각은 TTL을 흩어도 하나뿐이므로 인기 키 하나의 스탬피드는 막지 못합니다.",
    },
    {
      name: "레이트 리밋",
      slug: "rate-limiting",
      reason:
        "캐시가 빈 동안 들어오는 요청 수를 묶습니다. DB가 캐시를 다시 채울 시간을 법니다. Slack은 2022년 2월 장애에서 클라이언트 부트 요청을 제한해 캐시를 다시 채웠습니다.",
    },
  ],
};
