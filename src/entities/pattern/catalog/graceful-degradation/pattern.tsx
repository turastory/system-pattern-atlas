import type { Pattern } from "@/entities/pattern/model/pattern";

export const gracefulDegradationPattern: Pattern = {
  slug: "graceful-degradation",
  name: "Graceful Degradation",
  nameKo: "단계적 기능 축소",
  aliases: [
    "degraded mode",
    "우아한 저하",
    "기능 저하",
    "soft dependency",
    "kill switch",
    "킬 스위치",
    "emergency lever",
    "fail silent",
    "stale-if-error",
    "proxy_cache_use_stale",
  ],
  kind: "pattern",
  category: "degradation",
  summary: "부하나 장애 때 덜 중요한 기능을 줄이고 핵심 기능을 유지합니다",
  description:
    "응답을 이루는 기능을 핵심과 부가로 나눠 둡니다. 부가 기능의 의존성이 실패하거나 느려지면 그 부분만 오래된 캐시, 고정 기본값, 빈 값으로 바꾸거나 빼고 응답합니다. 핵심 기능이 실패하면 응답도 실패합니다.",
  tags: ["nginx", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/graceful-degradation/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/graceful-degradation/GracefulDegradationDemo").then(
      (m) => m.GracefulDegradationDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/graceful-degradation/GracefulDegradationStory").then(
      (m) => m.GracefulDegradationStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/graceful-degradation/GracefulDegradationThumbnail").then(
      (m) => m.GracefulDegradationThumbnail,
    ),
  sources: [
    {
      fileName: "degradation.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/graceful-degradation/degradation.ts?raw"),
    },
    {
      fileName: "degradation.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/graceful-degradation/degradation.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx",
      language: "config",
      load: () => import("@/snippets/graceful-degradation/nginx.conf?raw"),
    },
  ],
};
