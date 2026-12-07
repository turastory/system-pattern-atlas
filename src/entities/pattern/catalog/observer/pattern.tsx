import type { Pattern } from "@/entities/pattern/model/pattern";

export const observerPattern: Pattern = {
  slug: "observer",
  name: "Observer",
  nameKo: "옵서버",
  aliases: [
    "Observer pattern",
    "listener",
    "event-subscriber",
    "Dependents",
    "Publish-Subscribe",
    "옵저버",
    "옵서버 패턴",
    "리스너",
    "구독자",
  ],
  kind: "pattern",
  category: "gof-behavioral",
  summary: "상태가 바뀌면 구독한 객체들에 알립니다",
  description:
    "GoF 행위 패턴입니다. 주체는 구독한 옵서버 목록을 두고 상태가 바뀌면 그 목록에 알리며, 옵서버의 구체 클래스는 모릅니다. 새 옵서버는 스스로 구독하고 주체는 바뀌지 않습니다. 비용은 수명과 호출에 있습니다. 아무도 끊지 않은 구독은 리스너를 붙잡아 두고, 느리거나 예외를 던지는 옵서버 하나가 나머지를 붙잡거나 끊습니다. 작은 Go lab에서 알릴 곳 하나를 더할 때 바뀐 파일을 직접 호출과 구독으로 세고, Node.js에서 끊지 않은 구독, 느린 리스너, 던지는 리스너를 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "Node.js", "golangci-lint"],
  loadGuide: () => import("@/entities/pattern/catalog/observer/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/observer/ObserverStory").then((m) => m.ObserverStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/observer/ObserverThumbnail").then(
      (m) => m.ObserverThumbnail,
    ),
  sources: [
    {
      fileName: "subject.ts",
      role: "TypeScript (a Subject whose subscribe returns an unsubscribe function and accepts an AbortSignal; notify keeps calling the rest when one listener throws)",
      language: "typescript",
      load: () => import("@/snippets/observer/subject.ts?raw"),
    },
    {
      fileName: "observer.go",
      role: "Go (a generic Subject with Subscribe, Len and Notify, recovering a panicking subscriber; tests run with -race -count=10 -cpu 1,2,4)",
      language: "go",
      load: () => import("@/snippets/observer/observer.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint v2 config with a depguard rule that keeps the orders package from importing its subscribers; verified by golangci-lint 2.15.0 on the lab",
      language: "config",
      load: () => import("@/snippets/observer/golangci.yml?raw"),
    },
  ],
};
