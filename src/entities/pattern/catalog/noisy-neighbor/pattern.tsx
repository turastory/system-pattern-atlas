import type { Pattern } from "@/entities/pattern/model/pattern";

export const noisyNeighborPattern: Pattern = {
  slug: "noisy-neighbor",
  name: "Noisy Neighbor",
  nameKo: "시끄러운 이웃",
  aliases: [
    "noisy neighbour",
    "tenant isolation",
    "테넌트 격리",
    "멀티테넌트 간섭",
    "API Priority and Fairness",
    "handSize",
    "queueLengthLimit",
    "shuffle sharding",
  ],
  kind: "failure",
  category: "resource",
  summary: "자원을 함께 쓰는 한 테넌트가 많이 써서 다른 테넌트가 느려지거나 실패합니다",
  description:
    "여러 테넌트나 작업이 CPU, 디스크, DB, 큐 같은 자원을 함께 쓰면, 한쪽의 사용량이 다른 쪽의 성능을 떨어뜨립니다. 많이 쓰지 않는 테넌트의 요청이 느려지거나 거절되는 것이 신호입니다. 공유를 없앨 수는 없으므로 테넌트별 상한, 격리, 공정 큐잉, 셔플 샤딩으로 한 테넌트가 미치는 범위를 줄입니다.",
  tags: ["Kubernetes", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/noisy-neighbor/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/noisy-neighbor/NoisyNeighborDemo").then(
      (m) => m.NoisyNeighborDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/noisy-neighbor/NoisyNeighborStory").then(
      (m) => m.NoisyNeighborStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/noisy-neighbor/NoisyNeighborThumbnail").then(
      (m) => m.NoisyNeighborThumbnail,
    ),
  sources: [
    {
      fileName: "fairQueue.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/noisy-neighbor/fairQueue.ts?raw"),
    },
    {
      fileName: "fairqueue.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/noisy-neighbor/fairqueue.go?raw"),
    },
    {
      fileName: "flowcontrol.yaml",
      role: "Kubernetes",
      language: "config",
      load: () => import("@/snippets/noisy-neighbor/flowcontrol.yaml?raw"),
    },
  ],
};
