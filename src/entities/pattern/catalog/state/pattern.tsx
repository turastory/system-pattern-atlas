import type { Pattern } from "@/entities/pattern/model/pattern";

export const statePattern: Pattern = {
  slug: "state",
  name: "State",
  nameKo: "상태",
  aliases: [
    "State pattern",
    "state machine",
    "finite state machine",
    "Objects for States",
    "상태 패턴",
    "상태 머신",
    "유한 상태 머신",
  ],
  kind: "pattern",
  category: "gof-behavioral",
  summary: "상태마다 동작을 다른 객체로 나눠 전이로 동작을 바꿉니다",
  description:
    "GoF 행동 패턴입니다. 객체의 동작이 상태에 따라 달라질 때, 상태별 동작을 상태마다 객체로 나누거나 상태와 전이를 표 하나에 모읍니다. 단계마다 불리언 플래그를 두고 if로 확인하는 방식과 달리, 상태를 값 하나로 두면 전이 표에 없는 전이는 거부되고 완전성 검사가 새 상태를 처리할 곳을 알려 줍니다. 대가로 타입이 늘고, 표 방식은 전이 기준이 덜 드러납니다. 작은 Go 주문 lab에서 길이 6 이하의 모든 이벤트 순서를 플래그 버전과 전이 표 버전에 돌리고, 포장 단계를 더할 때 exhaustive 린터와 tsc가 짚은 곳을 기록한 로컬 실행 결과를 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "golangci-lint"],
  loadGuide: () => import("@/entities/pattern/catalog/state/guide").then((m) => m.guide),
  loadStory: () => import("@/entities/pattern/catalog/state/StateStory").then((m) => m.StateStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/state/StateThumbnail").then((m) => m.StateThumbnail),
  sources: [
    {
      fileName: "orderState.ts",
      role: "TypeScript (an order as a discriminated union on status, one fire function that rejects events a status doesn't list, and never checks; the test replays every event sequence up to length 6)",
      language: "typescript",
      load: () => import("@/snippets/state/orderState.ts?raw"),
    },
    {
      fileName: "state.go",
      role: "Go (one State value and a transition table; the test rejects ship after cancel and replays every event sequence up to length 6)",
      language: "go",
      load: () => import("@/snippets/state/state.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint v2 config with the exhaustive linter on switches and map literals; verified by golangci-lint 2.15.0 on the lab and on state.go",
      language: "config",
      load: () => import("@/snippets/state/golangci.yml?raw"),
    },
  ],
};
