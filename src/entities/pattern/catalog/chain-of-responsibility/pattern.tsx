import type { Pattern } from "@/entities/pattern/model/pattern";

export const chainOfResponsibilityPattern: Pattern = {
  slug: "chain-of-responsibility",
  name: "Chain of Responsibility",
  nameKo: "책임 연쇄",
  aliases: [
    "chain of responsibility",
    "middleware",
    "handler chain",
    "pipeline",
    "책임 연쇄 패턴",
    "미들웨어",
    "처리자 사슬",
  ],
  kind: "pattern",
  category: "gof-behavioral",
  summary: "요청을 처리자 사슬에 흘려 각자 처리하거나 넘깁니다",
  description:
    "GoF 행위 패턴입니다. 요청을 받을 객체들을 사슬로 엮고, 각 처리자가 요청을 처리하거나 다음 처리자에게 넘겨, 보내는 쪽이 받는 쪽을 지정하지 않게 합니다. Express의 HTTP 미들웨어, Servlet 필터, Caddy의 처리자 사슬이 이 모양입니다. 작은 Go lab에서 검사를 더할 때 바뀐 코드, 인증과 요청 수 제한의 순서를 바꿨을 때 성공한 요청, 사슬 끝에 닿은 요청이 받은 응답, 처리자 수에 따른 요청당 비용을 잰 로컬 실행 기록과, caddy adapt로 본 Caddyfile의 처리자 순서를 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "Caddy"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/chain-of-responsibility/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/chain-of-responsibility/ChainStory").then(
      (m) => m.ChainStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/chain-of-responsibility/ChainThumbnail").then(
      (m) => m.ChainThumbnail,
    ),
  sources: [
    {
      fileName: "chain.ts",
      role: "TypeScript (an Express-style chain where each handler answers or calls next; the result says when a request fell off the end; the page's scenes run it)",
      language: "typescript",
      load: () => import("@/snippets/chain-of-responsibility/chain.ts?raw"),
    },
    {
      fileName: "chain.go",
      role: "Go (a net/http handler chain with auth, a request limit, a route and a 404 at the end; the tests show order and falling off the end)",
      language: "go",
      load: () => import("@/snippets/chain-of-responsibility/chain.go?raw"),
    },
    {
      fileName: "Caddyfile",
      role: "Caddy 2.11 route block that fixes the handler order: basic_auth first, a catch-all 404 last; checked with caddy adapt --validate",
      language: "config",
      load: () => import("@/snippets/chain-of-responsibility/Caddyfile?raw"),
    },
  ],
};
