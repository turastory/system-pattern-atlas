import type { SceneId } from "@/entities/pattern/catalog/split-brain/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/split-brain.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/split-brain에서 기록한 실행입니다
// (redis:7.4.12, etcd 3.6.6, postgres:17.12).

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
        term: "스플릿 브레인",
        gloss: "갈라진 양쪽이 각자 리더로 행동하며 쓰기를 받아 데이터가 갈라지는 장애입니다.",
      },
      {
        term: "네트워크 파티션",
        gloss: "네트워크 장애로 노드들이 서로 통신하지 못하는 무리로 갈라지는 장애입니다.",
        slug: "network-partition",
      },
      {
        term: "마지막 장애 조치 우선",
        gloss:
          "분할이 풀리면 가장 나중에 승격된 마스터의 설정이 퍼지고, 다른 쪽 쓰기는 버려지는 Redis Sentinel의 규칙입니다.",
      },
      {
        term: "min-replicas-to-write",
        gloss: "연결된 복제본이 이 수보다 적으면 마스터가 쓰기를 거절하게 하는 Redis 설정입니다.",
      },
      {
        term: "쿼럼",
        gloss:
          "결정을 내리는 데 필요한 최소 노드 수입니다. 과반으로 정하면 갈라진 두 무리가 동시에 결정을 내리지 못합니다.",
        slug: "quorum",
      },
      {
        term: "리스",
        gloss:
          "정한 시간 동안만 유효한 권한입니다. 갱신하지 않으면 만료되고 다른 노드가 넘겨받습니다.",
        slug: "lease",
      },
      {
        term: "펜싱 토큰",
        gloss:
          "잠금을 내줄 때마다 커지는 번호입니다. 저장소는 이미 본 번호보다 작은 번호의 쓰기를 거절합니다.",
        slug: "fencing-token",
      },
    ],
    chapters: [
      {
        keyword: "스플릿 브레인",
        title: "마스터 둘이 함께 쓰기 받기",
        scene: "split",
        body: [
          "**스플릿 브레인**은 갈라진 양쪽이 각자 리더로 행동하며 쓰기를 받아 데이터가 갈라지는 장애입니다. 시작은 보통 **네트워크 파티션**입니다. 양쪽이 서로 죽었다고 보고, 장애 조치가 반대쪽에 새 리더를 세웁니다. Alquraan 등(OSDI 2018)이 분석한 분할 장애에서 [리더 선출](leader-election)의 가장 흔한 결함이 리더 둘이 동시에 있는 것이었습니다.",
          "이 장면은 Redis 7.4 마스터 하나, 복제본 둘, 각 상자에 Sentinel 하나를 두고 기록한 실행입니다. 마스터 r1과 그 클라이언트 c1을 나머지 두 상자에서 끊자, 과반 Sentinel이 2.7초 뒤 r3를 마스터로 올렸습니다. 끊긴 r1은 그 사실을 모르고 c1의 쓰기를 계속 받았습니다.",
          "분할이 이어진 약 14초 동안 r1은 c1의 쓰기 55건에, r3는 c2의 쓰기 43건에 OK를 돌려줬습니다. 두 클라이언트 모두 실패를 보지 못했습니다.",
        ],
        note: {
          kind: "limit",
          text: "양쪽 마스터가 모두 쓰기를 확인해 줬습니다. 분할이 풀리면 두 쪽의 쓰기는 어떻게 합쳐질까요?",
        },
      },
      {
        keyword: "마지막 장애 조치 우선",
        title: "합칠 때 한쪽 쓰기 버리기",
        scene: "merge",
        body: [
          "Redis Sentinel은 분할이 풀리면 **마지막 장애 조치 우선** 규칙을 따릅니다. Sentinel 문서는 가장 나중에 승격된 마스터의 설정이 모든 Sentinel에 퍼지고, 옛 마스터는 복제본으로 바뀌면서 분할 중에 받은 쓰기를 잃는다고 설명합니다.",
          "이 장면은 첫 장면을 분할이 풀린 뒤까지 이어 본 기록입니다. 연결을 되살리고 10.2초 뒤 r1이 r3의 복제본이 됐습니다. 그 뒤 r1과 r3 어디에도 c1이 쓴 55건은 하나도 없었고, c2가 쓴 43건은 모두 남았습니다.",
          "GitHub의 2018년 10월 장애도 같은 모양이었습니다. 43초 동안의 분할 중 MySQL 쓰기가 다른 데이터센터로 넘어갔고, 양쪽 데이터센터에 서로에게 없는 쓰기가 생겼습니다. GitHub는 24시간 넘게 서비스를 저하된 상태로 운영했고, 갈라진 쓰기는 binlog로 따로 분석했습니다.",
        ],
        note: {
          kind: "limit",
          text: "버려진 쓰기를 받은 클라이언트는 OK를 받았습니다. 옛 마스터가 처음부터 쓰기를 거절하게 할 수는 없을까요?",
        },
      },
      {
        keyword: "min-replicas-to-write",
        title: "복제본 확인이 끊기면 쓰기 멈추기",
        scene: "minReplicas",
        body: [
          "**min-replicas-to-write**를 1로 두면 Redis 마스터는 응답하는 복제본이 하나도 없을 때 쓰기를 거절합니다. Sentinel 문서는 이 설정과 min-replicas-max-lag 10을 쓰면 끊긴 옛 마스터가 10초 뒤 쓰기를 받지 않게 된다고 설명합니다.",
          "이 장면은 같은 실행에 이 설정만 더한 기록입니다. r1은 분할 10.8초 뒤부터 NOREPLICAS로 쓰기를 거절했습니다. 그 전 43건에는 OK를 돌려줬고, 분할이 풀린 뒤 이 43건은 하나도 남지 않았습니다.",
          "새 마스터 r3도 복제본 r2가 붙기 전에 들어온 c2의 쓰기 3건을 같은 오류로 거절했습니다.",
        ],
        note: {
          kind: "cost",
          text: "거절이 시작되기 전까지의 쓰기는 여전히 사라지고, 복제본이 없으면 정상 마스터도 쓰기를 멈춥니다. 확인된 쓰기를 하나도 잃지 않으려면 무엇이 필요할까요?",
        },
      },
      {
        keyword: "쿼럼",
        title: "과반이 있는 쪽만 커밋하기",
        scene: "quorum",
        body: [
          "과반 **쿼럼**을 쓰는 시스템은 갈라진 두 무리가 동시에 결정을 내리지 못합니다. 과반은 한쪽에만 있기 때문입니다. [Raft](raft)는 한 term에 리더가 많아야 하나라는 성질을 보장하고, etcd는 리더도 과반의 확인을 받은 쓰기만 커밋합니다. Elasticsearch 문서도 쿼럼으로 스플릿 브레인을 막는다고 설명합니다.",
          "이 장면은 etcd 3.6.6 멤버 셋에서 리더 e1을 나머지 둘에서 끊은 기록입니다. 1.7초 뒤 e3가 새 리더가 됐고, e1은 1.4초 뒤 스스로 물러났습니다. e1로 보낸 쓰기 9번은 모두 클라이언트 타임아웃이었고, 분할이 풀린 뒤 그중 남은 것은 없었습니다.",
          "e2로 보낸 쓰기는 30건이 성공했고, 분할이 풀린 뒤 31건이 남았습니다. 분할 직후 타임아웃을 받은 첫 쓰기가 실제로는 커밋됐기 때문입니다. 확인을 받고 사라진 쓰기는 없었습니다.",
        ],
        note: {
          kind: "cost",
          text: "소수 쪽은 쓰기를 받지 못하고, 타임아웃을 받은 쓰기가 반영됐을 수도 있습니다. 그런데 리더가 스스로 물러나기 전에 일을 멈추면 어떻게 될까요?",
        },
      },
      {
        keyword: "리스",
        title: "만료 시각까지만 리더로 일하기",
        scene: "lease",
        body: [
          "**리스**는 정한 시간 동안만 유효한 권한입니다. Chubby는 마스터 리스를 두어, 리스가 남은 동안 다른 마스터를 뽑지 않습니다. 잠금을 쥔 클라이언트가 사라져도 리스가 끝나면 다른 클라이언트가 잠금을 가져갈 수 있습니다.",
          "이 장면은 etcd의 2초 리스 잠금으로 기록한 실행입니다. A는 잠금을 얻고 리스가 남았는지 확인한 직후 SIGSTOP으로 5초 멈췄습니다. 리스가 끝나자 B가 잠금을 얻어 PostgreSQL 행에 B를 썼습니다. 다시 움직인 A는 아직 잠금을 쥐었다고 믿고 A를 써서 B의 쓰기를 덮었습니다.",
          "Kleppmann은 GC 일시 정지가 리스 만료 시간보다 길어지면 클라이언트가 만료를 알아채지 못한 채 공유 저장소에 쓸 수 있다고 설명합니다. Redis의 Redlock도 지연, 일시 정지, [시계 드리프트](clock-skew)가 잠금 유효 시간보다 작다고 가정합니다. 클라이언트가 쓰기 전에 리스를 확인하는 방식만으로는 확인과 쓰기 사이의 틈을 닫지 못합니다.",
        ],
        note: {
          kind: "limit",
          text: "A는 확인한 그 순간에는 옳았습니다. 멈춘 뒤 돌아온 클라이언트의 쓰기를 누가 막아야 할까요?",
        },
      },
      {
        keyword: "펜싱 토큰",
        title: "저장소가 옛 토큰의 쓰기 거절하기",
        scene: "fence",
        body: [
          "**펜싱 토큰**은 잠금을 내줄 때마다 커지는 번호입니다. Kleppmann의 예에서 저장소는 토큰 34의 쓰기를 처리한 뒤 들어온 토큰 33의 쓰기를 거절합니다. Chubby의 sequencer도 잠금 세대 번호를 담아, 서버가 확인하고 낡았으면 거절합니다. etcd 문서는 etcd에서는 revision 번호가 펜싱 토큰에 해당한다고 설명합니다.",
          "이 장면은 앞 장면과 같은 실행에 펜싱 조건을 더한 기록입니다. UPDATE는 저장된 fence 값이 자기 토큰보다 크지 않을 때만 행을 바꿉니다. B가 토큰 39로 쓴 뒤, 멈췄다 돌아온 A의 토큰 37 쓰기는 UPDATE 0으로 끝났습니다. 행에는 B와 fence 39가 남았습니다.",
          "판정은 저장소가 하므로 A가 얼마나 오래 멈췄는지와 상관없이 같은 결과가 나옵니다.",
        ],
        note: {
          kind: "cost",
          text: "저장소가 토큰을 받아 비교할 수 있어야 하고, 잠금이 지키는 모든 쓰기 경로에 토큰을 넘겨야 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Split brain",
        gloss: "Both sides of a split act as leader and take writes, so the data diverges.",
      },
      {
        term: "Network partition",
        gloss: "A network fault splits the nodes into groups that cannot reach each other.",
        slug: "network-partition",
      },
      {
        term: "Last failover wins",
        gloss:
          "Redis Sentinel's rule: after a partition heals, the config of the latest promoted master spreads and the other side's writes are dropped.",
      },
      {
        term: "min-replicas-to-write",
        gloss:
          "A Redis setting that makes a master refuse writes when fewer replicas than this are connected.",
      },
      {
        term: "Quorum",
        gloss:
          "The fewest nodes needed for a decision. With a majority, two split groups cannot both decide.",
        slug: "quorum",
      },
      {
        term: "Lease",
        gloss:
          "A right that holds only for a set time. Unless renewed it expires and another node can take over.",
        slug: "lease",
      },
      {
        term: "Fencing token",
        gloss:
          "A number that grows each time the lock is granted. The store refuses writes with a lower number than one it has seen.",
        slug: "fencing-token",
      },
    ],
    chapters: [
      {
        keyword: "Split brain",
        title: "Two masters take writes",
        scene: "split",
        body: [
          "**Split brain** is when both sides of a split act as leader and take writes, so the data diverges. It usually starts with a **network partition**: each side decides the other is dead, and failover puts a new leader on the far side. In the partition failures Alquraan et al. (OSDI 2018) analysed, the most common flaw in [leader election](leader-election) was two leaders at once.",
          "This scene is a recorded run of Redis 7.4 with one master, two replicas and a Sentinel in each box. When the master r1 and its client c1 were cut off from the other two boxes, the majority of Sentinels promoted r3 2.7 s later. The cut-off r1 did not know and kept taking c1's writes.",
          "During the roughly 14 s cut, r1 answered OK to 55 writes from c1 and r3 answered OK to 43 writes from c2. Neither client saw a failure.",
        ],
        note: {
          kind: "limit",
          text: "Both masters acknowledged writes. When the cut heals, how are the two sides merged?",
        },
      },
      {
        keyword: "Last failover wins",
        title: "Merging drops one side's writes",
        scene: "merge",
        body: [
          "After a partition heals, Redis Sentinel follows **last failover wins**. The Sentinel docs say the config of the latest promoted master spreads to every Sentinel, and the old master turns into a replica and loses the writes it took during the partition.",
          "This scene follows the first run past the heal. 10.2 s after the link came back, r1 became a replica of r3. After that none of c1's 55 writes was on r1 or r3, and all 43 of c2's writes were.",
          "GitHub's October 2018 incident had the same shape. During a 43-second partition MySQL writes moved to the other data centre, and each data centre ended up with writes the other lacked. GitHub ran degraded for more than 24 hours and analysed the binlogs of the diverged writes separately.",
        ],
        note: {
          kind: "limit",
          text: "The clients whose writes were dropped had been told OK. Could the old master refuse writes from the start?",
        },
      },
      {
        keyword: "min-replicas-to-write",
        title: "Stop writing when no replica answers",
        scene: "minReplicas",
        body: [
          "With **min-replicas-to-write** set to 1, a Redis master refuses writes when no replica answers. The Sentinel docs say that with this setting and min-replicas-max-lag 10, a cut-off old master stops taking writes after 10 s.",
          "This scene is the same run with only that setting added. r1 refused writes with NOREPLICAS from 10.8 s after the cut. It had answered OK to 43 writes before that, and after the heal none of those 43 remained.",
          "The new master r3 also refused 3 of c2's writes with the same error before the replica r2 attached.",
        ],
        note: {
          kind: "cost",
          text: "Writes before the refusals start are still lost, and a healthy master with no replica stops writing too. What would it take to lose no acknowledged write at all?",
        },
      },
      {
        keyword: "Quorum",
        title: "Commit only where the majority is",
        scene: "quorum",
        body: [
          "With a majority **quorum**, two split groups cannot both decide, because only one side holds a majority. [Raft](raft) guarantees at most one leader per term, and etcd's leader commits only writes a majority has confirmed. The Elasticsearch docs also describe quorums as what prevents split brain.",
          "This scene is a recorded run of three etcd 3.6.6 members with the leader e1 cut off from the other two. e3 became leader 1.7 s later, and e1 stepped down on its own after 1.4 s. All 9 writes sent through e1 ended in client timeouts, and none of them remained after the heal.",
          "Through e2, 30 writes succeeded and 31 remained after the heal: the first write, which timed out right after the cut, had in fact been committed. No acknowledged write was lost.",
        ],
        note: {
          kind: "cost",
          text: "The minority takes no writes, and a write that timed out may still have been applied. But what if a leader stops working before it steps down?",
        },
      },
      {
        keyword: "Lease",
        title: "Lead only until the lease ends",
        scene: "lease",
        body: [
          "A **lease** is a right that holds only for a set time. Chubby gives its master a lease, and no other master is elected while it lasts. If the client holding a lock disappears, another client can take the lock once the lease ends.",
          "This scene is a recorded run with a 2 s etcd lease lock. A got the lock, checked that its lease still had time left, and was then stopped with SIGSTOP for 5 s. When the lease ended B got the lock and wrote B to a PostgreSQL row. A woke up still believing it held the lock, wrote A, and overwrote B's write.",
          "Kleppmann explains that if a GC pause lasts longer than the lease, the client can write to shared storage without noticing that the lease expired. Redis's Redlock likewise assumes that delays, pauses and [clock drift](clock-skew) are small relative to the lock's time to live. A client that checks its lease before writing cannot close the gap between the check and the write.",
        ],
        note: {
          kind: "limit",
          text: "A was right at the moment it checked. Who should stop the write of a client that comes back after a pause?",
        },
      },
      {
        keyword: "Fencing token",
        title: "The store refuses an old token",
        scene: "fence",
        body: [
          "A **fencing token** is a number that grows each time the lock is granted. In Kleppmann's example the store, having processed a write with token 34, refuses a later write with token 33. Chubby's sequencer also carries the lock generation number, which servers check and reject when stale. The etcd docs say that in etcd the revision number plays the role of the fencing token.",
          "This scene is the previous run with a fencing condition added. The UPDATE changes the row only when the stored fence is not greater than its token. After B wrote with token 39, A's write with token 37 after its pause ended in UPDATE 0. The row kept B and fence 39.",
          "The store makes the decision, so the result is the same however long A was stopped.",
        ],
        note: {
          kind: "cost",
          text: "The store must accept the token and compare it, and every write path the lock protects must pass the token along.",
        },
      },
    ],
  },
};
