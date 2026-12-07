import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/pod-disruption-budget.tsv
// 수치는 research/verify/pod-disruption-budget에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (k3s v1.34.2 노드 2개, Go 1.26 앱 파드 3개, 부하는 서버 노드에서 ClusterIP Service로 보냈습니다).
export const guide: PatternGuide = {
  whenToUse: [
    "복제본 중 일부만 동시에 내려가도 되는 서비스일 때. Kubernetes 문서는 상태 없는 프런트엔드라면 용량을 10% 넘게 줄이지 않도록 minAvailable 90% 같은 PDB를 예로 듭니다. 기록한 로컬 실행에서 maxUnavailable 1인 PDB를 두고 노드를 드레인하자 준비된 파드는 3개 중 2개 아래로 내려가지 않았습니다.",
    "쿼럼이 있는 저장소를 운영할 때. Kubernetes 문서는 etcd, ZooKeeper, Consul처럼 쿼럼 아래로 내려가면 쓰기가 실패하는 애플리케이션에 maxUnavailable 1이나 쿼럼 크기의 minAvailable을 제시합니다.",
    "노드를 관리하는 사람과 애플리케이션 소유자가 다를 때. 애플리케이션 소유자는 PDB로 허용할 중단을 적고, 클러스터 운영 도구는 파드를 직접 지우지 않고 축출 API를 불러 그 예산을 지킵니다. kubectl drain, GKE와 EKS의 노드 업그레이드가 그렇게 동작합니다.",
  ],
  whenNotToUse: [
    "드레인을 영영 막아도 되는 게 아닐 때. minAvailable을 replicas와 같게 두거나 maxUnavailable을 0으로 두면 그 파드가 있는 노드는 드레인이 끝나지 않습니다. 기록한 로컬 실행에서 minAvailable 3인 파드 3개는 429를 18번 받고 30초 제한에 걸렸습니다. 문서는 잠깐 멈춰도 되는 단일 인스턴스라면 PDB를 두지 않는 방법도 제시합니다.",
    "노드 장애나 파드 직접 삭제를 막으려 할 때. PDB는 축출 API를 거치는 자발적 중단만 제한하고, 하드웨어 장애 같은 비자발적 중단은 예산에서 차감되기만 합니다. 기록한 로컬 실행에서 노드 컨테이너를 죽이자 PDB가 있어도 준비된 파드가 0개가 됐습니다. 노드 장애에는 파드를 여러 노드와 영역에 나눠 두어 대비합니다.",
    "디플로이먼트 배포 속도를 조절하려 할 때. 롤링 업데이트로 내려가는 파드는 예산에 세어지지만 Deployment와 StatefulSet의 롤아웃은 PDB에 막히지 않습니다. 배포 중 가용성은 Deployment의 maxUnavailable과 maxSurge로 정합니다.",
  ],
  cases: [
    {
      title: "kubectl drain",
      scenario:
        "노드를 스케줄 불가로 표시해 새 파드가 오지 않게 하고, 그 노드의 파드를 축출한 뒤 정상 종료를 기다립니다. --timeout은 포기하기 전까지 기다리는 시간이고, 0이면 끝없이 기다립니다.",
      sourceLabel: "Kubernetes Docs: kubectl drain",
      sourceUrl: "https://kubernetes.io/docs/reference/kubectl/generated/kubectl_drain/",
    },
    {
      title: "Google Kubernetes Engine 노드 업그레이드",
      scenario:
        "서지 업그레이드는 노드를 드레인할 때 PodDisruptionBudget과 종료 유예 시간을 최대 1시간 지킵니다. 1시간이 지나면 남은 파드를 강제로 축출해 업그레이드를 이어 갑니다.",
      sourceLabel: "GKE Docs: Node pool upgrade strategies",
      sourceUrl:
        "https://docs.cloud.google.com/kubernetes-engine/docs/concepts/node-pool-upgrade-strategies",
    },
    {
      title: "Amazon EKS 관리형 노드 그룹",
      scenario:
        "노드 그룹을 업데이트할 때 옛 노드의 파드를 드레인합니다. 파드가 15분 안에 노드를 떠나지 않으면 PodEvictionFailure로 실패하며, 원인으로 지나치게 엄격한 PDB나 한 파드를 가리키는 PDB 여러 개를 듭니다. force 플래그를 주면 파드를 지우고 진행합니다.",
      sourceLabel: "Amazon EKS User Guide: Understand each phase of node updates",
      sourceUrl:
        "https://docs.aws.amazon.com/eks/latest/userguide/managed-node-update-behavior.html",
    },
  ],
  alternatives: [
    {
      name: "롤링 업데이트",
      slug: "rolling-update",
      reason:
        "PDB는 노드 드레인 같은 자발적 중단에 적용되고, Deployment 롤아웃은 maxUnavailable과 maxSurge로 따로 제한합니다. 같은 애플리케이션에 둘 다 설정합니다.",
    },
    {
      name: "정상 종료",
      slug: "graceful-shutdown",
      reason:
        "PDB는 동시에 내려가는 파드 수를 제한하고, 각 파드는 정상 종료로 처리 중인 요청을 마친 뒤 내려갑니다. 축출도 terminationGracePeriodSeconds를 지키는 정상 종료입니다.",
    },
    {
      name: "다중 가용 영역 배포",
      slug: "multi-az",
      reason:
        "PDB가 막지 못하는 노드와 영역 장애는 복제본을 여러 노드와 영역에 나눠 두어 견딥니다. Kubernetes 문서도 가용성을 더 높이려면 안티 어피니티로 랙이나 영역에 나눠 두라고 적습니다.",
    },
  ],
};
