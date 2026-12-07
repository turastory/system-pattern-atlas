import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/mttr.tsv
// 수치는 research/verify/mttr의 모델 결과입니다. 장애 기록은 시드를 고정한 모델로 만든 2년치
// 129건이고 실제 서비스의 데이터가 아닙니다(incidentMetrics.ts로 계산, postgres:17로 대조).
export const guide: PatternGuide = {
  whenToUse: [
    "장애 하나를 단계로 나눠 어디서 시간이 걸렸는지 볼 때. Štěpán Davidovič는 장애를 첫 영향, 감지, 완화, 복구 시점으로 나눕니다. 그리고 전체 MTTR 대신 감지까지 걸린 시간처럼 좁은 단계를 따로 재라고 권합니다.",
    "평균과 함께 중앙값과 백분위수를 볼 때. 이 시뮬레이션에서 2025년 3분기에 60시간짜리 장애 하나를 넣자 그 분기의 평균 복구 시간은 96.2분에서 304.7분이 됐고, 중앙값은 87.6분에서 88.0분이 됐습니다.",
    "무엇을 재는지 정의를 먼저 맞출 때. Atlassian은 MTTR의 R이 repair, recovery, respond, resolve 넷 중 하나일 수 있다고 적습니다. 이 시뮬레이션의 같은 129건에서 평균은 repair 113.7분, respond 117.7분, recovery 126.3분, resolve 5,980.7분이었습니다.",
  ],
  whenNotToUse: [
    "분기별 MTTR의 오르내림으로 대응이 나아졌는지 판단할 때. 이 시뮬레이션의 8개 분기는 모두 같은 분포에서 나왔는데도 분기 평균 복구 시간이 64.2분에서 304.7분까지 움직였습니다. 긴 장애를 넣은 분기를 빼도 64.2분에서 194.1분입니다.",
    "도구나 프로세스의 효과를 MTTR로 증명하려 할 때. Davidovič의 시뮬레이션에서 장애를 실제로 10% 줄여도 MTTR이 오히려 나빠 보인 경우가 회사에 따라 20%에서 40%였습니다. 이 시뮬레이션에서도 장애 120건을 반씩 나누면 10% 개선이 31.1%의 시행에서 나빠 보였습니다.",
    "서비스 신뢰성 전체를 숫자 하나로 나타내려 할 때. Davidovič는 같은 분포의 장애가 두 배로 늘어도 MTTR은 크게 변하지 않는다고 지적합니다. 신뢰성의 추세는 사용자가 겪는 품질을 직접 재는 SLI와 SLO로 봅니다.",
  ],
  cases: [
    {
      title: "Štěpán Davidovič, Incident Metrics in SRE (2021)",
      scenario:
        "세 인터넷 회사의 공개 장애 기록(798건, 350건, 2,186건)에서 장애 시간은 오른쪽으로 긴 꼬리를 가진 분포였습니다. 2019년 장애 수만큼을 반씩 나눠 한쪽만 10% 줄이는 몬테카를로 시뮬레이션에서, MTTR이 나빠 보인 경우가 회사 A 38%, B 40%, C 20%였습니다. 아무것도 바꾸지 않아도 회사 A에서는 19%의 경우에 MTTR이 30분 이상 좋아 보였습니다.",
      sourceLabel: "Google SRE: Incident Metrics in SRE",
      sourceUrl: "https://sre.google/resources/practices-and-processes/incident-metrics-in-sre/",
    },
    {
      title: "Google의 2019년 장애 데이터",
      scenario:
        "Google의 가장 심각한 장애 1년치를 반씩 나눠 같은 방법으로 보면, MTTR 차이의 90% 신뢰구간이 MTTR의 ±18%였습니다. 장애 수가 약 15배인 전체 주요 장애로 보면 -5.3%에서 +5.4%로 좁아졌습니다. Davidovič는 그만큼 여러 종류의 장애를 한꺼번에 줄여 줄 실제 개선을 알지 못한다고 적습니다.",
      sourceLabel: "Google SRE: Incident Metrics in SRE",
      sourceUrl: "https://sre.google/static/pdf/IncidentMeticsInSre.pdf",
    },
    {
      title: "DORA 지표의 이름 변경",
      scenario:
        "DORA는 2014년 조사부터 mean time to recover(MTTR)를 썼습니다. 2015년에는 이를 변경 실패율과 함께 안정성 지표로 묶었습니다. 2023년 보고서에서 이 지표를 failed deployment recovery time으로 바꾸고, 배포가 일으킨 장애에서 복구하는 시간만 세도록 좁혔습니다. 이전 정의는 데이터센터 장애 같은 외부 요인과 배포가 일으킨 실패를 구분하지 않았기 때문입니다.",
      sourceLabel: "DORA: A history of DORA's software delivery metrics",
      sourceUrl: "https://dora.dev/insights/dora-metrics-history/",
    },
    {
      title: "Atlassian의 MTTR 정의",
      scenario:
        "Atlassian은 MTTR을 mean time to repair, recovery, respond, resolve 네 가지로 구분해 설명합니다. recovery는 실패부터 완전히 동작할 때까지, respond는 알림부터, resolve는 재발 방지 작업까지 포함합니다. 팀이 MTTR을 재기 전에 어느 것을 뜻하는지 먼저 맞추라고 권합니다.",
      sourceLabel: "Atlassian: MTBF, MTTR, MTTA, MTTF",
      sourceUrl: "https://www.atlassian.com/incident-management/kpis/common-metrics",
    },
  ],
  alternatives: [
    {
      name: "SLI와 SLO",
      slug: "sli-slo",
      reason:
        "사용자가 겪는 품질을 직접 재고 목표와 비교합니다. Davidovič는 신뢰성이 나아지는지 묻는다면 장애 시간의 평균보다 이런 직접 지표를 보라고 권합니다.",
    },
    {
      name: "오류 예산",
      slug: "error-budget",
      reason:
        "SLO가 허용하는 실패의 양을 얼마나 썼는지로 봅니다. 장애가 몇 번이었는지와 각각 얼마나 길었는지가 한 숫자에 함께 들어갑니다.",
    },
    {
      name: "백분위수와 평균",
      slug: "percentiles",
      reason:
        "긴 꼬리를 가진 분포에서는 평균보다 중앙값과 상위 백분위수가 분포를 더 잘 보여 줍니다. 다만 Davidovič의 분석에서는 중앙값도 장애 수가 적으면 크게 흔들렸습니다.",
    },
    {
      name: "복구 목표 시간과 복구 시점",
      slug: "rto-rpo",
      reason:
        "RTO는 복구에 걸려도 되는 시간을 미리 정한 목표이고, MTTR은 지난 장애에서 실제로 걸린 시간의 평균입니다.",
    },
  ],
};
