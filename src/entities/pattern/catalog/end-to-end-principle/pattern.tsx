import type { Pattern } from "@/entities/pattern/model/pattern";

export const endToEndPrinciplePattern: Pattern = {
  slug: "end-to-end-principle",
  name: "End-to-End Principle",
  nameKo: "종단 간 원칙",
  aliases: [
    "end-to-end argument",
    "End-to-End Arguments in System Design",
    "end-to-end check and retry",
    "종단 간 논증",
    "엔드투엔드 원칙",
  ],
  kind: "law",
  category: "org-laws",
  summary:
    "신뢰성 있는 전달 같은 기능은 양 끝의 애플리케이션만 완성할 수 있고, 하위 계층의 같은 기능은 그 일을 빠르게 할 뿐입니다",
  description:
    "Saltzer, Reed, Clark가 1984년에 정리한 논증입니다. 끝점에 있는 애플리케이션의 지식과 도움이 있어야만 완전하고 정확하게 구현할 수 있는 기능은 통신 시스템이 제공할 수 없고, 하위 계층의 불완전한 버전은 성능 향상으로만 쓸모가 있습니다. 논문의 예는 신중한 파일 전송입니다. 홉마다 붙인 체크섬은 게이트웨이가 버퍼에서 뒤바꾼 바이트를 보지 못했고, 저장된 사본을 다시 읽어 끝에서 확인해야 잡혔습니다. 파일 전체를 다시 보내는 비용은 파일 길이에 따라 지수적으로 늘어나므로 하위 계층 검사도 여전히 필요합니다. go test 안에서 돌린 시드 고정 Go 모델이 링크 4개와 게이트웨이 3개를 지나는 파일을 홉 검사, 끝 검사, 둘 다로 보내 재시도를 예측과 비교하고, 실제 go 명령이 프록시에서 바뀐 모듈 zip을 go.sum으로 거절하는 모습을 보여 줍니다.",
  tags: ["Networking", "Go", "TypeScript", "Checksums"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/end-to-end-principle/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/end-to-end-principle/EndToEndPrincipleStory").then(
      (m) => m.EndToEndPrincipleStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/end-to-end-principle/EndToEndPrincipleThumbnail").then(
      (m) => m.EndToEndPrincipleThumbnail,
    ),
  sources: [
    {
      fileName: "transfer.ts",
      role: "TypeScript (end-to-end check and retry with SHA-256 over Web Crypto, and the expected attempts when the whole file is retried)",
      language: "typescript",
      load: () => import("@/snippets/end-to-end-principle/transfer.ts?raw"),
    },
    {
      fileName: "transfer.go",
      role: "Go (the same check and prediction; the recorded model's end-to-end strategies call SendVerified)",
      language: "go",
      load: () => import("@/snippets/end-to-end-principle/transfer.go?raw"),
    },
    {
      fileName: "go.env",
      role: "Go environment file that keeps module checksum verification on; read by go1.26.0 through GOENV, and go.sum refused a zip changed in a file:// proxy",
      language: "config",
      load: () => import("@/snippets/end-to-end-principle/go.env?raw"),
    },
  ],
};
