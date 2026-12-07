import type { Locale } from "@/shared/i18n/locale";

/** Words on the clean-architecture scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "할 일 만들기 흐름 기록: 계층형과 클린 아키텍처의 Go 패키지",
    thumbTitle:
      "바깥 원을 바꾸면 바깥 패키지만, 가운데 엔티티를 바꾸면 여러 패키지가 테스트를 다시 도는 동심원",
    rings: ["엔티티", "유스케이스", "어댑터", "프레임워크"],
    changed: "바꾼 패키지",
    reran: "테스트 다시 돎",
    cached: "캐시",
    retest: (ran: number, total: number) => `go test 다시 돈 패키지 ${ran}/${total}`,
    imports: "import",
    flow: "호출 흐름",
    flowOutcome: "호출은 바깥으로, import는 안쪽으로",
    lint: {
      title: "의존 규칙을 어긴 두 사본",
      build: "go build ./...",
      lint: "golangci-lint run ./...",
      ok: "ok",
      outcome: "go build 통과, depguard 2건 잡음",
    },
    cost: {
      title: "할 일 만들기 흐름 하나의 비용",
      metrics: { types: "타입 선언", mappers: "매퍼 함수", lines: "줄", files: "파일" },
      layered: "계층형",
      clean: "클린",
      outcome: "엔티티를 바꾸면 6개 중 4개가 다시 돎",
    },
  },
  en: {
    title: "Create-task flow runs: Go packages, layered and clean",
    thumbTitle:
      "Concentric circles: a change in the outer circle reruns only outer packages, a change in the central entity reruns many",
    rings: ["entities", "use cases", "adapters", "frameworks"],
    changed: "changed",
    reran: "tests rerun",
    cached: "cached",
    retest: (ran: number, total: number) => `packages go test reran: ${ran}/${total}`,
    imports: "import",
    flow: "control flow",
    flowOutcome: "calls flow out, imports point in",
    lint: {
      title: "Two copies that break the dependency rule",
      build: "go build ./...",
      lint: "golangci-lint run ./...",
      ok: "ok",
      outcome: "go build passes, depguard catches 2",
    },
    cost: {
      title: "Cost of one create-task flow",
      metrics: { types: "type decls", mappers: "mappers", lines: "lines", files: "files" },
      layered: "layered",
      clean: "clean",
      outcome: "an entity change reruns 4 of 6",
    },
  },
} as const satisfies Record<Locale, unknown>;
