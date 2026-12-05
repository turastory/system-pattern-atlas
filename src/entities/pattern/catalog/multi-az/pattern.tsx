import type { Pattern } from "@/entities/pattern/model/pattern";

export const multiAzPattern: Pattern = {
  slug: "multi-az",
  name: "Multi-AZ Deployment",
  nameKo: "다중 가용 영역 배포",
  aliases: [
    "availability zone",
    "Multi-AZ",
    "zone redundancy",
    "zone-redundant",
    "topology spread constraints",
    "topology.kubernetes.io/zone",
    "zonal shift",
    "AZ evacuation",
    "가용 영역",
    "멀티 AZ",
    "영역 이중화",
    "영역 대피",
  ],
  kind: "pattern",
  category: "redundancy",
  summary: "같은 리전 안의 서로 독립된 가용 영역 여러 곳에 나눠 배치해 한 영역의 장애를 견딥니다",
  description:
    "가용 영역은 전력, 네트워크, 냉방을 따로 갖춘 데이터센터 묶음이고, 한 리전 안에서 낮은 지연으로 이어집니다. 복제본을 여러 영역에 나눠 두면 한 영역이 멈춰도 나머지 영역이 요청을 받습니다. 영역을 잃은 뒤에는 그 영역으로 간 요청이 빠질 때까지 실패하고, 남은 영역의 용량이 줄어들며, 대체 복제본은 배치 규칙 때문에 Pending에 머물 수도 있습니다. 느려지기만 한 영역은 헬스 체크를 통과해 남을 수 있어, 영역째 트래픽을 옮겨야 합니다. 장면은 k3s 위에서 세 영역을 흉내 낸 로컬 실행 기록입니다.",
  tags: ["AWS", "Azure", "Kubernetes", "k3s", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/multi-az/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/multi-az/MultiAzStory").then((m) => m.MultiAzStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/multi-az/MultiAzThumbnail").then((m) => m.MultiAzThumbnail),
  sources: [
    {
      fileName: "zoneSpread.ts",
      role: "TypeScript (where the next replica goes under a zone spread constraint)",
      language: "typescript",
      load: () => import("@/snippets/multi-az/zoneSpread.ts?raw"),
    },
    {
      fileName: "zonespread.go",
      role: "Go (replicas per zone and the worst zone loss)",
      language: "go",
      load: () => import("@/snippets/multi-az/zonespread.go?raw"),
    },
    {
      fileName: "deployment.yaml",
      role: "Kubernetes Deployment spread over zones",
      language: "config",
      load: () => import("@/snippets/multi-az/deployment.yaml?raw"),
    },
  ],
};
