import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/chaos-engineering.tsv
// 실행 기록: research/verify/chaos-engineering (Go 1.26.0 go test와 testing/synctest,
// kubeconform v0.8.0, Apple M4 Pro 한 대; evidence/verify/chaos-engineering)
export const guide: PatternGuide = {
  origin:
    "Netflix가 운영 서비스의 가상 머신 인스턴스를 무작위로 종료하는 Chaos Monkey를 돌리면서 시작됐습니다. Netflix Traffic and Chaos 팀의 Basiri 등이 IEEE Software 2016년 5/6월호의 글 Chaos Engineering에서 이 분야를 정의하고 원칙을 정리했습니다. 원칙은 principlesofchaos.org에 공개돼 있고 마지막 갱신은 2019년 3월입니다.",
  whenToUse: [
    "대체 응답이나 장애 조치를 설계했지만 통하는지 확인하지 않았을 때. AWS Well-Architected REL12-BP04는 복원력을 설계하고도 장애가 났을 때 워크로드 전체가 어떻게 동작하는지 확인하지 않는 것을 흔한 안티 패턴으로 꼽습니다. 이 항목의 기록에서 타임아웃 없는 checkout은 실험군 요청 276개를 모두 실패했고, 타임아웃과 대체 응답을 넣은 뒤 같은 실험에서 모두 성공했습니다.",
    "서비스 사이의 상호작용에서 생기는 약점을 찾아야 할 때. 원칙 문서는 개별 서비스가 모두 제대로 동작해도 서비스 사이의 상호작용이 예측할 수 없는 결과를 낸다고 씁니다. 잘못된 대체 응답 설정, 잘못 맞춘 타임아웃이 부르는 재시도 폭주, 단일 장애점이 부르는 연쇄 장애를 예로 듭니다.",
    "시스템이 자주 바뀌어 지난 검증을 믿기 어려울 때. Basiri 등은 서비스와 설정이 계속 바뀌므로 지난 실험 결과에 대한 확신이 시간이 지나며 줄어든다고 보고, 실험을 자동화해 계속 돌리라고 합니다. REL12-BP04는 견뎌 낸 실험을 자동화된 회귀 테스트로 유지하라고 합니다.",
  ],
  whenNotToUse: [
    "이미 실패한다고 아는 시스템일 때. REL12-BP04는 워크로드가 실패할 것을 안다면 실험하지 말라고 합니다. 고장 난 줄 아는 워크로드에 실험해도 새로 배울 것이 없기 때문이고, 카오스 엔지니어링은 알지만 잘 모르는 것과 모르는지도 모르는 것을 찾는 데 쓰라고 적습니다.",
    "정상 상태 지표와 중단 수단이 없을 때. AWS FIS 문서는 중단 조건을 만들기 전에 정상 상태부터 정의하라고 합니다. 이 항목의 기록에서 5%에 넣은 블랙홀 장애는 중단 없이 6,000개 요청 중 5,668개를 실패시켰고, 자동 중단을 둔 실행은 15개에서 멈췄습니다.",
    "피해 범위를 좁히거나 대조군을 둘 수 없을 때. 원칙 문서는 실험의 여파를 최소화하고 가두는 것을 카오스 엔지니어의 책임으로 둡니다. REL12-BP04는 운영 환경 전에 비운영 환경에서 먼저 돌리라고 권합니다. 이 항목의 기록에서 100%에 넣은 지연은 요청 6,000개를 모두 실패시켰고 비교할 대조군도 남기지 않았습니다.",
  ],
  cases: [
    {
      title: "Netflix Chaos Monkey: 운영 인스턴스를 무작위로 종료",
      scenario:
        "운영 환경에서 도는 가상 머신 인스턴스와 컨테이너를 무작위로 종료합니다. 엔지니어가 장애를 더 자주 겪게 해 복원력 있는 서비스를 만들게 하는 것이 목적입니다. 이 버전은 Netflix의 지속적 배포 플랫폼 Spinnaker와 통합돼 있어, Spinnaker로 관리하는 앱에만 쓸 수 있습니다.",
      sourceLabel: "GitHub: Netflix/chaosmonkey README",
      sourceUrl: "https://github.com/Netflix/chaosmonkey",
    },
    {
      title: "Netflix 가상의 예: 북마크 서비스 실패가 스트리밍에 주는 영향",
      scenario:
        "Basiri 등이 든 가상의 예입니다. 사용자 일부를 대조군과 실험군으로 나누고, 실패 주입 서비스로 실험군 사용자의 북마크 서비스 요청만 실패시킵니다. 두 그룹의 초당 스트리밍 시작 수(SPS)가 거의 같다는 가설을 세우고 일정 시간 뒤 비교합니다.",
      sourceLabel: "Basiri et al., Chaos Engineering, IEEE Software 33(3), 2016 (arXiv:1702.05843)",
      sourceUrl: "https://arxiv.org/abs/1702.05843",
    },
    {
      title: "AWS FIS: CloudWatch 알람으로 멈추는 실험",
      scenario:
        "실험 템플릿에 CloudWatch 알람을 중단 조건으로 붙이면, 알람이 발동할 때 FIS가 실험을 멈추고 멈춘 실험은 재개할 수 없습니다. 문서는 중단 조건을 만들려면 먼저 애플리케이션의 정상 상태를 지연, CPU 부하, 재시도 횟수 같은 지표로 정의하라고 합니다.",
      sourceLabel: "AWS FIS User Guide: Stop conditions for AWS FIS",
      sourceUrl: "https://docs.aws.amazon.com/fis/latest/userguide/stop-conditions.html",
    },
    {
      title: "Chaos Mesh Workflow: 상태 확인이 실패하면 중단",
      scenario:
        "Workflow의 StatusCheck 노드가 HTTP 요청으로 애플리케이션이나 모니터링 시스템의 상태를 확인합니다. 연속 실패가 failureThreshold에 이르면 상태 확인이 실패하고, abortWithStatusCheck가 true면 Workflow를 중단해 카오스 실험을 빨리 끝냅니다.",
      sourceLabel: "Chaos Mesh docs: Status Check in Workflow",
      sourceUrl: "https://chaos-mesh.org/docs/status-check-in-workflow/",
    },
  ],
  alternatives: [
    {
      name: "게임 데이",
      slug: "game-day",
      reason:
        "정해진 날 실제 대응 팀이 장애에 대응해 보는 훈련입니다. 카오스 엔지니어링이 정상 상태를 두고 자동으로 계속 도는 실험이라면, 게임 데이는 사람과 절차를 시험합니다. REL12-BP04는 AWS FIS가 카오스 엔지니어링 게임 데이에 쓰기 좋다고 적습니다.",
    },
    {
      name: "SLI와 SLO",
      slug: "sli-slo",
      reason:
        "정상 상태로 쓸 지표와 목표를 줍니다. 원칙 문서는 처리량, 오류율, 지연 백분위 같은 출력을 정상 상태로 보라고 하고, AWS FIS 문서는 정상 상태에서 중단 조건의 알람을 만들라고 합니다.",
    },
    {
      name: "카나리 배포",
      slug: "canary-release",
      reason:
        "새 버전을 일부에만 내보내고 나머지와 비교합니다. REL12-BP04는 가능하면 대조군과 실험군 배포를 함께 띄우는 카나리 배포를 써서 운영 환경의 실제 부하로 실험하라고 권합니다.",
    },
  ],
};
