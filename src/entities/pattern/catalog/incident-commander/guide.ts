import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/incident-commander.tsv
// 기록한 실행: research/verify/incident-commander/run.sh (Node 24.21.0으로 돌린 모델 스윕, Docker 없음)
export const guide: PatternGuide = {
  origin:
    "미국 산불 대응에서 나온 ICS(Incident Command System)의 지휘관 역할입니다. 1970년대 캘리포니아의 지역, 주, 연방 기관이 함께 만든 FIRESCOPE에 ICS가 들어 있었고, 지금은 미국 NIMS의 일부입니다. Google SRE 책은 Google의 장애 관리 체계가 ICS를 바탕으로 한다고 적습니다.",
  whenToUse: [
    "두 번째 팀을 불러야 하는 장애일 때. Google SRE 책은 두 번째 팀이 필요하거나, 고객이 장애를 보거나, 한 시간 동안 집중해 분석해도 풀리지 않으면 장애로 선언하라고 합니다. Google SRE 워크북은 관리된 장애가 더 빨리 해결된다는 것이 Google의 경험이라고 적습니다.",
    "높은 등급의 장애일 때. PagerDuty는 SEV-1과 SEV-2를 주요 장애로 보고 지휘관을 호출합니다. GitLab은 S1 장애나 보안 장애에서 인시던트 매니저를 부르고, 등급이 S3에서 S1으로 오르면 incident.io가 당번, 인시던트 매니저, 커뮤니케이션 매니저를 자동으로 호출합니다.",
    "장애가 길어져 교대가 필요할 때. PagerDuty의 NTP 시계 어긋남 장애는 10시간 넘게 이어졌고, 당번 엔지니어와 지휘관을 4시간마다 바꿨습니다. 지휘관이 있어야 교대 때 상황과 지휘를 한 사람에게서 다음 사람으로 넘길 수 있습니다.",
  ],
  whenNotToUse: [
    "한 사람이 바로 끝낼 수 있는 작은 장애일 때. GitLab은 S4 장애에서 당번 한 사람이 지휘와 대응을 함께 맡습니다. PagerDuty도 모든 역할을 사람마다 따로 채우지 않고 장애 크기에 맞춰 늘리고 줄입니다.",
    "지휘관이 손을 놓을 수 없는 유일한 전문가일 때. 지휘관이 직접 고치면 전체 상황을 볼 사람이 없습니다. Google SRE 워크북은 지휘관이 지휘를 넘기고 운영 리드를 맡거나, 운영 리드를 다른 사람에게 맡길 수 있다고 적습니다.",
    "장애 중에 지휘관을 처음 정하려 할 때. 역할과 절차는 미리 정해 두어야 합니다. Google SRE 책은 장애 관리 절차를 참여자와 함께 미리 만들어 문서로 두고, 평소에도 써서 익숙하게 하라고 권합니다.",
  ],
  cases: [
    {
      title: "Google Kubernetes Engine, CreateCluster 장애",
      scenario:
        "첫 대응자 여럿이 서로 맞추지 않고 각자 조사하다가, 첫 호출 두 시간 뒤에 정식 대응 체계를 세웠습니다. 작업 문서를 열었던 시니어 SRE가 지휘를 넘겨받아 운영 리드와 커뮤니케이션 리드를 지정했습니다. 유럽의 클러스터 생성은 6시간 40분 동안 실패했습니다.",
      sourceLabel: "Google SRE Workbook: Incident Response, Case Study 2",
      sourceUrl: "https://sre.google/workbook/incident-response/",
    },
    {
      title: "PagerDuty, 내부 NTP 서버 시계 어긋남",
      scenario:
        "지휘관이 대응팀을 모아 전용 통화와 Slack 채널에 들게 했습니다. 장애는 10시간 넘게 이어졌고 고객 영향은 매우 작았습니다. 당번 엔지니어와 지휘관을 4시간마다 바꿔 쉬게 하고 새 아이디어를 들였습니다.",
      sourceLabel: "Google SRE Workbook: Incident Response, Case Study 4",
      sourceUrl: "https://sre.google/workbook/incident-response/",
    },
    {
      title: "PagerDuty 장애 대응 역할",
      scenario:
        "주요 장애마다 지휘관 한 명이 현재 상황의 단일 기준점이 되고, 복구 작업은 모두 맡깁니다. Deputy는 지휘관을 대신할 준비를 하고, Scribe는 타임라인을 남기며, Customer Liaison과 Internal Liaison은 고객과 내부 이해관계자를 맡습니다.",
      sourceLabel: "PagerDuty Incident Response Guide: Different Roles",
      sourceUrl: "https://docs.pagerduty.com/ops-guides/incident-response-guide/different-roles",
    },
    {
      title: "GitLab, 등급에 따라 나누는 역할",
      scenario:
        "작은 장애에서는 당번 한 사람이 여러 역할을 맡고, 등급이 높을수록 역할마다 사람을 따로 둡니다. 큰 장애에서 인시던트 매니저는 여러 채널에 걸친 소통을 커뮤니케이션 리드에게 맡깁니다.",
      sourceLabel: "GitLab Handbook: Incident Management",
      sourceUrl:
        "https://handbook.gitlab.com/handbook/engineering/infrastructure-platforms/incident-management/",
    },
  ],
  alternatives: [
    {
      name: "장애 등급",
      slug: "incident-severity",
      reason:
        "등급이 지휘관을 부를지 정합니다. PagerDuty는 SEV-2 이상에서 지휘관을 호출하고, 등급이 낮아도 조율이 필요하면 대응 절차를 시작할 수 있다고 적습니다.",
    },
    {
      name: "온콜",
      slug: "on-call",
      reason:
        "알림을 받은 당번이 먼저 대응을 시작합니다. GitLab에서 당번은 자동 알림의 첫 대응자이고, 작은 장애에서는 지휘까지 함께 맡습니다.",
    },
  ],
};
