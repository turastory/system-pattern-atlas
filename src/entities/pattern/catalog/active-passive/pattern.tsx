import type { Pattern } from "@/entities/pattern/model/pattern";

export const activePassivePattern: Pattern = {
  slug: "active-passive",
  name: "Active-Passive",
  nameKo: "액티브-패시브",
  aliases: [
    "hot standby",
    "warm standby",
    "cold standby",
    "primary-standby",
    "active/passive",
    "failover",
    "pg_promote",
    "Multi-AZ",
    "핫 스탠바이",
    "웜 스탠바이",
    "콜드 스탠바이",
    "장애 조치",
    "이중화",
  ],
  kind: "pattern",
  category: "redundancy",
  summary: "평소에는 한쪽만 일하고 장애 때 대기 쪽이 넘겨받습니다",
  description:
    "주 쪽만 요청을 받고, 대기 쪽은 장애 조치가 일어날 때까지 트래픽을 받지 않습니다. 바깥의 모니터가 주 쪽의 응답이 끊긴 것을 알아채면 대기 쪽을 승격하고 앱이 그쪽으로 다시 연결합니다. 백업만 두는 콜드, 작게 띄워 둔 웜, 운영과 같은 용량의 핫 스탠바이 순으로 비용을 더 들여 복구 시간과 잃는 데이터를 줄입니다. 비동기 복제라면 승격 때 받지 못한 커밋을 잃고, 옛 주 쪽이 다시 쓰기를 받으면 스플릿 브레인이 됩니다. PostgreSQL 17.12로 기록한 세 가지 대기 서버의 장애 조치를 장면으로 보여 줍니다.",
  tags: ["PostgreSQL", "Patroni", "Amazon RDS", "MySQL", "GitHub", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/active-passive/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/active-passive/ActivePassiveStory").then(
      (m) => m.ActivePassiveStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/active-passive/ActivePassiveThumbnail").then(
      (m) => m.ActivePassiveThumbnail,
    ),
  sources: [
    {
      fileName: "activePassive.ts",
      role: "TypeScript (failover monitor)",
      language: "typescript",
      load: () => import("@/snippets/active-passive/activePassive.ts?raw"),
    },
    {
      fileName: "active_passive.go",
      role: "Go (failover monitor)",
      language: "go",
      load: () => import("@/snippets/active-passive/active_passive.go?raw"),
    },
    {
      fileName: "patroni.yml",
      role: "Patroni config",
      language: "config",
      load: () => import("@/snippets/active-passive/patroni.yml?raw"),
    },
  ],
};
