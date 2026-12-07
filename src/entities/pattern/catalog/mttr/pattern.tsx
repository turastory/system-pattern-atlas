import type { Pattern } from "@/entities/pattern/model/pattern";

export const mttrPattern: Pattern = {
  slug: "mttr",
  name: "MTTR (Mean Time to Recovery)",
  nameKo: "평균 복구 시간",
  aliases: [
    "MTTR",
    "MTTD",
    "MTTA",
    "MTTM",
    "MTTx",
    "time to restore",
    "failed deployment recovery time",
    "평균 복구 시간",
    "평균 감지 시간",
  ],
  kind: "concept",
  category: "learn",
  summary:
    "장애가 난 뒤 복구까지 걸린 평균 시간으로, 장애마다 편차가 커서 추세 비교에는 잘 맞지 않습니다",
  description:
    "장애의 첫 영향부터 정상 동작으로 돌아올 때까지 걸린 시간을 여러 장애에서 평균 낸 값입니다. 감지(MTTD), 확인(MTTA), 완화(MTTM)까지의 시간도 같은 방식으로 재고, R이 repair, recovery, respond, resolve 중 무엇인지에 따라 숫자가 달라집니다. 장애 시간은 오른쪽으로 긴 꼬리를 가진 분포라서 긴 장애 하나가 평균을 크게 움직이고, 장애 수가 적어 아무것도 바뀌지 않아도 분기마다 크게 오르내립니다. 그래서 추세나 개선을 판단할 때는 바꾸려는 단계만 따로 재거나 SLO 같은 직접 지표를 봅니다.",
  tags: ["PostgreSQL", "TypeScript", "Go", "SQL"],
  loadGuide: () => import("@/entities/pattern/catalog/mttr/guide").then((m) => m.guide),
  loadStory: () => import("@/entities/pattern/catalog/mttr/MttrStory").then((m) => m.MttrStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/mttr/MttrThumbnail").then((m) => m.MttrThumbnail),
  sources: [
    {
      fileName: "incidentMetrics.ts",
      role: "TypeScript (which two timestamps each MTTx spans, mean beside median and p90, and the resampling check of how much a mean moves by chance; every number on the page came from it)",
      language: "typescript",
      load: () => import("@/snippets/mttr/incidentMetrics.ts?raw"),
    },
    {
      fileName: "metrics.go",
      role: "Go (the same definitions and summary over an incident log)",
      language: "go",
      load: () => import("@/snippets/mttr/metrics.go?raw"),
    },
    {
      fileName: "incident_metrics.sql",
      role: "PostgreSQL query the recorded runs ran with psql on postgres:17 over the generated log; every number matched the TypeScript",
      language: "config",
      load: () => import("@/snippets/mttr/incident_metrics.sql?raw"),
    },
  ],
};
