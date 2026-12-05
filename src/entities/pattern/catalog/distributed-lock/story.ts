import type { SceneId } from "@/entities/pattern/catalog/distributed-lock/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/distributed-lock.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/distributed-lock에서 한 머신의 Docker로 기록한 실행입니다
// (redis:7.4의 Redis 7.4.12, etcd 3.6.6).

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
        term: "SET NX",
        gloss: "Redis에서 키가 없을 때만 값을 쓰는 명령입니다. 이미 있으면 nil을 돌려줍니다.",
      },
      {
        term: "리스",
        gloss: "정해진 시간 동안만 유효하고, 갱신하지 않으면 저절로 끝나는 권한입니다.",
        slug: "lease",
      },
      {
        term: "고유 값",
        gloss:
          "잠금을 잡을 때 키에 넣는 무작위 값입니다. 풀 때 이 값이 같은지 보고 내 잠금만 지웁니다.",
      },
      {
        term: "비동기 복제",
        gloss:
          "primary가 쓰기에 응답한 뒤 replica로 보내는 복제입니다. 그사이 쓰기를 잃을 수 있습니다.",
      },
      {
        term: "Redlock",
        gloss:
          "독립된 Redis 여러 대의 과반에서 같은 키를 잡고, 걸린 시간을 뺀 유효 시간 안에서만 잠금을 쓰는 알고리즘입니다.",
      },
      {
        term: "펜싱 토큰",
        gloss:
          "잠금을 줄 때마다 커지는 번호입니다. 저장소는 이미 본 번호보다 작은 번호의 쓰기를 거절합니다.",
        slug: "fencing-token",
      },
    ],
    chapters: [
      {
        keyword: "SET NX",
        title: "Redis 키 하나로 잠그기",
        scene: "nx",
        body: [
          "가장 단순한 분산 락은 Redis 키 하나입니다. **SET NX**는 키가 없을 때만 값을 쓰고, 키가 이미 있으면 nil을 돌려줍니다. OK를 받은 클라이언트만 자원을 다룹니다.",
          "이 장면은 한 머신의 Docker에서 Redis 7.4.12로 기록한 실행입니다. A가 OK를 받은 동안 B의 SET NX는 nil을 받았습니다. B는 500ms 간격으로 10번 시도해 모두 nil을 받았고, 그중 8번은 A를 SIGKILL로 죽인 뒤였습니다. 키는 만료 시간이 없다는 뜻의 PTTL -1로 남았습니다.",
        ],
        note: {
          kind: "limit",
          text: "보유자가 죽으면 잠금이 영원히 남습니다. 잠금이 저절로 풀리게 하려면 무엇을 붙여야 할까요?",
        },
      },
      {
        keyword: "리스",
        title: "만료 시간을 붙여 잠그기",
        scene: "del",
        body: [
          "키에 만료 시간을 붙이면 보유자가 죽어도 잠금이 풀립니다. Kleppmann은 이런 잠금을 **리스**라고 부르고, 죽은 클라이언트가 잠금을 영원히 쥐지 않게 하려면 늘 두는 것이 좋다고 설명합니다. Redis에서는 SET job 값 NX PX 2000처럼 밀리초 단위 만료를 함께 겁니다.",
          "만료는 보유자가 일을 마쳤는지 보지 않습니다. 이 장면에서 A는 2초 TTL로 잠금을 얻은 직후 SIGSTOP으로 3초 멈췄습니다. A의 키가 2.1초에 사라지자 B가 잠금을 얻었습니다. 깨어난 A는 __DEL__로 잠금을 풀었고 1을 돌려받았는데, 지워진 키는 B의 것이었습니다. 곧바로 C가 잠금을 얻어 B와 C가 함께 잠금을 쥐었다고 여겼습니다. B의 해제는 0을 돌려받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "DEL은 키가 누구 것인지 보지 않습니다. 내 잠금일 때만 풀려면 어떻게 해야 할까요?",
        },
      },
      {
        keyword: "고유 값",
        title: "내 값일 때만 풀기",
        scene: "lua",
        body: [
          "Redis 문서는 잠금 값을 모든 클라이언트와 요청에서 겹치지 않는 무작위 값으로 정하라고 합니다. 풀 때는 키의 값이 내 **고유 값**과 같을 때만 지우는 스크립트를 씁니다. Redis 8.4부터는 DELEX key IFEQ 값으로 같은 일을 합니다.",
          "이 장면은 둘째 장면과 같은 실행에서 A의 해제만 __release.lua__로 바꾼 기록입니다. 깨어난 A의 스크립트는 0을 돌려받았고 B의 잠금은 남았습니다. C는 B가 일을 마치고 풀 때까지 기다렸다가 5번째 시도에 잠금을 얻었습니다.",
          "스크립트는 남의 잠금을 지우지 않을 뿐입니다. A는 멈춘 동안 잠금을 잃은 것을 몰랐습니다. A와 B가 모두 잠금을 쥐었다고 여긴 2.2초부터 3.1초까지가 붉게 표시됩니다.",
        ],
        note: {
          kind: "limit",
          text: "Redis가 한 대뿐이면 그 한 대가 죽을 때 잠금도 멈춥니다. replica를 두고 장애를 넘기면 될까요?",
        },
      },
      {
        keyword: "비동기 복제",
        title: "replica로 장애 넘기기",
        scene: "failover",
        body: [
          "Redis 문서는 primary가 죽으면 replica를 쓰는 방법으로는 상호 배제를 지킬 수 없다고 설명합니다. Redis 복제는 **비동기 복제**라서, 잠금 쓰기가 replica에 닿기 전에 primary가 죽을 수 있습니다.",
          "이 장면은 그 순서를 일부러 만든 기록입니다. 잠금 쓰기가 replica에 닿지 않도록 replica를 docker network disconnect로 먼저 끊었습니다. A가 primary에서 OK를 받은 뒤 primary를 죽이고 replica를 REPLICAOF NO ONE으로 승격했습니다. 승격된 replica에는 잠금 키가 없었고, B도 OK를 받았습니다. 복제가 늦어지는 현상은 [복제 지연](replication-lag) 항목에서 다룹니다.",
          "효율을 위한 잠금이라면 이 위험을 받아들일 수 있습니다. Kleppmann은 그런 잠금에는 Redis 한 대, 필요하면 비동기 replica 하나로 충분하다고 봅니다.",
        ],
        note: {
          kind: "limit",
          text: "replica는 primary의 쓰기를 늦게 받습니다. 서로 복제하지 않는 Redis 여러 대에 각각 잠그면 어떨까요?",
        },
      },
      {
        keyword: "Redlock",
        title: "독립된 Redis 과반에서 잠그기",
        scene: "redlock",
        body: [
          "**Redlock**은 서로 복제하지 않는 Redis N대에 같은 키와 값으로 동시에 잠금을 겁니다. 인스턴스마다 TTL보다 훨씬 짧은 타임아웃을 둡니다. [과반](quorum)(N=5이면 3대)에서 OK를 받고 걸린 시간이 TTL보다 짧을 때만 잠금을 얻은 것으로 봅니다. 유효 시간은 TTL에서 걸린 시간을 뺀 값이고, 실패하면 모든 인스턴스에서 풉니다.",
          "이 장면에서는 5대 중 r5를 docker pause로 멈췄습니다. A는 4/5로 잠금을 얻었고 유효 시간은 1938ms였습니다. 이어서 A를 3초 멈추자 TTL이 끝난 뒤 B도 4/5로 잠금을 얻어 저장소에 B를 썼습니다. 깨어난 A는 A를 써서 B의 쓰기를 덮었습니다. 두 보유자가 함께 쓰는 장애는 [스플릿 브레인](split-brain) 항목에서 다룹니다.",
          "Redis 문서는 보유자가 유효 시간 안에 일을 마칠 때만 상호 배제가 보장된다고 설명합니다. Kleppmann은 한 노드의 시계가 앞으로 뛰어 키가 일찍 만료되면 두 클라이언트가 모두 잠금을 쥐었다고 믿을 수 있다고 지적합니다. Redis 문서도 TTL 만료가 단조 시계를 쓰지 않아 벽시계가 바뀌면 둘 이상이 잠금을 얻을 수 있다고 적습니다. 이 실행은 시계를 바꾸지 않았습니다. 시계 차이는 [시계 오차](clock-skew) 항목에서 다룹니다. antirez는 반론에서 남은 시간을 확인한 뒤 멈추는 문제는 만료가 있는 모든 잠금에 공통이라고 답했습니다.",
        ],
        note: {
          kind: "limit",
          text: "어떤 잠금도 멈췄다 돌아온 보유자를 스스로 막지 못합니다. 그렇다면 그 쓰기는 누가 막아야 할까요?",
        },
      },
      {
        keyword: "펜싱 토큰",
        title: "저장소가 토큰 검사하기",
        scene: "fenced",
        body: [
          "**펜싱 토큰**은 잠금을 줄 때마다 커지는 번호입니다. 클라이언트는 쓰기에 토큰을 붙이고, 저장소는 이미 본 토큰보다 작은 토큰의 쓰기를 거절합니다. Kleppmann은 Redlock의 무작위 값이 커지는 순서를 주지 못해 토큰이 될 수 없다고 설명합니다. 대신 ZooKeeper 같은 합의 시스템을 쓰고 zxid나 znode 버전을 토큰으로 쓰라고 권합니다.",
          "이 장면은 etcd 3.6.6의 잠금 API로 기록했습니다. etcd는 [래프트](raft)로 클러스터 일관성을 지키는 키-값 저장소이고, 잠금은 리스가 끝나면 풀립니다. 토큰은 잠금 키의 create revision입니다. 저장소는 Redis 키 doc 옆에 fence를 두고, 토큰이 fence보다 작지 않을 때만 쓰는 스크립트로 쓰기를 받았습니다.",
          "A는 토큰 2로 잠금을 얻고 5초 멈췄습니다. B는 토큰 3으로 쓰고 fence를 3으로 올렸습니다. 깨어난 A의 토큰 2 쓰기는 0을 돌려받았고 doc에는 B가 남았습니다. 반론에서 antirez는 고유 값과 저장소의 check-and-set으로도 같은 목적을 이룰 수 있다고 답했습니다. 어느 쪽이든 검사는 저장소가 합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "SET NX",
        gloss:
          "The Redis command that sets a key only if it does not exist. Otherwise it returns nil.",
      },
      {
        term: "Lease",
        gloss: "A grant that is valid for a fixed time and ends by itself unless renewed.",
        slug: "lease",
      },
      {
        term: "Unique value",
        gloss:
          "The random value a client puts in the lock key. On release it deletes the key only if the value is still its own.",
      },
      {
        term: "Asynchronous replication",
        gloss:
          "Replication the primary sends to the replica after it has answered the write. A write can be lost in between.",
      },
      {
        term: "Redlock",
        gloss:
          "An algorithm that takes the same key on a majority of independent Redis instances and uses the lock only within the validity time left after the time spent.",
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
        keyword: "SET NX",
        title: "Lock with one Redis key",
        scene: "nx",
        body: [
          "The simplest distributed lock is one Redis key. **SET NX** sets the key only if it does not exist and returns nil when it does. Only the client that got OK works on the resource.",
          "This scene is a run recorded with Redis 7.4.12 in Docker on one machine. While A held the OK, B's SET NX got nil. B tried 10 times, 500 ms apart, and got nil every time, 8 of them after A was killed with SIGKILL. The key stayed with PTTL -1, meaning it has no expiry.",
        ],
        note: {
          kind: "limit",
          text: "If the holder dies, the lock stays forever. What must the lock carry so it frees itself?",
        },
      },
      {
        keyword: "Lease",
        title: "Lock with an expiry",
        scene: "del",
        body: [
          "With an expiry on the key, the lock frees itself even if its holder dies. Kleppmann calls such a lock a **lease** and says the timeout is always a good idea, so a crashed client does not hold the lock forever. In Redis the expiry goes on the same command, as in SET job value NX PX 2000.",
          "The expiry does not check whether the holder has finished. In this scene A got the lock with a 2 s TTL and was stopped with SIGSTOP for 3 s right after. A's key disappeared at 2.1 s and B got the lock. A woke up, released with __DEL__ and got 1, but the key it deleted was B's. C got the lock at once, so B and C both took themselves to hold it. B's release got 0.",
        ],
        note: {
          kind: "limit",
          text: "DEL does not look at whose key it is. How do you release the lock only when it is yours?",
        },
      },
      {
        keyword: "Unique value",
        title: "Release only your own value",
        scene: "lua",
        body: [
          "The Redis docs say the lock value must be random and unique across all clients and all lock requests. Release uses a script that deletes the key only if it still holds your **unique value**. From Redis 8.4, DELEX key IFEQ value does the same.",
          "This scene is the same run as the previous one with only A's release changed to __release.lua__. A's script returned 0 after it woke up, and B's lock stayed. C waited until B finished and released, and got the lock on its 5th try.",
          "The script only keeps A from deleting another client's lock. A did not know it had lost the lock while it was stopped. The stretch from 2.2 s to 3.1 s where A and B both took themselves to hold the lock is shown in red.",
        ],
        note: {
          kind: "limit",
          text: "With a single Redis, the lock stops when that one instance dies. Can a replica take over when it fails?",
        },
      },
      {
        keyword: "Asynchronous replication",
        title: "Fail over to a replica",
        scene: "failover",
        body: [
          "The Redis docs say that switching to a replica when the master goes down cannot keep mutual exclusion. Redis replication is **asynchronous replication**, so the master can crash before the lock write reaches the replica.",
          "This scene forces that order on purpose. So that the lock write could not reach it, the replica was first cut off with docker network disconnect. A got OK on the primary, then the primary was killed and the replica promoted with REPLICAOF NO ONE. The promoted replica had no lock key, and B got OK too. Replicas falling behind are covered in the [replication lag](replication-lag) entry.",
          "For a lock that only saves work, this risk can be acceptable. Kleppmann suggests a single Redis instance, perhaps with asynchronous replication to a secondary, for such locks.",
        ],
        note: {
          kind: "limit",
          text: "A replica receives the primary's writes late. What if the lock is taken on several Redis instances that do not replicate at all?",
        },
      },
      {
        keyword: "Redlock",
        title: "Lock on a majority of independent Redis",
        scene: "redlock",
        body: [
          "**Redlock** sets the same key and value on N Redis instances that do not replicate, all at once. Each instance gets a timeout much shorter than the TTL. The lock counts only when a [majority](quorum) (3 of N=5) answered OK and the time spent is less than the TTL. Its validity is the TTL minus the time spent, and on failure the client releases every instance.",
          "In this scene r5 of the five instances was paused with docker pause. A got the lock with 4/5 and a validity of 1938 ms. Then A was stopped for 3 s. After the TTL ended B also got 4/5 and wrote B to the store. A woke up, wrote A, and overwrote B's write. Two holders writing together is covered in the [split brain](split-brain) entry.",
          "The Redis docs say mutual exclusion holds only as long as the holder finishes within the validity time. Kleppmann points out that if one node's clock jumps forward and the key expires early, two clients can both believe they hold the lock. The Redis docs also note that TTL expiry does not use a monotonic clock, so a wall-clock shift can let more than one process acquire the lock. This run did not change any clock. Clock differences are covered in the [clock skew](clock-skew) entry. In his reply antirez answered that a pause after checking the time left is a problem shared by every lock with an expiry.",
        ],
        note: {
          kind: "limit",
          text: "No lock can stop a holder that pauses and comes back. So who must stop its write?",
        },
      },
      {
        keyword: "Fencing token",
        title: "The store checks the token",
        scene: "fenced",
        body: [
          "A **fencing token** is a number that grows each time the lock is granted. The client attaches it to every write, and the store refuses a write with a lower token than one it has seen. Kleppmann explains that Redlock's random value does not provide the required monotonicity, so it cannot serve as a token. He recommends a consensus system such as ZooKeeper, with the zxid or the znode version as the token.",
          "This scene was recorded with the lock API of etcd 3.6.6. etcd is a key-value store that keeps the cluster consistent with [Raft](raft), and its lock is released when the lease ends. The token is the create revision of the lock key. The store kept a fence next to the Redis key doc and accepted a write through a script only when the token was not below the fence.",
          "A got the lock with token 2 and was stopped for 5 s. B wrote with token 3 and raised the fence to 3. A woke up, and its write with token 2 returned 0, so doc kept B. In his reply antirez argued that a unique value with check-and-set on the store can serve the same goal. Either way, the store does the check.",
        ],
      },
    ],
  },
};
