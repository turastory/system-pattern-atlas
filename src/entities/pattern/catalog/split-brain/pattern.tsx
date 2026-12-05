import type { Pattern } from "@/entities/pattern/model/pattern";

export const splitBrainPattern: Pattern = {
  slug: "split-brain",
  name: "Split Brain",
  nameKo: "스플릿 브레인",
  aliases: [
    "split-brain",
    "dual primary",
    "리더 둘",
    "마스터 둘",
    "last failover wins",
    "min-replicas-to-write",
    "펜싱 토큰",
    "fencing token",
    "STONITH",
  ],
  kind: "failure",
  category: "data-state",
  summary:
    "네트워크가 갈라져 둘 이상의 노드가 각자 리더로 행동하며 쓰기를 받아 데이터가 갈라집니다",
  description:
    "갈라진 양쪽이 각자 리더로 행동하며 쓰기를 받아 데이터가 갈라지는 장애입니다. 보통 네트워크 파티션에서 시작합니다. 양쪽이 서로 죽었다고 보고, 자동 장애 조치가 반대쪽에 새 리더를 세우는 동안 옛 리더도 계속 일합니다. 다시 합칠 때 한쪽이 확인해 준 쓰기는 버려지거나 손으로 맞춰야 합니다. 복제본이 모자라면 쓰기를 거절하기, 과반 쿼럼으로만 커밋하기, 만료되는 리스로 위험을 줄이지만 그만큼 가용성을 내줍니다. 리스를 넘겨 멈췄던 잠금 보유자는 저장소가 펜싱 토큰을 확인해야 막을 수 있습니다.",
  tags: ["Redis", "etcd", "PostgreSQL", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/split-brain/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/split-brain/SplitBrainStory").then((m) => m.SplitBrainStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/split-brain/SplitBrainThumbnail").then(
      (m) => m.SplitBrainThumbnail,
    ),
  sources: [
    {
      fileName: "fencing.ts",
      role: "TypeScript (lease lock and fenced store)",
      language: "typescript",
      load: () => import("@/snippets/split-brain/fencing.ts?raw"),
    },
    {
      fileName: "fencing.go",
      role: "Go (lease lock and fenced store)",
      language: "go",
      load: () => import("@/snippets/split-brain/fencing.go?raw"),
    },
    {
      fileName: "fenced-write.sql",
      role: "PostgreSQL 17 fenced UPDATE",
      language: "config",
      load: () => import("@/snippets/split-brain/fenced-write.sql?raw"),
    },
  ],
};
