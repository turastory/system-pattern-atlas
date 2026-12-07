import type { Pattern } from "@/entities/pattern/model/pattern";

export const gameDayPattern: Pattern = {
  slug: "game-day",
  name: "Game Day",
  nameKo: "게임 데이",
  aliases: [
    "GameDay",
    "DiRT",
    "disaster recovery testing",
    "wheel of misfortune",
    "disaster role playing",
    "장애 훈련",
    "장애 역할극",
  ],
  kind: "practice",
  category: "learn",
  summary: "장애를 일부러 만들어 실제 대응 팀이 절차대로 대응해 보고 빈틈을 찾습니다",
  description:
    "운영과 비슷한 환경에 장애를 일부러 만들고, 실제 장애를 맡을 팀이 평소 절차대로 대응해 보는 훈련입니다. 실험마다 알림이 언제 울리고 사용자가 얼마나 영향을 받을지 가설을 적고, 장애를 넣은 뒤 결과를 가설과 비교합니다. 실험을 멈추고 되돌릴 조건과 되돌리는 방법을 미리 정합니다. 찾은 빈틈은 고친 뒤 같은 실험을 다시 돌려 확인합니다. Amazon이 2000년대 초에 GameDay를 만들었고, Google은 같은 성격의 연례 훈련 DiRT를 운영합니다. AWS Well-Architected는 게임 데이를 정기적으로 하라고 권합니다.",
  tags: ["Amazon GameDay", "Google DiRT", "AWS Well-Architected", "Prometheus", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/game-day/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/game-day/GameDayStory").then((m) => m.GameDayStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/game-day/GameDayThumbnail").then((m) => m.GameDayThumbnail),
  sources: [
    {
      fileName: "gameDay.ts",
      role: "TypeScript (one experiment: hypothesis, injection, a check every second, the runbook step after the alert fires, an abort condition, and the verdict)",
      language: "typescript",
      load: () => import("@/snippets/game-day/gameDay.ts?raw"),
    },
    {
      fileName: "experiment.go",
      role: "Go (the same experiment runner with the probes passed in, so it drives docker kill in a lab or a fault-injection API)",
      language: "go",
      load: () => import("@/snippets/game-day/experiment.go?raw"),
    },
    {
      fileName: "alerts.yml",
      role: "Prometheus alert rules the recorded game day exercised, after the fix (ErrorRatioHigh for: 1m); alerts.test.yml next to it keeps the two-minute error burst as a promtool test, and the recorded run passed promtool check rules and promtool test rules",
      language: "config",
      load: () => import("@/snippets/game-day/alerts.yml?raw"),
    },
  ],
};
