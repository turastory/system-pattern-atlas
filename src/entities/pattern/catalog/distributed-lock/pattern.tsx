import type { Pattern } from "@/entities/pattern/model/pattern";

export const distributedLockPattern: Pattern = {
  slug: "distributed-lock",
  name: "Distributed Lock",
  nameKo: "분산 락",
  aliases: [
    "lock service",
    "Redlock",
    "분산 잠금",
    "SET NX PX",
    "Redis lock",
    "etcd lock",
    "ZooKeeper lock",
    "InterProcessMutex",
  ],
  kind: "pattern",
  category: "consensus",
  summary: "여러 프로세스 중 하나만 공유 자원을 다루도록 조정 서비스에서 잠금을 잡습니다",
  description:
    "여러 머신의 프로세스 중 하나만 공유 자원을 다루도록 Redis, etcd, ZooKeeper 같은 조정 서비스에서 잠그는 패턴입니다. 보유자가 죽어도 풀리도록 만료 시간을 두고, 풀 때는 내 값일 때만 지웁니다. Redis 한 대의 잠금은 효율 목적에 맞습니다. 복제본 장애 조치는 아직 복제되지 않은 잠금을 잃을 수 있고, Redlock도 오래 멈춘 보유자를 막지 못합니다. 정확성이 필요하면 저장소가 펜싱 토큰을 검사해야 합니다.",
  tags: ["Redis", "etcd", "ZooKeeper", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/distributed-lock/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/distributed-lock/DistributedLockStory").then(
      (m) => m.DistributedLockStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/distributed-lock/DistributedLockThumbnail").then(
      (m) => m.DistributedLockThumbnail,
    ),
  sources: [
    {
      fileName: "redisLock.ts",
      role: "TypeScript (SET NX PX lock, safe release and Redlock; the recorded runs' client)",
      language: "typescript",
      load: () => import("@/snippets/distributed-lock/redisLock.ts?raw"),
    },
    {
      fileName: "redlock.go",
      role: "Go (Redlock over any Redis client, with a per-instance timeout)",
      language: "go",
      load: () => import("@/snippets/distributed-lock/redlock.go?raw"),
    },
    {
      fileName: "release.lua",
      role: "Redis 7.4 release script (delete the key only while it holds my value)",
      language: "config",
      load: () => import("@/snippets/distributed-lock/release.lua?raw"),
    },
  ],
};
