import type { SceneId } from "@/entities/pattern/catalog/pod-disruption-budget/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/pod-disruption-budget.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/pod-disruption-budget에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU 안 k3s v1.34.2 노드 2개, Go 1.26 앱 파드 3개).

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
        term: "노드 드레인",
        gloss:
          "노드에 새 파드가 오지 않게 막고, 그 노드의 파드를 모두 축출하는 작업입니다. kubectl drain이 합니다.",
      },
      {
        term: "축출 API",
        gloss:
          "파드를 지우기 전에 PodDisruptionBudget을 확인하는 API입니다. 예산이 허락하지 않으면 429로 거절합니다.",
      },
      {
        term: "disruptionsAllowed",
        gloss:
          "PDB 상태에 적히는, 지금 더 축출해도 되는 파드 수입니다. 준비된 파드 수에서 지켜야 할 수를 뺀 값이고 0보다 작아지지 않습니다.",
      },
      {
        term: "unhealthyPodEvictionPolicy",
        gloss:
          "실행 중이지만 준비되지 않은 파드를 축출할 수 있는 조건입니다. 기본값은 IfHealthyBudget이고 AlwaysAllow를 고를 수 있습니다.",
      },
      {
        term: "비자발적 중단",
        gloss:
          "하드웨어 장애, 커널 패닉, 노드 네트워크 분리처럼 누가 요청하지 않았는데 파드가 사라지는 일입니다.",
      },
    ],
    chapters: [
      {
        keyword: "노드 드레인",
        title: "예산 없이 노드 비우기",
        scene: "none",
        body: [
          "커널 업그레이드나 노드 교체 전에는 **노드 드레인**으로 노드를 비웁니다. kubectl drain은 노드를 스케줄 불가로 표시하고, 그 노드의 파드를 축출합니다. 축출된 파드는 [정상 종료](graceful-shutdown)로 내려갑니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. 노드 2개짜리 k3s에서 파드 3개를 한 노드에 두고 초당 100건을 보내다가 3초에 그 노드를 드레인했습니다. 드레인은 파드 3개를 한꺼번에 축출했고, 준비된 파드는 드레인 뒤 0.1초부터 7.4초까지 0개였습니다.",
          "파드는 preStop 5초 동안 계속 응답했습니다. 모든 엔드포인트가 종료 중이면 프록시는 종료 중이면서 serving인 엔드포인트로도 트래픽을 보낼 수 있습니다. 그 뒤 드레인 5.1초부터 8.3초 사이에 보낸 요청 213건이 연결 거부로, 105건이 시간 초과로 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "드레인은 파드가 몇 개 남는지 보지 않습니다. 애플리케이션이 동시에 몇 개까지 잃어도 되는지 적어 두면 어떨까요? 그 기록이 PodDisruptionBudget이고, 드레인은 **축출 API**로 그 예산을 확인합니다.",
        },
      },
      {
        keyword: "축출 API",
        title: "한 번에 하나씩만 내보내기",
        scene: "budget",
        body: [
          "PodDisruptionBudget(PDB)은 자발적 중단으로 동시에 내려가는 파드 수를 제한합니다. **축출 API**는 예산이 허락하면 파드를 지우고, 아니면 429 Too Many Requests로 거절합니다. kubectl drain은 거절된 축출을 5초마다 다시 시도합니다.",
          "같은 드레인에 maxUnavailable 1인 PDB를 두었습니다. 드레인은 첫 파드를 축출했고, 나머지 두 파드는 429를 받았습니다. 새 파드가 준비된 뒤에야 다음 파드가 나갔고, 429는 모두 3번이었습니다. 준비된 파드는 2개 아래로 내려가지 않았고 연결 거부도 없었습니다. 시간 초과 19건 중 16건은 드레인 전에 났고, 원인은 확인하지 못했습니다.",
        ],
        note: {
          kind: "cost",
          text: "드레인은 6.1초에서 16.8초로 길어졌습니다. 그런데 예산이 한 개도 허락하지 않으면 드레인은 어떻게 될까요? 그 수가 **disruptionsAllowed**입니다.",
        },
      },
      {
        keyword: "disruptionsAllowed",
        title: "예산이 0이면 끝나지 않는 드레인",
        scene: "zero",
        body: [
          "디스럽션 컨트롤러는 준비된 파드 수에서 지켜야 할 수를 뺀 값을 **disruptionsAllowed**로 적습니다. minAvailable을 replicas와 같게 두거나 maxUnavailable을 0으로 두면 이 값은 늘 0입니다. Kubernetes 문서는 이때 드레인이 끝나지 않는다고 적습니다.",
          "minAvailable 3으로 같은 드레인을 30초 제한으로 실행했습니다. 파드 3개가 5초마다 429를 받아 모두 18번 거절됐고, 드레인은 30초 뒤 시간 초과로 실패했습니다. 준비된 파드는 내내 3개였습니다.",
        ],
        note: {
          kind: "limit",
          text: "예산이 0이면 노드를 비울 수 없습니다. 파드가 준비조차 되지 않은 경우는 어떨까요? 지킬 것이 없는데도 예산이 드레인을 막을까요?",
        },
      },
      {
        keyword: "unhealthyPodEvictionPolicy",
        title: "준비되지 않은 파드까지 붙잡는 예산",
        scene: "unhealthy",
        body: [
          "파드 3개가 실행 중이지만 한 번도 준비되지 않게 하고 minAvailable 2를 두었습니다. 기본 정책인 IfHealthyBudget은 준비된 파드 수가 지켜야 할 수 이상일 때만 준비되지 않은 파드를 축출합니다. 준비된 파드가 0개라 드레인은 429를 18번 받고 30초 뒤 실패했습니다.",
          "**unhealthyPodEvictionPolicy**를 AlwaysAllow로 바꾸자 실행 중이지만 준비되지 않은 파드는 예산과 상관없이 축출됐습니다. 429는 0번이었고 드레인은 6.1초에 끝났습니다. Kubernetes 문서는 드레인을 위해 AlwaysAllow를 권합니다.",
        ],
        note: {
          kind: "limit",
          text: "예산은 축출 API를 거칠 때만 셉니다. 누가 파드를 직접 지우거나 노드가 갑자기 사라지면 어떻게 될까요?",
        },
      },
      {
        keyword: "비자발적 중단",
        title: "예산이 막지 못하는 중단",
        scene: "involuntary",
        body: [
          "파드를 직접 지우거나 Deployment를 지우는 일은 PDB를 거치지 않습니다. maxUnavailable 1인 PDB를 둔 채 kubectl delete pod로 파드 3개를 지우자, 0.1초 만에 준비된 파드가 0개가 되고 disruptionsAllowed도 0이 됐지만 삭제는 그대로 진행됐습니다. 이 실행에서는 옛 파드가 preStop 동안 응답했고 새 파드가 2.2초 뒤 준비돼 실패한 요청은 없었습니다.",
          "**비자발적 중단**은 PDB가 막을 수 없고, 예산에서 차감되기만 합니다. 파드가 있는 노드의 컨테이너를 죽이자 요청은 시간 초과되기 시작했고, PDB의 준비된 파드 수는 45.5초 뒤에야 0으로 떨어졌습니다. 새 파드가 67.4초 뒤 준비될 때까지 시간 초과 4,651건과 연결 거부 2,118건이 났습니다. 실행 끝 무렵에도 시간 초과 165건이 다시 났고, 원인은 확인하지 못했습니다.",
          "kube-controller-manager는 응답 없는 노드를 node-monitor-grace-period(기본 50초) 동안 기다린 뒤 건강하지 않다고 표시합니다. 그 뒤에도 파드는 not-ready와 unreachable 테인트의 tolerationSeconds(기본 300초) 동안 그 노드에 묶여 있고, 이 실행은 이 값을 20초로 줄였습니다. 노드 장애에 대비하려면 파드를 여러 노드에 나눠 두어야 합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Node drain",
        gloss: "Marking a node unschedulable and evicting every Pod on it. kubectl drain does it.",
      },
      {
        term: "Eviction API",
        gloss:
          "An API that checks the PodDisruptionBudget before it deletes a Pod. When the budget does not allow it, it answers 429.",
      },
      {
        term: "disruptionsAllowed",
        gloss:
          "The number of Pods that may be evicted right now, in the PDB status: Ready Pods minus the Pods to keep, never below 0.",
      },
      {
        term: "unhealthyPodEvictionPolicy",
        gloss:
          "When a running Pod that is not Ready may be evicted. The default is IfHealthyBudget; AlwaysAllow is the other choice.",
      },
      {
        term: "Involuntary disruption",
        gloss:
          "A Pod going away without anyone asking: a hardware failure, a kernel panic, a node cut off by a network partition.",
      },
    ],
    chapters: [
      {
        keyword: "Node drain",
        title: "Empty a node without a budget",
        scene: "none",
        body: [
          "Before a kernel upgrade or a node replacement, a **node drain** empties the node. kubectl drain marks the node unschedulable and evicts its Pods. An evicted Pod goes down with a [graceful shutdown](graceful-shutdown).",
          "This scene is a local run recorded on one machine. In a two-node k3s, 3 Pods ran on one node and took 100 requests per second, and that node was drained at 3 s. The drain evicted all 3 Pods at once, and no Pod was Ready from 0.1 s to 7.4 s after the drain.",
          "The Pods kept answering through their 5 s preStop. When every endpoint is terminating, proxies may send traffic to endpoints that are both terminating and serving. After that, 213 requests sent between 5.1 s and 8.3 s after the drain were refused and 105 timed out.",
        ],
        note: {
          kind: "limit",
          text: "A drain does not look at how many Pods are left. What if the application wrote down how many it can lose at once? That record is a PodDisruptionBudget, and a drain checks it through the **Eviction API**.",
        },
      },
      {
        keyword: "Eviction API",
        title: "Let one Pod out at a time",
        scene: "budget",
        body: [
          "A PodDisruptionBudget (PDB) limits how many Pods go down at once from voluntary disruptions. The **Eviction API** deletes a Pod when the budget allows it, and answers 429 Too Many Requests when it does not. kubectl drain retries a refused eviction every 5 s.",
          "The same drain ran with a PDB of maxUnavailable 1. The drain evicted the first Pod, and the other two got 429. The next Pod left only after a new one was Ready, and there were 3 429s in all. Ready Pods never fell below 2, and no connection was refused. 16 of the 19 timeouts happened before the drain, and their cause was not found.",
        ],
        note: {
          kind: "cost",
          text: "The drain grew from 6.1 s to 16.8 s. But what happens to a drain when the budget allows not even one? That number is **disruptionsAllowed**.",
        },
      },
      {
        keyword: "disruptionsAllowed",
        title: "A drain that never ends at a zero budget",
        scene: "zero",
        body: [
          "The disruption controller writes the Ready Pods minus the Pods to keep as **disruptionsAllowed**. With minAvailable equal to replicas, or maxUnavailable 0, it is always 0. The Kubernetes docs say a drain then never completes.",
          "The same drain ran with minAvailable 3 and a 30 s limit. The 3 Pods got a 429 every 5 s, 18 refusals in all, and the drain failed with a timeout after 30 s. All 3 Pods stayed Ready.",
        ],
        note: {
          kind: "limit",
          text: "With a zero budget the node cannot be emptied. What about Pods that never turn Ready? Does the budget block the drain when there is nothing to protect?",
        },
      },
      {
        keyword: "unhealthyPodEvictionPolicy",
        title: "A budget that holds on to Pods that are not Ready",
        scene: "unhealthy",
        body: [
          "3 Pods ran but never turned Ready, with minAvailable 2. The default policy, IfHealthyBudget, evicts a Pod that is not Ready only while the Ready Pods are at least the number to keep. With 0 Ready Pods, the drain got 18 429s and failed after 30 s.",
          "With **unhealthyPodEvictionPolicy** set to AlwaysAllow, running Pods that were not Ready were evicted whatever the budget said. There were 0 429s and the drain finished in 6.1 s. The Kubernetes docs recommend AlwaysAllow for node drains.",
        ],
        note: {
          kind: "limit",
          text: "A budget counts only what goes through the Eviction API. What if someone deletes the Pods directly, or a node vanishes?",
        },
      },
      {
        keyword: "Involuntary disruption",
        title: "Disruptions a budget cannot stop",
        scene: "involuntary",
        body: [
          "Deleting Pods or a Deployment directly bypasses the PDB. With a PDB of maxUnavailable 1 in place, kubectl delete pod removed all 3 Pods: within 0.1 s no Pod was Ready and disruptionsAllowed was 0, but the delete went on. In this run the old Pods answered during preStop and new Pods were Ready 2.2 s later, so no request failed.",
          "An **involuntary disruption** cannot be prevented by a PDB; it only counts against the budget. When the container of the node running the Pods was killed, requests started timing out, and the PDB's Ready Pods dropped to 0 only 45.5 s later. Until new Pods were Ready 67.4 s after the kill, 4,651 requests timed out and 2,118 were refused. Near the end of the run 165 more timed out, and their cause was not found.",
          "The kube-controller-manager waits node-monitor-grace-period (50 s by default) for an unresponsive node before it marks the node unhealthy. Even then the Pods stay bound to the node for the tolerationSeconds of the not-ready and unreachable taints, 300 s by default; this run cut it to 20 s. To ride out a node failure, spread the Pods across nodes.",
        ],
      },
    ],
  },
};
