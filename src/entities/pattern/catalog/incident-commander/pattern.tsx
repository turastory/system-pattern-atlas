import type { Pattern } from "@/entities/pattern/model/pattern";

export const incidentCommanderPattern: Pattern = {
  slug: "incident-commander",
  name: "Incident Commander",
  nameKo: "인시던트 지휘관",
  aliases: [
    "IC",
    "incident command system",
    "ICS",
    "incident manager",
    "IMAG",
    "communications lead",
    "operations lead",
    "장애 지휘관",
    "인시던트 매니저",
  ],
  kind: "practice",
  category: "respond",
  summary: "장애 중 한 사람이 역할 배분과 결정을 맡습니다",
  description:
    "장애 대응에 여러 사람이 붙을 때 한 사람이 전체 상황을 쥐고 일을 나눠 주고 결정하는 방식입니다. 지휘관은 직접 고치지 않고, 조사와 변경은 맡은 사람이 하며, 시스템을 바꾸는 쪽은 운영 담당 하나로 둡니다. 장애가 커지면 이해관계자에게 알리는 커뮤니케이션 리드, 시스템을 다루는 운영 리드, 기록과 교대를 맡는 역할을 따로 둡니다. 지휘관이 바뀔 때는 상황을 넘기고 새 지휘관의 확인을 받습니다. Google과 PagerDuty는 미국 산불 대응에서 나온 ICS(Incident Command System)를 바탕으로 절차를 만들었고, Atlassian과 GitLab도 비슷한 역할 체계를 공개했습니다.",
  tags: ["Google SRE", "PagerDuty", "ICS", "NIMS", "Alertmanager", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/incident-commander/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/incident-commander/IncidentCommanderStory").then(
      (m) => m.IncidentCommanderStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/incident-commander/IncidentCommanderThumbnail").then(
      (m) => m.IncidentCommanderThumbnail,
    ),
  sources: [
    {
      fileName: "incident.ts",
      role: "TypeScript (board rules: one owner per task, one approved change at a time, questions to the communications lead, handoff on acknowledgement; and the minute-by-minute incident model the scenes and the recorded sweep run)",
      language: "typescript",
      load: () => import("@/snippets/incident-commander/incident.ts?raw"),
    },
    {
      fileName: "board.go",
      role: "Go (the same board rules for a chat bot or a small service, with the incident timeline kept for the postmortem)",
      language: "go",
      load: () => import("@/snippets/incident-commander/board.go?raw"),
    },
    {
      fileName: "alertmanager.yml",
      role: "Alertmanager routes by severity label: sev1 and sev2 (major incidents) page the incident commander rotation and the service on-call, sev3 the service on-call alone. Checked with amtool check-config and config routes test (Alertmanager v0.35.1); the routing key files are placeholders",
      language: "config",
      load: () => import("@/snippets/incident-commander/alertmanager.yml?raw"),
    },
  ],
};
