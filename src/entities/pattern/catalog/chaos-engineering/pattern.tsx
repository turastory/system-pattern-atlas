import type { Pattern } from "@/entities/pattern/model/pattern";

export const chaosEngineeringPattern: Pattern = {
  slug: "chaos-engineering",
  name: "Chaos Engineering",
  nameKo: "카오스 엔지니어링",
  aliases: [
    "fault injection",
    "Chaos Monkey",
    "chaos experiment",
    "failure injection testing",
    "장애 주입",
    "카오스 실험",
  ],
  kind: "practice",
  category: "testing",
  summary: "운영 환경에 일부러 장애를 넣어 견디는지 확인합니다",
  description:
    "시스템이 운영 환경의 거친 조건을 견딘다는 확신을 얻으려고 시스템에 실험하는 분야로, Netflix의 Chaos Monkey에서 자랐습니다. 실험은 성공률이나 지연 백분위 같은 측정 가능한 출력을 정상 상태로 정하고, 정상 상태가 대조군과 실험군 모두에서 이어진다는 가설을 세운 뒤, 실험군에만 실제 사건을 넣어 차이를 찾습니다. 일부 사용자에게만 넣어 폭발 반경을 줄이고, 정상 상태를 벗어나면 중단 조건으로 멈춥니다. 실험은 코드로 두고 계속 돌립니다. go test 안의 가짜 시계로 checkout 서비스의 의존성에 지연, 오류, 블랙홀을 넣고, 타임아웃과 대체 응답으로 고치고, 5%와 100% 주입을 비교하고, 자동으로 중단하고, Chaos Mesh Workflow를 kubeconform으로 검사한 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Chaos Mesh", "AWS FIS", "Netflix", "Go", "TypeScript", "kubeconform"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/chaos-engineering/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/chaos-engineering/ChaosEngineeringStory").then(
      (m) => m.ChaosEngineeringStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/chaos-engineering/ChaosEngineeringThumbnail").then(
      (m) => m.ChaosEngineeringThumbnail,
    ),
  sources: [
    {
      fileName: "chaosExperiment.ts",
      role: "TypeScript (assign puts 5% of users in the experiment group and the next 5% in control by an FNV-1a hash, judge compares both groups against the steady state, AbortMonitor stops after failureThreshold bad checks, callWithFallback is the fix the first run called for)",
      language: "typescript",
      load: () => import("@/snippets/chaos-engineering/chaosExperiment.ts?raw"),
    },
    {
      fileName: "experiment.go",
      role: "Go (an Injector that adds latency, an error or a blackhole to the experiment group's dependency calls, CallWithFallback, Judge and Monitor; the recorded lab runs a checkout service with it inside testing/synctest)",
      language: "go",
      load: () => import("@/snippets/chaos-engineering/experiment.go?raw"),
    },
    {
      fileName: "workflow.yaml",
      role: "Chaos Mesh Workflow: 2 s of NetworkChaos delay for 5% of checkout Pods (mode fixed-percent) in parallel with a StatusCheck that aborts after 3 failures (abortWithStatusCheck); passed kubeconform v0.8.0 against the Chaos Mesh v2.8.9 CRD schema in the recorded run",
      language: "config",
      load: () => import("@/snippets/chaos-engineering/workflow.yaml?raw"),
    },
  ],
};
