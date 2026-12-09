import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/continuous-delivery.tsv
// 수치는 research/verify/continuous-delivery에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (golang:1.26 컨테이너가 돌린 6단계 파이프라인, nginx 1.30.8 뒤 Go 서비스의 스테이지와 운영).
export const guide: PatternGuide = {
  origin:
    "Martin Fowler는 지속적 전달을 소프트웨어를 언제든 운영에 내보낼 수 있게 만드는 개발 규율로 정의하고, Jez Humble과 Dave Farley의 책을 이 주제의 기본서로 꼽습니다. 그 책은 2010년에 나왔습니다. Fowler가 소개한 판단 기준은 Thoughtworks의 Continuous Delivery 작업 그룹이 만들었습니다. 애자일 선언의 첫 원칙도 가치 있는 소프트웨어를 일찍, 지속적으로 전달하는 것입니다.",
  whenToUse: [
    "변경이 쌓여 릴리스가 크고 드물어질 때. 기록한 로컬 실행에서 변경 10개를 한 릴리스로 묶자 불량 변경 하나 때문에 전체가 멈췄고, git bisect로 원인을 찾는 데 빌드 3번이 들었으며, 좋은 변경 9개가 커밋에서 운영까지 10.2초를 기다렸습니다. 하나씩 내보내자 불량 변경만 멈췄고 나머지는 중앙값 1.6초에 운영에 닿았습니다.",
    "배포가 고통스럽고 두려운 일일 때. DORA 연구는 지속적 전달이 네 가지 핵심 지표로 잰 배포 성과와 가용성을 높이고 배포의 고통을 줄이며, 번아웃이 낮을 것으로 예측된다고 설명합니다. continuousdelivery.com은 배포를 언제든 할 수 있는 예측 가능한 일상 작업으로 만드는 것을 목표로 듭니다.",
    "운영에서 도는 것이 테스트한 것과 같아야 할 때. 패키지를 한 번만 빌드하고 그 파일을 단계마다 옮기면, 배포가 실패했을 때 패키지를 원인에서 뺄 수 있습니다. 기록한 로컬 실행에서 빌드 시각을 넣어 단계마다 다시 빌드하자 스테이지와 운영의 sha256이 달랐습니다.",
  ],
  whenNotToUse: [
    "자동 테스트를 믿을 수 없을 때. 파이프라인은 테스트가 통과시킨 것만 내보내므로, 테스트가 진짜 실패를 놓치거나 거짓 실패를 내면 파이프라인도 그만큼만 믿을 수 있습니다. Google은 CI에서 본 통과에서 실패로의 전환 중 약 84%가 불안정한 테스트였다고 적습니다.",
    "운영 배포마다 사람의 승인이 필요할 때. 이때는 통과한 변경을 모두 자동으로 내보내는 지속적 배포가 맞지 않습니다. Fowler는 지속적 전달이 자주 배포할 수 있다는 뜻일 뿐 배포하지 않기로 할 수도 있다고 설명합니다. GitHub Actions의 환경 보호 규칙인 required reviewers는 승인 전까지 그 환경을 쓰는 작업을 멈춰 둡니다.",
    "파이프라인 한 번이 오래 걸릴 때. 모든 변경이 모든 단계를 거치므로 파이프라인의 시간이 곧 변경마다 치르는 비용입니다. 기록한 로컬 실행에서 변경 10개를 하나씩 내보내는 데는 20.8초, 묶어서 내보내는 데는 11.2초가 걸렸습니다. 작은 배치는 파이프라인을 빠르게 유지할 때 성립합니다.",
  ],
  cases: [
    {
      title: "Facebook",
      scenario:
        "웹 프런트엔드를 하루 세 번 릴리스 브랜치에서 내보내다가, 2016년 한 주 푸시가 diff 10,000개에 이르기도 하자 master에서 바로 내보내는 방식으로 옮겼습니다. 몇 시간마다 diff 수십에서 수백 개를 직원, 운영의 2%, 100% 순서로 내보내고 문제가 보이면 푸시를 멈춥니다. 많은 변경은 Gatekeeper 뒤에 두어, 문제가 생기면 되돌리는 대신 끕니다.",
      sourceLabel: "Engineering at Meta: Rapid release at massive scale (2017)",
      sourceUrl: "https://engineering.fb.com/2017/08/31/web/rapid-release-at-massive-scale/",
    },
    {
      title: "Amazon",
      scenario:
        "파이프라인은 소스, 빌드, 테스트, 운영 단계로 나뉘고 테스트 단계는 alpha, beta, gamma 환경을 거칩니다. 운영은 리전 묶음(wave)으로 나눠 묶음마다 박스 하나(one-box)에 먼저 배포하고, 알람이 울리면 배포 시스템이 자동으로 롤백합니다. 기본 대기 시간으로는 모든 리전에 배포하기까지 영업일로 4일에서 5일이 걸립니다.",
      sourceLabel: "Amazon Builders' Library: Automating safe, hands-off deployments (2020)",
      sourceUrl:
        "https://builder.aws.com/content/3ErTKQOTKc5NIw031UePBPxTQ6I/automating-safe-hands-off-deployments",
    },
    {
      title: "Google",
      scenario:
        "제출 전과 릴리스 전에 프로젝트의 테스트가 모두 통과해야 하는데, 테스트 실행의 약 1.5%가 같은 코드에서 결과가 바뀌는 flaky 결과였습니다. 실패한 테스트만 다시 돌리거나 자동으로 다시 돌리고, 너무 불안정한 테스트는 도구가 격리해 버그를 엽니다. 격리는 진짜 경쟁 상태를 가릴 수 있다고 적습니다.",
      sourceLabel: "Google Testing Blog: Flaky Tests at Google and How We Mitigate Them (2016)",
      sourceUrl: "https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html",
    },
    {
      title: "GitHub Actions",
      scenario:
        "작업이 환경을 참조하면 그 환경의 배포 보호 규칙을 통과해야 진행합니다. required reviewers에 적힌 사람이나 팀 중 한 명이 승인해야 작업이 진행되고, 승인 전에는 환경의 비밀 값도 읽을 수 없습니다. 대기 타이머와 배포 브랜치 제한도 규칙으로 걸 수 있습니다.",
      sourceLabel: "GitHub Docs: Deployments and environments",
      sourceUrl:
        "https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments",
    },
  ],
  alternatives: [
    {
      name: "지속적 통합",
      slug: "continuous-integration",
      reason:
        "지속적 전달은 지속적 통합 위에 섭니다. Fowler는 지속적 통합을 개발 환경에서 코드를 합치고 빌드하고 테스트하는 일로, 지속적 전달을 그 위에서 운영 배포까지 잇는 일로 설명합니다.",
    },
    {
      name: "피처 플래그",
      slug: "feature-flag",
      reason:
        "배포와 기능 공개를 나눠, 새 기능을 꺼 둔 채 자주 배포합니다. continuousdelivery.com은 배포 결정과 기능 출시 결정을 나누는 방법으로 피처 토글을 듭니다. Facebook은 많은 변경을 Gatekeeper 뒤에 두고, 문제가 생기면 이전 버전으로 되돌리는 대신 Gatekeeper를 끕니다.",
    },
    {
      name: "카나리 배포",
      slug: "canary-release",
      reason:
        "파이프라인의 마지막 운영 단계를 일부에서 먼저 확인하는 방법입니다. Facebook은 각 릴리스를 직원, 운영의 2%, 100% 순서로 몇 시간에 걸쳐 내보냅니다.",
    },
    {
      name: "오류 예산",
      slug: "error-budget",
      reason:
        "얼마나 자주 내보낼지를 SLO로 정합니다. Google SRE 책은 측정한 가용성이 SLO 위에 있는 동안 새 릴리스를 내보내고, 예산을 다 쓰면 릴리스를 잠시 멈춘다고 설명합니다.",
    },
    {
      name: "스노우플레이크 서버",
      slug: "snowflake-server",
      reason:
        "손으로 쌓은 설정 때문에 재현하기 어려운 서버입니다. Fowler는 서버의 운영 설정 전체를 자동화된 레시피로 두고 애플리케이션 배포도 완전히 자동화하라고 권하며, 버전 관리한 레시피로 서버 설정을 정의하는 일을 지속적 전달의 중요한 부분으로 꼽습니다.",
    },
  ],
};
