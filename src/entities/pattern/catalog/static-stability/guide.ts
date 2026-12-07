import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/static-stability.tsv
// 실행 기록: research/verify/static-stability (k3s v1.34.2로 세 가용 영역을 흉내 낸 로컬 실행; evidence/verify/static-stability)
export const guide: PatternGuide = {
  origin:
    "Amazon Builders' Library의 글 'Static stability using Availability Zones'가 이 이름으로 설명했고, AWS Fault Isolation Boundaries 백서는 정적 안정성을 AWS 서비스 설계에 깊이 밴 개념이라고 소개합니다.",
  whenToUse: [
    "장애 중에 새 자원을 만들 수 없을지도 모를 때. AWS는 Auto Scaling으로 잃은 인스턴스를 채우면 EC2 제어 영역에 기대게 되고, 제어 영역 시스템은 데이터 영역보다 복잡하다고 설명합니다. k3s로 영역을 흉내 낸 이 항목의 로컬 기록에서 대체 파드를 기다린 10.9초 동안 요청 653건 중 115건이 503을 받았습니다. 장애 전에는 486건 중 9건이었습니다.",
    "제어 영역이 멈춰도 하던 일은 계속해야 할 때. Amazon EC2는 실행 중인 인스턴스의 설정을 제어 영역 정보의 읽기 전용 사본으로 데이터 영역에 두어, 제어 영역이 없어도 데이터 영역이 동작합니다. 같은 로컬 기록에서 k3s server를 죽인 뒤에도 요청은 처리됐고, 파드를 늘리는 명령만 실패했습니다.",
    "가용 영역 하나를 잃어도 부하를 받아야 할 때. Amazon은 세 가용 영역을 쓰는 서비스에서 50%를 더 프로비저닝해, 한 영역이 망가져도 남은 영역이 부하를 받게 합니다.",
  ],
  whenNotToUse: [
    "여유 용량의 비용을 감당할 수 없을 때. 세 영역이면 평소에 필요한 것보다 50% 많은 용량을 늘 돌립니다. AWS 재해 복구 백서는 더 적게 두고 Auto Scaling에 기대는 쪽이 비용이 적지만 회복력도 낮다고 설명합니다.",
    "장애를 알아채고 빼는 일이 따로 필요할 때. 미리 둔 용량은 장애가 난 영역을 뺀 뒤에야 쓰입니다. k3s로 영역을 흉내 낸 이 항목의 로컬 기록에서 파드를 9개로 두어도 Kubernetes가 zone-a를 빼기까지 17.0초 동안 요청 1,021건 중 332건이 시간 초과로 실패했습니다.",
    "마지막 상태가 틀린 동작으로 이어질 때. 마지막으로 받은 설정으로 동작하면 그동안의 변경은 반영되지 않습니다. AWS는 이 방식이 최신 업데이트를 갖지 못할 수 있다고 설명합니다.",
  ],
  cases: [
    {
      title: "Amazon EC2: 제어 영역과 데이터 영역",
      scenario:
        "인스턴스를 시작하는 일은 제어 영역이, 시작된 인스턴스가 패킷을 주고받는 일은 데이터 영역이 맡습니다. 제어 영역이 망가져도 그전에 주고받던 트래픽은 계속 동작합니다. 실행 중인 인스턴스의 설정은 제어 영역 정보의 읽기 전용 사본으로 데이터 영역에 둡니다.",
      sourceLabel: "Amazon Builders' Library: Static stability using Availability Zones",
      sourceUrl:
        "https://builder.aws.com/content/3K9SiqiJ369TGkkGzqPM95BuYWI/static-stability-using-availability-zones",
    },
    {
      title: "AWS 서비스: 세 가용 영역에 50% 더 프로비저닝",
      scenario:
        "로드 밸런서 뒤의 서비스를 세 가용 영역에 두고 50%를 더 프로비저닝합니다. 평소 각 영역은 부하 시험한 수준의 66%로 일하고, 한 영역이 망가지면 아무 조치 없이 남은 영역이 부하를 받습니다. 장애 때 필요한 용량은 이미 모두 프로비저닝되어 있습니다.",
      sourceLabel: "Amazon Builders' Library: Static stability using Availability Zones",
      sourceUrl:
        "https://builder.aws.com/content/3K9SiqiJ369TGkkGzqPM95BuYWI/static-stability-using-availability-zones",
    },
    {
      title: "AWS 재해 복구: hot standby",
      scenario:
        "AWS는 Auto Scaling이 제어 영역 작업이라 이에 기대면 복구 전략의 회복력이 낮아진다고 설명합니다. 복구 리전이 운영 부하를 그대로 받을 용량을 둔 정적으로 안정된 구성을 hot standby라고 부르고, 장애 조치에는 데이터 영역 작업만 쓰라고 권합니다.",
      sourceLabel: "AWS whitepaper: Disaster recovery options in the cloud",
      sourceUrl:
        "https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html",
    },
    {
      title: "Kubernetes: API 서버가 멈췄을 때",
      scenario:
        "API 서버가 멈추면 파드와 서비스를 새로 시작하거나 바꿀 수 없지만, 이미 있는 파드와 서비스는 Kubernetes API에 기대지 않는 한 계속 동작합니다. kubelet은 API 서버에 닿지 못해도 같은 파드를 돌리고 같은 서비스 프록시를 제공합니다.",
      sourceLabel: "Kubernetes docs: Troubleshooting Clusters",
      sourceUrl: "https://kubernetes.io/docs/tasks/debug/debug-cluster/",
    },
  ],
  alternatives: [
    {
      name: "다중 가용 영역 배포",
      slug: "multi-az",
      reason:
        "함께 씁니다. 여러 영역에 나눠 두어야 한 영역을 잃을 때 남은 용량이 생기고, 정적 안정성은 그 남은 용량이 충분하게 합니다.",
    },
    {
      name: "수평 파드 오토스케일러",
      slug: "horizontal-pod-autoscaler",
      reason:
        "부하에 맞춰 용량을 그때 늘릴 때 씁니다. 장애 때 필요한 용량을 오토스케일로 그때 만들지 않고 미리 갖춰 두는 쪽이 정적 안정성입니다.",
    },
    {
      name: "액티브-액티브",
      slug: "active-active",
      reason:
        "여러 쪽이 동시에 요청을 받을 때 씁니다. 한쪽이 빠져도 남은 쪽이 감당하도록 각 쪽에 여유를 남기는 것이 정적 안정성입니다.",
    },
    {
      name: "단계적 기능 축소",
      slug: "graceful-degradation",
      reason:
        "의존 대상이 망가지면 일부 기능을 줄여 계속 동작할 때 씁니다. AWS는 데이터 영역이 의존 대상의 장애에도 예측 가능한 모드로 계속 동작하는 것을 graceful degradation으로 설명합니다.",
    },
  ],
};
