import type { Pattern } from "@/entities/pattern/model/pattern";

export const useMethodPattern: Pattern = {
  slug: "use-method",
  name: "USE Method",
  nameKo: "USE 방법",
  aliases: [
    "utilization saturation errors",
    "USE",
    "Brendan Gregg",
    "PSI",
    "pressure stall information",
    "CPU throttling",
    "nr_throttled",
    "사용률",
    "포화도",
    "스로틀링",
  ],
  kind: "concept",
  category: "reading-metrics",
  summary: "자원마다 사용률, 포화도, 오류를 봅니다",
  description:
    "CPU, 메모리, 디스크, 네트워크 같은 자원마다 세 가지를 확인하는 방법입니다. 사용률은 자원이 일한 시간의 비율, 포화도는 처리하지 못하고 기다리는 일의 양, 오류는 오류 사건의 수입니다. Brendan Gregg가 성능 문제를 빠르게 좁히도록 만들었고 2012년 ACM Queue에 실었습니다. 사용률은 시간 평균이라 짧은 100% 구간을 가리므로, 대기열 길이, cgroup의 CPU 스로틀링, Linux PSI 같은 포화도 지표를 함께 봐야 합니다. 커넥션 풀이나 스레드 풀 같은 소프트웨어 자원에도 같은 질문을 던집니다. 병목과 오류는 찾지만 사용자가 겪는 지연과 실패는 RED 방법으로 따로 봅니다.",
  tags: [
    "Linux",
    "cgroup v2",
    "PSI",
    "cAdvisor",
    "node_exporter",
    "TypeScript",
    "Go",
    "use-rules.yml",
  ],
  loadGuide: () => import("@/entities/pattern/catalog/use-method/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/use-method/UseMethodStory").then((m) => m.UseMethodStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/use-method/UseMethodThumbnail").then(
      (m) => m.UseMethodThumbnail,
    ),
  sources: [
    {
      fileName: "use.ts",
      role: "TypeScript (CPU and memory USE from two readings of cgroup v2 files; matches the recorded runs' samples)",
      language: "typescript",
      load: () => import("@/snippets/use-method/use.ts?raw"),
    },
    {
      fileName: "use.go",
      role: "Go (reads cpu.stat, cpu.pressure, memory.events and the rest, and a pool's counts; the recorded runs' sampler used it)",
      language: "go",
      load: () => import("@/snippets/use-method/use.go?raw"),
    },
    {
      fileName: "use-rules.yml",
      role: "Prometheus rules over cAdvisor and node_exporter metrics (utilization over quota, throttled periods, PSI, OOM events), checked with promtool check rules and promtool test rules",
      language: "config",
      load: () => import("@/snippets/use-method/use-rules.yml?raw"),
    },
  ],
};
