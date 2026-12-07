import type { Pattern } from "@/entities/pattern/model/pattern";

export const proxyPattern: Pattern = {
  slug: "proxy",
  name: "Proxy",
  nameKo: "프록시",
  aliases: [
    "Surrogate",
    "virtual proxy",
    "protection proxy",
    "remote proxy",
    "대리 객체",
    "가상 프록시",
    "보호 프록시",
  ],
  kind: "pattern",
  category: "gof-structural",
  summary: "대신 받은 호출을 지연, 캐시, 접근 제어를 거쳐 넘깁니다",
  description:
    "GoF 구조 패턴입니다. 프록시는 실제 대상과 같은 인터페이스를 제공하고, 실제 대상에 대한 접근을 통제합니다. GoF가 드는 가상 프록시는 비싼 객체를 처음 쓸 때 만들고, 보호 프록시는 호출한 쪽의 권한을 확인하고, 원격 프록시는 다른 주소 공간의 객체를 대신합니다. GoF의 분류에는 없지만 같은 구조로 반복되는 읽기에 대신 답하는 캐시 프록시도 만들 수 있습니다. 프록시는 자기를 거친 호출만 봅니다. 작은 Go lab에서 가상 프록시가 있을 때와 없을 때의 시작 비용, 캐시 프록시의 적중률, 보호 프록시가 보지 못한 삭제를 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "ESLint"],
  loadGuide: () => import("@/entities/pattern/catalog/proxy/guide").then((m) => m.guide),
  loadStory: () => import("@/entities/pattern/catalog/proxy/ProxyStory").then((m) => m.ProxyStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/proxy/ProxyThumbnail").then((m) => m.ProxyThumbnail),
  sources: [
    {
      fileName: "reportsProxy.ts",
      role: "TypeScript (lazy, caching and protection proxies for a Reports store, and the same forwarding with JavaScript's Proxy object)",
      language: "typescript",
      load: () => import("@/snippets/proxy/reportsProxy.ts?raw"),
    },
    {
      fileName: "proxy.go",
      role: "Go (Lazy with sync.OnceValue, an LRU Caching proxy, and Guard; the test covers concurrent first use and the self-call bypass)",
      language: "go",
      load: () => import("@/snippets/proxy/proxy.go?raw"),
    },
    {
      fileName: "eslint.config.mjs",
      role: "ESLint flat config that lets only the proxy module import the real store, static or import(); verified by ESLint 10.15.0 on the lab",
      language: "config",
      load: () => import("@/snippets/proxy/eslint.config.mjs?raw"),
    },
  ],
};
