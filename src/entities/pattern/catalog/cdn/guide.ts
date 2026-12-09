import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/cdn.tsv
// 수치는 research/verify/cdn에서 한 머신의 Docker로 기록한 로컬 실행입니다. 실제 CDN이 아니라
// nginx 1.30.8 엣지와 쉴드, 이 페이지의 Go 원본, 지연을 더하는 Go 프록시로 만든 대역입니다.
export const guide: PatternGuide = {
  whenToUse: [
    "사용자가 원본에서 멀리 있을 때. CloudFront는 DNS로 요청을 지연 기준 가장 가까운 POP에 보내고, 캐시에 있으면 그 자리에서 답합니다. 기록한 로컬 실행에서 원본 앞 프록시가 요청마다 150ms를 더하자 원본에 바로 간 요청의 TTFB 중앙값은 205ms였고, 10ms를 더한 엣지에서 적중한 요청은 16ms였습니다.",
    "많은 사용자가 같은 객체를 받을 때. Breslau 등은 웹 프록시 요청이 지수 0.64에서 0.83의 Zipf 비슷한 분포를 따른다고 보고했습니다. 기록한 로컬 실행에서 이보다 치우친 Zipf 분포(s=1)로 요청 400개를 보내자 상위 객체 10개가 요청 219개를 받았고, 엣지 하나의 적중률은 80%였습니다.",
    "갑자기 몰리는 요청에서 원본을 지켜야 할 때. CloudFront Origin Shield는 캐시에 없는 같은 객체 요청을 합쳐 원본에는 한 번만 보낼 수 있습니다. 기록한 로컬 실행에서 새 객체에 엣지 셋이 동시 요청 30개를 받자 원본 요청은 쉴드 없이 3번, 쉴드를 거치면 1번이었습니다.",
  ],
  whenNotToUse: [
    "응답이 사용자마다 다를 때. RFC 9111은 private 응답을 공유 캐시에 저장하지 못하게 하고, Cloudflare는 private, no-store나 Set-Cookie가 있는 응답을 캐시하지 않습니다. 기록한 로컬 실행에서 private 응답은 6번 모두 원본으로 갔습니다. 쿠키나 헤더를 캐시 키에 넣으면 값마다 사본이 갈라집니다.",
    "바꾼 내용이 바로 모두에게 보여야 할 때. 엣지는 만료될 때까지 저장한 사본을 줍니다. 기록한 로컬 실행에서 app.js를 배포한 뒤 무효화하기 전까지 엣지 두 곳은 계속 옛 버전을 줬습니다. CloudFront는 무효화해도 사용자의 로컬 캐시나 회사 프록시에 남은 옛 버전은 만료될 때까지 보일 수 있다고 적습니다.",
    "객체가 많고 하나하나는 드물게 요청될 때. 처음 요청은 엣지마다 원본까지 갑니다. 기록한 로컬 실행에서 요청된 객체 82개 중 28개는 한 번만 요청돼 모두 원본에서 받았고, 엣지 셋에 번갈아 보내자 적중률이 62%로 내려갔습니다. CloudFront는 드물게 요청되는 콘텐츠에는 Origin Shield가 맞지 않을 수 있다고 적습니다.",
  ],
  cases: [
    {
      title: "Amazon CloudFront",
      scenario:
        "DNS가 요청을 지연 기준 가장 가까운 POP로 보냅니다. POP에 없으면 더 큰 캐시를 가진 리전 엣지 캐시에 묻고, 한 리전의 POP들이 그 캐시를 함께 씁니다. Origin Shield를 켜면 모든 캐싱 계층의 원본 요청이 한 리전을 거치며, 추가 요금이 듭니다.",
      sourceLabel: "Amazon CloudFront: How CloudFront delivers content",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html",
    },
    {
      title: "Cloudflare",
      scenario:
        "anycast IP 주소로 트래픽을 네트워크에 나눕니다. 기본으로는 HTML과 JSON을 캐시하지 않고, 파일 확장자로 캐시할 대상을 정합니다. Tiered Cache를 켜면 하위 계층 데이터 센터는 상위 계층에 묻고, 원본에는 상위 계층만 요청합니다.",
      sourceLabel: "Cloudflare docs: Tiered Cache",
      sourceUrl: "https://developers.cloudflare.com/cache/how-to/tiered-cache/",
    },
    {
      title: "Fastly",
      scenario:
        "쉴딩은 요청을 쉴드 POP 하나로 모아 원본에 보냅니다. 원본 요청이 줄고 캐시 적중 확률이 높아집니다. 퍼지는 URL 하나, 서로게이트 키를 공유하는 콘텐츠, 서비스 전체 단위로 하고, 소프트 퍼지는 객체를 지우는 대신 오래된 것으로 표시합니다.",
      sourceLabel: "Fastly docs: Shielding",
      sourceUrl: "https://www.fastly.com/documentation/guides/concepts/shielding/",
    },
    {
      title: "Akamai Tiered Distribution",
      scenario:
        "원본 가까운 서버를 부모로 정해 콘텐츠를 캐시하게 합니다. 플랫폼의 다른 서버는 부모에서 받아 가고, 원본이 직접 답해야 하는 요청이 줄어듭니다.",
      sourceLabel: "Akamai TechDocs: Tiered Distribution",
      sourceUrl: "https://techdocs.akamai.com/property-mgr/docs/tiered-dist",
    },
    {
      title: "Netflix Open Connect",
      scenario:
        "Netflix가 직접 운영하는 CDN입니다. 천 곳이 넘는 ISP 네트워크 안에 Open Connect Appliance를 두고 데이터 센터에서도 상호 연결해, 트래픽을 지역 안에 머물게 하고 트랜짓으로 나가는 양을 줄입니다.",
      sourceLabel: "Netflix Open Connect",
      sourceUrl: "https://openconnect.netflix.com/en/",
    },
  ],
  alternatives: [
    {
      name: "만료 값 먼저 응답",
      slug: "stale-while-revalidate",
      reason:
        "함께 쓰면 만료 순간에도 엣지가 바로 답합니다. CloudFront는 max-age에 stale-while-revalidate와 stale-if-error를 더해 적중률을 더 높일 수 있다고 적습니다.",
    },
    {
      name: "요청 합치기",
      slug: "request-coalescing",
      reason:
        "엣지 한 곳에 몰린 같은 객체의 동시 미스를 원본 요청 하나로 줄입니다. 기록한 로컬 실행에서 nginx proxy_cache_lock은 엣지마다 원본 요청을 1번으로 줄였지만, 엣지 셋이면 원본 요청도 3번이었습니다.",
    },
    {
      name: "리버스 프록시",
      slug: "reverse-proxy",
      reason:
        "원본 앞의 프록시 한 대도 응답을 캐시할 수 있습니다. 원본 부하는 줄지만, 프록시가 원본 가까이 한 곳에 있으면 사용자에서 프록시까지의 거리는 원본까지와 거의 같습니다. Cloudflare는 파리 사용자가 파리의 리버스 프록시에서 캐시된 응답을 받는 예를 드는데, 이렇게 사용자 가까이 두는 것이 CDN의 엣지입니다.",
    },
    {
      name: "DNS 조회",
      slug: "dns-resolution",
      reason:
        "사용자가 CDN에 닿는 첫 단계는 DNS 조회입니다. CloudFront는 DNS로 지연 기준 가장 가까운 POP를 고르고, Cloudflare는 DNS에 anycast IP 주소로 답해 트래픽을 네트워크에 나눕니다.",
    },
  ],
};
