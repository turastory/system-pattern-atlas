import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/snowflake-server.tsv
// 시뮬레이션 기록: research/verify/snowflake-server (go test, 시드 1;
// evidence/verify/snowflake-server). 수치는 한 머신에서 돌린 시뮬레이션입니다.
export const guide: PatternGuide = {
  origin:
    "Martin Fowler는 2012년 블리키 글 SnowflakeServer에서 손으로 패치하고 고쳐 하나뿐이 된 서버를 스노우플레이크(눈송이)라 부르고, 이 위험을 먼저 다룬 책으로 The Visible Ops Handbook을 꼽습니다. 같은 날 쓴 PhoenixServer 글에서 그 해법으로 주기적으로 다시 만드는 서버를 소개했습니다.",
  whenToUse: [
    "서버에 직접 접속해 설정을 고치는 일이 일상일 때. Fowler는 명령줄, GUI 화면, 텍스트 파일 편집을 섞은 변경이 하나뿐인 서버를 만든다고 씁니다. 셸 접속을 막고 모든 변경을 버전 관리의 레시피로만 적용하면 모든 변경이 기록됩니다. 이 시뮬레이션에서 변경을 손으로 적용하자 13번째 변경 뒤 서버 8대의 구성이 모두 달라졌습니다.",
    "같은 역할의 서버끼리 설정이 다를 때. AWS Well-Architected는 자원의 상태나 설정을 정의가 기대하는 것과 다르게 만드는 모든 변경을 드리프트로 정의하고, 드리프트를 찾아 고치거나 코드에서 다시 배포하라고 씁니다. 서버 전체 설정을 모아 구성이 몇 종류인지 셉니다. Kubernetes의 kubectl diff는 apply가 바꿀 필드만 보여 주므로, 설정 파일에 없는 필드의 변경은 실제 객체 전체를 파일과 비교해야 보입니다.",
    "서버를 다시 만들거나 업그레이드하는 일을 모두가 피할 때. Fowler는 스노우플레이크 서버가 이해하고 고치기 어려워지고, 업그레이드 하나가 예측하지 못한 영향을 낳으며, 중요한 소프트웨어가 오래된 운영체제에 남는 이유가 된다고 씁니다. 이 시뮬레이션에서 기록대로 다시 만든 서버는 수동 단계 20개가 필요했고 죽은 서버와 키가 1개에서 5개 달랐습니다.",
  ],
  whenNotToUse: [
    "급한 수정을 손으로 넣고 곧바로 정의에 되돌려 적을 때. 드리프트는 기록되지 않은 변경입니다. Morris는 구성 동기화에서 도구 밖의 변경은 다음 동기화 때 되돌아가므로, 필요한 변경은 명세에 넣어 모든 서버에 적용한다고 씁니다.",
    "서버마다 다른 값이 서버 밖에서 주입될 때. Morris는 같은 역할의 서버 사이의 차이는 주로 설정값에서 오고, 그 값은 클라우드의 인스턴스 메타데이터나 Zookeeper 같은 중앙 저장소처럼 서버 밖에서 와야 한다고 씁니다. 인스턴스별 설정은 수와 범위를 줄이라고 덧붙입니다.",
    "디스크 이미지를 떠 두었으니 재현할 수 있다고 볼 때. Fowler는 스노우플레이크의 디스크 이미지가 어느 정도 도움이 되지만, 불필요한 설정과 실수까지 그대로 이어 간다고 씁니다. 레시피는 다시 만들 수 있을 뿐 아니라 설정을 이해하고 고치기도 쉽게 합니다.",
    "설정 관리 도구를 쓰니 드리프트가 없다고 볼 때. Fowler는 설정을 다시 적용하는 방식이 도구가 맡은 영역의 드리프트만 잡는다고 씁니다. 이 시뮬레이션에서 레시피를 다시 적용해도 레시피 밖 키 7개가 남았고 구성은 8종류였습니다. Kubernetes의 kubectl apply도 kubectl scale로 바꾼 replicas처럼 설정 파일이 다루지 않는 필드는 그대로 둡니다.",
  ],
  cases: [
    {
      title: "Knight Capital 2012: 8대 중 1대에 빠진 배포",
      scenario:
        "손으로 한 배포가 서버 8대 중 1대를 빠뜨렸습니다. Knight는 새 코드를 SMARS 서버에 며칠에 걸쳐 나눠 배포했는데, 기술자 한 명이 8번째 서버에 복사하지 않았고 이를 검토할 두 번째 기술자도 서면 절차도 없었습니다. 8월 1일 그 서버가 옛 Power Peg 코드를 실행해 주문 212건에 대해 약 45분 동안 400만 건 넘게 체결했고, Knight는 4억 6천만 달러가 넘는 손실을 냈습니다.",
      sourceLabel: "SEC: Order against Knight Capital Americas LLC (Release No. 70694)",
      sourceUrl: "https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf",
    },
    {
      title: "Kubernetes kubectl apply: 파일에 없는 필드는 남는다",
      scenario:
        "선언적 설정을 다시 적용해도 파일이 다루지 않는 필드는 맞춰지지 않습니다. Kubernetes 문서는 설정 파일을 보통 Git 같은 소스 관리에 두고, kubectl diff로 적용할 변경을 미리 보라고 씁니다. kubectl apply는 파일에 있는 필드를 설정하고 파일에서 지운 필드를 비웁니다. 문서의 예에서 kubectl scale로 정한 replicas 2는 설정 파일에 없어서 apply 뒤에도 남습니다.",
      sourceLabel:
        "Kubernetes docs: Declarative Management of Kubernetes Objects Using Configuration Files",
      sourceUrl: "https://kubernetes.io/docs/tasks/manage-kubernetes-objects/declarative-config/",
    },
    {
      title: "AWS Well-Architected REL08-BP04: 불변 인프라로 배포",
      scenario:
        "운영 중인 자원은 그 자리에서 고치지 않고 새 자원으로 바꿉니다. 이 모범 사례는 운영 자원에 보안 패치, 설정 변경, 업데이트를 직접 적용하는 것과 수동 수정을 위해 운영 호스트에 원격 접속을 열어 두는 것을 흔한 안티패턴으로 듭니다. 변경이 필요하면 새 자원을 나란히 배포해 자동으로 검증한 뒤 트래픽을 점진적으로 옮기라고 씁니다. 정의에서 자원을 교체하므로 드리프트를 피하고, 워크로드가 허용하면 SSH 같은 원격 접속을 끄라고 씁니다. 배포 방식으로 카나리와 블루/그린을 듭니다.",
      sourceLabel:
        "AWS Well-Architected Framework: REL08-BP04 Deploy using immutable infrastructure",
      sourceUrl: "https://docs.aws.amazon.com/wellarchitected/latest/framework/rel08-bp04.html",
    },
    {
      title: "Netflix Aminator: 미리 구운 AMI",
      scenario:
        "애플리케이션마다 서버 이미지를 미리 만들고 그 이미지로 인스턴스를 띄웁니다. Netflix가 공개한 Aminator는 베이스 AMI ID와 애플리케이션을 설치하는 deb나 rpm 패키지만으로 맞춤 AMI를 만들고, 오토 스케일링 그룹을 쓰는 AWS 작업 흐름에 쓸모 있다고 설명합니다. Morris는 Netflix가 불변 서버 방식에 앞서 있었고 새 인스턴스를 빨리 띄우는 것이 자동 확장과 복구의 핵심 동기였다고 씁니다.",
      sourceLabel: "Netflix/aminator README",
      sourceUrl: "https://github.com/Netflix/aminator",
    },
  ],
  alternatives: [
    {
      name: "지속적 전달",
      slug: "continuous-delivery",
      reason:
        "서버 구성과 배포를 버전 관리와 자동화된 파이프라인으로 재현합니다. Fowler는 버전 관리된 레시피로 서버 구성을 정의하는 것이 지속적 전달의 중요한 부분이라고 씁니다.",
    },
    {
      name: "롤링 업데이트",
      slug: "rolling-update",
      reason:
        "서버를 고치는 대신 몇 대씩 새 서버로 바꿉니다. 이 항목의 deployment.yaml은 RollingUpdate 전략으로 오래된 Pod를 새 Pod로 교체합니다.",
    },
    {
      name: "블루-그린 배포",
      slug: "blue-green",
      reason:
        "새 버전의 환경 전체를 나란히 띄우고 트래픽을 옮깁니다. AWS는 불변 인프라의 배포 방식으로 블루/그린을 들고, 전체 환경 두 벌을 운영하는 대신 한 번에 전환하고 롤백할 수 있다고 씁니다.",
    },
    {
      name: "카나리 배포",
      slug: "canary-release",
      reason:
        "정의 하나를 바꾸면 모든 서버가 바뀌므로 일부 사용자에게 먼저 내보냅니다. AWS는 카나리의 동작을 살피고 심각한 문제가 보이면 트래픽을 빼라고 씁니다.",
    },
    {
      name: "카오스 엔지니어링",
      slug: "chaos-engineering",
      reason:
        "서버를 일부러 없애 다시 만들 수 있는지 확인합니다. Fowler는 서버를 무작위로 없애 시스템이 버티는지 시험하는 Netflix의 Chaos Monkey를 소개합니다.",
    },
  ],
};
