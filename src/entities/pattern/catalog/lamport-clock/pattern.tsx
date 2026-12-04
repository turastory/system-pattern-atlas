import type { Pattern } from "@/entities/pattern/model/pattern";

export const lamportClockPattern: Pattern = {
  slug: "lamport-clock",
  name: "Lamport Clock",
  nameKo: "램포트 시계",
  aliases: [
    "logical clock",
    "happened-before",
    "논리 시계",
    "Lamport timestamp",
    "램포트 타임스탬프",
    "cluster time",
    "클러스터 시간",
  ],
  kind: "concept",
  category: "time-order",
  summary:
    "사건마다 카운터를 올리고 받은 메시지의 값보다 크게 맞춰 인과를 거스르지 않는 순서를 매깁니다",
  description:
    "프로세스마다 카운터를 두고 사건마다 올리며, 메시지를 받으면 실린 값보다 크게 맞추는 논리 시계입니다. a가 b보다 먼저 일어났으면 C(a) < C(b)가 되지만, 거꾸로 카운터가 작다고 먼저 일어난 것은 아니어서 두 사건이 동시였는지는 알 수 없습니다. 카운터가 같으면 프로세스 이름으로 정해 모든 사건을 한 줄로 세울 수 있고, 램포트는 이 순서로 상호 배제를 풀었습니다. Raft의 term과 COPS의 버전 번호가 이 규칙을 쓰고, MongoDB의 클러스터 시간은 이를 바탕으로 한 하이브리드 논리 시계입니다.",
  tags: ["MongoDB", "Raft", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/lamport-clock/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/lamport-clock/LamportClockStory").then(
      (m) => m.LamportClockStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/lamport-clock/LamportClockThumbnail").then(
      (m) => m.LamportClockThumbnail,
    ),
  sources: [
    {
      fileName: "lamportClock.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/lamport-clock/lamportClock.ts?raw"),
    },
    {
      fileName: "lamport.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/lamport-clock/lamport.go?raw"),
    },
    {
      fileName: "mongod.conf",
      role: "MongoDB mongod configuration",
      language: "config",
      load: () => import("@/snippets/lamport-clock/mongod.conf?raw"),
    },
  ],
};
