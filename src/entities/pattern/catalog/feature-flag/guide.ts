import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/feature-flag.tsv
// 수치는 research/verify/feature-flag에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (이 페이지의 Go Client를 쓰는 서비스, Go 플래그 서비스, flagd v0.19.0).
export const guide: PatternGuide = {
  origin:
    "Pete Hodgson이 martinfowler.com에 쓴 글의 제목은 Feature Toggles (aka Feature Flags)입니다. 2009년 Flickr는 환경마다 기능을 제한하는 스위치를 flag, 사용자마다 기능을 켜고 끄는 스위치를 flipper라 불렀습니다.",
  whenToUse: [
    "미완성 기능을 메인 브랜치에 합쳐 배포해야 할 때. Hodgson은 릴리스 토글을 지속적 전달을 하는 팀이 트렁크 기반 개발을 하게 해 주는 플래그로 설명하고, 이것을 배포와 릴리스를 나누는 원칙과 연결합니다. 2009년 Flickr는 브랜치 없이 모든 코드를 head에 넣고 하루에 여러 번 운영에 배포했습니다.",
    "문제가 생긴 기능을 배포 없이 꺼야 할 때. Hodgson은 운영자가 비핵심 기능을 줄이는 장기 토글을 킬 스위치라 부릅니다. 기록한 로컬 실행에서 플래그를 끄고 약 0.1초 뒤부터 실패하던 새 경로 대신 옛 경로가 답했고, 서비스 프로세스는 그대로였습니다.",
    "새 기능을 일부 사용자에게 먼저 열 때. LaunchDarkly는 컨텍스트 키와 플래그 키, 솔트의 해시로 컨텍스트를 버킷에 나누고, 비율을 올리면 버킷을 더할 뿐입니다. 기록한 로컬 실행에서 사용자 1만 명에 비율을 5, 20, 50%로 올리자 502, 1,930, 4,972명이 켜졌고 이미 켜진 사용자는 한 명도 빠지지 않았습니다.",
  ],
  whenNotToUse: [
    "다 쓴 플래그를 지우지 않고 남겨 둘 때. Hodgson은 토글을 유지 비용이 드는 재고로 보고 필요 없어진 플래그를 적극적으로 지우라고 합니다. 2012년 Knight Capital은 안 쓰던 Power Peg 코드를 켜던 플래그를 새 기능에 다시 썼고, 새 코드가 빠진 서버 한 대에서 옛 코드가 켜져 약 45분 동안 4억 6천만 달러 넘는 손실을 냈습니다.",
    "사용자를 가를 안정된 키가 없을 때. Unleash는 userId나 sessionId가 없으면 무작위 수를 쓰고 스티키니스를 보장하지 않습니다. 기록한 로컬 실행에서 요청마다 비율대로 무작위로 정하자 사용자 200명 중 125명이 다섯 번의 요청에서 옛 기능과 새 기능을 모두 봤습니다.",
    "요청마다 원격 플래그 서비스에 물어야 할 때. 평가가 네트워크 호출이 되고, 그 서비스가 죽으면 코드는 기본값으로 돕니다. 기록한 로컬 실행에서 원격 평가의 중앙값은 16.4ms였고, 플래그 서비스를 죽이자 새 기능을 받던 사용자가 모두 옛 기능으로 돌아갔습니다. Unleash와 LaunchDarkly의 서버 SDK는 규칙을 받아 프로세스 안에서 평가합니다.",
  ],
  cases: [
    {
      title: "Knight Capital (2012)",
      scenario:
        "NYSE의 새 프로그램용 코드는 안 쓰던 Power Peg 코드를 대체할 예정이었고, 그 코드를 켜던 플래그를 다시 썼습니다. 여덟 대 중 한 대에 새 코드가 복사되지 않았고, 그 서버에서 플래그가 Power Peg를 켜 약 45분 동안 주문 수백만 건을 보냈습니다. 손실은 4억 6천만 달러를 넘었습니다.",
      sourceLabel: "SEC: Order against Knight Capital Americas LLC (Release No. 70694)",
      sourceUrl: "https://www.sec.gov/litigation/admin/2013/34-70694.pdf",
    },
    {
      title: "Google Cloud Service Control (2025)",
      scenario:
        "할당량 정책 검사를 더한 새 기능이 리전별 배포를 거쳤지만, 실패한 코드 경로는 배포 중에 한 번도 실행되지 않았습니다. 빈 필드가 든 정책 데이터가 들어오자 null 포인터로 바이너리가 멈췄습니다. 보고서는 이 변경에 적절한 오류 처리도 기능 플래그 보호도 없었다고 적고, 그 경로를 끄는 red button의 배포는 사고 시작 40분 안에 끝났습니다.",
      sourceLabel: "Google Cloud Service Health: incident report, 12 June 2025",
      sourceUrl: "https://status.cloud.google.com/incidents/ow5i3PPK96RduMcb1SsW",
    },
    {
      title: "Flickr (2009)",
      scenario:
        "브랜치 없이 모든 코드를 head에 넣고 하루에 여러 번 운영에 배포했습니다. flag로 같은 코드에서 기능을 환경마다 제한하고, flipper로 개발자가 자기 기능을 켜고 테스트를 위해 기능 하나씩 켜고 껐습니다.",
      sourceLabel: "Flickr Code: Flipping Out",
      sourceUrl: "https://code.flickr.net/2009/12/02/flipping-out/",
    },
    {
      title: "LaunchDarkly 비율 출시",
      scenario:
        "컨텍스트 키와 종류, 플래그 키, 플래그별 솔트로 해시를 만들어 컨텍스트를 10만 개 버킷에 나눕니다. 비율과 키가 그대로면 같은 컨텍스트는 같은 변형을 받고, A의 비율을 50%에서 70%로 올리면 50,001번부터 70,000번 버킷을 더합니다.",
      sourceLabel: "LaunchDarkly docs: Percentage rollouts",
      sourceUrl: "https://launchdarkly.com/docs/home/releases/percentage-rollouts",
    },
    {
      title: "Unleash 스티키니스",
      scenario:
        "고른 컨텍스트 필드와 전략의 groupId를 함께 해시해 0에서 100 사이의 수를 만듭니다. 기본으로 userId, 없으면 sessionId를 쓰고, 둘 다 없으면 무작위 수를 써서 스티키니스를 보장하지 않습니다.",
      sourceLabel: "Unleash docs: Stickiness",
      sourceUrl: "https://docs.getunleash.io/reference/stickiness",
    },
  ],
  alternatives: [
    {
      name: "카나리 배포",
      slug: "canary-release",
      reason:
        "기능이 아니라 배포한 버전 단위로 일부 트래픽에 먼저 보냅니다. 플래그를 코드에 넣지 않아도 되지만, 한 버전에 든 변경을 따로 끌 수는 없습니다.",
    },
    {
      name: "롤백",
      slug: "rollback",
      reason:
        "문제가 된 배포 전체를 직전 버전으로 되돌립니다. 플래그가 없는 변경에도 쓸 수 있지만 같은 배포에 든 다른 변경도 함께 되돌아갑니다.",
    },
    {
      name: "다크 런치",
      slug: "dark-launch",
      reason:
        "새 경로를 실제 요청으로 돌리되 결과를 사용자에게 보여주지 않습니다. 새 경로로 트래픽을 보내는 스위치를 피처 플래그로 만드는 경우가 많습니다.",
    },
    {
      name: "단계적 기능 축소",
      slug: "graceful-degradation",
      reason:
        "과부하나 의존성 장애 때 부가 기능을 줄여 핵심 기능을 지킵니다. 킬 스위치는 이것을 사람이 직접 켜는 방법입니다.",
    },
  ],
};
