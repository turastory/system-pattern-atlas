import type { Pattern } from "@/entities/pattern/model/pattern";

export const onCallPattern: Pattern = {
  slug: "on-call",
  name: "On-call",
  nameKo: "온콜",
  aliases: [
    "on call",
    "on-call rotation",
    "pager duty",
    "primary and secondary on-call",
    "follow the sun",
    "pager budget",
    "당번",
    "온콜 로테이션",
  ],
  kind: "practice",
  category: "respond",
  summary:
    "정해진 기간 동안 알림을 받고 정해진 시간 안에 장애 대응을 시작하는 당번을 돌아가며 맡습니다",
  description:
    "운영 환경을 몇 분 안에 다룰 수 있는 사람을 늘 한 명 정해 두고, 그 역할을 정해진 순서로 넘기는 방식입니다. Google SRE 책은 사용자 대면 서비스에 5분, 덜 급한 시스템에 30분을 흔한 대응 시간으로 들고, 12시간 교대에 장애 2건을 상한으로 둡니다. 호출을 예산 안에 두려면 알림을 묶고, 잠깐 맞은 조건은 기다렸다 보내고, 사람이 조치할 일에만 호출합니다. 밤 호출은 시간대가 다른 두 사이트가 각자 낮을 맡는 팔로 더 선 로테이션으로 없앨 수 있지만 그만큼 사람이 더 필요합니다.",
  tags: ["Google SRE", "PagerDuty", "Alertmanager", "Prometheus", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/on-call/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/on-call/OnCallStory").then((m) => m.OnCallStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/on-call/OnCallThumbnail").then((m) => m.OnCallThumbnail),
  sources: [
    {
      fileName: "oncall.ts",
      role: "TypeScript (which alerts become pages under for, group_by and an inhibit rule, who holds the pager on a 24x7 or follow-the-sun rotation, and the page load per 12-hour shift; the scenes run this file)",
      language: "typescript",
      load: () => import("@/snippets/on-call/oncall.ts?raw"),
    },
    {
      fileName: "rotation.go",
      role: "Go (who is on call at a moment in each site's time zone, night check, and the shifts over the page budget)",
      language: "go",
      load: () => import("@/snippets/on-call/rotation.go?raw"),
    },
    {
      fileName: "alertmanager.yml",
      role: "Alertmanager (group_by, an inhibit rule for ServiceDown, and follow-the-sun routes with active_time_intervals; checked with amtool and run on Alertmanager v0.35.1)",
      language: "config",
      load: () => import("@/snippets/on-call/alertmanager.yml?raw"),
    },
  ],
};
