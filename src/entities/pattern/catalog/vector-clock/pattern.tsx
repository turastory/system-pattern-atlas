import type { Pattern } from "@/entities/pattern/model/pattern";

export const vectorClockPattern: Pattern = {
  slug: "vector-clock",
  name: "Vector Clock",
  nameKo: "벡터 시계",
  aliases: [
    "vector timestamp",
    "vector time",
    "version vector",
    "버전 벡터",
    "sibling",
    "형제",
    "X-Riak-Vclock",
  ],
  kind: "concept",
  category: "time-order",
  summary: "노드마다 카운터를 둬 두 사건이 동시에 일어났는지 가립니다",
  description:
    "노드마다 카운터를 하나씩 둔 벡터로 사건이나 버전을 표시하는 논리 시계입니다. 노드는 자기 항목을 올리고, 받은 벡터와는 항목별 최댓값을 취합니다. 한 벡터의 모든 항목이 다른 벡터보다 작거나 같으면 인과 순서이고, 그렇지 않으면 동시입니다. Dynamo와 Riak은 이 비교로 동시 쓰기를 찾아 형제로 남기고 애플리케이션이 합치게 합니다. 쓰기를 처리하는 노드가 늘면 벡터도 커져, Dynamo는 오래된 항목을 잘라 냅니다.",
  tags: ["Riak", "Dynamo", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/vector-clock/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/vector-clock/VectorClockStory").then(
      (m) => m.VectorClockStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/vector-clock/VectorClockThumbnail").then(
      (m) => m.VectorClockThumbnail,
    ),
  sources: [
    {
      fileName: "vectorClock.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/vector-clock/vectorClock.ts?raw"),
    },
    {
      fileName: "vectorclock.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/vector-clock/vectorclock.go?raw"),
    },
    {
      fileName: "carts-bucket-type.json",
      role: "Riak KV bucket type properties",
      language: "config",
      load: () => import("@/snippets/vector-clock/carts-bucket-type.json?raw"),
    },
  ],
};
