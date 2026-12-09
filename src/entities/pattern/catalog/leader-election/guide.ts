import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/leader-election.tsv
// etcd와 Kubernetes 동작은 research/verify/leader-election의 실제 실행 결과입니다
// (quay.io/coreos/etcd:v3.6.6, rancher/k3s:v1.34.2-k3s1, client-go v0.34.2).
export const guide: PatternGuide = {
  whenToUse: [
    "같은 코드의 인스턴스 중 하나만 맡아야 할 일이 있을 때. Azure 아키텍처 문서는 인스턴스가 모두 대등해 정해진 조정자가 없을 때 리더 하나를 뽑아 충돌과 공유 자원 경합을 막으라고 설명합니다. Kubernetes도 kube-controller-manager와 kube-scheduler를 여러 개 띄울 때 하나만 일하게 합니다.",
    "리더가 죽어도 사람 손 없이 다른 인스턴스가 이어받아야 할 때. 리더 자리에 만료되는 리스를 붙이면 죽은 리더의 자리가 저절로 빕니다. 기록한 etcd 실행에서 TTL 5초 리스를 쥔 리더의 컨테이너를 docker kill로 강제 종료하자 3.8초 뒤 다음 후보가 리더가 됐습니다.",
    "etcd, ZooKeeper, Kubernetes API 같은 조정 서비스를 이미 쓸 때. Azure 문서는 선거 알고리즘을 직접 만들기보다 검증된 구현을 쓰라고 권하고, etcd 선거 API, ZooKeeper와 Curator, Kubernetes Lease를 예로 듭니다.",
  ],
  whenNotToUse: [
    "자연스러운 리더나 전담 프로세스가 이미 있을 때. Azure 문서는 이때 조정을 맡는 싱글턴 프로세스를 두고, 문제가 생기면 내리고 다시 띄우면 된다고 설명합니다.",
    "공유 자원에 대한 접근만 조정하면 될 때. Azure 문서는 여러 인스턴스가 공유 자원에 차례로 접근하기만 하면 된다면 낙관적 잠금이나 비관적 잠금이 더 낫다고 설명합니다.",
    "리더 선출만으로 쓰기를 한 곳으로 모아야 할 때. client-go 문서는 이 구현이 리더가 하나만 일한다고 보장하지 않는다고 밝힙니다. 기록한 k3s 실행에서 멈췄다 돌아온 옛 리더의 OnStoppedLeading은 새 리더가 정해지고 12.6초 뒤에 불렸습니다. 쓰기는 저장소의 펜싱 검사로 막아야 합니다.",
  ],
  cases: [
    {
      title: "Kubernetes 컨트롤 플레인",
      scenario:
        "kube-controller-manager와 kube-scheduler는 HA 구성에서 Lease로 한 인스턴스만 일하게 합니다. kube-controller-manager의 기본값은 --leader-elect-lease-duration 15초, --leader-elect-renew-deadline 10초, --leader-elect-retry-period 2초입니다. 문서는 lease-duration을 사실상 리더가 멈춘 채로 교체되기까지의 최대 시간이라고 설명합니다.",
      sourceLabel: "Kubernetes Docs: kube-controller-manager",
      sourceUrl:
        "https://kubernetes.io/docs/reference/command-line-tools-reference/kube-controller-manager/",
    },
    {
      title: "Google Chubby로 주 서버 뽑기",
      scenario:
        "후보가 모두 같은 잠금 파일을 열고 잠금을 얻으려 하고, 얻은 하나가 주 서버가 됩니다. 주 서버는 자기 이름을 파일에 써서 다른 서버와 클라이언트가 찾게 합니다. 논문은 주 서버가 sequencer를 받아 요청에 붙이고, 받는 서버가 아직 주 서버인지 확인하는 방식을 권합니다.",
      sourceLabel: "Burrows, The Chubby lock service (OSDI 2006)",
      sourceUrl:
        "https://research.google/pubs/the-chubby-lock-service-for-loosely-coupled-distributed-systems/",
    },
    {
      title: "Cloudflare, 2020년 11월 2일",
      scenario:
        "스위치 하나가 일부만 동작하면서 etcd 클러스터가 리더를 계속 새로 뽑지 못해 읽기 전용이 됐습니다. etcd로 조정하던 클러스터 관리 시스템은 주 데이터베이스가 건강한지 확인하지 못해 동기 복제본을 자동 승격했습니다. 복제본을 다시 만드는 동안 한 클러스터의 주 데이터베이스에 부하가 몰려 API와 대시보드가 6시간 33분 동안 영향을 받았습니다.",
      sourceLabel: "Cloudflare Blog: A Byzantine failure in the real world (2020)",
      sourceUrl: "https://blog.cloudflare.com/a-byzantine-failure-in-the-real-world/",
    },
    {
      title: "Azure 예제: Blob 리스로 리더 뽑기",
      scenario:
        "Azure Storage Blob의 리스를 공유 뮤텍스로 씁니다. 리스를 처음 얻은 워커가 리더가 되고, 리스를 놓거나 갱신하지 못할 때까지 리더로 남습니다. 리스가 놓이지 않고 만료되면 다른 워커는 새 리스를 얻기까지 최대 1분을 기다릴 수 있습니다.",
      sourceLabel: "Azure Architecture Center: Leader Election pattern",
      sourceUrl: "https://learn.microsoft.com/en-us/azure/architecture/patterns/leader-election",
    },
  ],
  alternatives: [
    {
      name: "리스",
      slug: "lease",
      reason:
        "리더 자리에 붙이는 시간 제한 권한입니다. TTL과 갱신 주기를 어떻게 정하고, 갱신이 끊긴 리더가 언제 스스로 물러나야 하는지는 그 항목에서 다룹니다.",
    },
    {
      name: "펜싱 토큰",
      slug: "fencing-token",
      reason:
        "리더가 바뀐 뒤에도 옛 리더가 쓰기를 보낼 수 있어 번호로 걸러야 합니다. 리더 선출이 정하지 못하는 쓰기의 순서를 저장소가 확인합니다.",
    },
    {
      name: "분산 락",
      slug: "distributed-lock",
      reason:
        "리더 선출은 흔히 잠금 획득으로 구현해 둘의 경계가 자주 혼동됩니다. 잠금은 작업 하나 동안 쥐고, 리더 자리는 프로세스가 사는 동안 쥐는 경우가 많습니다.",
    },
    {
      name: "래프트",
      slug: "raft",
      reason:
        "합의 알고리즘 안에서 리더를 뽑는 방법입니다. Raft는 한 term에 리더가 많아야 하나라고 보장하고, 투표가 갈리지 않도록 선거 타임아웃을 무작위로 고릅니다(예: 150ms에서 300ms). 이 항목의 방법은 이런 알고리즘을 구현한 조정 서비스 위에서 리더를 뽑습니다.",
    },
    {
      name: "스플릿 브레인",
      slug: "split-brain",
      reason:
        "리더 선출이 잘못되면 리더가 둘이 됩니다. 분할 중에 양쪽이 각자 쓰기를 받아 데이터가 갈라지는 경우는 그 항목에서 다룹니다.",
    },
  ],
};
