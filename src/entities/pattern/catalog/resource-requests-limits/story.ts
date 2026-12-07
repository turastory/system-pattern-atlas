import type { SceneId } from "@/entities/pattern/catalog/resource-requests-limits/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/resource-requests-limits.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/resource-requests-limits에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU 안 k3s v1.34.2 노드 1개, cgroup v2, Go 1.26 앱).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "요청값",
        gloss:
          "컨테이너가 쓸 CPU와 메모리로 적어 두는 값입니다. 스케줄러는 노드에 놓인 요청값의 합으로 자리를 셉니다.",
      },
      {
        term: "CPU 제한",
        gloss:
          "컨테이너가 100ms 주기마다 쓸 수 있는 CPU 시간입니다. cgroup의 cpu.max가 되고, 다 쓰면 주기가 끝날 때까지 멈춥니다.",
      },
      {
        term: "GOMAXPROCS",
        gloss:
          "Go 프로그램이 동시에 돌리는 스레드 수의 상한입니다. Go 1.25부터는 cgroup CPU 제한을 읽어 기본값을 정합니다.",
      },
      {
        term: "메모리 제한",
        gloss:
          "컨테이너가 쓸 수 있는 메모리의 상한입니다. cgroup의 memory.max가 되고, 넘으면 커널 OOM 킬러가 프로세스를 종료합니다.",
      },
      {
        term: "QoS 클래스",
        gloss:
          "요청값과 제한의 관계로 정해지는 파드 등급입니다. Guaranteed, Burstable, BestEffort가 있습니다.",
      },
      {
        term: "oom_score_adj",
        gloss: "커널 OOM 킬러가 종료할 프로세스를 고를 때 더하는 값입니다. 클수록 먼저 고릅니다.",
      },
    ],
    chapters: [
      {
        keyword: "요청값",
        title: "요청값으로 노드에 자리 잡기",
        scene: "schedule",
        body: [
          "스케줄러는 실제 사용량이 아니라 **요청값**으로 노드의 자리를 셉니다. 노드에 놓인 요청값의 합에 새 파드의 요청값을 더해 할당 가능량을 넘으면, 노드가 한가해도 파드를 놓지 않습니다. [수평 파드 오토스케일러](horizontal-pod-autoscaler)의 CPU 사용률도 이 요청값을 분모로 씁니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. 할당 가능 CPU가 4개인 k3s 노드에는 kube-system 파드의 요청값 200m이 있었습니다. CPU 1500m을 요청하는 복제본 3개를 띄우자 2개만 Running이 됐고, 1개는 Pending으로 남아 FailedScheduling 이벤트에 0/1 nodes are available: 1 Insufficient cpu가 찍혔습니다. 그때 노드의 실제 CPU 사용량은 k3s 자신까지 합쳐 708m이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "요청값은 자리를 잡을 뿐 상한이 아닙니다. 노드에 여유가 있으면 컨테이너는 요청값보다 더 쓸 수 있습니다. 한 컨테이너가 쓰는 CPU를 막으려면 어떻게 할까요? 그 상한이 **CPU 제한**입니다.",
        },
      },
      {
        keyword: "CPU 제한",
        title: "평균은 낮은데 멈추는 CPU 제한",
        scene: "throttle",
        body: [
          "**CPU 제한**은 cgroup v2의 cpu.max가 됩니다. 500m은 50000 100000, 100ms 주기마다 50ms입니다. 컨테이너가 그 주기의 할당량을 다 쓰면 커널은 주기가 끝날 때까지 실행을 멈춥니다. cpu.stat의 nr_throttled와 throttled_usec이 그 횟수와 시간입니다.",
          "같은 요청 573건을 같은 도착 시각표로 두 파드에 보냈습니다. 초당 평균 10건이 무작위로 도착하고 요청마다 CPU를 약 20ms 씁니다. CPU 제한이 없는 파드는 평균 0.203 CPU를 쓰고 p99가 37.6ms였습니다.",
          "CPU 제한 500m인 파드도 평균 0.207 CPU, 제한의 41%만 썼습니다. 그런데 547개 주기 중 67번 스로틀링됐고 멈춘 시간은 모두 3,023.6ms였습니다. 몇 건이 한 주기에 몰리면 할당량을 넘었고, p99는 189.6ms, 가장 느린 요청은 379.0ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "할당량은 스레드 수와 상관없이 CPU 시간만 셉니다. 런타임이 CPU 제한을 모르고 스레드를 노드 CPU 수만큼 돌리면 어떻게 될까요? Go에서 그 수가 **GOMAXPROCS**입니다.",
        },
      },
      {
        keyword: "GOMAXPROCS",
        title: "런타임이 CPU 제한을 모를 때",
        scene: "procs",
        body: [
          "Go 1.24까지 **GOMAXPROCS** 기본값은 노드의 논리 CPU 수였습니다. Go 1.25부터는 리눅스에서 cgroup CPU 제한을 읽어 올림한 값을 쓰고, Go 소스는 최소 2로 둡니다. go.mod의 언어 버전이 1.24 이하이거나 GODEBUG=containermaxprocs=0이면 예전처럼 동작합니다.",
          "Go 1.26 앱은 CPU 제한 500m에서 GOMAXPROCS 2를 골랐습니다. 같은 파드에 containermaxprocs=0을 주자 노드 CPU 수인 4가 됐습니다. 같은 요청에서 스로틀링은 67번에서 110번으로, 멈춘 시간은 3,023.6ms에서 12,201.9ms로 늘었습니다. p99는 189.6ms에서 621.0ms가 됐습니다.",
        ],
        note: {
          kind: "limit",
          text: "CPU는 할당량을 넘으면 기다리게 할 수 있습니다. 메모리는 기다린다고 돌려받을 수 없습니다. 상한을 넘은 메모리는 어떻게 될까요? 그 상한이 **메모리 제한**입니다.",
        },
      },
      {
        keyword: "메모리 제한",
        title: "메모리 제한을 넘으면 OOMKilled",
        scene: "oom",
        body: [
          "**메모리 제한**은 cgroup의 memory.max가 됩니다. 컨테이너가 이보다 많이 쓰려 하면 커널 OOM 하위 시스템이 프로세스를 멈추고, 그 프로세스가 PID 1이고 재시작할 수 있는 컨테이너면 kubelet이 컨테이너를 다시 시작합니다.",
          "250ms마다 8MiB씩 96MiB까지 잡는 파드를 메모리 제한 64Mi로 띄웠습니다. 컨테이너는 실행 2.0초 만에 OOMKilled, 종료 코드 137로 끝났고 마지막 로그는 held 56 MiB였습니다. kubelet은 60초 동안 3번 다시 시작했고, 재시작 사이에 CrashLoopBackOff로 기다렸습니다. 같은 파드를 메모리 제한 없이 띄우자 96MiB를 잡은 채 계속 실행됐습니다.",
        ],
        note: {
          kind: "limit",
          text: "제한이 없으면 컨테이너 대신 노드의 메모리가 모자랄 수 있습니다. 그때는 어느 파드를 먼저 내보낼까요? 그 순서를 가늠하게 하는 것이 **QoS 클래스**입니다.",
        },
      },
      {
        keyword: "QoS 클래스",
        title: "요청값과 제한이 정하는 QoS 클래스",
        scene: "qos",
        body: [
          "모든 컨테이너가 CPU와 메모리의 요청값과 제한을 갖고 둘이 같으면 Guaranteed, 하나라도 요청값이나 제한이 있으면 Burstable, 아무것도 없으면 BestEffort입니다. kubelet은 이 **QoS 클래스**로 컨테이너의 **oom_score_adj**를 정합니다.",
          "세 파드를 띄워 읽은 값은 Guaranteed가 -997, 이 문서의 deployment.yaml인 Burstable이 996, BestEffort가 1000이었습니다. Burstable 값은 1000에서 메모리 요청값 32Mi가 노드 메모리에서 차지하는 천분율 4를 뺀 값입니다. 노드 메모리가 모자라면 커널 OOM 킬러는 메모리 사용 비율에 이 값을 더한 점수가 가장 높은 컨테이너를 종료합니다.",
          "kubelet이 노드 압박으로 파드를 축출할 때는 QoS 클래스가 아니라 사용량이 요청값을 넘는지, 우선순위, 넘은 양 순으로 고릅니다. 요청값 안에서 쓰는 Guaranteed와 Burstable 파드는 마지막입니다. 이 실행에서는 축출을 재현하지 않았습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Request",
        gloss:
          "The CPU and memory written down for a container. The scheduler counts a node's room by the sum of the requests placed on it.",
      },
      {
        term: "CPU limit",
        gloss:
          "The CPU time a container may use in each 100 ms period. It becomes the cgroup's cpu.max, and once used up the container waits for the period to end.",
      },
      {
        term: "GOMAXPROCS",
        gloss:
          "The most threads a Go program runs at once. From Go 1.25 its default follows the cgroup CPU limit.",
      },
      {
        term: "Memory limit",
        gloss:
          "The most memory a container may use. It becomes the cgroup's memory.max, and past it the kernel's OOM killer ends the process.",
      },
      {
        term: "QoS class",
        gloss:
          "A Pod's class set by how its requests relate to its limits: Guaranteed, Burstable or BestEffort.",
      },
      {
        term: "oom_score_adj",
        gloss:
          "A value added when the kernel's OOM killer picks a process to end. The higher, the earlier it is picked.",
      },
    ],
    chapters: [
      {
        keyword: "Request",
        title: "Take a place on a node by requests",
        scene: "schedule",
        body: [
          "The scheduler counts a node's room by **requests**, not by real use. When the requests placed on a node plus the new Pod's would exceed the allocatable amount, it does not place the Pod, however idle the node. The CPU utilization of the [Horizontal Pod Autoscaler](horizontal-pod-autoscaler) also divides by these requests.",
          "This scene is a local run recorded on one machine. The k3s node had 4 CPUs allocatable and 200m requested by kube-system Pods. Of 3 replicas requesting 1500m of CPU each, only 2 went Running; 1 stayed Pending with a FailedScheduling event saying 0/1 nodes are available: 1 Insufficient cpu. The node's real CPU use at the time, k3s itself included, was 708m.",
        ],
        note: {
          kind: "limit",
          text: "A request takes a place; it is not a ceiling. With room on the node, a container may use more than its request. How do you cap the CPU one container uses? That ceiling is the **CPU limit**.",
        },
      },
      {
        keyword: "CPU limit",
        title: "A CPU limit that pauses at a low average",
        scene: "throttle",
        body: [
          "A **CPU limit** becomes cgroup v2's cpu.max. 500m is 50000 100000: 50 ms in each 100 ms period. Once a container uses up the period's quota, the kernel pauses it until the period ends. cpu.stat's nr_throttled and throttled_usec count how often and how long.",
          "The same 573 requests went to two Pods on the same arrival schedule: 10 per second on average, arriving at random, each using about 20 ms of CPU. The Pod without a CPU limit used 0.203 CPU on average, with a p99 of 37.6 ms.",
          "The Pod with a 500m CPU limit also used 0.207 CPU on average, 41% of its limit. Yet it was throttled in 67 of 547 periods, for 3,023.6 ms in all. When a few requests landed in one period they went past the quota; the p99 was 189.6 ms and the slowest request took 379.0 ms.",
        ],
        note: {
          kind: "limit",
          text: "The quota counts CPU time only, whatever the number of threads. What happens when the runtime does not know the limit and runs as many threads as the node has CPUs? In Go that number is **GOMAXPROCS**.",
        },
      },
      {
        keyword: "GOMAXPROCS",
        title: "When the runtime does not know the CPU limit",
        scene: "procs",
        body: [
          "Up to Go 1.24 the **GOMAXPROCS** default was the node's logical CPU count. From Go 1.25 on Linux it reads the cgroup CPU limit and rounds it up, and the Go source keeps it at 2 or more. With a go.mod language version of 1.24 or lower, or GODEBUG=containermaxprocs=0, it works as before.",
          "The Go 1.26 app chose GOMAXPROCS 2 under the 500m CPU limit. Given containermaxprocs=0, the same Pod took 4, the node's CPU count. For the same requests, throttling went from 67 to 110 periods and the paused time from 3,023.6 ms to 12,201.9 ms. The p99 went from 189.6 ms to 621.0 ms.",
        ],
        note: {
          kind: "limit",
          text: "Past its quota, CPU can be made to wait. Memory cannot be taken back by waiting. What happens to memory past a ceiling? That ceiling is the **memory limit**.",
        },
      },
      {
        keyword: "Memory limit",
        title: "OOMKilled past the memory limit",
        scene: "oom",
        body: [
          "A **memory limit** becomes the cgroup's memory.max. When the container tries to use more, the kernel's OOM subsystem stops a process, and if it is PID 1 and the container is restartable the kubelet starts the container again.",
          "A Pod taking 8 MiB every 250 ms up to 96 MiB ran with a 64Mi memory limit. The container ended 2.0 s after it started, OOMKilled with exit code 137, and its last log line was held 56 MiB. The kubelet restarted it 3 times in 60 s, waiting in CrashLoopBackOff in between. Without a memory limit, the same Pod held 96 MiB and kept running.",
        ],
        note: {
          kind: "limit",
          text: "Without limits, the node rather than the container may run short of memory. Which Pod goes first then? The **QoS class** gives an estimate of that order.",
        },
      },
      {
        keyword: "QoS class",
        title: "The QoS class set by requests and limits",
        scene: "qos",
        body: [
          "If every container has CPU and memory requests and limits and they are equal, the Pod is Guaranteed; with any request or limit it is Burstable; with none, BestEffort. The kubelet sets each container's **oom_score_adj** from this **QoS class**.",
          "Three Pods read -997 for Guaranteed, 996 for Burstable (this page's deployment.yaml) and 1000 for BestEffort. The Burstable value is 1000 minus 4, the thousandths of the node's memory taken by the 32Mi memory request. When the node runs out of memory, the kernel's OOM killer adds this value to the share of memory used and ends the container with the highest score.",
          "When the kubelet evicts Pods under node pressure, it does not go by QoS class: it ranks by whether usage exceeds requests, then priority, then how far usage exceeds requests. Guaranteed and Burstable Pods within their requests go last. These runs did not reproduce an eviction.",
        ],
      },
    ],
  },
};
