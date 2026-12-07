import type { Pattern } from "@/entities/pattern/model/pattern";

export const dnsResolutionPattern: Pattern = {
  slug: "dns-resolution",
  name: "DNS Resolution",
  nameKo: "DNS 조회",
  aliases: [
    "resolver",
    "recursive resolver",
    "TTL",
    "negative caching",
    "NXDOMAIN",
    "ndots",
    "resolv.conf",
    "networkaddress.cache.ttl",
    "DNS 리졸버",
    "이름 풀이",
    "네거티브 캐시",
  ],
  kind: "concept",
  category: "request-path",
  summary: "리졸버가 도메인 이름을 IP 주소로 바꾸고 그 결과를 TTL 동안 캐시합니다",
  description:
    "캐시가 빈 리졸버는 루트, TLD, 권한 서버를 차례로 물어 주소를 찾고, 받은 답을 TTL 동안 캐시해 다시 씁니다. 그래서 레코드를 바꿔도 TTL 동안은 옛 답이 돌아오고, 없다는 답(NXDOMAIN)도 SOA가 정한 시간 동안 캐시됩니다. JVM처럼 런타임이 한 번 더 캐시하면 변경은 더 늦게 보이고, Kubernetes 파드의 ndots:5는 조회 하나를 여러 질의로 늘립니다. 장면은 BIND 9.20, Unbound 1.26, Go 1.26, JDK 21을 한 Docker VM에서 돌린 로컬 실행 기록입니다.",
  tags: ["BIND", "Unbound", "Kubernetes", "JVM", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/dns-resolution/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/dns-resolution/DnsResolutionStory").then(
      (m) => m.DnsResolutionStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/dns-resolution/DnsResolutionThumbnail").then(
      (m) => m.DnsResolutionThumbnail,
    ),
  sources: [
    {
      fileName: "dnsCache.ts",
      role: "TypeScript (TTL and negative cache, the names a resolv.conf search list tries)",
      language: "typescript",
      load: () => import("@/snippets/dns-resolution/dnsCache.ts?raw"),
    },
    {
      fileName: "cache.go",
      role: "Go (client-side lookup cache with a negative TTL, search candidates)",
      language: "go",
      load: () => import("@/snippets/dns-resolution/cache.go?raw"),
    },
    {
      fileName: "unbound.conf",
      role: "Unbound cache settings (negative TTL cap, prefetch, serve-expired)",
      language: "config",
      load: () => import("@/snippets/dns-resolution/unbound.conf?raw"),
    },
  ],
};
