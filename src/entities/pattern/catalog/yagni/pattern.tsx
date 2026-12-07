import type { Pattern } from "@/entities/pattern/model/pattern";

export const yagniPattern: Pattern = {
  slug: "yagni",
  name: "YAGNI",
  nameKo: "YAGNI",
  aliases: [
    "You Aren't Gonna Need It",
    "yagni",
    "presumptive feature",
    "Speculative Generality",
    "추정 기능",
    "추측성 일반화",
    "필요할 때 만들기",
  ],
  kind: "concept",
  category: "principles",
  summary: "앞으로 필요할 것 같다는 이유만으로 기능을 미리 만들지 않습니다",
  description:
    "익스트림 프로그래밍의 원칙입니다. 능력은 필요하리라 예견할 때가 아니라 실제로 필요할 때 만듭니다. Martin Fowler는 미리 만드는 비용을 넷으로 나눕니다. 기능이 필요 없을 때의 만드는 비용, 다른 기능이 늦어지는 지연 비용, 이후 모든 변경이 치르는 유지 비용, 잘못 만들었을 때 고치는 비용입니다. 리팩터링과 자체 테스트 코드로 코드를 바꾸기 쉽게 유지하는 것이 전제입니다. 만든 Go 예제에서 함수 하나로 쓴 내보내기와 미리 만든 플러그인 구조를 비교해, 각자 들고 있는 코드와 테스트, 실제로 온 변경과 예상한 변경이 고친 파일과 줄, deadcode의 보고를 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["XP", "Go", "TypeScript", "GitHub Actions"],
  loadGuide: () => import("@/entities/pattern/catalog/yagni/guide").then((m) => m.guide),
  loadStory: () => import("@/entities/pattern/catalog/yagni/YagniStory").then((m) => m.YagniStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/yagni/YagniThumbnail").then((m) => m.YagniThumbnail),
  sources: [
    {
      fileName: "exportOrders.ts",
      role: "TypeScript (the CSV export as one function after the change that came: rows written as they arrive; no registry or options)",
      language: "typescript",
      load: () => import("@/snippets/yagni/exportOrders.ts?raw"),
    },
    {
      fileName: "export.go",
      role: "Go (the same export with a Rows source; the test checks quoting and that a write error stops reading)",
      language: "go",
      load: () => import("@/snippets/yagni/export.go?raw"),
    },
    {
      fileName: "deadcode.yml",
      role: "GitHub Actions workflow that fails on functions no main package reaches; checked with actionlint 1.7.7 and run on the lab",
      language: "config",
      load: () => import("@/snippets/yagni/deadcode.yml?raw"),
    },
  ],
};
