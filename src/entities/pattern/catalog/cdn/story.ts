import type { SceneId } from "@/entities/pattern/catalog/cdn/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/cdn.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/cdn에서 한 머신의 Docker로 기록한 로컬 실행입니다. 실제 CDN이
// 아니라 nginx 1.30.8 엣지와 쉴드, 이 페이지의 Go 원본, 지연을 더하는 Go 프록시로 만든 대역입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "엣지 로케이션",
        gloss:
          "사용자 가까이에서 응답 사본을 캐시해 두고 답하는 CDN의 거점입니다. POP라고도 부릅니다.",
      },
      {
        term: "캐시 적중률",
        gloss: "원본에 가지 않고 캐시에서 바로 답한 요청의 비율입니다.",
      },
      {
        term: "오리진 쉴드",
        gloss:
          "엣지와 원본 사이에 캐시 계층을 하나 더 두고, 원본 요청이 모두 그 계층을 거치게 하는 구성입니다.",
      },
      {
        term: "s-maxage",
        gloss: "공유 캐시에만 적용되는 신선 기간입니다. 공유 캐시에서는 max-age보다 우선합니다.",
      },
      {
        term: "캐시 키",
        gloss: "캐시가 저장한 응답을 고를 때 쓰는 정보입니다. 적어도 요청 메서드와 URI로 만듭니다.",
      },
      {
        term: "무효화",
        gloss: "만료 전에 엣지 캐시에서 객체를 지워 다음 요청이 원본에서 새로 받게 하는 일입니다.",
      },
      {
        term: "버전 파일 이름",
        gloss: "내용이 바뀔 때마다 파일 이름을 바꿔, 새 버전이 새 URL로 캐시되게 하는 방법입니다.",
      },
    ],
    chapters: [
      {
        keyword: "RTT",
        title: "모든 요청이 원본까지 가기",
        scene: "direct",
        body: [
          "원본 하나가 모든 사용자에게 답하면 요청마다 원본까지 왕복하는 시간(RTT)을 냅니다. 사용자가 멀수록 모든 요청이 그만큼 느려집니다.",
          "이 페이지의 장면은 실제 CDN이 아니라 한 머신의 Docker에서 만든 로컬 대역입니다. Go 프록시가 요청마다 150ms를 더해 먼 원본을, 10ms를 더해 가까운 엣지를 흉내 냅니다. 요청마다 고정 지연을 더할 뿐, TCP와 [TLS 핸드셰이크](tls-handshake)의 왕복은 흉내 내지 않습니다. 원본은 이 페이지의 Go 핸들러이고 처리에 50ms가 걸립니다.",
          "클라이언트가 250ms마다 원본에 바로 요청 16개를 보냈습니다. 16개 모두 원본까지 갔고 TTFB 중앙값은 205ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 응답을 받는데도 요청마다 거리를 다시 냅니다. 사용자 가까이에 응답 사본을 두면 어떨까요? 이것이 CDN의 **엣지 로케이션**입니다.",
        },
      },
      {
        keyword: "엣지 로케이션",
        title: "가까운 엣지에서 답하기",
        scene: "edge",
        body: [
          "CDN은 사용자 가까이에 **엣지 로케이션**(POP)을 두고 응답 사본을 캐시합니다. CloudFront에서는 DNS가 요청을 지연 기준 가장 가까운 POP로 보냅니다. 캐시에 있으면 그 자리에서 답하고, 없으면 원본에서 받아 사용자에게 전하면서 다음 요청을 위해 캐시에 넣습니다. Cloudflare는 anycast IP 주소로 트래픽을 네트워크에 나눕니다.",
          "같은 일정으로 10ms를 더한 nginx 엣지를 거쳤습니다. 첫 요청만 원본까지 가 221ms가 걸렸고, 나머지 15개는 엣지에서 적중해 TTFB 중앙값 16ms였습니다. 원본은 요청 1번만 받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "빨라지는 것은 엣지에 사본이 있는 요청뿐입니다. 엣지에서 답하는 요청의 비율은 무엇이 정할까요?",
        },
      },
      {
        keyword: "캐시 적중률",
        title: "인기 분포와 엣지 수가 정하는 적중률",
        scene: "zipf",
        body: [
          "**캐시 적중률**은 원본에 가지 않고 캐시에서 바로 답한 요청의 비율입니다. 같은 객체를 받는 요청이 많을수록 높아집니다. Breslau 등은 웹 프록시 요청이 지수가 트레이스마다 다른(0.64에서 0.83) Zipf 비슷한 분포를 따른다고 보고했습니다.",
          "객체 100개에 Zipf 분포(s=1)로 요청 400개를 보냈습니다. 논문의 트레이스보다 인기가 더 몰린 분포입니다. 요청된 객체는 82개였고, 상위 10개가 요청 219개를 받았고, 28개는 한 번만 요청됐습니다. 엣지 하나는 적중률 80%, 원본 요청 82번이었습니다.",
          "같은 요청을 엣지 셋에 번갈아 보내자 적중률은 62%, 원본 요청은 152번이었습니다. 엣지마다 사본을 따로 채우기 때문입니다. 요청을 순서대로 돌려 배정한 것이고, 가까운 POP로 가는 실제 사용자 분포가 아닙니다. CloudFront는 max-age를 실용적인 최대값으로 길게 주라고 권하고, [만료 값 먼저 응답](stale-while-revalidate)을 더하면 적중률을 더 높일 수 있다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "엣지를 늘릴수록 원본까지 가는 첫 요청도 늘어납니다. 엣지와 원본 사이에 캐시를 하나 더 두면 어떨까요? 이 구성이 **오리진 쉴드**입니다.",
        },
      },
      {
        keyword: "오리진 쉴드",
        title: "엣지 앞에 캐시 계층 하나 더 두기",
        scene: "shield",
        body: [
          "**오리진 쉴드**는 모든 엣지의 원본 요청이 거치는 캐시 계층입니다. CloudFront Origin Shield는 캐시에 없는 같은 객체 요청을 합쳐 원본에는 한 번만 보낼 수 있습니다. Cloudflare Tiered Cache, Fastly 쉴딩, Akamai Tiered Distribution도 원본 쪽에 상위 계층을 두어 원본 요청을 줄입니다. CloudFront는 이와 별도로 리전 엣지 캐시를 두는데, POP에서 [밀려난](cache-eviction) 객체가 더 큰 이 캐시에 오래 남습니다.",
          "엣지 셋의 실행을 쉴드 뒤에서 다시 했습니다. 엣지 적중률은 62% 그대로였지만 70번은 쉴드에서 답했고, 원본 요청은 엣지 하나일 때와 같은 82번이었습니다.",
          "새 객체 하나에 엣지마다 동시 요청 10개를 보내자 원본 요청은 쉴드 없이 3번, 쉴드를 거치면 1번이었습니다. 엣지와 쉴드는 nginx proxy_cache_lock으로 같은 키의 동시 미스를 [합칩니다](request-coalescing).",
        ],
        note: {
          kind: "cost",
          text: "계층이 하나 늘면 그만큼 기다리고 비용을 냅니다. nginx 잠금은 기다리는 요청을 최대 500ms마다 다시 확인해, 이 실행에서 잠금을 기다린 요청은 쉴드 없이 약 526ms, 쉴드를 거친 엣지 두 곳에서는 약 1016ms를 기다렸습니다. CloudFront Origin Shield에는 추가 요금이 듭니다. 그런데 어느 계층이든 저장해도 되는 응답만 캐시합니다. 무엇을 저장할지는 누가 정할까요?",
        },
      },
      {
        keyword: "s-maxage",
        title: "원본이 헤더로 저장 여부 정하기",
        scene: "headers",
        body: [
          "원본은 응답의 Cache-Control로 누가 얼마나 저장할지 정합니다. RFC 9111에서 **s-maxage**는 CDN 같은 공유 캐시에만 적용되고, 공유 캐시에서는 max-age보다 우선합니다. private 응답은 공유 캐시가 저장하면 안 되고, no-store 응답은 어떤 캐시도 저장하면 안 됩니다.",
          "응답마다 같은 요청을 6번 보냈습니다. public, max-age=0, s-maxage=60은 브라우저에는 바로 만료지만 엣지는 저장해 원본 요청이 1번이었습니다. max-age=60도 1번, private과 no-store는 6번 모두 원본으로 갔습니다. nginx 1.30.8 소스는 Cache-Control에 no-cache, no-store, private이 있으면 캐시하지 않고 s-maxage를 max-age보다 먼저 읽습니다.",
          "__Vary__는 요청 헤더에 따라 사본을 나눕니다. Vary: Accept-Language 응답에 ko와 en을 번갈아 보내자 원본 요청은 언어마다 1번씩 2번이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "Vary는 값마다 사본을 따로 만듭니다. 값이 수십 가지인 헤더나 요청마다 다른 쿼리 문자열이 사본을 가르면 어떻게 될까요?",
        },
      },
      {
        keyword: "캐시 키",
        title: "같은 객체를 같은 키로 모으기",
        scene: "key",
        body: [
          "**캐시 키**는 캐시가 저장한 응답을 고르는 정보이고, RFC 9111에서 적어도 요청 메서드와 대상 URI로 만듭니다. nginx의 기본 키에는 쿼리 문자열이 들어갑니다. 키나 Vary에 들어간 값이 다르면 내용이 같아도 다른 사본입니다.",
          "객체 3개에 요청 30개를 보냈습니다. utm_source 값이 요청마다 다르고 쿼리 전체가 키이면 원본 요청이 30번이었습니다. Vary: User-Agent에 10가지 중 무작위로 고른 값(실제로 나온 값 9가지)을 보내자 16번이었고, 쿼리를 키에서 빼자 3번이었습니다.",
          "CloudFront는 원본이 다른 객체를 돌려주는 쿼리 파라미터만 키에 넣고, 같은 파라미터의 대소문자와 순서를 맞추라고 권합니다. 쿠키는 이름과 값의 조합마다 따로 캐시하고, User-Agent 대신 기기 유형 헤더로 나누라고 권합니다.",
        ],
        note: {
          kind: "limit",
          text: "키를 잘 모으고 max-age를 길게 줄수록 엣지는 같은 사본을 오래 줍니다. 그 사이 원본의 내용이 바뀌면 어떻게 될까요?",
        },
      },
      {
        keyword: "무효화",
        title: "바뀐 내용을 엣지에 알리기",
        scene: "purge",
        body: [
          "엣지는 만료될 때까지 저장한 사본을 줍니다. app.js를 엣지 두 곳에 채운 뒤 원본에 v2를 배포하자, 두 엣지는 계속 v1을 줬습니다.",
          "**무효화**는 만료 전에 엣지 캐시에서 객체를 지워 다음 요청이 원본에서 새로 받게 합니다. CloudFront 무효화는 POP와 리전 엣지 캐시 모두에서 지우고, 요청을 몇 초 안에 모든 엣지 로케이션에 전달합니다. Fastly는 URL, 서로게이트 키, 서비스 전체 단위로 퍼지합니다. nginx의 proxy_cache_purge는 상용 구독 기능이라, 이 실행은 proxy_cache_bypass로 엣지1의 항목만 원본에서 다시 받아 덮었습니다. 엣지2는 전파 중이라 아직 무효화가 닿지 않은 엣지의 대역입니다. 엣지1은 v2를 줬고 엣지2는 v1을 계속 줘, 배포 뒤 옛 버전 응답이 모두 9번 나갔습니다.",
          "**버전 파일 이름**은 내용이 바뀌면 URL을 바꿉니다. app.v2.js는 엣지마다 원본 요청 1번 뒤 v2를 줬고 지울 것이 없었습니다. CloudFront는 자주 바꾸는 파일에 이 방법을 권합니다. 무효화해도 사용자의 로컬 캐시나 회사 프록시에 남은 옛 버전은 만료될 때까지 보일 수 있고, 버전 이름은 무효화 요금이 들지 않기 때문입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Edge location",
        gloss:
          "A CDN site near users that caches copies of responses and answers from them, also called a POP.",
      },
      {
        term: "Cache hit ratio",
        gloss: "The share of requests answered from the cache instead of the origin.",
      },
      {
        term: "Origin shield",
        gloss:
          "One more caching layer between the edges and the origin, through which every origin request goes.",
      },
      {
        term: "s-maxage",
        gloss:
          "A freshness lifetime that applies only to shared caches, where it overrides max-age.",
      },
      {
        term: "Cache key",
        gloss:
          "The information a cache uses to choose a stored response, composed from at least the method and URI.",
      },
      {
        term: "Invalidation",
        gloss:
          "Removing an object from edge caches before it expires, so the next request fetches it from the origin.",
      },
      {
        term: "Versioned file name",
        gloss:
          "Renaming a file whenever its content changes, so the new version is cached under a new URL.",
      },
    ],
    chapters: [
      {
        keyword: "RTT",
        title: "Every request goes to the origin",
        scene: "direct",
        body: [
          "When one origin answers every user, each request pays the round trip time (RTT) to the origin. The farther the user, the slower every request.",
          "The scenes on this page are local stand-ins on one machine in Docker, not a real CDN. A Go proxy adds 150 ms per request to stand in for a distant origin, and 10 ms for a nearby edge. It adds a fixed delay per request and does not model TCP or [TLS handshake](tls-handshake) round trips. The origin is the page's Go handler and takes 50 ms to process.",
          "A client sent 16 requests, one every 250 ms, straight to the origin. All 16 reached the origin, with a median TTFB of 205 ms.",
        ],
        note: {
          kind: "limit",
          text: "Every request pays the distance again for the same response. What if a copy of the response sat near the users? That is a CDN's **edge location**.",
        },
      },
      {
        keyword: "Edge location",
        title: "Answer from a nearby edge",
        scene: "edge",
        body: [
          "A CDN caches copies of responses at **edge locations** (POPs) near users. In CloudFront, DNS routes a request to the nearest POP in terms of latency. If the object is in the cache, the POP answers; if not, it fetches it from the origin, forwards it to the user and adds it to the cache for the next request. Cloudflare uses an anycast IP address to distribute traffic across its network.",
          "The same schedule went through an nginx edge with 10 ms added. Only the first request went to the origin and took 221 ms; the other 15 were edge hits with a median TTFB of 16 ms. The origin received 1 request.",
        ],
        note: {
          kind: "limit",
          text: "Only requests whose copy is at the edge get faster. What decides the share of requests the edge can answer?",
        },
      },
      {
        keyword: "Cache hit ratio",
        title: "Popularity and edge count set the hit ratio",
        scene: "zipf",
        body: [
          "The **cache hit ratio** is the share of requests answered from the cache instead of the origin. It rises when many requests ask for the same objects. Breslau et al. reported that web proxy requests follow a Zipf-like distribution whose exponent varies from trace to trace (0.64 to 0.83).",
          "400 requests went out over 100 objects, drawn from a Zipf distribution (s = 1), more skewed than the paper's traces. They touched 82 objects; the top 10 took 219 requests, and 28 were requested only once. One edge had an 80% hit ratio and made 82 origin requests.",
          "The same requests sent to three edges in turn had a 62% hit ratio and 152 origin requests, because each edge fills its own copy. Requests were assigned round-robin, not by where real users are and which POP is nearest to them. CloudFront recommends the longest practical max-age and says [Stale-While-Revalidate](stale-while-revalidate) can raise the hit ratio further.",
        ],
        note: {
          kind: "limit",
          text: "More edges mean more first requests that reach the origin. What if one more cache sat between the edges and the origin? That is an **origin shield**.",
        },
      },
      {
        keyword: "Origin shield",
        title: "Put one more caching layer in front of the origin",
        scene: "shield",
        body: [
          "An **origin shield** is a caching layer that every edge's origin requests go through. CloudFront Origin Shield consolidates requests for an object not in its cache, resulting in as few as one origin request. Cloudflare Tiered Cache, Fastly shielding and Akamai Tiered Distribution likewise put an upper tier on the origin side to reduce origin requests. CloudFront also has regional edge caches, larger caches where objects [removed](cache-eviction) from a POP stay longer.",
          "The three-edge run was repeated behind the shield. The edge hit ratio stayed at 62%, but the shield answered 70 requests, and the origin received 82, the same as with one edge.",
          "With 10 concurrent requests per edge for one new object, the origin received 3 requests without the shield and 1 through it. The edges and the shield [coalesce](request-coalescing) concurrent misses for one key with nginx proxy_cache_lock.",
        ],
        note: {
          kind: "cost",
          text: "Each added layer adds waiting and cost. nginx rechecks a request waiting on the lock at most every 500 ms; in this run, requests waiting on the lock waited about 526 ms without the shield and about 1016 ms on the two edges behind it. CloudFront Origin Shield incurs additional charges. Yet every layer caches only responses it may store. Who decides what may be stored?",
        },
      },
      {
        keyword: "s-maxage",
        title: "The origin decides with headers",
        scene: "headers",
        body: [
          "The origin's Cache-Control decides who may store a response and for how long. In RFC 9111, **s-maxage** applies only to shared caches such as a CDN, where it overrides max-age. A shared cache must not store a private response, and no cache may store a no-store response.",
          "Each response was requested 6 times. public, max-age=0, s-maxage=60 is stale at once for browsers, but the edge stored it and the origin got 1 request. max-age=60 also took 1; private and no-store sent all 6 to the origin. The nginx 1.30.8 source skips caching when Cache-Control has no-cache, no-store or private, and reads s-maxage before max-age.",
          "__Vary__ splits copies by request header. Alternating ko and en against a Vary: Accept-Language response made 2 origin requests, one per language.",
        ],
        note: {
          kind: "limit",
          text: "Vary makes a separate copy for each value. What happens when a header with dozens of values, or a query string that differs per request, splits the copies?",
        },
      },
      {
        keyword: "Cache key",
        title: "Gather one object under one key",
        scene: "key",
        body: [
          "The **cache key** is the information a cache uses to choose a stored response; in RFC 9111 it is composed from at least the request method and target URI. nginx's default key includes the query string. When a value in the key or in Vary differs, the copy is a different one even if the content is the same.",
          "30 requests went out for 3 objects. With a different utm_source per request and the whole query in the key, the origin received 30 requests. With Vary: User-Agent and a value drawn at random from 10 (9 actually came up) it received 16, and with the query left out of the key, 3.",
          "CloudFront recommends keying only on the query parameters for which the origin returns different objects, with consistent case and order. It caches every combination of cookie name and value separately, and recommends its device-type headers over User-Agent.",
        ],
        note: {
          kind: "limit",
          text: "The better the key gathers requests and the longer the max-age, the longer edges serve the same copy. What happens when the content at the origin changes meanwhile?",
        },
      },
      {
        keyword: "Invalidation",
        title: "Tell the edges about changed content",
        scene: "purge",
        body: [
          "An edge serves its stored copy until it expires. After app.js filled two edges and v2 was deployed at the origin, both edges kept serving v1.",
          "**Invalidation** removes an object from edge caches before it expires, so the next request fetches it from the origin. A CloudFront invalidation removes it from both POP and regional edge caches, and CloudFront forwards the request to all edge locations within a few seconds. Fastly purges by URL, surrogate key or whole service. nginx's proxy_cache_purge is part of the commercial subscription, so this run used proxy_cache_bypass to refetch only edge 1's entry from the origin and store it over the old one. Edge 2 stands in for an edge the invalidation has not reached yet while it propagates. Edge 1 served v2 and edge 2 kept serving v1, for 9 old-version answers in total after the deploy.",
          "A **versioned file name** changes the URL when the content changes. app.v2.js took one origin request per edge, then served v2, with nothing to remove. CloudFront recommends this for files that change often: after an invalidation, users may keep seeing the old version from local or corporate caches until it expires, and versioned names avoid invalidation charges.",
        ],
      },
    ],
  },
};
