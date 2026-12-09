import type { Pattern } from "@/entities/pattern/model/pattern";

export const distributedMonolithPattern: Pattern = {
  slug: "distributed-monolith",
  name: "Distributed Monolith",
  nameKo: "분산 모놀리스",
  aliases: [
    "distributed monolith antipattern",
    "lockstep deployment",
    "lockstep release",
    "락스텝 배포",
    "함께 배포",
    "분산된 모놀리스",
  ],
  kind: "antipattern",
  category: "distributed-anti",
  summary: "서비스를 나눴지만 함께 배포하고 함께 장애가 납니다",
  description:
    "서비스는 여럿인데 모든 것을 같은 때 배포해야 하는 시스템입니다. 서비스들이 공유 모델이나 라이브러리를 컴파일해 필드 하나의 변경이 모든 서비스를 한 릴리스로 내보내고, 요청이 모든 서비스를 동기로 불러 서비스 하나가 내려가면 요청이 모두 실패합니다. 다섯 서비스의 시드 고정 모델(Go 테스트, 시드 2020, 머신 한 대)이 이 구조와, 버전 있는 계약과 비동기 이벤트로 경계를 나눈 서비스의 변경당 서비스 수, 함께 배포한 릴리스, 주문 성공률을 세고, 계약 확인 코드와 actionlint로 검사한 서비스별 배포 워크플로를 함께 보여 줍니다.",
  tags: ["Go", "TypeScript", "GitHub Actions", "Pact"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/distributed-monolith/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/distributed-monolith/DistributedMonolithStory").then(
      (m) => m.DistributedMonolithStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/distributed-monolith/DistributedMonolithThumbnail").then(
      (m) => m.DistributedMonolithThumbnail,
    ),
  sources: [
    {
      fileName: "contract.ts",
      role: "TypeScript (a can-i-deploy check against the consumers in an environment, and a rename split into expand and contract; the story's last chapter runs it)",
      language: "typescript",
      load: () => import("@/snippets/distributed-monolith/contract.ts?raw"),
    },
    {
      fileName: "coupling.go",
      role: "Go (the seeded model of five services as a distributed monolith and as bounded services; the recorded run ran it)",
      language: "go",
      load: () => import("@/snippets/distributed-monolith/coupling.go?raw"),
    },
    {
      fileName: "payment-deploy.yml",
      role: "GitHub Actions workflow: payment deploys alone after Pact can-i-deploy; checked by actionlint 1.7.7",
      language: "config",
      load: () => import("@/snippets/distributed-monolith/payment-deploy.yml?raw"),
    },
  ],
};
