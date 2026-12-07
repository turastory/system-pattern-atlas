import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/horizontal-pod-autoscaler.tsv
// 수치는 research/verify/horizontal-pod-autoscaler에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (k3s v1.34.2 노드 1개, 번들 metrics-server, Go 1.26 앱, 부하는 노드에서 ClusterIP Service로 보냈습니다).
export const guide: PatternGuide = {
  whenToUse: [
    "부하가 분 단위로 오르내리는 상태 없는 서비스일 때. HPA는 기본 15초마다 지표를 읽고 ceil(현재 복제본 수 × 현재 값 / 목표 값)으로 복제본 수를 바꿉니다. 파드를 늘리면 처리량이 같이 느는 서비스여야 효과가 있습니다.",
    "CPU가 아닌 지표가 부하를 더 잘 나타낼 때. HPA는 사용자 정의 지표와 외부 지표로도 스케일합니다. KEDA는 Kafka 토픽 같은 이벤트 원천의 값을 HPA에 넘겨 소비자 파드 수를 정하게 합니다.",
    "파드마다 CPU 요청값을 실제 사용량에 맞게 적어 둘 때. CPU 사용률은 사용량을 요청값으로 나눈 값이라, 요청값이 사용률의 기준이 됩니다.",
  ],
  whenNotToUse: [
    "몇십 초 안에 끝나는 급증을 받아야 할 때. 지표가 오르고, HPA가 다음 주기에 읽고, 새 파드가 준비될 때까지 기존 파드가 모든 부하를 받습니다. 기록한 로컬 실행에서는 부하가 오른 뒤 HPA가 복제본 수를 바꾸기까지 수십 초가 걸렸습니다. 이 구간은 미리 둔 여유 용량이나 부하 차단으로 버팁니다.",
    "컨테이너에 CPU 요청값이 없을 때. 요청값이 없는 컨테이너가 하나라도 있으면 CPU 사용률이 정의되지 않고 HPA는 그 지표로 아무것도 하지 않습니다. 기록한 로컬 실행에서 HPA는 missing request for cpu를 적고 복제본을 1개로 두었습니다.",
    "클라이언트가 연결을 오래 유지할 때. kube-proxy 같은 L4 분산은 연결을 맺을 때 파드를 고르므로, 이미 열린 keep-alive 연결은 새 파드로 옮겨 가지 않습니다. 기록한 로컬 실행에서 새 파드는 요청을 받지 못했습니다.",
    "같은 CPU나 메모리 지표에 VPA를 함께 쓸 때. GKE 문서는 CPU나 메모리에 HPA와 표준 VPA를 함께 쓰지 말라고 적습니다. DaemonSet처럼 복제본 수를 바꿀 수 없는 워크로드에도 쓸 수 없습니다.",
  ],
  cases: [
    {
      title: "Kubernetes HPA 따라 하기 문서",
      scenario:
        "파드마다 CPU 200m을 요청하는 php-apache에 평균 50% 목표의 HPA를 둡니다. 부하를 걸자 1분쯤 뒤 사용률이 305%로 보이고 복제본이 7개로 늘어납니다.",
      sourceLabel: "Kubernetes Docs: HorizontalPodAutoscaler Walkthrough",
      sourceUrl:
        "https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale-walkthrough/",
    },
    {
      title: "Google Kubernetes Engine HPA",
      scenario:
        "리소스 사용률로 스케일하려면 모든 컨테이너에 그 리소스의 요청값을 적어야 합니다. 스케일 다운 안정화 기본값은 300초이고, Performance HPA 프로필이면 GKE 1.33 이상에서 HPA 5,000개까지 재계산 주기가 15초 안에 머뭅니다.",
      sourceLabel: "GKE Docs: Horizontal Pod autoscaling",
      sourceUrl:
        "https://docs.cloud.google.com/kubernetes-engine/docs/concepts/horizontalpodautoscaler",
    },
    {
      title: "KEDA",
      scenario:
        "Kafka 토픽에 쌓인 메시지 같은 이벤트 원천을 보고 그 값을 HPA에 넘깁니다. 1개에서 N개로의 확장은 HPA가 정하고, 0개와 1개 사이는 KEDA가 직접 정합니다.",
      sourceLabel: "KEDA Docs: Scaling Deployments, StatefulSets and Custom Resources",
      sourceUrl: "https://keda.sh/docs/2.18/concepts/scaling-deployments/",
    },
  ],
  alternatives: [
    {
      name: "정적 안정성",
      slug: "static-stability",
      reason:
        "장애나 급증 때 필요한 용량을 그때 오토스케일로 만들지 않고 미리 갖춰 둡니다. 새 파드를 기다리는 동안의 위험을 비용으로 바꿉니다.",
    },
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "새 파드가 준비될 때까지 넘치는 요청을 버려 남은 파드가 버티게 합니다. HPA와 함께 씁니다.",
    },
    {
      name: "수평 확장과 수직 확장",
      slug: "horizontal-scaling",
      reason:
        "HPA는 수평 확장을 지표에 맞춰 자동으로 합니다. 인스턴스 사이에 상태를 나누지 않아야 늘린 만큼 처리량이 늡니다.",
    },
    {
      name: "리소스 요청과 제한",
      slug: "resource-requests-limits",
      reason:
        "CPU 사용률 목표는 파드의 요청값 대비 비율로 계산합니다. 요청값을 실제 사용량에 맞춰 두어야 목표 50%가 의도한 여유를 뜻합니다.",
    },
  ],
};
