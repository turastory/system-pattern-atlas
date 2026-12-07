import type { Pattern } from "@/entities/pattern/model/pattern";

export const symptomBasedAlertingPattern: Pattern = {
  slug: "symptom-based-alerting",
  name: "Symptom-Based Alerting",
  nameKo: "증상 기반 알림",
  aliases: [
    "alert on symptoms",
    "symptoms vs causes",
    "alert fatigue",
    "cause-based alerting",
    "증상 알림",
    "원인 기반 알림",
    "알림 피로",
    "페이지",
  ],
  kind: "practice",
  category: "detect",
  summary:
    "원인 지표가 아니라 사용자가 겪는 증상(오류, 지연)에 알림을 걸어 불필요한 호출을 줄입니다",
  description:
    "사람을 부르는 알림을 원인이 아니라 사용자가 받은 결과에 거는 실천입니다. Google SRE 책은 모니터링이 무엇이 고장 났는지(증상)와 왜 고장 났는지(원인)에 답해야 한다고 나누고, 페이지는 증상에 걸라고 합니다. CPU나 인스턴스 다운 같은 원인 알림은 재시도와 복제가 흡수한 고장에도 울리고, 목록에 없는 원인은 놓칩니다. 원인 정보는 증상 페이지와 대시보드에 담고, 증상이 나타나기 전에 손써야 하는 임박한 원인에만 따로 페이지를 겁니다.",
  tags: [
    "Google SRE",
    "Prometheus",
    "PromQL",
    "nginx",
    "client_golang",
    "TypeScript",
    "Go",
    "symptom-rules.yml",
  ],
  loadGuide: () =>
    import("@/entities/pattern/catalog/symptom-based-alerting/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/symptom-based-alerting/SymptomStory").then(
      (m) => m.SymptomStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/symptom-based-alerting/SymptomThumbnail").then(
      (m) => m.SymptomThumbnail,
    ),
  sources: [
    {
      fileName: "symptomAlert.ts",
      role: "TypeScript (the error ratio users got, how for turns a condition into pages, and which rules page)",
      language: "typescript",
      load: () => import("@/snippets/symptom-based-alerting/symptomAlert.ts?raw"),
    },
    {
      fileName: "symptom.go",
      role: "Go (an http.RoundTripper that records what the client got, after the load balancer and its retries; the recorded run's load generator used it)",
      language: "go",
      load: () => import("@/snippets/symptom-based-alerting/symptom.go?raw"),
    },
    {
      fileName: "symptom-rules.yml",
      role: "Prometheus rules (pages on the user's error ratio and p99, a ticket on CPU, pages only on imminent causes), checked with promtool check rules and promtool test rules",
      language: "config",
      load: () => import("@/snippets/symptom-based-alerting/symptom-rules.yml?raw"),
    },
  ],
};
