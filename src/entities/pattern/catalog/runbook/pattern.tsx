import type { Pattern } from "@/entities/pattern/model/pattern";

export const runbookPattern: Pattern = {
  slug: "runbook",
  name: "Runbook",
  nameKo: "런북",
  aliases: [
    "run book",
    "playbook",
    "executable runbook",
    "runbook automation",
    "runbook_url",
    "운영 절차서",
  ],
  kind: "practice",
  category: "respond",
  summary: "자주 나는 장애의 확인과 조치 순서를 미리 적어 둡니다",
  description:
    "정해진 결과를 내려고 따르는 확인과 조치 단계를 적어 둔 문서입니다. AWS는 원하는 결과, 필요한 도구와 권한, 오류 처리와 에스컬레이션을 담고 버전 관리에 두라고 하며, 원인을 조사하는 playbook과 구분합니다. Prometheus 알림에 runbook_url annotation을 달면 당번이 알림에서 바로 런북을 엽니다. 시스템이 바뀌면 런북도 낡으므로, 단계마다 기대한 답을 확인하는 코드로 옮겨 돌리기도 합니다.",
  tags: ["Google SRE", "AWS", "Prometheus", "kube-prometheus", "GitLab", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/runbook/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/runbook/RunbookStory").then((m) => m.RunbookStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/runbook/RunbookThumbnail").then((m) => m.RunbookThumbnail),
  sources: [
    {
      fileName: "runbook.ts",
      role: "TypeScript (an executable runbook: steps with checks that stop at the first unexpected answer, and a PromQL check that treats an empty result as a failure; the recorded run ran this file)",
      language: "typescript",
      load: () => import("@/snippets/runbook/runbook.ts?raw"),
    },
    {
      fileName: "runbook.go",
      role: "Go (the same runner for a CLI or a bot, and the Prometheus answer check)",
      language: "go",
      load: () => import("@/snippets/runbook/runbook.go?raw"),
    },
    {
      fileName: "alerts.yml",
      role: "Prometheus alerting rules with runbook_url annotations; checked with promtool check rules and test rules (Prometheus 3.8.0), and loaded into Prometheus in the recorded run",
      language: "config",
      load: () => import("@/snippets/runbook/alerts.yml?raw"),
    },
  ],
};
