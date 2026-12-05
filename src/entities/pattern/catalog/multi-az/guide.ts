import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/multi-az.tsv
// 실행 기록: research/verify/multi-az (k3s v1.34.2로 세 가용 영역을 흉내 낸 로컬 실행; evidence/verify/multi-az)
export const guide: PatternGuide = {
  whenToUse: [
    "데이터센터 하나의 장애를 견뎌야 할 때. AWS의 가용 영역은 전력, 네트워크, 연결을 따로 갖춘 데이터센터 묶음이고, 같은 리전의 영역끼리는 발전기나 냉방 장치를 나눠 쓰지 않습니다. 여러 영역을 쓰는 애플리케이션은 한 영역의 물리 설비에 생긴 문제에서 더 잘 격리됩니다.",
    "데이터를 리전 밖에 둘 수 없을 때. Azure는 데이터 거주 요건 때문에 한 리전에 묶인 워크로드에서 여러 가용 영역에 배포하는 것을 가용성을 높이는 주된 방법으로 권합니다. 복제본은 리전 안에 남습니다.",
    "영역 사이의 동기 복제 지연을 받아들일 수 있을 때. AWS는 같은 리전의 가용 영역이 한 자릿수 밀리초 지연으로 동기 복제를 할 만큼 가깝다고 설명하고, Azure는 영역 사이 왕복 지연을 약 2밀리초 아래로 두는 것을 목표로 합니다. Amazon RDS Multi-AZ는 이 지연을 감수하고 다른 영역의 대기 인스턴스에 동기로 복제합니다.",
  ],
  whenNotToUse: [
    "리전 전체의 장애까지 견뎌야 할 때. Azure는 가용 영역이 리전 전체의 장애를 막아 주지 않는다고 설명합니다. 그 경우는 여러 리전을 쓰는 재해 복구 전략이 다룹니다.",
    "한 영역을 잃은 뒤 남은 영역의 용량이 모자랄 때. AWS는 세 영역에 배포한 서비스가 한 영역을 잃으면 용량의 3분의 1을 잃어 과부하가 날 수 있다고 설명합니다. 남은 영역이 부하를 감당할 용량을 미리 두는 정적 안정성과 함께 써야 버팁니다.",
    "구성 요소 사이의 왕복이 많아 영역 사이 지연이 쌓일 때. Azure는 자주 통신하는 가상 머신을 같은 영역에 두는 zonal 배포를 지연이 민감한 경우의 선택지로 듭니다. Amazon RDS Multi-AZ도 동기 복제 때문에 단일 AZ보다 쓰기와 커밋 지연이 늘 수 있다고 설명합니다.",
  ],
  cases: [
    {
      title: "AWS 도쿄 리전: 한 가용 영역의 냉방 장애 (2019)",
      scenario:
        "제어 시스템 버그로 한 가용 영역의 이중 냉방이 함께 멈춰 일부 EC2 서버가 과열로 꺼졌습니다. 여러 가용 영역에 고르게 나눠 둔 고객은 장애 내내 가용성을 유지했고, 다른 영역의 EC2와 EBS는 영향을 받지 않았습니다. 다만 ALB에 AWS WAF나 sticky session을 함께 쓴 일부 고객은 여러 영역에 있어도 예상보다 많은 Internal Server Error를 받았습니다.",
      sourceLabel: "AWS: Summary of the Amazon EC2 Issues in the Asia Pacific (Tokyo) Region",
      sourceUrl: "https://aws.amazon.com/message/56489/",
    },
    {
      title: "Slack: 가용 영역을 통째로 비우는 버튼",
      scenario:
        "2021년 6월 30일 클라우드 제공자의 한 가용 영역에서 네트워크 장애가 났고, 여러 영역에 걸친 서비스인데도 사용자가 오류를 겪었습니다. Slack은 이 장애를 구성 요소마다 가용성을 다르게 보는 회색 장애로 분류하고, 한 영역의 트래픽을 5분 안에 빼는 것을 목표로 영역 비우기 장치를 만들었습니다. Envoy의 가중치를 0으로 바꿔 새 요청을 다른 영역으로 보냅니다.",
      sourceLabel: "Slack Engineering: Slack's Migration to a Cellular Architecture",
      sourceUrl: "https://slack.engineering/slacks-migration-to-a-cellular-architecture/",
    },
    {
      title: "Amazon RDS: Multi-AZ DB 인스턴스",
      scenario:
        "다른 가용 영역의 대기 인스턴스에 동기로 복제하고, 장애 때 자동으로 넘깁니다. 대기 인스턴스는 읽기를 받지 않습니다. 장애 조치는 DB 인스턴스의 DNS 레코드를 대기 쪽으로 바꾸고 보통 60초에서 120초 걸립니다.",
      sourceLabel: "Amazon RDS User Guide: Multi-AZ DB instance deployments",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html",
    },
    {
      title: "Kubernetes: 여러 영역에서 실행하기",
      scenario:
        "kubelet은 노드에 영역 정보를 라벨로 붙이고, 토폴로지 분산 제약으로 파드를 영역마다 나눌 수 있습니다. Kubernetes 자체는 노드를 만들지 않으므로 영역 전체 장애 뒤 클러스터를 고치는 일은 Cluster API 같은 도구에 맡깁니다. 제어 영역의 구성 요소도 세 영역 이상에 복제하라고 권합니다.",
      sourceLabel: "Kubernetes docs: Running in multiple zones",
      sourceUrl: "https://kubernetes.io/docs/setup/best-practices/multiple-zones/",
    },
  ],
  alternatives: [
    {
      name: "정적 안정성",
      slug: "static-stability",
      reason:
        "함께 씁니다. 한 영역을 잃어도 남은 영역이 부하를 감당할 용량을 미리 둬야 다중 가용 영역 배포가 버팁니다.",
    },
    {
      name: "액티브-패시브",
      slug: "active-passive",
      reason:
        "DB처럼 쓰기를 한 곳에서만 받는 구성요소를 여러 영역에 둘 때 씁니다. Amazon RDS Multi-AZ는 다른 영역에 대기 인스턴스를 두고 넘깁니다.",
    },
    {
      name: "액티브-액티브",
      slug: "active-active",
      reason:
        "상태가 없는 서버를 여러 영역에 두고 모두 요청을 받게 할 때 씁니다. 이 항목의 장면이 이 형태입니다.",
    },
    {
      name: "재해 복구 전략",
      slug: "disaster-recovery-strategies",
      reason:
        "리전 전체의 장애에 대비할 때 씁니다. 다중 가용 영역 배포는 리전 안의 장애를, 재해 복구 전략은 리전 전체의 장애를 다룹니다.",
    },
    {
      name: "셀 기반 아키텍처",
      slug: "cell-based-architecture",
      reason:
        "영역 하나를 통째로 비울 수 있게 서비스를 영역마다 가둘 때 씁니다. Slack은 가용 영역 장애 뒤 이 구조로 옮겼습니다.",
    },
  ],
};
