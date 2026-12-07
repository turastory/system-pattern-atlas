import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/runbook.tsv
// 기록한 실행: research/verify/runbook/run.sh (Prometheus 3.8.0, golang:1.26, debian:trixie-slim)
export const guide: PatternGuide = {
  origin:
    "AWS Well-Architected는 런북이 항공 초기부터 운영에 쓰였다고 적습니다. Google SRE 책은 같은 일을 playbook이라 부르고, AWS는 정해진 결과를 내는 절차를 runbook, 원인을 조사하는 절차를 playbook으로 나눕니다.",
  whenToUse: [
    "같은 알림에 매번 같은 확인과 조치를 할 때. AWS는 어느 정도 주기적으로 하고 단계가 적으며 실패해도 영향이 작은 절차부터 런북으로 쓰라고 합니다. 원인이 알려진 장애라면 조사 절차가 원인을 찾은 뒤 런북으로 고칩니다.",
    "당번이 낯선 시스템의 알림을 받을 때. GitLab의 런북 저장소는 당번을 시작하는 엔지니어를 위한 안내이고, 알림마다 맞는 런북을 가리켜야 한다고 적습니다. AWS는 런북이 있으면 새 팀원이 더 빨리 일을 맡는다고 적습니다.",
    "사람마다 같은 절차를 다르게 할 때. AWS는 같은 절차를 팀원마다 다른 단계와 결과로 하는 것과 기억에 기대는 것을 안티패턴으로 꼽습니다. 런북은 누가 하든 같은 결과를 내는 것이 목적입니다.",
  ],
  whenNotToUse: [
    "원인을 모르는 새 장애를 조사할 때. AWS는 이런 일에 playbook을 씁니다. playbook은 영향 범위와 근본 원인을 찾는 단계이고, 원인을 찾으면 그 원인을 고치는 런북을 가리킵니다.",
    "고칠 사람이 없는 문서로 둘 때. AWS는 시스템 변경과 어긋난 런북을 안티패턴으로 꼽고, 변경 관리의 일부로 고치라고 합니다. 이 항목의 기록에서 이름이 바뀐 지표를 묻는 런북을 따른 스크립트 당번은 빈 결과를 0으로 읽는다는 가정 아래 알림을 오경보로 닫았습니다.",
    "매번 같은 명령만 치는 단계일 때. Google SRE 워크북은 알림마다 같은 명령을 정해진 순서로 친다면 자동화하라고 권합니다. 문서로 남길 것은 사람이 판단해야 하는 부분입니다.",
  ],
  cases: [
    {
      title: "kube-prometheus, 알림마다 단 runbook_url",
      scenario:
        "kube-prometheus가 배포하는 알림 규칙은 알림마다 runbook_url annotation으로 runbooks.prometheus-operator.dev의 문서를 가리킵니다. 문서는 의미, 영향, 진단, 완화 순서로 씁니다.",
      sourceLabel: "kube-prometheus: kubeStateMetrics-prometheusRule.yaml",
      sourceUrl:
        "https://github.com/prometheus-operator/kube-prometheus/blob/main/manifests/kubeStateMetrics-prometheusRule.yaml",
    },
    {
      title: "GitLab 인프라 런북 저장소",
      scenario:
        "24시간 당번을 맡는 GitLab 인프라 신뢰성 엔지니어를 위한 런북 모음입니다. 알림마다 맞는 런북을 가리켜야 하고, 런북은 증상, 사전 확인, 해결, 사후 확인, 롤백 순서로 씁니다.",
      sourceLabel: "GitLab: runbooks README",
      sourceUrl: "https://gitlab.com/gitlab-com/runbooks",
    },
    {
      title: "AWS Systems Manager Automation 런북",
      scenario:
        "텍스트 런북을 워크로드에 돌릴 수 있는 자동화로 바꾸고, 이벤트에 반응해 돌게 합니다. AWS는 짧고 자주 쓰는 런북부터 자동화하라고 권합니다.",
      sourceLabel: "AWS Well-Architected OPS07-BP03: Use runbooks to perform procedures",
      sourceUrl:
        "https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_use_runbooks.html",
    },
    {
      title: "Google SRE, playbook과 MTTR",
      scenario:
        "모범 절차를 미리 생각해 playbook에 적어 두면 즉흥으로 대응할 때보다 MTTR이 대략 3배 나아진다고 적습니다. 다재다능한 영웅 당번도 일은 하지만 playbook을 갖춘 당번이 훨씬 낫다고 적고, playbook이 즉석에서 생각할 줄 아는 엔지니어를 대신하지는 않는다고 덧붙입니다.",
      sourceLabel: "Google SRE Book: Introduction",
      sourceUrl: "https://sre.google/sre-book/introduction/",
    },
  ],
  alternatives: [
    {
      name: "온콜",
      slug: "on-call",
      reason:
        "런북을 펴는 사람이 당번입니다. 당번이 낯선 시스템의 알림을 받아도 정해진 확인과 조치 순서를 따를 수 있습니다.",
    },
    {
      name: "증상 기반 알림",
      slug: "symptom-based-alerting",
      reason:
        "사람을 부르는 알림마다 런북이 있어야 합니다. PagerDuty는 해결 단계나 런북 링크가 없는 알림은 쓸모없다고 적습니다.",
    },
  ],
};
