import type { Pattern } from "@/entities/pattern/model/pattern";

export const darkLaunchPattern: Pattern = {
  slug: "dark-launch",
  name: "Dark Launch",
  nameKo: "다크 런치",
  aliases: [
    "shadow traffic",
    "traffic mirroring",
    "traffic shadowing",
    "request mirroring",
    "섀도 트래픽",
    "트래픽 미러링",
  ],
  kind: "pattern",
  category: "release-control",
  summary: "실제 트래픽을 새 경로에도 흘리되 결과는 사용자에게 보이지 않습니다",
  description:
    "새 코드나 새 백엔드를 실제 사용자 요청으로 돌리되, 사용자에게는 기존 경로의 응답만 주는 패턴입니다. 애플리케이션이 요청의 사본을 새 경로에 보내거나 nginx mirror, Envoy request_mirror_policies 같은 프록시가 요청을 복제하고, 두 응답을 견줘 차이와 부하를 공개 전에 봅니다. 사본은 사용자 응답을 기다리게 하지 않아야 하고, 매번 달라지는 필드는 비교에서 빼야 하며, 결제처럼 부수 효과가 있는 쓰기 요청은 복제하지 않습니다.",
  tags: ["nginx", "Envoy", "Istio", "Scientist", "TypeScript", "Go", "nginx.conf"],
  loadGuide: () => import("@/entities/pattern/catalog/dark-launch/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/dark-launch/DarkLaunchStory").then((m) => m.DarkLaunchStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/dark-launch/DarkLaunchThumbnail").then(
      (m) => m.DarkLaunchThumbnail,
    ),
  sources: [
    {
      fileName: "shadow.ts",
      role: "TypeScript (a Shadow that answers from the primary, copies reads to the candidate in the background and compares without noisy fields)",
      language: "typescript",
      load: () => import("@/snippets/dark-launch/shadow.ts?raw"),
    },
    {
      fileName: "shadow.go",
      role: "Go (the same Shadow; the recorded runs' application uses it)",
      language: "go",
      load: () => import("@/snippets/dark-launch/shadow.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx 1.30 config the recorded runs used (mirror of reads only, and the every-method counterexample)",
      language: "config",
      load: () => import("@/snippets/dark-launch/nginx.conf?raw"),
    },
  ],
};
