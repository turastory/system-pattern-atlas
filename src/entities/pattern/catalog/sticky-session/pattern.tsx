import type { Pattern } from "@/entities/pattern/model/pattern";

export const stickySessionPattern: Pattern = {
  slug: "sticky-session",
  name: "Sticky Session",
  nameKo: "스티키 세션",
  aliases: [
    "session affinity",
    "AWSALB",
    "sticky cookie",
    "ip_hash",
    "sessionAffinity ClientIP",
    "stateful session",
    "세션 어피니티",
    "세션 고정",
  ],
  kind: "pattern",
  category: "load-balancing",
  summary: "쿠키 등으로 같은 사용자의 요청을 같은 서버로 계속 보냅니다",
  description:
    "세션을 서버 메모리에 두는 앱 앞에서 요청을 라운드 로빈으로 나누면 다음 요청이 세션이 없는 서버로 가서 401이 납니다. 스티키 세션은 로드 밸런서가 고른 서버를 쿠키에 적거나 클라이언트 주소로 서버를 골라, 같은 사용자를 같은 서버로 보냅니다. 대신 NAT 뒤의 사용자나 요청이 많은 사용자가 한 서버에 몰리고, 서버를 빼면 그 세션을 잃고, 서버를 더해도 기존 사용자는 옮겨 가지 않습니다. 세션을 Redis 같은 저장소에 두면 고정이 필요 없어집니다. nginx 1.30.8, Envoy 1.36.4, Redis 7.4로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["nginx", "AWS ALB", "Envoy", "Kubernetes", "Redis", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/sticky-session/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/sticky-session/StickySessionStory").then(
      (m) => m.StickySessionStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/sticky-session/StickySessionThumbnail").then(
      (m) => m.StickySessionThumbnail,
    ),
  sources: [
    {
      fileName: "affinity.ts",
      role: "TypeScript (cookie, client IP and cookie hash affinity; memory or shared sessions)",
      language: "typescript",
      load: () => import("@/snippets/sticky-session/affinity.ts?raw"),
    },
    {
      fileName: "sticky.go",
      role: "Go (an http.Handler that pins clients with a cookie)",
      language: "go",
      load: () => import("@/snippets/sticky-session/sticky.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx upstreams: no affinity, sticky cookie, ip_hash",
      language: "config",
      load: () => import("@/snippets/sticky-session/nginx.conf?raw"),
    },
  ],
};
