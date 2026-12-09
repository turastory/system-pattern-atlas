import type { Pattern } from "@/entities/pattern/model/pattern";

export const postelsLawPattern: Pattern = {
  slug: "postels-law",
  name: "Robustness Principle",
  nameKo: "견고성 원칙",
  aliases: [
    "Postel's law",
    "be liberal in what you accept",
    "포스텔의 법칙",
    "견고성의 원칙",
    "RFC 9413",
  ],
  kind: "law",
  category: "org-laws",
  summary:
    "보낼 때는 엄격하게, 받을 때는 너그럽게 처리하라는 원칙이지만, 예상하지 못한 입력까지 받아 주면 시간이 지나며 상호 운용성을 해친다고 RFC 9413은 봅니다",
  description:
    "Jon Postel이 편집한 1980년 TCP 명세 RFC 761의 원칙입니다. 하는 일은 보수적으로, 남에게서 받는 것은 너그럽게 하라는 문장이고, RFC 1122가 모든 계층의 규칙으로 넓혔습니다. 결함과 공격을 견디라는 측면은 지금도 유효하지만, 예상하지 못한 입력을 받아 주는 해석은 받아 준 실수를 굳혀 모든 구현이 그 실수를 따라 하게 만들고, 같은 실수를 다르게 고쳐 읽는 두 수신자는 요청 스머글링의 틈이 됩니다. RFC 9413은 그 대신 능동적 유지보수와 미덕 있는 불관용을 권합니다. go test 안에서 돌린 시드 고정 Go 모델이 RFC 9112가 정한 실수를 담은 HTTP 필드 섹션을 30세대에 걸쳐 엄격한 수신자와 너그러운 수신자에게 보내고, kubeconform이 엄격한 검증만 잡는 매니페스트 오타를 보여 줍니다.",
  tags: ["HTTP", "TCP", "Go", "TypeScript", "Kubernetes"],
  loadGuide: () => import("@/entities/pattern/catalog/postels-law/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/postels-law/PostelsLawStory").then((m) => m.PostelsLawStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/postels-law/PostelsLawThumbnail").then(
      (m) => m.PostelsLawThumbnail,
    ),
  sources: [
    {
      fileName: "headers.ts",
      role: "TypeScript (an HTTP/1.1 field-section parser, strict as RFC 9112 asks or with chosen tolerances; two tolerant readers disagree on Content-Length)",
      language: "typescript",
      load: () => import("@/snippets/postels-law/headers.ts?raw"),
    },
    {
      fileName: "headers.go",
      role: "Go (the same parser; the recorded model's receivers read every message with it)",
      language: "go",
      load: () => import("@/snippets/postels-law/headers.go?raw"),
    },
    {
      fileName: "deployment.yaml",
      role: "Kubernetes Deployment checked with kubeconform 0.8.0 against the v1.34.0 schema: a copy with the typo replica passes the lenient check and fails the strict one",
      language: "config",
      load: () => import("@/snippets/postels-law/deployment.yaml?raw"),
    },
  ],
};
