import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/lease.tsv
// etcd와 Kubernetes 동작은 research/verify/lease의 실제 실행 결과입니다
// (quay.io/coreos/etcd:v3.6.6, rancher/k3s:v1.34.2-k3s1).
export const guide: PatternGuide = {
  origin:
    "Gray와 Cheriton이 1989년 SOSP 논문에서 분산 파일 캐시의 일관성을 지키는 방법으로 리스를 제안했습니다. 물리 시계를 써서 호스트와 통신 장애를 다루고, 짧은 리스로도 효율이 거의 최적이라고 보였습니다.",
  whenToUse: [
    "권한을 쥔 쪽이 말없이 사라질 수 있을 때. 리스는 갱신이 끊기면 저절로 거둬져 다른 쪽이 이어받을 수 있습니다. 기록한 etcd 실행에서 TTL 5초 리스의 키는 마지막 갱신 뒤 5.4초에 지워졌습니다.",
    "노드나 프로세스가 살아 있는지 알아야 할 때. etcd 문서는 리스를 클라이언트 생존을 감지하는 수단이라고 설명합니다. Kubernetes는 노드마다 Lease를 두고 kubelet이 renewTime을 갱신하는 것으로 하트비트를 보냅니다.",
    "리더 자리나 잠금처럼 한 번에 한 보유자만 있어야 하는 권한을 줄 때. Chubby 마스터는 복제본들이 리스 동안 다른 마스터를 뽑지 않겠다고 약속한 마스터 리스를 쥡니다. Patroni의 리더 잠금에도 TTL이 있습니다.",
  ],
  whenNotToUse: [
    "보유자가 멈춘 동안의 쓰기까지 리스만으로 막아야 할 때. etcd 문서는 리스를 가졌다는 것만으로 자원의 잠금을 쥐었다고 보장할 수 없다고 설명합니다. 멈췄다 돌아온 보유자의 쓰기는 저장소가 펜싱 토큰으로 거절해야 합니다.",
    "노드 사이의 시계 빠르기 차이에 상한을 둘 수 없을 때. Gray와 Cheriton은 리스가 잘 동작하는 시계에 기대며, 클라이언트 시계가 너무 느리면 서버가 만료로 본 리스를 계속 쓸 수 있다고 설명합니다.",
  ],
  cases: [
    {
      title: "Google Chubby 세션 리스",
      scenario:
        "클라이언트 세션마다 리스가 있고 KeepAlive 응답이 리스를 연장합니다. 기본 연장은 12초이고, 클라이언트는 응답을 받자마자 다음 KeepAlive를 보냅니다. 클라이언트는 응답 전달 시간과 마스터 시계 빠르기를 보수적으로 가정한 로컬 만료 시각을 두고, 그 시각이 지나면 세션이 위태롭다고 보고 기본 45초의 유예 기간을 기다립니다.",
      sourceLabel: "Burrows, The Chubby lock service (OSDI 2006)",
      sourceUrl:
        "https://research.google/pubs/the-chubby-lock-service-for-loosely-coupled-distributed-systems/",
    },
    {
      title: "Kubernetes 노드 하트비트",
      scenario:
        "노드마다 kube-node-lease 네임스페이스에 같은 이름의 Lease가 있습니다. kubelet은 기본 10초마다 Lease를 갱신하고, 실패하면 200ms에서 시작해 7초까지 늘어나는 지수 백오프로 다시 시도합니다. 연결이 끊긴 노드의 기본 타임아웃은 40초입니다.",
      sourceLabel: "Kubernetes Docs: Node Status, Heartbeats",
      sourceUrl: "https://kubernetes.io/docs/reference/node/node-status/",
    },
    {
      title: "Patroni 리더 잠금",
      scenario:
        "PostgreSQL 주 서버가 DCS의 리더 잠금을 TTL로 쥡니다. 기본값은 ttl 30초, loop_wait 10초, retry_timeout 10초이고, loop_wait + 2 * retry_timeout <= ttl이어야 합니다. retry_timeout보다 짧은 DCS나 네트워크 문제로는 리더를 강등하지 않습니다.",
      sourceLabel: "Patroni Docs: Dynamic Configuration Settings",
      sourceUrl: "https://patroni.readthedocs.io/en/latest/dynamic_configuration.html",
    },
  ],
  alternatives: [
    {
      name: "리더 선출",
      slug: "leader-election",
      reason:
        "리더는 보통 갱신해야 하는 리스를 쥐고 있다가 갱신이 끊기면 자리를 내줍니다. 리더가 죽었을 때 교체에 걸리는 시간과 리더 자신의 확인은 그 항목에서 다룹니다.",
    },
    {
      name: "펜싱 토큰",
      slug: "fencing-token",
      reason:
        "리스가 지났는데 GC 정지 등으로 모르는 보유자를 번호로 걸러냅니다. 리스가 줄이지 못하는 멈춘 보유자의 쓰기를 저장소가 막습니다.",
    },
    {
      name: "분산 락",
      slug: "distributed-lock",
      reason:
        "보유자가 죽어도 잠금이 영원히 남지 않도록 만료 시간을 둡니다. 잠금에 리스를 붙이는 것이 흔한 구현입니다.",
    },
    {
      name: "시계 오차",
      slug: "clock-skew",
      reason:
        "리스 만료를 벽시계로 판단하면 시계가 뛸 때 만료가 틀어집니다. 경과 시간을 단조 시계로 재는 방법은 그 항목에서 다룹니다.",
    },
  ],
};
