import type { Pattern } from "@/entities/pattern/model/pattern";

export const fencingTokenPattern: Pattern = {
  slug: "fencing-token",
  name: "Fencing Token",
  nameKo: "펜싱 토큰",
  aliases: [
    "fencing",
    "epoch",
    "generation clock",
    "펜싱",
    "세대 번호",
    "sequencer",
    "zxid",
    "etcd revision",
  ],
  kind: "pattern",
  category: "consensus",
  summary:
    "잠금이나 리스를 줄 때마다 커지는 번호를 붙여 저장소가 옛 소유자의 쓰기를 거절하게 합니다",
  description:
    "잠금을 내줄 때마다 커지는 번호를 붙이고, 저장소가 이미 본 번호보다 작은 번호의 쓰기를 거절하게 하는 패턴입니다. 리스가 끝난 줄 모르고 돌아온 옛 보유자의 쓰기를 막습니다. 번호는 etcd revision, ZooKeeper zxid, 데이터베이스 시퀀스에서 얻을 수 있습니다. 비교와 쓰기는 저장소 안에서 한 번에 일어나야 합니다. 저장소가 번호를 비교하지 못하면 클라이언트가 대신 확인해도 그 사이의 틈은 남습니다.",
  tags: ["etcd", "PostgreSQL", "ZooKeeper", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/fencing-token/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/fencing-token/FencingTokenStory").then(
      (m) => m.FencingTokenStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/fencing-token/FencingTokenThumbnail").then(
      (m) => m.FencingTokenThumbnail,
    ),
  sources: [
    {
      fileName: "fencingToken.ts",
      role: "TypeScript (token issuer and fenced write on a compare-and-set store)",
      language: "typescript",
      load: () => import("@/snippets/fencing-token/fencingToken.ts?raw"),
    },
    {
      fileName: "fencing.go",
      role: "Go (fenced store behind an HTTP handler)",
      language: "go",
      load: () => import("@/snippets/fencing-token/fencing.go?raw"),
    },
    {
      fileName: "fencing-token.sql",
      role: "PostgreSQL 17 lock table, sequence tokens and fenced write",
      language: "config",
      load: () => import("@/snippets/fencing-token/fencing-token.sql?raw"),
    },
  ],
};
