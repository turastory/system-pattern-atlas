import type { Pattern } from "@/entities/pattern/model/pattern";

export const disasterRecoveryStrategiesPattern: Pattern = {
  slug: "disaster-recovery-strategies",
  name: "Disaster Recovery Strategies",
  nameKo: "재해 복구 전략",
  aliases: [
    "disaster recovery",
    "DR",
    "backup and restore",
    "pilot light",
    "warm standby",
    "multi-site active/active",
    "write global",
    "Route 53 failover",
    "재해 복구",
    "백업 복원",
    "파일럿 라이트",
    "웜 스탠바이",
  ],
  kind: "pattern",
  category: "failover",
  summary: "리전 하나를 통째로 잃었을 때 다른 리전에서 서비스를 되살리는 네 가지 준비 수준",
  description:
    "AWS는 재해 복구 전략을 백업 복원, 파일럿 라이트, 웜 스탠바이, 멀티 사이트 액티브-액티브 네 가지로 나눕니다. 뒤로 갈수록 복구 리전에 평소 켜 두는 것이 늘어 비용과 복잡도는 커지고, RTO와 RPO는 줄어듭니다. 백업 복원은 데이터부터 다시 만들고, 파일럿 라이트는 데이터만 살려 두고, 웜 스탠바이는 작은 복사본을 실행해 두고, 액티브-액티브는 평소에도 두 리전이 요청을 받습니다. 장면은 PostgreSQL 17과 Node 앱 서버로 두 리전을 한 호스트에서 흉내 낸 로컬 실행 기록입니다.",
  tags: ["PostgreSQL", "AWS", "Route 53", "Aurora", "TypeScript", "Go", "CloudFormation"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/disaster-recovery-strategies/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/disaster-recovery-strategies/DisasterRecoveryStrategiesStory").then(
      (m) => m.DisasterRecoveryStrategiesStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/disaster-recovery-strategies/DisasterRecoveryStrategiesThumbnail").then(
      (m) => m.DisasterRecoveryStrategiesThumbnail,
    ),
  sources: [
    {
      fileName: "recoveryRunbook.ts",
      role: "TypeScript (recovery steps per strategy, health check that declares a Region lost)",
      language: "typescript",
      load: () => import("@/snippets/disaster-recovery-strategies/recoveryRunbook.ts?raw"),
    },
    {
      fileName: "failover_router.go",
      role: "Go (routes to the recovery Region after consecutive failed health checks)",
      language: "go",
      load: () => import("@/snippets/disaster-recovery-strategies/failover_router.go?raw"),
    },
    {
      fileName: "failover-dns.yaml",
      role: "AWS CloudFormation (Route 53 failover records with health checks)",
      language: "config",
      load: () => import("@/snippets/disaster-recovery-strategies/failover-dns.yaml?raw"),
    },
  ],
};
