import type { Pattern } from "@/entities/pattern/model/pattern";

export const rtoRpoPattern: Pattern = {
  slug: "rto-rpo",
  name: "RTO and RPO",
  nameKo: "복구 목표 시간과 복구 시점",
  aliases: [
    "RTO",
    "RPO",
    "recovery time objective",
    "recovery point objective",
    "point-in-time recovery",
    "PITR",
    "archive_timeout",
    "복구 목표 시간",
    "복구 시점 목표",
    "시점 복구",
  ],
  kind: "concept",
  category: "failover",
  summary:
    "장애 후 서비스 복구까지 허용하는 최대 시간(RTO)과 잃어도 되는 최대 데이터 시간 범위(RPO)",
  description:
    "RTO는 서비스가 멈춘 때부터 다시 살아날 때까지 허용하는 최대 지연이고, RPO는 마지막 복구 지점부터 장애까지 허용하는 최대 시간입니다. 백업만 두면 최악의 RPO는 백업 주기이고, WAL을 보관하면 보관 주기로, 비동기 복제는 복제 지연으로, 동기 복제는 0으로 줄어듭니다. RPO를 줄일수록 커밋 지연이나 보관 공간 같은 비용이 붙습니다. 목표는 비즈니스 영향 분석으로 정하고, 시험해서 지키는지 확인합니다. 장면은 PostgreSQL 17로 두 리전을 한 호스트에서 흉내 낸 로컬 실행 기록입니다.",
  tags: ["PostgreSQL", "AWS", "Aurora", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/rto-rpo/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/rto-rpo/RtoRpoStory").then((m) => m.RtoRpoStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/rto-rpo/RtoRpoThumbnail").then((m) => m.RtoRpoThumbnail),
  sources: [
    {
      fileName: "recoveryObjectives.ts",
      role: "TypeScript (measured RTO and RPO of one recovery, worst-case RPO per protection)",
      language: "typescript",
      load: () => import("@/snippets/rto-rpo/recoveryObjectives.ts?raw"),
    },
    {
      fileName: "objectives.go",
      role: "Go (measured RTO and RPO against the objectives)",
      language: "go",
      load: () => import("@/snippets/rto-rpo/objectives.go?raw"),
    },
    {
      fileName: "postgresql.conf",
      role: "PostgreSQL 17 settings that bound the recovery point",
      language: "config",
      load: () => import("@/snippets/rto-rpo/postgresql.conf?raw"),
    },
  ],
};
