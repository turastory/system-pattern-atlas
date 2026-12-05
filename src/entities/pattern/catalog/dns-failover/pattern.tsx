import type { Pattern } from "@/entities/pattern/model/pattern";

export const dnsFailoverPattern: Pattern = {
  slug: "dns-failover",
  name: "DNS Failover",
  nameKo: "DNS 장애 조치",
  aliases: [
    "health-checked DNS",
    "Route 53 failover",
    "failover routing",
    "Traffic Manager priority routing",
    "TTL",
    "networkaddress.cache.ttl",
    "DNS 페일오버",
    "DNS failover 레코드",
  ],
  kind: "pattern",
  category: "failover",
  summary: "헬스 체크에 실패한 엔드포인트를 DNS 응답에서 빼서 트래픽을 건강한 쪽으로 돌립니다",
  description:
    "헬스 체크가 기본 엔드포인트의 실패를 확정하면 이름이 가리키는 주소를 보조 엔드포인트로 바꿉니다. 리졸버는 옛 답을 TTL 동안 캐시하므로 클라이언트는 감지 시간에 TTL을 더한 만큼까지 늦게 옮겨 가고, 주소를 따로 캐시하는 클라이언트는 TTL이 지나도 옮기지 않습니다. TTL을 줄이면 빨리 옮기지만 리졸버의 질의가 늘어납니다. 장면은 BIND 9.20과 Unbound 1.26을 한 Docker VM에서 돌린 로컬 실행 기록입니다.",
  tags: ["Route 53", "Azure Traffic Manager", "BIND", "Unbound", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/dns-failover/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/dns-failover/DnsFailoverStory").then(
      (m) => m.DnsFailoverStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/dns-failover/DnsFailoverThumbnail").then(
      (m) => m.DnsFailoverThumbnail,
    ),
  sources: [
    {
      fileName: "dnsFailover.ts",
      role: "TypeScript (Route 53 failover answer, consecutive checks, when cached answers expire)",
      language: "typescript",
      load: () => import("@/snippets/dns-failover/dnsFailover.ts?raw"),
    },
    {
      fileName: "failover.go",
      role: "Go (health checker that publishes the primary or the secondary)",
      language: "go",
      load: () => import("@/snippets/dns-failover/failover.go?raw"),
    },
    {
      fileName: "route53-failover.json",
      role: "Route 53 change batch with PRIMARY and SECONDARY records",
      language: "config",
      load: () => import("@/snippets/dns-failover/route53-failover.json?raw"),
    },
  ],
};
