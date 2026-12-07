import type { Pattern } from "@/entities/pattern/model/pattern";

export const serviceDiscoveryPattern: Pattern = {
  slug: "service-discovery",
  name: "Service Discovery",
  nameKo: "서비스 디스커버리",
  aliases: [
    "DNS-based discovery",
    "EDS",
    "Consul",
    "service registry",
    "client-side discovery",
    "server-side discovery",
    "blocking query",
    "EndpointSlice",
    "Eureka",
    "서비스 레지스트리",
    "서비스 탐색",
  ],
  kind: "concept",
  category: "load-balancing",
  summary: "호출할 서비스 인스턴스의 주소 목록을 동적으로 찾아 부하 분산에 넘깁니다",
  description:
    "인스턴스가 레지스트리에 자기 주소를 등록하고, 클라이언트나 로드 밸런서가 지금 살아 있는 인스턴스 목록을 받아 요청을 나눕니다. 고정 목록은 인스턴스가 바뀌어도 따라가지 못하고, DNS로 받는 목록은 캐시의 TTL만큼 늦습니다. 블로킹 쿼리처럼 변경을 바로 받으면 빠르지만, 등록 해제 없이 죽은 인스턴스는 헬스 체크가 알아챌 때까지 남습니다. 장면은 Consul 1.22, Unbound 1.26, Go 1.26을 한 Docker VM에서 돌린 로컬 실행 기록입니다.",
  tags: ["Consul", "Kubernetes", "Eureka", "Envoy", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/service-discovery/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/service-discovery/ServiceDiscoveryStory").then(
      (m) => m.ServiceDiscoveryStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/service-discovery/ServiceDiscoveryThumbnail").then(
      (m) => m.ServiceDiscoveryThumbnail,
    ),
  sources: [
    {
      fileName: "discovery.ts",
      role: "TypeScript (Consul blocking-query watch, index rules, round robin)",
      language: "typescript",
      load: () => import("@/snippets/service-discovery/discovery.ts?raw"),
    },
    {
      fileName: "discovery.go",
      role: "Go (watcher that keeps the passing instances and picks round robin)",
      language: "go",
      load: () => import("@/snippets/service-discovery/discovery.go?raw"),
    },
    {
      fileName: "web-service.json",
      role: "Consul service definition with an HTTP health check",
      language: "config",
      load: () => import("@/snippets/service-discovery/web-service.json?raw"),
    },
  ],
};
