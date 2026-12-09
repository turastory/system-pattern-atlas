import type { SceneId } from "@/entities/pattern/catalog/leader-election/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/leader-election.tsv
// 장면과 수치는 research/verify/leader-election에서 기록한 실행입니다
// (etcd 3.6.6, k3s v1.34.2와 client-go v0.34.2).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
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
        term: "조정 서비스",
        gloss:
          "etcd, ZooKeeper처럼 여러 프로세스가 같은 키나 잠금을 두고 합의된 답을 얻는 저장소입니다.",
      },
      {
        term: "리스",
        gloss: "정한 시간 동안만 유효하고, 갱신하지 않으면 만료되는 권한입니다.",
        slug: "lease",
      },
      {
        term: "리더 공백",
        gloss: "옛 리더가 사라진 뒤 새 리더가 정해질 때까지 아무도 리더가 아닌 시간입니다.",
      },
      {
        term: "resign",
        gloss: "리더가 스스로 자리를 놓아 다음 후보가 바로 이어받게 하는 etcd 선거 API 호출입니다.",
      },
      {
        term: "리더 확인",
        gloss: "리더가 일하기 전에 자기가 아직 리더인지 조정 서비스에 다시 묻는 일입니다.",
      },
      {
        term: "renewDeadline",
        gloss:
          "client-go 리더가 이 시간 안에 갱신하지 못하면 리더 역할을 멈추는 기한입니다. leaseDuration보다 짧아야 합니다.",
      },
    ],
    chapters: [
      {
        keyword: "조정 서비스",
        title: "키를 먼저 만든 쪽이 리더 되기",
        scene: "plain",
        body: [
          "가장 단순한 방법은 후보들이 **조정 서비스**에 같은 키를 만들려고 다투고, 먼저 만든 쪽을 리더로 삼는 것입니다. Azure 아키텍처 문서는 공유 분산 뮤텍스를 먼저 얻은 인스턴스를 리더로 삼는 방법을 소개합니다. etcd에서는 키의 create revision이 0일 때만 쓰는 txn으로 한 후보만 성공하게 할 수 있습니다.",
          "이 장면은 etcd 3.6.6 멤버 하나와 후보 셋으로 기록한 실행이고, 후보는 저마다 컨테이너에서 돌았습니다. 키를 먼저 만든 c2가 리더가 되어 250ms마다 일했습니다. c2의 컨테이너를 docker kill로 강제 종료하자 나머지 둘은 200ms마다 다시 시도했지만 8초 동안 아무도 리더가 되지 못했습니다. 키에는 끝까지 c2가 남아 있었습니다.",
        ],
        note: {
          kind: "limit",
          text: "Azure 문서는 리더가 죽거나 끊기면 뮤텍스가 풀려야 다른 인스턴스가 리더가 될 수 있다고 설명합니다. 죽은 리더의 키가 저절로 사라지게 하려면 어떻게 해야 할까요?",
        },
      },
      {
        keyword: "리스",
        title: "리스가 끝나면 다음 후보가 이어받기",
        scene: "lease",
        body: [
          "**리스**는 정한 시간 동안만 유효하고, 갱신하지 않으면 만료되는 권한입니다. etcd 선거 API의 __Campaign__은 리더가 될 때까지 기다리고, 리더 키는 후보의 리스에 묶입니다. etcd 문서는 리스가 만료되거나 취소되면 리더 자리가 다음 후보에게 넘어간다고 설명합니다.",
          "이 장면에서 후보는 저마다 TTL 5초 리스를 TTL의 3분의 1마다 갱신하며 Campaign을 불렀습니다. 리더 c1의 컨테이너를 docker kill로 강제 종료하자 갱신이 끊겼고, 3.8초 뒤 c2가 리더가 됐습니다. 그동안 리더는 없었고 아무도 일하지 않았습니다.",
        ],
        note: {
          kind: "cost",
          text: "죽은 리더의 자리는 리스가 끝나야 비고, 그동안은 리더가 없습니다. 이 시간은 TTL에 따라 얼마나 달라질까요?",
        },
      },
      {
        keyword: "리더 공백",
        title: "TTL만큼 비는 리더 자리",
        scene: "ttl",
        body: [
          "리더가 갑자기 죽으면 남은 후보는 리스 만료를 기다려야 하므로, **리더 공백**은 리스 TTL을 따라 늘어납니다. 같은 실행을 TTL 2초, 5초, 10초로 세 번씩 기록했습니다. 새 리더까지 TTL 2초는 1.8초에서 2.2초, 5초는 3.4초에서 3.8초, 10초는 8.3초에서 8.8초가 걸렸습니다.",
          "공백이 TTL보다 짧을 수 있는 것은 마지막 갱신이 죽기 조금 전에 있었기 때문입니다. etcd는 리스를 마지막 갱신 뒤 TTL만큼 유지하고, 만료된 리스를 500ms마다 확인합니다.",
          "TTL을 줄이면 공백도 줄지만 살아 있는 리더가 짧은 장애에도 자리를 잃을 수 있습니다. Patroni는 리더 잠금 TTL의 기본값을 30초로 두고, retry_timeout(기본 10초)보다 짧은 DCS나 네트워크 문제로는 리더를 강등하지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "리더가 배포나 축소로 계획대로 내려갈 때도 TTL만큼 기다려야 할까요?",
        },
      },
      {
        keyword: "resign",
        title: "물러날 때 자리 바로 넘기기",
        scene: "resign",
        body: [
          "리더가 스스로 내려갈 때는 리스 만료를 기다릴 필요가 없습니다. etcd 선거 API의 **resign**은 리더 자리를 놓아 다른 후보가 가져가게 합니다.",
          "이 장면에서 리더 c2의 컨테이너에 docker kill로 SIGTERM을 보내자 c2가 resign을 불렀고, 1ms 안에 c1이 리더가 됐습니다. client-go 리더 선출에서 __ReleaseOnCancel__을 켜고 리더 컨테이너에 docker kill로 SIGTERM을 보내 끝낸 기록에서도 다음 리더까지 0.4초였습니다.",
          "Kubernetes 문서는 ControllerManagerReleaseLeaderElectionLockOnExit 기능 게이트를 켜면 kube-controller-manager가 리더 교체 때 TTL 만료를 기다리지 않고 잠금을 놓는다고 설명합니다. 이 게이트는 v1.36에 알파로 들어왔고 기본값은 꺼짐입니다. client-go 문서는 ReleaseOnCancel을 켤 때 리스가 지키는 코드가 모두 끝났는지 확인해야 한다고 경고합니다.",
        ],
        note: {
          kind: "limit",
          text: "자리를 놓으려면 리더가 살아서 내려간다는 것을 알아야 합니다. 리더가 멈췄다가 돌아오면 어떻게 될까요?",
        },
      },
      {
        keyword: "리더 확인",
        title: "돌아온 리더가 자리 다시 확인하기",
        scene: "pause",
        body: [
          "멈췄던 프로세스는 멈춘 동안 시간이 흘렀다는 것을 모릅니다. 그래서 리더는 일하기 전에 **리더 확인**을 해야 합니다. etcd 문서는 리더 키가 지워지면 리더 자격을 잃는다고 설명합니다.",
          "이 장면에서 TTL 3초 리스를 쥔 리더 c1의 컨테이너를 docker pause로 8초 멈췄습니다. 2.8초 뒤 c2가 리더가 됐습니다. docker unpause로 다시 움직인 c1이 받은 첫 갱신 응답에는 리스가 없었고, c1은 일을 하나도 쓰지 않고 바로 물러났습니다.",
          "확인과 행동 사이에는 여전히 틈이 있습니다. etcd 문서는 etcd 밖의 자원을 지키려면 그 자원이 버전 번호를 직접 검증해야 한다고 설명합니다. 리더가 다른 저장소에 쓴다면 그 저장소가 [펜싱 토큰](fencing-token)으로 옛 리더의 쓰기를 거절해야 합니다.",
        ],
        note: {
          kind: "limit",
          text: "etcd 리스는 서버가 만료를 판단합니다. 서버가 만료를 판단하지 않는 Kubernetes Lease 객체에서는 누가 언제 리더를 바꿀까요?",
        },
      },
      {
        keyword: "renewDeadline",
        title: "Kubernetes Lease로 컨트롤러 리더 뽑기",
        scene: "kube",
        body: [
          "Kubernetes 문서는 kube-controller-manager와 kube-scheduler가 HA 구성에서 Lease로 한 인스턴스만 일하게 한다고 설명합니다. client-go 리더 선출은 Lease에 보유자와 renewTime을 적습니다. 다른 후보는 마지막 갱신을 본 뒤 leaseDuration(기본 15초) 동안 변화가 없어야 자리를 가져갑니다. 리더는 **renewDeadline**(기본 10초) 안에 갱신하지 못하면 리더 역할을 멈춥니다.",
          "이 장면은 k3s 1.34에서 후보 셋을 저마다 컨테이너에서 이 기본값으로 돌리고, 리더 c1의 컨테이너를 docker pause로 20초 멈춘 기록입니다. 17.4초 뒤 c3가 리더가 됐습니다. docker unpause로 다시 움직인 c1의 IsLeader()는 곧바로 false가 됐지만, OnStoppedLeading 콜백은 10.0초 뒤에야 불렸습니다. 리더 컨테이너를 docker kill로 강제 종료한 기록에서는 다음 리더까지 14.3초였습니다.",
          "client-go 문서는 이 구현이 리더가 하나만 일한다고 보장하지 않는다(펜싱이 아니다)고 밝힙니다. [시계 오차](clock-skew) 자체에는 견디지만 시계 빠르기의 차이에는 견디지 못한다고도 적습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Coordination service",
        gloss:
          "A store such as etcd or ZooKeeper where processes contend for the same key or lock and get one agreed answer.",
      },
      {
        term: "Lease",
        gloss: "A right that holds only for a set time and expires unless renewed.",
        slug: "lease",
      },
      {
        term: "Leaderless gap",
        gloss:
          "The time after the old leader is gone and before a new one is chosen, when nobody leads.",
      },
      {
        term: "Resign",
        gloss:
          "The etcd election API call with which a leader gives up its slot so the next candidate takes it at once.",
      },
      {
        term: "Leadership check",
        gloss: "Asking the coordination service again, before acting, whether one still leads.",
      },
      {
        term: "renewDeadline",
        gloss:
          "How long a client-go leader keeps retrying renewals before it stops leading. It must be shorter than leaseDuration.",
      },
    ],
    chapters: [
      {
        keyword: "Coordination service",
        title: "Whoever creates the key first leads",
        scene: "plain",
        body: [
          "The simplest way is to let the candidates race to create the same key in a **coordination service** and make the first one the leader. The Azure Architecture Center describes letting the first instance that acquires a shared distributed mutex lead. In etcd, a txn that writes only when the key's create revision is 0 lets exactly one candidate succeed.",
          "This scene is a recorded run with one etcd 3.6.6 member and three candidates, each running in its own container. c2 created the key first, became leader and worked every 250 ms. When c2's container was killed with docker kill, the other two retried every 200 ms, but for 8 s none of them became leader. The key still said c2 at the end.",
        ],
        note: {
          kind: "limit",
          text: "The Azure docs say that when the leader dies or disconnects, the mutex must be released for another instance to lead. How can a dead leader's key go away on its own?",
        },
      },
      {
        keyword: "Lease",
        title: "The next candidate takes over when the lease ends",
        scene: "lease",
        body: [
          "A **lease** is a right that holds only for a set time and expires unless renewed. In etcd's election API, __Campaign__ waits until the caller becomes leader, and the leader key is bound to the candidate's lease. The etcd docs say that if the lease expires or is revoked, leadership passes to the next campaigner.",
          "In this scene each candidate held a 5 s lease, renewed it every third of the TTL and called Campaign. When the leader c1's container was killed with docker kill its renewals stopped, and 3.8 s later c2 became leader. In between there was no leader and no work was done.",
        ],
        note: {
          kind: "cost",
          text: "A dead leader's slot frees up only when its lease ends, and until then nobody leads. How much does that time depend on the TTL?",
        },
      },
      {
        keyword: "Leaderless gap",
        title: "The slot stays empty for about a TTL",
        scene: "ttl",
        body: [
          "When a leader dies suddenly, the others must wait for its lease to expire, so the **leaderless gap** grows with the lease TTL. The same run was recorded three times each with a TTL of 2, 5 and 10 s. The next leader came after 1.8 to 2.2 s with a 2 s TTL, 3.4 to 3.8 s with 5 s, and 8.3 to 8.8 s with 10 s.",
          "The gap can be shorter than the TTL because the last renewal came a little before the kill. etcd keeps a lease for a TTL after its last renewal and checks for expired leases every 500 ms.",
          "A shorter TTL shortens the gap, but a live leader can then lose its slot over a brief fault. Patroni sets the leader lock TTL to 30 s by default and does not demote the leader for DCS or network issues shorter than retry_timeout (default 10 s).",
        ],
        note: {
          kind: "limit",
          text: "When a leader goes away on purpose, for a deploy or a scale-in, must the others still wait out the TTL?",
        },
      },
      {
        keyword: "Resign",
        title: "Hand over at once when stepping down",
        scene: "resign",
        body: [
          "A leader that leaves on purpose need not wait for its lease to expire. In etcd's election API, **resign** releases leadership so another campaigner can take it.",
          "In this scene the leader c2's container got SIGTERM through docker kill, c2 called resign, and c1 became leader within 1 ms. In the recorded client-go run with __ReleaseOnCancel__ on, ending the leader with SIGTERM sent through docker kill also gave the next leader the slot after 0.4 s.",
          "The Kubernetes docs say that with the ControllerManagerReleaseLeaderElectionLockOnExit feature gate, kube-controller-manager releases its lock during leader transitions instead of waiting for the TTL. The gate is alpha since v1.36 and disabled by default. The client-go docs warn that with ReleaseOnCancel on, you must make sure all code guarded by the lease has completed.",
        ],
        note: {
          kind: "limit",
          text: "To release the slot, the leader has to be alive and know it is leaving. What happens when a leader is stopped and comes back?",
        },
      },
      {
        keyword: "Leadership check",
        title: "A returning leader checks its slot again",
        scene: "pause",
        body: [
          "A process that was stopped does not know that time passed. So before acting, a leader needs a **leadership check**. The etcd docs say that if the leader key is deleted, leadership is lost.",
          "In this scene the leader c1, holding a 3 s lease, had its container frozen with docker pause for 8 s. c2 became leader 2.8 s later. The first renewal reply c1 got after docker unpause said its lease was gone, and c1 stepped down at once without writing any work.",
          "A gap between the check and the action remains. The etcd docs say that to protect a resource outside etcd, the resource itself must validate version numbers. If the leader writes to another store, that store has to refuse the old leader's writes with a [fencing token](fencing-token).",
        ],
        note: {
          kind: "limit",
          text: "With etcd leases the server decides expiry. With a Kubernetes Lease object, where no server decides it, who replaces the leader and when?",
        },
      },
      {
        keyword: "renewDeadline",
        title: "Elect a controller leader with a Kubernetes Lease",
        scene: "kube",
        body: [
          "The Kubernetes docs say kube-controller-manager and kube-scheduler use Leases in HA setups so that only one instance runs. client-go's leader election writes the holder and a renewTime into the Lease. Another candidate takes the slot only after seeing no change for leaseDuration (default 15 s) since it last saw a renewal. The leader stops leading if it cannot renew within **renewDeadline** (default 10 s).",
          "This scene is a recorded run on k3s 1.34 with three candidates on these defaults, each in its own container, and the leader c1's container frozen with docker pause for 20 s. c3 became leader 17.4 s later. After docker unpause, c1's IsLeader() turned false right away, but its OnStoppedLeading callback ran only 10.0 s later. In the run where the leader's container was killed with docker kill, the next leader came after 14.3 s.",
          "The client-go docs state that this implementation does not guarantee that only one client is acting as a leader (fencing). They also say it tolerates arbitrary [clock skew](clock-skew) but not arbitrary clock skew rate.",
        ],
      },
    ],
  },
};
