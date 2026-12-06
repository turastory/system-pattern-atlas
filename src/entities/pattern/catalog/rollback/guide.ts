import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/rollback.tsv
// 수치는 research/verify/rollback에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (k3s v1.34.2와 PostgreSQL 17.12, Go 1.26 앱, 부하는 노드에서 ClusterIP Service로 보냈습니다).
export const guide: PatternGuide = {
  whenToUse: [
    "새 릴리스가 장애를 일으켰고 원인을 아직 모를 때. Google SRE는 장애의 약 70%가 운영 중인 시스템의 변경에서 온다고 보고, 문제가 생기면 변경을 안전하게 되돌리는 일을 모범 사례로 꼽습니다. 되돌릴 수 없으면 장애 중에 고친 버전을 만들어 배포해야 하고, 그만큼 사용자 영향이 늘어납니다.",
    "직전 버전이 아직 떠 있거나 문제 기능이 플래그 뒤에 있을 때. 기록한 로컬 실행에서 요청 30%가 실패하는 v2를 되돌리자 실패가 멈추기까지 rollout undo는 7.5초, Service를 v1으로 옮기기는 0.1초, 플래그 끄기는 0.9초가 걸렸습니다.",
    "직전 아티팩트가 남아 있을 때. 같은 rollout undo를 v1 이미지를 지운 노드에서 하자 새 파드가 ImagePullBackOff에 머물렀고, 소스에서 다시 빌드해 가져올 때까지 실패가 undo 뒤 32.7초 이어졌습니다. 이미지는 16.7초에 돌아왔지만 첫 v1 파드는 29.7초에 준비됐고, 그 사이 13초의 원인은 확인하지 않았습니다. Kubernetes 문서는 ImagePullBackOff 동안 재시도 간격을 최대 300초까지 늘린다고 설명합니다.",
  ],
  whenNotToUse: [
    "새 버전이 직전 버전이 읽지 못하는 데이터를 이미 썼을 때. 기록한 로컬 실행에서 v1은 v2가 저장한 on_hold 주문을 읽지 못하고, v1으로 되돌린 뒤 읽기 25건이 실패했습니다. on_hold를 읽는 v1.5로 되돌리면 전환 직후 0.5초 안의 4건이었습니다. AWS는 새 형식을 읽기만 하는 단계를 먼저 모두 배포하는 2단계 배포를 씁니다.",
    "스키마를 되돌리는 down 마이그레이션에 기대야 할 때. up이 지운 열은 down이 비어 있는 열로 다시 만들 뿐이고, 새 버전이 쓴 값을 옛 제약이 거절하면 down 전체가 실패합니다. 이때는 고친 새 버전을 내보내는 롤포워드만 남습니다.",
    "되돌릴 대상이 배포가 아니라 런타임 설정일 때. Cloudflare 2019년 장애에서 WAF 롤백 계획은 전체 빌드를 두 번 돌려야 해서 너무 오래 걸렸고, 실제 복구는 WAF를 전 세계에서 끄는 global terminate로 했습니다. 이런 경우는 킬 스위치를 먼저 준비합니다.",
  ],
  cases: [
    {
      title: "Kubernetes Deployment",
      scenario:
        "kubectl rollout undo는 Deployment를 이전 리비전의 파드 템플릿으로 되돌리고, 그것도 새 리비전으로 남깁니다. 되돌릴 수 있는 옛 ReplicaSet 수는 revisionHistoryLimit(기본 10)이 정하고, 0이면 롤백할 수 없습니다. 진행이 멈춘 Deployment에는 ProgressDeadlineExceeded 조건만 알리고, 되돌리는 일은 상위 도구에 맡깁니다.",
      sourceLabel: "Kubernetes Docs: Deployments",
      sourceUrl: "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/",
    },
    {
      title: "Cloudflare 2019년 7월 2일 장애",
      scenario:
        "정규식 하나가 들어간 WAF 규칙이 HTTP 트래픽을 처리하는 CPU를 전 세계 서버에서 100% 가까이 쓰게 했습니다. 롤백 계획은 WAF 전체 빌드를 두 번 돌려야 해서 너무 오래 걸렸습니다. 14:02에 WAF를 전 세계에서 끄는 global terminate가 제안됐고 14:07에 실행됐으며, 14:09에 트래픽과 CPU가 돌아왔습니다.",
      sourceLabel: "Cloudflare Blog: Details of the Cloudflare outage on July 2, 2019",
      sourceUrl: "https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/",
    },
    {
      title: "Google Cloud 2025년 6월 12일 장애",
      scenario:
        "Service Control의 새 코드 경로에는 끄는 red-button이 있었지만 피처 플래그로 보호되지 않았습니다. red-button은 시작 약 25분 뒤 준비됐고 40분 안에 배포를 마쳐 복구가 시작됐습니다. Google은 이후 중요 바이너리의 변경을 기본값이 꺼짐인 피처 플래그로 보호하겠다고 했습니다.",
      sourceLabel: "Google Cloud Service Health: Incident ow5i3PPK96RduMcb1SsW",
      sourceUrl: "https://status.cloud.google.com/incidents/ow5i3PPK96RduMcb1SsW",
    },
    {
      title: "AWS CodeDeploy",
      scenario:
        "롤백은 이전에 배포한 리비전을 새 배포로 다시 배포하는 것이며 새 배포 ID를 받습니다. 배포가 실패하거나 지정한 모니터링 임계값에 닿으면 마지막 정상 리비전을 자동으로 다시 배포하게 할 수 있습니다.",
      sourceLabel: "AWS CodeDeploy: Redeploy and roll back a deployment",
      sourceUrl:
        "https://docs.aws.amazon.com/codedeploy/latest/userguide/deployments-rollback-and-redeploy.html",
    },
    {
      title: "HashiCorp Nomad",
      scenario:
        "update 블록의 auto_revert를 켜면 배포가 실패할 때 잡을 마지막 안정 버전으로 되돌립니다. 모든 할당이 건강하다고 표시된 배포의 잡이 안정 버전이 됩니다.",
      sourceLabel: "Nomad Docs: update block",
      sourceUrl: "https://developer.hashicorp.com/nomad/docs/job-specification/update",
    },
  ],
  alternatives: [
    {
      name: "피처 플래그",
      slug: "feature-flag",
      reason:
        "새 기능을 플래그 뒤에 두면 배포를 되돌리지 않고 플래그만 꺼서 멈출 수 있습니다. 기록한 로컬 실행에서 플래그 끄기는 0.9초, rollout undo는 7.5초가 걸렸습니다.",
    },
    {
      name: "블루-그린 배포",
      slug: "blue-green",
      reason:
        "옛 환경을 띄워 둔 채 전환하므로 롤백이 트래픽을 되돌리는 일이 됩니다. 대신 전환하는 동안 환경 두 벌 분의 자원이 듭니다.",
    },
    {
      name: "카나리 배포",
      slug: "canary-release",
      reason:
        "새 버전을 일부 트래픽에만 먼저 내보내 지표로 판단하므로, 되돌려야 할 때 영향받은 요청이 적습니다. 롤백을 대신하지는 않고, 되돌릴 일을 일찍 찾게 합니다.",
    },
    {
      name: "확장 후 축소",
      slug: "expand-contract",
      reason:
        "옛 버전과 새 버전이 함께 읽는 스키마로 먼저 넓히고, 지우는 변경은 되돌릴 일이 없어진 뒤로 미룹니다. 그러면 down 마이그레이션 없이 앱만 되돌릴 수 있습니다.",
    },
  ],
};
