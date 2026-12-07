import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/on-call.tsv
// 기록한 실행: research/verify/on-call/run.sh (Alertmanager v0.35.1, amtool v0.35.1, promtool 3.8.0)
export const guide: PatternGuide = {
  whenToUse: [
    "몇 분 안에 대응해야 하는 서비스일 때. Google SRE 책은 사용자 대면이거나 시간이 급한 서비스의 대응 시간으로 5분, 덜 급한 시스템에 30분을 흔한 값으로 듭니다. 이 시간 안에 운영 환경을 다룰 수 있는 사람이 늘 한 명 있어야 합니다.",
    "근무 시간 밖에도 사람의 조치가 필요할 때. GitLab의 신뢰성 엔지니어와 매니저는 장애에 바로 대응하려고 24시간 당번을 맡습니다. PagerDuty는 바로 사람이 조치해야 하는 알림을 하루 24시간, 1년 내내 높은 우선순위 알림으로 보냅니다.",
    "알림이 사람의 조치를 요구할 때. PagerDuty는 사람이 무언가 해야 하는 것만 알림으로 보고, 나머지는 사람을 깨우지 않는 통지로 둡니다. Google SRE 책도 호출하는 알림은 모두 조치할 수 있어야 한다고 적습니다.",
  ],
  whenNotToUse: [
    "조치할 일이 없는 알림을 받게 하려 할 때. 그런 알림이 주는 피로 때문에 심각한 알림도 덜 주의 깊게 다루게 된다고 Google SRE 책은 적습니다. 통지는 사람을 부르지 않는 경로로 보냅니다.",
    "교대마다 호출이 예산을 넘을 때. Google SRE 책은 12시간 교대에 장애 2건을 상한으로 둡니다. 넘는다면 당번을 늘리기 전에 알림과 시스템을 고칩니다. Google SRE 워크북도 교대당 장애 2건을 목표로 두고, 호출 부하가 너무 높으면 바로잡는 조치를 하라고 적습니다.",
    "24시간 당번을 채울 사람이 모자랄 때. Google SRE 책은 1차와 2차를 두는 24시간 당번에 한 사이트면 최소 8명, 두 사이트면 사이트마다 6명을 둡니다. 한 사이트 8명은 한 사람이 한 달에 한 주씩 당번을 서는 수로, 당번 시간 25% 규칙에서 나옵니다.",
  ],
  cases: [
    {
      title: "Google SRE, 두 사이트의 팔로 더 선 당번",
      scenario:
        "시간대가 다른 두 사이트가 각자 낮을 맡아 밤 근무를 없앱니다. 1차와 2차 당번을 두면 한 사이트 팀은 최소 8명, 두 사이트 팀은 사이트마다 6명이 필요하고, 당번은 SRE 시간의 25%를 넘지 않게 합니다.",
      sourceLabel: "Google SRE Book: Being On-Call",
      sourceUrl: "https://sre.google/sre-book/being-on-call/",
    },
    {
      title: "Google, 석 달 만에 당번을 넘겨받은 새 SRE 팀",
      scenario:
        "마운틴뷰에 새로 꾸린 7명의 SRE 팀이 커클랜드 팀이 맡던 서비스 세 개의 당번을 석 달 안에 넘겨받았습니다. 두 달째부터 팀원 세 명이 기존 팀의 당번을 따라다녔고, 석 달째에 1차 당번을 맡으면서 커클랜드 SRE가 백업을 섰습니다. 교대마다 이전 당번의 인계를 읽고, 끝날 때 다음 당번에게 인계 메일을 보냅니다.",
      sourceLabel: "Google SRE Workbook: On-Call",
      sourceUrl: "https://sre.google/workbook/on-call/",
    },
    {
      title: "Evernote, SLO로 다시 정한 호출",
      scenario:
        "호출할 일을 원칙에서 다시 정하고 그 원칙을 SLO로 적었으며, API 응답성 같은 상위 지표에 집중했습니다. 당번 기간에는 당번 엔지니어를 프로젝트 일에서 뺐습니다.",
      sourceLabel: "Google SRE Workbook: On-Call",
      sourceUrl: "https://sre.google/workbook/on-call/",
    },
    {
      title: "PagerDuty의 당번 규칙",
      scenario:
        "1차 당번 다음에 바로 이어지는 백업 일정을 늘 두고, 응답이 없을 때 넘기는 시간을 5분으로 권합니다. 당번을 넘길 때는 다음 당번에게 생길 만한 문제를 짧게 요약해 줍니다.",
      sourceLabel: "PagerDuty Incident Response Guide: Being On-Call",
      sourceUrl: "https://docs.pagerduty.com/ops-guides/incident-response-guide/being-oncall",
    },
  ],
  alternatives: [
    {
      name: "증상 기반 알림",
      slug: "symptom-based-alerting",
      reason:
        "사용자 영향이 있을 때만 호출해 당번의 불필요한 호출을 줄입니다. Google SRE 워크북은 SLO와 증상 기반 알림을 쓰는 팀이라면 호출을 받았다고 기준을 느슨하게 하는 것은 대개 맞지 않다고 적습니다.",
    },
    {
      name: "런북",
      slug: "runbook",
      reason:
        "당번이 낯선 알림을 받아도 정해진 확인과 조치 순서를 따를 수 있습니다. PagerDuty는 해결 단계나 런북 링크가 없는 알림은 쓸모없다고 적습니다.",
    },
    {
      name: "인시던트 지휘관",
      slug: "incident-commander",
      reason:
        "알림을 받은 당번이 먼저 대응하고, 큰 장애에서는 지휘관을 세워 역할을 나눕니다. PagerDuty의 장시간 장애에서는 당번과 지휘관을 4시간마다 바꿨습니다.",
    },
  ],
};
