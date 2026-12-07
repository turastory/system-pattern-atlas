import type { Pattern } from "@/entities/pattern/model/pattern";

export const incidentSeverityPattern: Pattern = {
  slug: "incident-severity",
  name: "Incident Severity Levels",
  nameKo: "장애 등급",
  aliases: [
    "SEV",
    "SEV-1",
    "severity",
    "priority",
    "severity levels",
    "incident priority",
    "심각도",
    "장애 심각도",
    "Alertmanager",
  ],
  kind: "practice",
  category: "respond",
  summary: "영향의 크기로 장애에 등급을 매겨 대응 인원과 감수할 위험의 크기를 정합니다",
  description:
    "장애에 영향의 크기에 따라 SEV-1, SEV-2 같은 번호를 매기고, 번호마다 누구를 얼마나 급하게 부를지 미리 정해 두는 방식입니다. 번호가 작을수록 심각합니다. PagerDuty는 다섯 단계를 두고 SEV-1과 SEV-2에서 인시던트 지휘관을 호출하며, Atlassian은 세 단계를 두고 SEV 1과 2에서 시간에 상관없이 당번을 부릅니다. 기준표는 조직마다 다르므로 영향받은 사용자 비율 같은 지표로 구체하게 정합니다. 어느 등급인지 확신이 없으면 높은 쪽으로 대응하고, 영향이 바뀌면 장애 중에도 등급을 바꿉니다.",
  tags: ["PagerDuty", "Atlassian", "GitLab", "Alertmanager", "amtool", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/incident-severity/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/incident-severity/IncidentSeverityStory").then(
      (m) => m.IncidentSeverityStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/incident-severity/IncidentSeverityThumbnail").then(
      (m) => m.IncidentSeverityThumbnail,
    ),
  sources: [
    {
      fileName: "severity.ts",
      role: "TypeScript (an incident's level under PagerDuty's and Atlassian's published scales, the response each level sets off, and the higher level for an uncertain impact; the scenes and the recorded run classify with it)",
      language: "typescript",
      load: () => import("@/snippets/incident-severity/severity.ts?raw"),
    },
    {
      fileName: "severity.go",
      role: "Go (the PagerDuty level, the Alertmanager severity label and the receivers alertmanager.yml routes it to)",
      language: "go",
      load: () => import("@/snippets/incident-severity/severity.go?raw"),
    },
    {
      fileName: "alertmanager.yml",
      role: "Alertmanager routes by severity label: sev1 and sev2 page the incident commander and the service on-call, sev3 high urgency, sev4 low urgency, sev5 a ticket. Checked with amtool check-config and config routes test (Alertmanager v0.35.1); the routing key files and the ticket URL are placeholders",
      language: "config",
      load: () => import("@/snippets/incident-severity/alertmanager.yml?raw"),
    },
  ],
};
