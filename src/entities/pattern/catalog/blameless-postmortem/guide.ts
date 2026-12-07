import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/blameless-postmortem.tsv
// 기록한 실행: research/verify/blameless-postmortem/run.sh (게임 데이 실험실의 장애 하나와, 그 로그로 만든 회고)
export const guide: PatternGuide = {
  origin:
    "Google SRE 책은 비난 없는 문화가 실수 하나가 목숨을 앗을 수 있는 의료와 항공 분야에서 나왔다고 적습니다. Etsy의 John Allspaw는 2012년 글에서 비난 없는 회고를 안전과 책임의 균형을 잡는 Just Culture의 일부로 설명했습니다.",
  whenToUse: [
    "사용자에게 보인 장애나 데이터 손실이 났을 때. Google SRE 책은 일정 수준을 넘는 사용자 영향, 모든 종류의 데이터 손실, 롤백 같은 당번 개입, 기준을 넘는 해결 시간, 모니터링 실패를 흔한 작성 기준으로 꼽습니다. 기준은 장애 전에 정해 둡니다.",
    "같은 장애가 되풀이될 때. Google SRE 워크북은 비슷한 장애가 다시 나면 액션 아이템이 너무 늦게 닫히는지, 처음부터 옳은 항목을 잡았는지 물으라고 합니다.",
    "장애에 손댄 사람의 자세한 이야기가 있어야 원인을 알 수 있을 때. Allspaw는 혼날 것이라 생각하는 엔지니어는 필요한 내용을 말하지 않고, 그러면 장애가 거의 반드시 되풀이된다고 적습니다.",
  ],
  whenNotToUse: [
    "작성 기준에 못 미치는 작은 일마다 쓰려 할 때. Google SRE 책은 회고에 시간과 노력이 들기 때문에 쓸 때를 신중히 고른다고 적습니다.",
    "쓴 뒤 액션 아이템을 처리할 시간이 없을 때. Google SRE 워크북은 바쁜 팀일수록 회고의 질이 떨어지고, 항목이 빠진 회고는 재발 가능성을 크게 높인다고 적습니다. 쓰기만 보상하고 닫기를 보상하지 않으면 닫히지 않는 회고가 쌓입니다.",
    "회고로 개인을 평가하려 할 때. 워크북은 회고에서 개인을 짚으면 사람들이 공개적으로 망신당할까 봐 위험을 피하고, 재발을 막는 데 필요한 사실을 숨길 수 있다고 적습니다. Google SRE 책도 회고를 자주 쓰는 사람이나 팀에 낙인을 찍지 말라고 합니다.",
  ],
  cases: [
    {
      title: "Google, 위성 랙 전체가 디스크 삭제로 보내진 장애",
      scenario:
        "랙 하나를 폐기하는 자동화를 다시 실행하자 입력 검증 버그로 전 세계 위성 장비가 모두 디스크 삭제 대상이 됐습니다. 워크북은 같은 장애를 한 사람을 탓하며 쓴 나쁜 회고와 실제 회고를 나란히 보여 줍니다. 실제 회고는 시스템의 빈틈에 집중하고 액션 아이템마다 담당자, 우선순위, 추적 버그를 두었습니다. 3년 뒤 비슷한 장애가 났을 때 그 항목들 덕에 영향 범위가 크게 줄었습니다.",
      sourceLabel: "Google SRE Workbook: Postmortem Culture: Learning from Failure",
      sourceUrl: "https://sre.google/workbook/postmortem-culture/",
    },
    {
      title: "Google TGIF, The Art of the Postmortem",
      scenario:
        "2014년 전사 회의에서 SRE 한 명이 자신이 배포한 변경으로 중요한 서비스가 4분 동안 멈춘 일을 이야기했습니다. 그는 바로 롤백해 장애를 4분에서 끝냈고, 동료 보너스 두 건과 창업자들을 포함한 청중의 박수를 받았습니다.",
      sourceLabel: "Google SRE Book: Postmortem Culture: Learning from Failure",
      sourceUrl: "https://sre.google/sre-book/postmortem-culture/",
    },
    {
      title: "Etsy, 비난 없는 회고와 Just Culture",
      scenario:
        "장애에 관련된 엔지니어가 언제 무엇을 했고, 무엇을 봤고, 무엇을 예상하고 가정했는지 처벌 걱정 없이 자세히 말하게 합니다. 실수한 사람이 나머지 조직에 같은 실수를 피하는 법을 알려 주는 전문가가 되게 합니다.",
      sourceLabel: "Etsy Code as Craft: Blameless PostMortems and a Just Culture (2012)",
      sourceUrl: "https://www.etsy.com/codeascraft/blameless-postmortems",
    },
    {
      title: "Google, 회고 저장소와 액션 아이템 추적",
      scenario:
        "2009년부터 쌓인 수천 건의 회고를 한 도구에 모으고, 액션 아이템은 중앙 버그 시스템에 올려 닫힘을 지켜봅니다. 한 해 두 번 FixIt 주간을 열어 회고 액션 아이템을 가장 많이 닫은 사람에게 작은 상을 줍니다.",
      sourceLabel: "Google SRE Workbook: Postmortem Culture: Learning from Failure",
      sourceUrl: "https://sre.google/workbook/postmortem-culture/",
    },
  ],
  alternatives: [
    {
      name: "장애 등급",
      slug: "incident-severity",
      reason:
        "회고를 쓸 장애를 미리 정한 기준으로 고릅니다. Google SRE 책은 회고 기준을 장애 전에 정해 두어야 누구나 언제 회고가 필요한지 안다고 적습니다.",
    },
    {
      name: "원인보다 완화 먼저",
      slug: "mitigate-first",
      reason:
        "장애 중에는 피해부터 멈추고, 원인 분석은 회고로 미룹니다. Google SRE 워크북은 먼저 영향을 멈추고 그다음 원인을 찾는 것이 Google의 목표라고 적습니다.",
    },
    {
      name: "게임 데이",
      slug: "game-day",
      reason:
        "지난 회고를 훈련의 각본으로 씁니다. Google SRE 책의 Wheel of Misfortune은 지난 회고를 역할을 나눠 재연하고, 원래 지휘관이 참석해 실제처럼 만듭니다.",
    },
  ],
};
