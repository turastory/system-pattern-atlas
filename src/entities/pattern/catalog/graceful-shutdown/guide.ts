import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/graceful-shutdown.tsv
// 수치는 research/verify/graceful-shutdown에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (k3s v1.34.2, Go 1.26 앱 파드 3개, 부하는 노드에서 ClusterIP Service로 보냈습니다).
export const guide: PatternGuide = {
  whenToUse: [
    "처리 중인 요청을 잃으면 안 되는 서버를 내릴 때. 배포, 축소, 노드 드레인마다 Kubernetes는 컨테이너에 TERM 신호를 보내고, 유예 시간이 지나면 KILL을 보냅니다. 기록한 로컬 실행에서 TERM 신호에 바로 종료한 파드는 처리 중이던 요청 15건을 끊었고, http.Server.Shutdown으로 정상 종료한 파드는 한 건도 끊지 않았습니다.",
    "로드 밸런서가 인스턴스를 빼는 데 시간이 걸릴 때. Kubernetes는 파드 종료와 EndpointSlice에서 빼는 일을 함께 시작하고, AWS Application Load Balancer는 등록 해제하는 대상에 새 요청을 보내지 않으면서 기본 300초 동안 처리 중인 요청을 기다립니다. 종료하는 쪽은 그동안 계속 응답해야 합니다.",
    "클라이언트가 연결을 오래 유지할 때. 기록한 로컬 실행에서 삭제된 파드는 삭제 뒤에도 유지 연결로 온 요청 272건에 답했습니다. 서버가 종료 중에 Connection: close로 답하고 유휴 연결을 닫아야 클라이언트가 다른 서버로 옮겨 갑니다.",
  ],
  whenNotToUse: [
    "요청 하나가 유예 시간보다 길 때. Kubernetes의 기본 유예 시간은 30초이고 Cloud Run은 TERM 신호 뒤 10초에 KILL을 보냅니다. 기록한 로컬 실행에서 6초 걸리는 요청은 유예 시간 4초에 SIGKILL로 12건이 끊겼습니다. 이런 작업은 다시 시작할 수 있는 작은 단위로 나눕니다.",
    "신호 없이 죽는 장애를 막으려 할 때. 정상 종료는 TERM 신호를 받을 때만 동작하고, 노드 장애나 KILL에는 아무것도 하지 못합니다. 그런 실패는 클라이언트의 재시도와 멱등 키로 다룹니다.",
    "업그레이드된 연결을 Shutdown에 맡기려 할 때. Go의 http.Server.Shutdown은 WebSocket처럼 하이재킹된 연결을 닫지도 기다리지도 않습니다. RegisterOnShutdown 등으로 그 연결에 따로 종료를 알려야 합니다.",
  ],
  cases: [
    {
      title: "Kubernetes 파드 종료",
      scenario:
        "파드를 지우면 kubelet은 preStop 훅을 실행한 뒤 컨테이너에 TERM 신호를 보내고, 유예 시간(기본 30초)이 지나면 KILL을 보냅니다. 같은 때에 컨트롤 플레인은 파드를 EndpointSlice에서 빼기 시작하며, 종료 중인 엔드포인트는 ready가 false가 됩니다.",
      sourceLabel: "Kubernetes Docs: Termination of Pods",
      sourceUrl: "https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/",
    },
    {
      title: "AWS Application Load Balancer",
      scenario:
        "등록 해제하는 대상은 draining 상태가 되고, 로드 밸런서는 그 대상에 새 요청을 보내지 않습니다. 기본 300초인 등록 해제 지연 동안 처리 중인 요청을 기다리며, 그 전에 대상이 연결을 끊으면 클라이언트는 500번대 오류를 받습니다.",
      sourceLabel: "Elastic Load Balancing: Edit target group attributes",
      sourceUrl:
        "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html",
    },
    {
      title: "nginx",
      scenario:
        "QUIT 신호는 정상 종료이고 TERM과 INT는 빠른 종료입니다. 설정을 다시 읽을 때 옛 워커 프로세스는 리슨 소켓을 닫고 기존 클라이언트를 끝까지 처리한 뒤 내려갑니다.",
      sourceLabel: "nginx: Controlling nginx",
      sourceUrl: "https://nginx.org/en/docs/control.html",
    },
    {
      title: "Google Cloud Run",
      scenario:
        "요청을 처리 중인 인스턴스를 내려야 하면 그 요청은 마칠 시간을 얻고 새 요청은 다른 인스턴스로 갑니다. 인스턴스를 내리기 전에는 모든 컨테이너에 SIGTERM을 보내고, 10초 뒤 SIGKILL을 보냅니다.",
      sourceLabel: "Cloud Run: Container runtime contract",
      sourceUrl: "https://docs.cloud.google.com/run/docs/container-contract",
    },
  ],
  alternatives: [
    {
      name: "라이브니스와 레디니스 프로브",
      slug: "liveness-readiness",
      reason:
        "종료가 시작되면 레디니스를 실패시켜 새 트래픽이 들어오지 않게 합니다. Kubernetes는 종료 중인 엔드포인트의 ready를 늘 false로 표시해 일반 트래픽에서 뺍니다.",
    },
    {
      name: "HTTP 연결 재사용",
      slug: "http-keep-alive",
      reason:
        "유지 연결은 엔드포인트가 바뀌어도 맺은 서버로 계속 요청을 보냅니다. 정상 종료하는 서버는 Connection: close로 답하고 유휴 연결을 닫아 클라이언트가 새 연결을 맺게 합니다.",
    },
    {
      name: "파드 중단 예산",
      slug: "pod-disruption-budget",
      reason:
        "정상 종료는 파드 하나가 요청을 잃지 않고 내려가는 방법이고, PDB는 노드 드레인 같은 자발적 중단에서 동시에 내려가는 파드 수를 제한합니다. 둘을 함께 써야 드레인 중에도 용량과 요청이 남습니다.",
    },
  ],
};
