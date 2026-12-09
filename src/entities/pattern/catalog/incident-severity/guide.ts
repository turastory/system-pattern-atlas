import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/incident-severity.tsv
// 기록한 실행: research/verify/incident-severity/run.sh (Node 24.21.0, amtool v0.35.1, Docker 없음)
export const guide: PatternGuide = {
  whenToUse: [
    "장애마다 누구를 깨울지 매번 따지고 있을 때. Atlassian은 등급이 없는 팀이 큰 장애의 첫 몇 분을 얼마나 중요한지, 누가 맡을지 정하는 데 쓰기 쉽다고 적습니다. 등급마다 대응을 정해 두면 그 시간을 고치는 데 씁니다.",
    "장애 크기에 따라 대응 규모를 바꾸고 싶을 때. PagerDuty는 SEV-1과 SEV-2에서 지휘관을 호출하고, SEV-3은 서비스 팀 긴급 호출, SEV-4는 일반 호출, SEV-5는 티켓으로 처리합니다. 높은 등급일수록 더 위험한 조치도 감수할 수 있다고 적습니다.",
    "알림 도구가 등급으로 받는 사람과 긴급도를 정하게 하고 싶을 때. PagerDuty Dynamic Notifications는 critical과 error를 긴급 알림으로, warning과 info를 일반 알림으로 보냅니다. 기록한 실행에서 Alertmanager 라우팅은 sev1과 sev2를 지휘관 당번과 서비스 당번에게 함께 보냈습니다.",
  ],
  whenNotToUse: [
    "등급을 정하느라 대응이 늦어질 때. PagerDuty는 장애 중에 등급을 두고 다투지 말고 높은 쪽으로 대응한 뒤 회고에서 다시 보라고 합니다.",
    "등급만으로 처리 순서를 정하려 할 때. Atlassian은 심각도가 영향을, 우선순위가 긴급도를 재며 둘이 어긋날 수 있다고 설명합니다. 홈페이지 제목의 오타는 심각도가 낮아도 우선순위가 높을 수 있습니다.",
    "알림 하나의 severity를 장애 등급으로 그대로 쓰려 할 때. GitLab은 한 장애가 여러 severity의 알림을 낼 수 있고, 장애 등급은 영향 정의로 정한다고 적습니다.",
  ],
  cases: [
    {
      title: "PagerDuty, SEV-1부터 SEV-5",
      scenario:
        "다섯 단계를 두고 SEV-3보다 높으면 주요 장애로 봅니다. SEV-1과 SEV-2는 지휘관을 호출하고, SEV-3은 서비스 팀 긴급 호출, SEV-4는 일반 호출, SEV-5는 JIRA 티켓입니다. 공개한 표는 내부 정의를 일반화한 것이고, 자기 기준표는 영향받은 사용자 비율처럼 지표로 정하라고 권합니다.",
      sourceLabel: "PagerDuty Incident Response Guide: Severity Levels",
      sourceUrl: "https://docs.pagerduty.com/ops-guides/incident-response-guide/severity-levels",
    },
    {
      title: "Atlassian, 3단계 기준표",
      scenario:
        "SEV 1은 모든 고객의 서비스 중단, 기밀 유출, 고객 데이터 유실이고, SEV 2는 일부 고객의 서비스 중단이나 핵심 기능의 큰 손상입니다. SEV 3은 업무 시간에 담당 팀이 처리하고, SEV 1과 2는 시간에 상관없이 당번을 호출합니다.",
      sourceLabel: "Atlassian: Understanding incident severity levels",
      sourceUrl: "https://www.atlassian.com/incident-management/kpis/severity-levels",
    },
    {
      title: "GitLab, S1부터 S4",
      scenario:
        "등급은 장애 초기에 그때 아는 정보로 정하고, 정보가 늘면 조정합니다. 확실하지 않은데 고객 영향이 크면 S1이나 S2를 고르고, 당번은 S1과 S2에서만 자동으로 호출됩니다. S1과 S2 장애는 모두 사후 검토를 합니다.",
      sourceLabel: "GitLab Handbook: Incident Management",
      sourceUrl:
        "https://handbook.gitlab.com/handbook/engineering/infrastructure-platforms/incident-management/",
    },
    {
      title: "PagerDuty Dynamic Notifications",
      scenario:
        "알림의 severity가 장애의 긴급도를 정합니다. critical과 error는 긴급 알림 규칙을 쓰고 응답이 없으면 에스컬레이션하며, warning과 info는 에스컬레이션하지 않습니다. 알림의 severity가 warning에서 critical로 바뀌면 장애의 긴급도도 일반에서 긴급으로 바뀝니다.",
      sourceLabel: "PagerDuty Docs: Dynamic Notifications",
      sourceUrl: "https://docs.pagerduty.com/incident-management/incidents/dynamic-notifications",
    },
  ],
  alternatives: [
    {
      name: "인시던트 지휘관",
      slug: "incident-commander",
      reason:
        "높은 등급에서 대응을 지휘할 사람을 부릅니다. 등급은 대응의 크기를 정하고, 지휘관은 그 대응을 이끕니다.",
    },
    {
      name: "비난 없는 회고",
      slug: "blameless-postmortem",
      reason:
        "일정 등급 이상의 장애에 회고를 붙입니다. GitLab은 S1과 S2 장애마다 사후 검토를 요구합니다.",
    },
  ],
};
