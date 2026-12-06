import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/stale-while-revalidate.tsv
// 수치는 research/verify/stale-while-revalidate에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (nginx 1.30.7과 이 페이지의 Go 원본, 원본 응답 800ms).
export const guide: PatternGuide = {
  origin:
    "이름은 RFC 5861(2010)이 정의한 Cache-Control 확장 stale-while-revalidate에서 왔습니다. RFC는 이 확장이 캐시가 오래된 응답을 바로 돌려주고 뒤에서 다시 검증하게 해 지연을 숨긴다고 설명합니다. Vercel의 React 데이터 로딩 라이브러리 SWR도 이 이름에서 왔습니다.",
  whenToUse: [
    "원본이 느려 만료 순간의 대기를 숨기고 싶을 때. RFC 5861은 만료된 응답을 정한 초만큼 더 주면서, 막지 않고 뒤에서 다시 검증하라고 합니다. 기록한 로컬 실행에서 250ms마다 보낸 요청 33개 중 0.8초를 기다린 요청은 max-age만 쓸 때 8개, stale-while-revalidate를 더하면 처음 채울 때의 4개뿐이었습니다.",
    "인기 응답이 만료되는 순간 요청이 몰릴 때. 만료 뒤 요청 20개를 한꺼번에 보내자 max-age만 쓸 때는 20개 모두 원본으로 갔습니다. stale-while-revalidate에서는 20개 모두 옛 값을 30ms 안에 받았고, 원본에는 뒤의 갱신 요청 하나만 갔습니다.",
    "응답이 몇 초 오래돼도 되는 데이터일 때. 창 안에서는 옛 응답이 나갑니다. web.dev의 예에서 max-age=1, stale-while-revalidate=59면 1초에서 60초 사이의 요청은 캐시의 옛 값을 받고, 그동안 뒤에서 새 값을 받아 옵니다.",
  ],
  whenNotToUse: [
    "쓴 직후의 읽기가 새 값을 봐야 할 때. 창 안의 요청은 갱신이 끝나기 전까지 옛 응답을 받습니다. 기록한 로컬 실행에서 갱신 요청을 보낸 요청과 그 뒤 0.8초 동안의 요청은 모두 갱신 전 버전을 받았습니다.",
    "요청이 드물어 다음 요청이 창 안에 오지 않을 때. 창이 지나면 옛 응답은 쓰이지 않고 요청이 원본을 기다립니다. 기록한 로컬 실행에서 8초 뒤의 요청은 max-age 2초와 창 4초를 넘겨 809ms를 기다렸습니다.",
    "빈 캐시의 첫 요청까지 빠르기를 바랄 때. 옛 값이 없으면 내줄 것도 없습니다. 기록한 로컬 실행에서 첫 응답이 오기 전의 요청 4개는 모두 원본을 기다렸습니다. 새 항목을 원본에 한 번만 보내는 일은 nginx proxy_cache_lock 같은 요청 합치기가 맡습니다.",
  ],
  cases: [
    {
      title: "nginx proxy_cache",
      scenario:
        "1.11.10부터 원본 응답의 stale-while-revalidate와 stale-if-error를 읽습니다. proxy_cache_background_update를 켜면 옛 응답을 돌려주면서 백그라운드 서브요청으로 항목을 갱신합니다. proxy_cache_use_stale의 updating 파라미터는 헤더와 달리 초를 정하지 않고 갱신 중인 항목의 옛 응답을 쓰게 하며, 응답 헤더보다 우선합니다.",
      sourceLabel: "nginx docs: ngx_http_proxy_module",
      sourceUrl: "https://nginx.org/en/docs/http/ngx_http_proxy_module.html",
    },
    {
      title: "Fastly",
      scenario:
        "Cache-Control이나 Surrogate-Control의 stale-while-revalidate 동안 오래된 객체를 대표 요청과 뒤따르는 요청 모두에 바로 주고, 대표 요청이 백그라운드로 다시 받아 옵니다. stale-if-error까지 포함해 옛 객체를 쓸 수 있는 기간이 모두 지나면 응답에도 대체용으로도 쓰지 않습니다.",
      sourceLabel: "Fastly docs: Lifetime and revalidation",
      sourceUrl: "https://www.fastly.com/documentation/guides/concepts/cache/stale/",
    },
    {
      title: "Chrome, Firefox 브라우저 캐시",
      scenario:
        "Chrome 75와 Firefox 68부터 max-age와 함께 쓴 stale-while-revalidate를 지원합니다. 지원하지 않는 브라우저는 이 값을 조용히 무시합니다.",
      sourceLabel: "web.dev: Keeping things fresh with stale-while-revalidate",
      sourceUrl: "https://web.dev/articles/stale-while-revalidate",
    },
    {
      title: "SWR (Vercel)",
      scenario:
        "React 데이터 로딩 라이브러리입니다. 이름은 RFC 5861이 널리 알린 stale-while-revalidate에서 왔고, 캐시한 데이터를 먼저 보여 준 뒤 뒤에서 다시 받아 화면을 갱신합니다.",
      sourceLabel: "vercel/swr README",
      sourceUrl: "https://github.com/vercel/swr",
    },
  ],
  alternatives: [
    {
      name: "요청 합치기",
      slug: "request-coalescing",
      reason:
        "같은 키의 동시 미스를 원본 요청 하나로 합칩니다. 빈 캐시에도 쓸 수 있지만 나머지 요청은 그 응답을 기다립니다. nginx proxy_cache_lock은 새 항목에만 적용돼, 기록한 로컬 실행에서 만료된 항목의 요청 20개는 잠금이 있어도 모두 원본으로 갔습니다.",
    },
    {
      name: "콘텐츠 전송 네트워크",
      slug: "cdn",
      reason:
        "엣지 캐시가 Cache-Control의 stale-while-revalidate를 읽어 원본 갱신을 사용자 요청 밖으로 뺍니다. Fastly는 기간 안의 요청에 옛 객체를 바로 주고 뒤에서 다시 받아 옵니다.",
    },
  ],
};
