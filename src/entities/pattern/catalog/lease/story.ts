import type { SceneId } from "@/entities/pattern/catalog/lease/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/lease.tsv
// 장면과 수치는 research/verify/lease에서 기록한 실행입니다 (etcd 3.6.6, k3s v1.34.2).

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
        term: "리스",
        gloss: "정한 시간(TTL) 동안만 유효하고, 갱신하지 않으면 저절로 거둬지는 권한입니다.",
      },
      {
        term: "갱신 주기",
        gloss:
          "보유자가 리스를 연장하는 간격입니다. TTL보다 충분히 짧아야 갱신 하나가 늦어도 견딥니다.",
      },
      {
        term: "로컬 만료 시각",
        gloss:
          "보유자가 자기 시계로 계산한 리스 만료 시각입니다. 서버의 만료보다 늦으면 안 됩니다.",
      },
      {
        term: "안전 여유",
        gloss: "시계 빠르기 차이와 지연을 덮으려고 로컬 만료 시각에서 미리 빼 두는 시간입니다.",
      },
      {
        term: "Lease 객체",
        gloss:
          "보유자, leaseDurationSeconds, renewTime을 담는 Kubernetes API 객체입니다. 만료는 읽는 쪽이 판단합니다.",
      },
    ],
    chapters: [
      {
        keyword: "리스",
        title: "정해진 시간만 유효한 권한 주기",
        scene: "expiry",
        body: [
          "가장 단순한 방법은 권한에 기한을 붙여 주는 것입니다. **리스**는 정한 시간(TTL) 동안만 유효하고, 보유자가 갱신하지 않으면 저절로 거둬지는 권한입니다. etcd 문서는 TTL 안에 keepAlive를 받지 못하면 리스가 만료되고, 그 리스에 붙은 키가 모두 지워진다고 설명합니다.",
          "이 장면은 etcd 3.6.6 멤버 하나에서 TTL 5초 리스에 키를 붙이고 TTL의 3분의 1마다 세 번 갱신한 뒤 멈춘 기록입니다. 마지막 갱신 응답 뒤 5.4초에 키가 지워졌습니다. 세 번 반복해 모두 5.4초였고, TTL 2초에서는 2.2초에서 2.4초였습니다. etcd는 만료된 리스를 500ms마다 확인합니다.",
          "etcd는 요청한 TTL보다 긴 TTL을 줄 수 있습니다. 1초를 요청한 리스는 2초로 발급됐습니다. etcd 코드는 선거 타임아웃의 1.5배를 초 단위로 올려 최소 TTL로 잡고, 그보다 짧은 요청은 최소값으로 늘립니다. 기본 선거 타임아웃 1초에서는 최소 TTL이 2초입니다. 멤버가 여럿이면 새로 뽑힌 etcd 리더가 모든 리스의 만료를 선거 타임아웃만큼 늦추므로, 만료가 TTL보다 더 늦어질 수 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "보유자가 살아 있다면 리스가 끝나기 전에 갱신해야 합니다. 얼마나 자주 갱신해야 할까요?",
        },
      },
      {
        keyword: "갱신 주기",
        title: "TTL 안에 여러 번 갱신하기",
        scene: "interval",
        body: [
          "**갱신 주기**가 TTL에 가까우면 갱신 하나만 늦어도 리스를 잃습니다. 이 장면은 TTL 3초 리스를 1초와 2.5초 주기로 갱신하다가, 4.9초부터 1.5초 동안 네트워크가 오가는 바이트를 모두 붙잡아 둔 기록입니다.",
          "1초 주기는 멈춤 직전인 4.0초에 갱신이 닿아 있었으므로, 멈춤 중에 보낸 갱신이 6.4초에 닿아도 리스가 남았습니다. 2.5초 주기는 마지막으로 닿은 갱신이 2.5초였습니다. 5.0초에 보낸 갱신은 6.4초에 응답을 받았고, 그때 리스는 이미 없었습니다.",
          "Patroni는 loop_wait + 2 * retry_timeout <= ttl을 요구하고, 기본값은 ttl 30초, loop_wait 10초, retry_timeout 10초입니다. Kubernetes kubelet은 노드 Lease를 기본 10초마다 갱신하고, 실패하면 200ms에서 시작해 7초까지 늘어나는 [지수 백오프](exponential-backoff)로 다시 시도합니다.",
        ],
        note: {
          kind: "cost",
          text: "갱신이 잦을수록 서버가 받는 요청이 늘어납니다. Chubby 논문은 과부하된 마스터가 KeepAlive 수를 줄이려고 연장 시간을 늘릴 수 있다고 적습니다. 그리고 갱신이 계속 실패하면 보유자는 언제 물러나야 할까요?",
        },
      },
      {
        keyword: "로컬 만료 시각",
        title: "갱신이 끊기면 스스로 물러나기",
        scene: "recv",
        body: [
          "갱신이 닿지 않으면 서버는 TTL 뒤 리스를 거두고 다른 보유자에게 줍니다. 옛 보유자는 그 전에 멈춰야 하므로 자기 시계로 **로컬 만료 시각**을 계산합니다. Chubby 클라이언트도 마스터의 리스 만료 시각을 보수적으로 어림한 로컬 만료 시각을 따로 둡니다.",
          "이 장면에서 A는 TTL 3초 리스를 1초마다 갱신했고 응답은 모두 1초 늦게 도착했습니다. 0초부터 A의 요청이 닿지 않았습니다. etcd는 3.0초에 리스를 거둬 키를 지웠고, B가 곧바로 잠금을 얻었습니다. 마지막 응답이 도착한 0.7초부터 TTL을 센 A는 3.7초에야 멈췄고, A와 B가 0.7초 동안 함께 보유자로 행동했습니다.",
          "Chubby 논문은 로컬 만료 시각이 KeepAlive 응답이 오는 데 걸린 시간과 마스터 시계의 빠르기를 보수적으로 가정해야 한다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "응답이 늦게 온 만큼 A의 셈이 길어졌습니다. 서버보다 먼저 멈추려면 어디서부터 세야 할까요?",
        },
      },
      {
        keyword: "안전 여유",
        title: "보낸 시각부터 세고 여유 빼기",
        scene: "send",
        body: [
          "서버는 갱신 요청을 받은 뒤에 TTL을 새로 세고, 요청은 보낸 뒤에야 도착합니다. 보유자가 요청을 보낸 시각부터 TTL을 세면 응답이 늦어도 서버보다 늦게 멈추지 않습니다. 여기에 시계 빠르기 차이와 지연을 덮을 **안전 여유**를 뺍니다.",
          "이 장면은 앞 장면과 같은 조건에서 보낸 시각부터 세고 0.5초를 뺀 기록입니다. A는 2.2초에 멈췄고, etcd는 2.9초에 리스를 거뒀으며, B는 그 뒤에 잠금을 얻었습니다. A는 만료보다 0.7초 먼저 물러났습니다.",
          "Gray와 Cheriton의 리스 논문은 리스가 잘 동작하는 시계에 기댄다고 설명합니다. 클라이언트 시계가 너무 느리면 서버가 만료로 본 리스를 계속 쓸 수 있고, 최소한 시계 빠르기 차이에 알려진 상한이 있어야 합니다. Chubby도 서버 시계가 클라이언트 시계보다 알려진 비율 이상 빠르지 않다고 가정합니다. 시계가 어긋나는 경우는 [시계 오차](clock-skew) 항목에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "이 검사는 보유자가 실행 중일 때만 돕니다. GC나 SIGSTOP으로 멈춘 프로세스는 만료를 확인하지 못하므로, 쓰기는 저장소가 [펜싱 토큰](fencing-token)으로 막아야 합니다. 서버가 만료를 판단하지 않는 Kubernetes Lease는 어떻게 동작할까요?",
        },
      },
      {
        keyword: "Lease 객체",
        title: "Kubernetes Lease에 갱신 시각 남기기",
        scene: "node",
        body: [
          "Kubernetes의 **Lease 객체**는 holderIdentity, leaseDurationSeconds, renewTime을 담습니다. Lease API 문서는 leaseDurationSeconds를 후보가 마지막으로 관찰한 renewTime부터 강제로 가져가기 전에 기다려야 하는 시간이라고 설명합니다. 만료는 서버가 아니라 Lease를 읽는 쪽이 판단합니다. client-go 리더 선출은 기록 속 시각이 정확하다고 보지 않고, 기록이 바뀐 것을 자기 시계로 본 시각부터 셉니다.",
          "노드마다 kube-node-lease 네임스페이스에 같은 이름의 Lease가 있고, kubelet의 [하트비트](heartbeat)는 이 Lease의 renewTime을 고치는 update 요청입니다. 이 장면은 k3s 1.34의 노드 Lease를 0.5초마다 읽은 기록입니다. renewTime은 약 10초마다 바뀌었고 leaseDurationSeconds는 40이었습니다.",
          "리더 선출도 같은 객체를 씁니다. client-go가 Lease로 리더를 뽑는 방법은 [리더 선출](leader-election) 항목에서 다룹니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Lease",
        gloss: "A right that holds only for a set time (TTL) and is taken back unless renewed.",
      },
      {
        term: "Renewal interval",
        gloss:
          "How often the holder extends its lease. It must be well within the TTL so that one late renewal does no harm.",
      },
      {
        term: "Local lease timeout",
        gloss:
          "The lease's end as the holder computes it on its own clock. It must not fall after the server's.",
      },
      {
        term: "Safety margin",
        gloss:
          "Time taken off the local lease timeout in advance to cover clock rate differences and delays.",
      },
      {
        term: "Lease object",
        gloss:
          "A Kubernetes API object with a holder, leaseDurationSeconds and renewTime. Whoever reads it decides expiry.",
      },
    ],
    chapters: [
      {
        keyword: "Lease",
        title: "Grant a right only for a set time",
        scene: "expiry",
        body: [
          "The simplest way is to give a right with a deadline attached. A **lease** is a right that holds only for a set time (TTL) and is taken back unless the holder renews it. The etcd docs say a lease expires if the cluster does not receive a keepAlive within the TTL, and all keys attached to it are deleted.",
          "This scene is a recorded run on a single etcd 3.6.6 member: a key attached to a 5 s lease, renewed every third of the TTL three times, then left. The key was deleted 5.4 s after the last renewal reply. Three repetitions all gave 5.4 s, and with a 2 s TTL it took 2.2 to 2.4 s. etcd checks for expired leases every 500 ms.",
          "etcd can grant a longer TTL than requested. A lease requested for 1 s was granted for 2 s. The etcd code takes 1.5 times the election timeout, rounded up to whole seconds, as the minimum TTL and extends shorter requests to it. With the default 1 s election timeout the minimum is 2 s. In a cluster of several members, a newly elected etcd leader pushes every lease's expiry back by one election timeout, so expiry can come later than the TTL.",
        ],
        note: {
          kind: "limit",
          text: "A live holder must renew before the lease ends. How often should it renew?",
        },
      },
      {
        keyword: "Renewal interval",
        title: "Renew several times within the TTL",
        scene: "interval",
        body: [
          "With a **renewal interval** close to the TTL, one late renewal loses the lease. This scene renews a 3 s lease every 1 s and every 2.5 s, and from 4.9 s the network holds every byte for 1.5 s.",
          "With 1 s renewals, a renewal had arrived at 4.0 s just before the stall, so the lease survived although the renewal sent during the stall arrived at 6.4 s. With 2.5 s renewals the last renewal to arrive was at 2.5 s. The renewal sent at 5.0 s got its reply at 6.4 s, and by then the lease was gone.",
          "Patroni requires loop_wait + 2 * retry_timeout <= ttl, with defaults of ttl 30 s, loop_wait 10 s and retry_timeout 10 s. The Kubernetes kubelet renews its node Lease every 10 s by default and on failure retries with [exponential backoff](exponential-backoff) starting at 200 ms and capped at 7 s.",
        ],
        note: {
          kind: "cost",
          text: "More frequent renewals mean more requests for the server. The Chubby paper notes that an overloaded master may use longer extensions to cut the number of KeepAlives. And when renewals keep failing, when should the holder step down?",
        },
      },
      {
        keyword: "Local lease timeout",
        title: "Step down on your own when renewals stop",
        scene: "recv",
        body: [
          "When renewals stop arriving, the server takes the lease back after the TTL and gives it to someone else. The old holder must stop before that, so it computes a **local lease timeout** on its own clock. A Chubby client likewise keeps a local lease timeout that is a conservative approximation of the master's.",
          "In this scene A renewed a 3 s lease every second and every reply arrived 1 s late. From 0 s A's requests were dropped. etcd took the lease back at 3.0 s and deleted the key, and B got the lock right away. A counted the TTL from when its last reply arrived at 0.7 s and stopped only at 3.7 s, so A and B acted as holders together for 0.7 s.",
          "The Chubby paper says the local lease timeout must make conservative assumptions about the time the KeepAlive reply spent in flight and the rate at which the master's clock advances.",
        ],
        note: {
          kind: "limit",
          text: "A's count ran long by as much as the reply was late. Where should it count from to stop before the server does?",
        },
      },
      {
        keyword: "Safety margin",
        title: "Count from the send time and keep a margin",
        scene: "send",
        body: [
          "The server restarts the TTL only after it receives the renewal, and a request arrives only after it is sent. A holder that counts the TTL from when it sent the request does not stop later than the server, however late the reply. It then subtracts a **safety margin** for clock rate differences and delays.",
          "This scene is the previous setup, counting from the send time minus 0.5 s. A stopped at 2.2 s, etcd took the lease back at 2.9 s, and B got the lock after that. A stepped down 0.7 s before the expiry.",
          "Gray and Cheriton's leases paper says leases depend on well-behaved clocks. A client clock that runs too slowly may keep using a lease the server regards as expired, and at a minimum clocks need a known bounded drift. Chubby likewise requires that the server's clock advance no faster than a known constant factor faster than the client's. How clocks go wrong is covered in [clock skew](clock-skew).",
        ],
        note: {
          kind: "limit",
          text: "This check helps only while the holder runs. A process stopped by GC or SIGSTOP cannot check expiry, so the store has to refuse its writes with a [fencing token](fencing-token). How does a Kubernetes Lease work, where no server decides expiry?",
        },
      },
      {
        keyword: "Lease object",
        title: "Record the renew time in a Kubernetes Lease",
        scene: "node",
        body: [
          "A Kubernetes **Lease object** holds holderIdentity, leaseDurationSeconds and renewTime. The Lease API reference describes leaseDurationSeconds as how long candidates must wait to force-acquire the lease, measured against the last observed renewTime. Whoever reads the Lease decides expiry, not the server. client-go's leader election does not treat the timestamps in the record as accurate; it counts from when its own clock saw the record change.",
          "Every Node has a Lease of the same name in the kube-node-lease namespace, and each kubelet heartbeat is an update to that Lease's renewTime. This scene reads the node Lease on k3s 1.34 every 0.5 s. renewTime changed about every 10 s, and leaseDurationSeconds was 40.",
          "Leader election uses the same object. How client-go elects a leader with a Lease is covered in [leader election](leader-election).",
        ],
      },
    ],
  },
};
