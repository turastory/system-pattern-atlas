import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/game-day.tsv
// 기록한 실행: research/verify/game-day/run.sh (로컬 colima VM의 Go 서비스, nginx, Prometheus v3.8.0)
export const guide: PatternGuide = {
  origin:
    "Amazon이 2000년대 초에 만든 GameDay 프로그램에서 나온 이름입니다. 이 프로그램을 설계한 Jesse Robbins는 소방관 훈련 경험을 바탕으로 했습니다. Google은 같은 성격의 연례 훈련을 DiRT(Disaster Recovery Testing)라고 부릅니다.",
  whenToUse: [
    "대응 절차를 문서로만 두고 한 번도 돌려 보지 않았을 때. AWS Well-Architected는 절차를 문서로 두고 연습하지 않는 것을 흔한 안티 패턴으로 꼽습니다. Google DiRT를 운영한 Kripa Krishnan은 문서가 많다고 누가 그것을 쓰거나 쓴 대로 통한다는 뜻은 아니라고 적습니다.",
    "복구 설계를 새로 갖췄거나 크게 바꿨을 때. AWS는 게임 데이로 핵심 서비스가 기대한 시간 안에 복구되거나 확장되는지 확인한다고 적습니다. Krishnan은 시험하지 않은 재해 복구 계획은 계획이 아니라고 말합니다.",
    "대응할 사람과 팀이 함께 손을 맞춰 볼 일이 필요할 때. AWS는 게임 데이에 실제 장애 때와 같은 사람과 절차를 쓴다고 적습니다. Google DiRT는 평소 같이 일하지 않는 여러 팀이 함께 대응해야 하는 시험을 설계합니다.",
  ],
  whenNotToUse: [
    "되돌릴 계획 없이 운영 환경을 깨려 할 때. Krishnan은 모든 시험을 여러 분야 기술팀이 검토하고 되돌릴 계획을 붙이라고 합니다. 처음 해 보는 시험은 샌드박스에서 먼저 돌리면 영향을 가둘 수 있습니다.",
    "이미 버티지 못한다고 아는 서비스일 때. Google은 어떤 시험을 견디지 못한다고 이미 아는 서비스를 대상에서 뺍니다. 실패 조건을 이미 아는데 장애를 일으킬 이유가 없기 때문입니다.",
    "찾은 문제를 고칠 여력이 없을 때. Krishnan은 드러난 문제를 고치는 데 힘을 쓰지 않으면 시험은 거의 가치가 없다고 적습니다. AWS도 게임 데이에서 배운 것을 복구 절차에 반영하지 않는 것을 안티 패턴으로 꼽습니다.",
  ],
  cases: [
    {
      title: "Amazon GameDay, 데이터센터 전원 차단",
      scenario:
        "전사에 몇 달 전부터 데이터센터 하나가 통째로 사라지는 규모의 훈련을 알리고, 당일에는 예고 없이 시설의 전원을 내렸습니다. 사람들은 평소 장애 관리 절차대로 알림을 받고 대응했습니다. 이 훈련은 장애 대응에 필요한 모니터링까지 함께 꺼지는 잠재 결함을 드러내기도 했습니다.",
      sourceLabel: "ACM Queue: Resilience Engineering: Learning to Embrace Failure (2012)",
      sourceUrl: "https://queue.acm.org/detail.cfm?id=2371297",
    },
    {
      title: "Google DiRT, 꺼진 시설에 있던 호출 시스템",
      scenario:
        "데이터센터 하나를 내리는 시험에서 호출 인프라가 바로 그 시설에 있다는 것이 드러났습니다. 호출이 쌓이기만 하고 사람에게 가지 않았고, 시험을 되돌리자 수천 건이 한꺼번에 나가 실제 호출과 구분할 수 없었습니다. 이 문제는 고쳐졌습니다.",
      sourceLabel: "ACM Queue: Resilience Engineering: Learning to Embrace Failure (2012)",
      sourceUrl: "https://queue.acm.org/detail.cfm?id=2371297",
    },
    {
      title: "Google DiRT, 비상 연락 계획",
      scenario:
        "첫 DiRT에서 문서로 된 비상 연락 계획을 찾아 정해진 전화 회의에 들어온 사람은 한 명이었습니다. 다음 훈련에서는 100명 넘게 찾아왔고, 그때 회의 회선이 40명까지만 받는다는 것을 알았습니다.",
      sourceLabel: "ACM Queue: Weathering the Unexpected (Kripa Krishnan, 2012)",
      sourceUrl: "https://queue.acm.org/detail.cfm?id=2371516",
    },
    {
      title: 'Google Search SRE, "검색 클러스터를 태워 보자"',
      scenario:
        "정상 설정에서 출발해 병목 지점을 하나씩 일부러 약하게 만들고, 모니터링으로 위아래 서비스가 어떻게 반응하는지 봅니다. 손대기 전에 참가자들에게 시스템이 어떻게 반응할지 예상을 받고, 본 결과로 그 예상을 확인합니다. 분기마다 하며 매번 새 버그가 나옵니다.",
      sourceLabel: "Google SRE Book: Accelerating SREs to On-Call and Beyond",
      sourceUrl: "https://sre.google/sre-book/accelerating-sre-on-call/",
    },
  ],
  alternatives: [
    {
      name: "비난 없는 회고",
      slug: "blameless-postmortem",
      reason:
        "지난 장애의 회고가 훈련의 각본이 되고, 훈련에서 찾은 빈틈은 회고처럼 액션 아이템으로 남깁니다. Google SRE 책의 Wheel of Misfortune은 지난 회고를 역할을 나눠 재연합니다.",
    },
    {
      name: "재해 복구 전략",
      slug: "disaster-recovery-strategies",
      reason:
        "함께 씁니다. 복구 전략은 실제로 전환해 봐야 목표한 시간 안에 복구되는지 알 수 있습니다.",
    },
    {
      name: "카오스 엔지니어링",
      slug: "chaos-engineering",
      reason:
        "정해진 날의 훈련 대신 장애 주입을 계속 돌립니다. AWS Well-Architected는 카오스 엔지니어링(REL12-BP04)과 게임 데이(REL12-BP05)를 서로 다른 모범 사례로 둡니다.",
    },
    {
      name: "런북",
      slug: "runbook",
      reason:
        "훈련으로 런북이 실제로 통하는지 확인합니다. AWS는 게임 데이로 핵심 시스템이 런북 절차로 다뤄지는지 확인할 수 있다고 적습니다.",
    },
  ],
};
