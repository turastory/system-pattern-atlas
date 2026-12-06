import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/request-coalescing.tsv
// 수치는 research/verify/request-coalescing에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (Go 원본 200ms, 이 페이지의 Go Group, nginx 1.30.7).
export const guide: PatternGuide = {
  origin:
    "Go의 golang.org/x/sync/singleflight는 이것을 중복 함수 호출 억제(duplicate function call suppression)라 부릅니다. Amazon CloudFront와 Fastly 문서는 같은 객체의 동시 요청을 원본 요청 하나로 묶는 일을 request collapsing이라 부릅니다. Varnish 문서는 같은 페이지의 동시 요청 중 하나만 백엔드로 보내고 나머지를 기다리게 하며, 일부 제품에서는 이것을 request coalescing이라 부른다고 적습니다.",
  whenToUse: [
    "느린 원본에 같은 키 요청이 동시에 몰릴 때. singleflight는 키마다 실행을 하나만 두고, 중복 호출자는 원래 호출이 끝나길 기다려 같은 결과를 받습니다. 기록한 로컬 실행에서 같은 키 요청 50개는 합치기 없이 원본 호출 50번, 이 페이지의 Group으로 합치면 1번이었습니다.",
    "캐시가 비는 순간 원본을 지켜야 할 때. CloudFront는 첫 요청의 응답을 받기 전에 같은 캐시 키의 요청이 더 오면 원본으로 보내지 않고 잠시 멈췄다가 첫 응답을 모두에게 보냅니다. nginx는 proxy_cache_lock을 켜면 새 캐시 항목을 한 번에 한 요청만 채웁니다.",
    "여러 사용자가 같은 데이터를 동시에 읽을 때. Discord의 데이터 서비스는 같은 행에 대한 동시 요청을 DB 쿼리 한 번으로 합칩니다. 채널 ID로 일관 해시 라우팅을 해 같은 채널의 요청을 같은 인스턴스로 보내 합치기 효과를 높였습니다.",
  ],
  whenNotToUse: [
    "원본 응답 시간의 꼬리가 길 때. 합류한 요청은 리더의 호출이 끝날 때까지 기다립니다. 기록한 로컬 실행에서 첫 원본 호출이 3초 걸리자 원본 호출은 1번이었지만 요청 39개 중 30개가 1초 넘게 기다렸습니다.",
    "요청마다 따로 다시 시도해야 하는 오류가 잦을 때. 합류한 요청은 리더의 오류도 함께 받습니다. 기록한 로컬 실행에서 첫 원본 호출이 500으로 답하자 동시에 보낸 요청 50개가 모두 502를 받았습니다.",
    "같은 키라도 요청마다 응답이 달라야 할 때. 합치기는 같은 키에 같은 결과를 줍니다. CloudFront는 캐시 키가 같은 요청만 합치고, 헤더나 쿠키로 캐시 키가 갈리면 그 요청을 모두 원본에 보냅니다.",
  ],
  cases: [
    {
      title: "nginx proxy_cache_lock",
      scenario:
        "켜면 새 캐시 항목을 한 번에 한 요청만 원본에서 채우고, 같은 항목의 다른 요청은 응답이 캐시에 들어오거나 잠금이 풀릴 때까지 기다립니다. proxy_cache_lock_timeout(기본 5초)이 지나면 요청을 원본에 보내되 응답은 캐시하지 않고, proxy_cache_lock_age(기본 5초)가 지나도록 끝나지 않으면 요청 하나를 더 보낼 수 있습니다.",
      sourceLabel: "nginx docs: ngx_http_proxy_module",
      sourceUrl: "https://nginx.org/en/docs/http/ngx_http_proxy_module.html",
    },
    {
      title: "Amazon CloudFront",
      scenario:
        "엣지에 없거나 만료된 객체의 요청은 바로 원본에 보내고, 첫 응답 전에 같은 캐시 키의 요청이 더 오면 잠시 멈췄다가 첫 응답을 모두에게 보냅니다. 로그에서 첫 요청은 Miss, 합쳐진 요청은 Hit으로 남습니다. 관리형 정책 CachingDisabled는 합치기와 캐싱을 함께 끕니다.",
      sourceLabel: "Amazon CloudFront: Request and response behavior for custom origins",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html",
    },
    {
      title: "Fastly",
      scenario:
        "같은 객체의 요청 여러 개를 원본 요청 하나로 묶습니다. 원본 요청이 시간 초과되거나 오류가 나거나 캐시할 수 없는 응답이면 대기 중인 요청이 차례로 원본에 갑니다. 문서는 응답을 캐시할 수 없을 때 이것이 반복되지 않도록 hit-for-pass를 권합니다.",
      sourceLabel: "Fastly docs: Request collapsing",
      sourceUrl:
        "https://www.fastly.com/documentation/guides/concepts/edge-state/cache/request-collapsing/",
    },
    {
      title: "Discord 데이터 서비스",
      scenario:
        "API와 ScyllaDB 클러스터 사이에 있는 Rust 서비스입니다. 여러 사용자가 같은 행을 동시에 요청하면 DB 쿼리를 한 번만 합니다. 채널 ID로 일관 해시 라우팅을 해 같은 채널의 요청이 같은 인스턴스로 가게 했습니다.",
      sourceLabel: "Discord: How Discord Stores Trillions of Messages",
      sourceUrl: "https://discord.com/blog/how-discord-stores-trillions-of-messages",
    },
  ],
  alternatives: [
    {
      name: "만료 값 먼저 응답",
      slug: "stale-while-revalidate",
      reason:
        "만료된 항목은 옛 값을 바로 주고 원본에는 뒤에서 한 번만 묻습니다. 기다림까지 없애지만 옛 값이 없는 빈 캐시에는 쓸 수 없습니다. nginx 문서에서 proxy_cache_lock은 새 캐시 항목을 채우는 요청에 적용됩니다.",
    },
    {
      name: "리드 스루",
      slug: "read-through",
      reason:
        "캐시 계층이 미스를 직접 채우면서 같은 키의 로드를 합칩니다. Caffeine의 LoadingCache는 같은 키를 로드하는 중이면 다른 get이 그 결과를 기다립니다.",
    },
    {
      name: "배칭",
      slug: "batching",
      reason:
        "같은 키 요청을 하나로 합치는 대신 다른 키 요청을 모아 한 번에 보냅니다. DataLoader는 둘 다 합니다. 한 배치 안의 같은 키는 한 번만 묻습니다.",
    },
  ],
};
