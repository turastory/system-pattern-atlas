import type { Pattern } from "@/entities/pattern/model/pattern";

export const activeActivePattern: Pattern = {
  slug: "active-active",
  name: "Active-Active",
  nameKo: "액티브-액티브",
  aliases: [
    "active/active",
    "multi-site active/active",
    "multi-region active-active",
    "multi-master",
    "write partitioned",
    "write local",
    "N+1",
    "static stability",
    "멀티 리전",
    "멀티 마스터",
    "이중화",
  ],
  kind: "pattern",
  category: "redundancy",
  summary: "여러 쪽이 동시에 일을 나눠 받습니다",
  description:
    "앞단의 로드 밸런서나 DNS가 요청을 여러 쪽에 나누고, 모든 쪽이 평소에도 일합니다. 한쪽이 빠지면 따로 넘기는 절차 없이 남은 쪽이 그 몫을 받으므로, 각 쪽은 평소 남은 쪽이 감당할 만큼 여유를 남겨야 합니다. 두 쪽이 모두 쓰기를 받으면 같은 데이터를 동시에 고치는 쓰기 충돌이 생기고, 키마다 쓰는 쪽을 정하거나 CRDT로 합치거나 다른 리전의 확인을 기다려 리전 간 지연을 치릅니다. nginx 1.29.3과 PostgreSQL 17.12로 기록한 실행을 장면으로 보여 줍니다.",
  tags: ["nginx", "PostgreSQL", "Amazon DynamoDB", "AWS", "Uber", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/active-active/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/active-active/ActiveActiveStory").then(
      (m) => m.ActiveActiveStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/active-active/ActiveActiveThumbnail").then(
      (m) => m.ActiveActiveThumbnail,
    ),
  sources: [
    {
      fileName: "activeActive.ts",
      role: "TypeScript (headroom and write home)",
      language: "typescript",
      load: () => import("@/snippets/active-active/activeActive.ts?raw"),
    },
    {
      fileName: "active_active.go",
      role: "Go (net/http/httputil)",
      language: "go",
      load: () => import("@/snippets/active-active/active_active.go?raw"),
    },
    {
      fileName: "nginx.conf",
      role: "nginx upstream config",
      language: "config",
      load: () => import("@/snippets/active-active/nginx.conf?raw"),
    },
  ],
};
