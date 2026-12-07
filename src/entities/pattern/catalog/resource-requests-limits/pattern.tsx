import type { Pattern } from "@/entities/pattern/model/pattern";

export const resourceRequestsLimitsPattern: Pattern = {
  slug: "resource-requests-limits",
  name: "Resource Requests and Limits",
  nameKo: "리소스 요청과 제한",
  aliases: [
    "requests",
    "limits",
    "OOMKilled",
    "CPU throttling",
    "cpu.max",
    "cpu.stat",
    "QoS class",
    "Guaranteed",
    "Burstable",
    "BestEffort",
    "GOMAXPROCS",
    "CPU 스로틀링",
    "요청값",
    "제한값",
  ],
  kind: "concept",
  category: "container",
  summary:
    "요청은 스케줄링 기준이고 제한은 상한이며 메모리 제한을 넘으면 OOMKilled, CPU 제한을 넘으면 스로틀링됩니다",
  description:
    "Kubernetes 컨테이너마다 적는 CPU와 메모리의 요청값과 제한값입니다. 스케줄러는 노드에 이미 놓인 요청값의 합에 새 파드의 요청값을 더해 할당 가능량을 넘지 않을 때만 파드를 놓습니다. 리눅스에서는 CPU 제한이 cgroup의 cpu.max가 되어 100ms 주기마다 쓸 시간을 정하고, 다 쓰면 다음 주기까지 멈춥니다. 메모리 제한을 넘은 프로세스는 커널의 OOM 킬러가 종료하고 상태는 OOMKilled, 종료 코드는 137입니다. 요청값과 제한값의 관계가 파드의 QoS 클래스를 정합니다.",
  tags: ["Kubernetes", "k3s", "cgroup v2", "Linux", "Go", "TypeScript", "Deployment YAML"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/resource-requests-limits/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/resource-requests-limits/ResourceRequestsLimitsStory").then(
      (m) => m.ResourceRequestsLimitsStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/resource-requests-limits/ResourceRequestsLimitsThumbnail").then(
      (m) => m.ResourceRequestsLimitsThumbnail,
    ),
  sources: [
    {
      fileName: "resources.ts",
      role: "TypeScript (cpu.max from a CPU limit, the QoS class, oom_score_adj and the scheduler's fit check as the kubelet and scheduler compute them; the recorded runs compared every Pod they started with it)",
      language: "typescript",
      load: () => import("@/snippets/resource-requests-limits/resources.ts?raw"),
    },
    {
      fileName: "cgroup.go",
      role: "Go (read cpu.max, cpu.stat and memory.max inside the container and serve them as JSON; the recorded runs read throttling through it)",
      language: "go",
      load: () => import("@/snippets/resource-requests-limits/cgroup.go?raw"),
    },
    {
      fileName: "deployment.yaml",
      role: "Deployment with requests cpu 200m and memory 32Mi, limits cpu 500m and memory 64Mi, which the recorded runs started on k3s v1.34.2, checked with kubeconform and a server dry run",
      language: "config",
      load: () => import("@/snippets/resource-requests-limits/deployment.yaml?raw"),
    },
  ],
};
