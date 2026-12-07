import type { Pattern } from "@/entities/pattern/model/pattern";

export const mitigateFirstPattern: Pattern = {
  slug: "mitigate-first",
  name: "Mitigate Before Root Cause",
  nameKo: "원인보다 완화 먼저",
  aliases: [
    "stop the bleeding",
    "mitigate first",
    "generic mitigation",
    "완화 우선",
    "범용 완화 수단",
    "드레인",
  ],
  kind: "practice",
  category: "respond",
  summary: "원인을 찾기 전에 롤백이나 차단으로 피해부터 멈춥니다",
  description:
    "장애가 나면 원인을 찾기 전에 롤백, 플래그 끄기, 드레인 같은 조치로 사용자가 겪는 피해부터 멈추는 대응 순서입니다. 이런 범용 완화 수단은 장애를 다 이해하지 못해도 쓸 수 있고, 원인의 위치만 알면 됩니다. 대신 무딘 도구라서 남은 인스턴스를 과부하에 빠뜨리는 식으로 다른 문제를 일으킬 수 있고, 원인은 그대로 남습니다. 그래서 수단을 미리 준비해 연습하고, 피해가 멈춘 뒤에 원인을 분석합니다.",
  tags: ["nginx", "Docker", "Go", "TypeScript"],
  loadGuide: () => import("@/entities/pattern/catalog/mitigate-first/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/mitigate-first/MitigateFirstStory").then(
      (m) => m.MitigateFirstStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/mitigate-first/MitigateFirstThumbnail").then(
      (m) => m.MitigateFirstThumbnail,
    ),
  sources: [
    {
      fileName: "mitigation.ts",
      role: "TypeScript (which generic mitigation to try first, and whether the healthy instances can carry the load before a drain; the recorded runs logged its choice and made every nginx change with it)",
      language: "typescript",
      load: () => import("@/snippets/mitigate-first/mitigation.ts?raw"),
    },
    {
      fileName: "checkout.go",
      role: "Go (a kill switch for the new code path, a bounded worker pool that sheds with 503, and the drain check; every instance in the recorded runs ran it)",
      language: "go",
      load: () => import("@/snippets/mitigate-first/checkout.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx config the recorded runs checked with nginx -t, drained with down and switched with reload",
      language: "config",
      load: () => import("@/snippets/mitigate-first/nginx.conf?raw"),
    },
  ],
};
