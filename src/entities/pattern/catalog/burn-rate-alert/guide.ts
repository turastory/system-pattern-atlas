import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/burn-rate-alert.tsv
// 수치는 research/verify/burn-rate-alert에서 한 머신으로 기록한 로컬 실행입니다
// (요청 수는 시드를 고정해 생성, Prometheus 3.8.0에 채워 넣고 알림 식을 15초마다 평가).
export const guide: PatternGuide = {
  origin:
    "Google SRE Workbook의 5장 Alerting on SLOs가 SLO를 알림으로 바꾸는 여섯 방식을 차례로 견주고, 마지막인 다중 창, 다중 소진율 알림을 SLO를 지키는 데 가장 알맞은 방식으로 권합니다.",
  whenToUse: [
    "SLO를 정했고 알림을 그 SLO에 맞추려 할 때. Workbook은 알림을 예산의 의미 있는 몫을 쓴 사건에만 걸면 정밀도가 좋다고 적습니다. 기록한 로컬 실행에서 다중 창 규칙은 예산을 13.86%와 9.03% 쓴 두 사례에만 울렸고, SLO 안에서 0.09%가 24시간 실패한 사례와 3분 스파이크에는 울리지 않았습니다.",
    "빠른 장애와 느린 누수를 모두 잡아야 할 때. 1시간 소진율 14.4와 6시간 소진율 6을 함께 겁니다. 기록한 로컬 실행에서 30분 동안 20%가 실패한 장애는 4분 15초, 8시간 동안 0.8%가 실패한 누수는 4시간 24분 45초 뒤에 페이지가 울렸습니다.",
    "문제가 끝난 뒤 알림이 빨리 멈춰야 할 때. 긴 창마다 1/12 길이의 짧은 창을 붙입니다. 기록한 로컬 실행에서 1시간 창만 쓴 알림은 장애가 끝나고 55분 45초 동안 울렸고, 5분 창을 붙인 쌍은 4분 30초 뒤에 멈췄습니다.",
  ],
  whenNotToUse: [
    "트래픽이 아주 적은 서비스일 때. Workbook은 시간당 10건을 받는 시스템에서 실패 한 건이 1시간 오류율 10%, 99.9% SLO에서 소진율 1,000이 되어 곧바로 페이지가 간다고 적습니다. 인공 트래픽을 만들거나 여러 서비스를 묶어 신호를 보탭니다.",
    "가용성 목표가 아주 높을 때. Workbook은 월 99.999% 목표에서 전면 장애가 26초 만에 예산을 다 쓴다고 적습니다. 알림이 울리기 전에 예산이 끝나므로, 이 수준은 시스템 설계로 지켜야 한다고 합니다.",
    "목표가 낮거나 예산 기간이 길 때. Workbook은 90% 목표에서는 전면 장애도 한 시간에 예산의 1.4%만 써서 2% 알림이 울릴 수 없다고 적습니다. 기간이 길면 알림 매개변수를 다시 맞춰야 합니다.",
  ],
  cases: [
    {
      title: "Google SRE Workbook: 다중 창, 다중 소진율 알림",
      scenario:
        "99.9% SLO를 예로 여섯 방식을 정밀도, 재현율, 탐지 시간, 재설정 시간으로 견줍니다. 1시간과 5분 창의 소진율 14.4, 6시간과 30분 창의 소진율 6을 페이지로, 3일과 6시간 창의 소진율 1을 티켓으로 권합니다. Prometheus 규칙 예시를 함께 싣습니다.",
      sourceLabel: "Google SRE Workbook: Alerting on SLOs",
      sourceUrl: "https://sre.google/workbook/alerting-on-slos/",
    },
    {
      title: "Google Cloud Monitoring: 소진율 알림 정책",
      scenario:
        "SLO마다 소진율을 select_slo_burn_rate로 읽어 알림 정책을 겁니다. 빠른 소진은 기준의 10배와 1시간이나 2시간 창, 느린 소진은 2배와 24시간 창에서 시작하라고 권합니다.",
      sourceLabel: "Google Cloud: Alerting on your burn rate",
      sourceUrl:
        "https://docs.cloud.google.com/stackdriver/docs/solutions/slo-monitoring/alerting-on-budget-burn-rate",
    },
    {
      title: "Sloth: SLO에서 Prometheus 규칙 생성",
      scenario:
        "SLO 정의에서 여러 창의 SLI 기록 규칙과 다중 창, 다중 소진율 알림 규칙(페이지와 경고)을 만들어 줍니다. Google의 SLO 구현과 다중 창, 다중 소진율 알림 틀을 따른다고 적습니다.",
      sourceLabel: "GitHub: slok/sloth",
      sourceUrl: "https://github.com/slok/sloth",
    },
    {
      title: "Pyrra: SLO 객체에서 소진율 규칙 생성",
      scenario:
        "SLO 객체를 감시하다 SLO마다 소진율 기록 규칙을 만들고, 심각도가 다른 다중 소진율 알림 네 개를 만듭니다. README의 예시 SLO는 3분부터 2일까지 창의 소진율을 기록합니다.",
      sourceLabel: "GitHub: pyrra-dev/pyrra",
      sourceUrl: "https://github.com/prometheus-community/pyrra",
    },
  ],
  alternatives: [
    {
      name: "증상 기반 알림",
      slug: "symptom-based-alerting",
      reason:
        "원인이 아니라 사용자가 겪는 오류와 지연에 알립니다. 소진율 알림은 그 오류율을 SLO 기준으로 구체화한 방식입니다.",
    },
    {
      name: "오류 예산",
      slug: "error-budget",
      reason: "소진율 알림이 쓰는 기준입니다. 예산이 얼마나 남았는지로 출시 속도를 정합니다.",
    },
    {
      name: "SLI와 SLO",
      slug: "sli-slo",
      reason: "무엇을 좋은 요청으로 셀지와 목표 값을 정합니다. 소진율은 이 목표에서 나옵니다.",
    },
    {
      name: "네 가지 황금 신호",
      slug: "golden-signals",
      reason:
        "지연과 오류에 고정 임계값으로 알리는 출발점입니다. SLO가 생기면 오류 알림을 소진율로 바꿀 수 있습니다.",
    },
  ],
};
