import type { HistoryId } from "@/entities/pattern/catalog/linearizability/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/linearizability.tsv (guide.ts와 같은 주장만 씁니다)
// 첫 장면은 모델이고, 나머지는 research/verify/linearizability에서 기록한 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The history the chapter's animation replays. */
  readonly scene: HistoryId;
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
        term: "선형화 가능성",
        gloss: "각 연산이 호출과 응답 사이 어느 한 순간에 즉시 일어난 것처럼 보인다는 조건입니다.",
      },
      {
        term: "실시간 순서",
        gloss: "A가 끝난 뒤 B가 시작하면 B가 A 뒤에 일어난 것으로 보여야 한다는 조건입니다.",
      },
      {
        term: "remote_apply",
        gloss:
          "동기 standby가 커밋을 적용해 그 standby의 쿼리에 보이게 된 뒤 커밋이 돌아오게 하는 PostgreSQL synchronous_commit 값입니다.",
      },
      {
        term: "Raft",
        gloss:
          "복제된 로그를 관리하는 합의 알고리즘입니다. etcd는 선형화 요청을 Raft 합의 과정에 통과시킵니다.",
        slug: "raft",
      },
      {
        term: "serializable 읽기",
        gloss:
          "etcd에서 합의를 거치지 않고 멤버의 로컬 데이터로 답하는 읽기입니다. 과반 기준으로 옛 값일 수 있습니다.",
      },
      {
        term: "엄격한 직렬화 가능성",
        gloss:
          "직렬화 가능성에 실시간 순서를 더한 조건입니다. 선형화 가능성은 트랜잭션이 연산 하나, 객체 하나인 특수한 경우입니다.",
      },
    ],
    chapters: [
      {
        keyword: "선형화 가능성",
        title: "호출과 응답 사이 한 순간에 일어나기",
        scene: "model",
        body: [
          "**선형화 가능성**은 각 연산이 호출과 응답 사이 어느 한 순간에 즉시 일어난 것처럼 보인다는 조건입니다. Herlihy와 Wing이 1990년에 정의했습니다. 값 하나를 여러 클라이언트가 읽고 쓰면, 모든 연산을 그 순간들의 순서로 한 줄에 세울 수 있어야 합니다.",
          "이 장면은 모델입니다. A가 1을 쓰는 동안 B가 읽어 0을 받습니다. 두 연산이 겹치므로 B의 읽기가 먼저 일어난 것으로 볼 수 있습니다. A의 쓰기가 끝난 뒤 시작한 C의 읽기와 B의 다음 읽기는 1을 받습니다. 점은 각 연산이 일어난 것으로 볼 수 있는 순간입니다.",
        ],
        note: {
          kind: "limit",
          text: "겹치는 연산은 어느 순서로 세워도 되지만, 겹치지 않는 연산의 순서는 시계가 정합니다. 그렇다면 쓰기는 primary에, 읽기는 복제본에 보내면 어떻게 될까요?",
        },
      },
      {
        keyword: "실시간 순서",
        title: "커밋이 끝난 뒤 복제본에서 옛 값 읽기",
        scene: "replica",
        body: [
          "**실시간 순서**는 A가 끝난 뒤 B가 시작하면 B가 A 뒤에 일어난 것으로 보여야 한다는 조건입니다. PostgreSQL 스트리밍 복제는 기본이 비동기라, primary의 커밋과 standby에서 보이기까지 짧은 지연이 있습니다.",
          "이 장면은 postgres:17.12 primary와 복제본 하나로 기록한 실행입니다. A가 v = 1과 5,000행을 쓰는 트랜잭션을 커밋한 직후 B가 복제본에서 읽어 0을 받았습니다. 200번 반복에서 198번이 옛 값이었습니다. 한 행만 고치는 쓰기는 이 실행에서 200번 중 0번이었습니다. 이 수는 실행마다 달라질 수 있고, 0번이어도 보장은 아닙니다.",
        ],
        note: {
          kind: "limit",
          text: "B의 읽기는 A의 커밋이 돌아온 뒤 시작했으므로 이 기록은 선형화 가능하지 않습니다. 그렇다면 커밋이 복제본에 반영될 때까지 기다리게 하면 어떨까요?",
        },
      },
      {
        keyword: "remote_apply",
        title: "복제본이 반영할 때까지 커밋 기다리기",
        scene: "remoteApply",
        body: [
          "synchronous_commit을 **remote_apply**로 두면, 커밋은 동기 standby가 커밋 기록을 받아 적용해 그 standby의 쿼리에 보이게 된 뒤 돌아옵니다. __synchronous_standby_names__가 비어 있으면 on과 같아지므로 standby 이름을 함께 적습니다.",
          "같은 반복을 이 설정으로 기록하자 200번 모두 새 값을 읽었습니다. 이 실행에서 5,000행 트랜잭션의 커밋 시간 중앙값은 비동기 1.998ms에서 3.504ms로 늘었습니다.",
        ],
        note: {
          kind: "cost",
          text: "동기 standby가 답하지 않으면 커밋이 끝나지 않을 수 있습니다. 실행 결과 standby 컨테이너를 3초 동안 멈추자 커밋이 3.03초 뒤에 돌아왔습니다. PostgreSQL 문서는 이 설정이 단순한 경우 인과적 일관성으로 읽기를 나눌 수 있게 한다고만 설명합니다. 그렇다면 노드가 여럿이고 네트워크가 끊기면 누가 최신 값을 정할까요?",
        },
      },
      {
        keyword: "Raft",
        title: "합의를 거쳐 읽기",
        scene: "etcdLinearizable",
        body: [
          "etcd는 키-값 연산을 기본으로 선형화하고, 선형화 요청은 **Raft** 합의 과정을 거칩니다. 2014년 Jepsen 분석에서는 자신을 리더로 여기는 노드가 로컬 상태로 답해 옛 값을 읽은 일이 있었습니다.",
          "이 장면은 etcd 3.6.6 멤버 셋으로 기록한 실행입니다. e3를 네트워크에서 떼어 낸 뒤 e1로 x = 2를 썼고, e1과 e2가 과반이라 쓰기가 끝났습니다. e3의 기본 읽기는 답하지 못하고 3초 제한 뒤 context deadline exceeded로 끝났고, e1의 읽기는 2를 받았습니다.",
        ],
        note: {
          kind: "cost",
          text: "선형화 가능성을 지키면 분할 중 일부 노드가 답하지 못합니다. [CAP 정리](cap-theorem)의 일관성(C)이 이 성질입니다. 그렇다면 떨어진 멤버가 기다리지 않고 자기 데이터로 답하게 하면 어떨까요?",
        },
      },
      {
        keyword: "serializable 읽기",
        title: "로컬 데이터로 바로 답하는 읽기",
        scene: "etcdSerializable",
        body: [
          "etcdctl get에 --consistency=s를 주면 **serializable 읽기**가 됩니다. etcd 문서는 이 읽기가 합의를 거치지 않아 지연이 낮지만 과반 기준으로 옛 값일 수 있다고 설명합니다.",
          "같은 실행에서 x = 2 쓰기가 끝난 뒤 e3에 serializable 읽기를 보내자 바로 1을 받았습니다. 읽기가 쓰기 뒤에 시작했으므로 이 기록은 선형화 가능하지 않습니다. [최종 일관성](eventual-consistency)이나 [인과적 일관성](causal-consistency)처럼 분할 중에도 답하는 쪽을 고른 셈입니다.",
        ],
        note: {
          kind: "limit",
          text: "etcd의 serializable은 트랜잭션의 직렬화 가능성과 이름만 같습니다. 그렇다면 데이터베이스의 SERIALIZABLE은 실시간 순서를 지킬까요?",
        },
      },
      {
        keyword: "엄격한 직렬화 가능성",
        title: "직렬화 가능하지만 선형화 가능하지 않은 읽기",
        scene: "serializable",
        body: [
          "직렬화 가능성은 트랜잭션이 하나씩 실행된 것과 같은 결과를 요구할 뿐 실시간 순서를 요구하지 않습니다. Jepsen은 A가 쓰기를 끝낸 뒤 B가 읽기를 시작해도 그 쓰기를 본다는 보장이 없다고 설명합니다.",
          "이 장면은 PostgreSQL 17.12 primary에서 기록한 실행입니다. T2가 SERIALIZABLE로 시작해 다른 테이블을 읽은 뒤 T1이 v = 1을 커밋했습니다. 그 뒤 T2가 v를 읽어 0을 받았고 COMMIT도 성공했습니다. T2, T1 순서로 실행한 것과 같으므로 직렬화 가능하지만, T2의 읽기는 선형화 가능하지 않습니다. T2는 첫 문장에서 잡은 [스냅샷](snapshot-isolation)을 읽습니다.",
          "직렬화 가능성에 실시간 순서를 더한 것이 **엄격한 직렬화 가능성**입니다. Herlihy와 Wing은 선형화 가능성을 트랜잭션이 연산 하나, 객체 하나인 엄격한 직렬화 가능성으로 볼 수 있다고 설명하고, 다중 버전 타임스탬프 방식은 엄격한 직렬화 가능성을 보장하지 않는다고 적었습니다. 이 실행에서 PostgreSQL의 [격리 수준](isolation-levels) SERIALIZABLE은 앞의 것만 지켰습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Linearizability",
        gloss:
          "Each operation appears to take effect instantaneously at some point between its invocation and its response.",
      },
      {
        term: "Real-time order",
        gloss:
          "If operation A completes before operation B begins, B must appear to take effect after A.",
      },
      {
        term: "remote_apply",
        gloss:
          "The PostgreSQL synchronous_commit value that makes a commit wait until the synchronous standby has applied it and it is visible to queries there.",
      },
      {
        term: "Raft",
        gloss:
          "A consensus algorithm for managing a replicated log. etcd sends linearized requests through the Raft consensus process.",
        slug: "raft",
      },
      {
        term: "Serializable read",
        gloss:
          "In etcd, a read a member answers from its local data without going through consensus. It may be stale with respect to the quorum.",
      },
      {
        term: "Strict serializability",
        gloss:
          "Serializability plus real-time order. Linearizability is its special case where each transaction is one operation on one object.",
      },
    ],
    chapters: [
      {
        keyword: "Linearizability",
        title: "Take effect at one instant between call and response",
        scene: "model",
        body: [
          "**Linearizability** means each operation appears to take effect instantaneously at some point between its invocation and its response. Herlihy and Wing defined it in 1990. When several clients read and write one value, all operations must line up in the order of those points.",
          "This scene is a model. B reads 0 while A is writing 1. The two operations overlap, so B's read may take effect first. C's read and B's next read, both started after A's write finished, return 1. The dots mark the instants where each operation can take effect.",
        ],
        note: {
          kind: "limit",
          text: "Overlapping operations may line up either way, but the clock orders operations that don't overlap. So what happens when writes go to the primary and reads go to a replica?",
        },
      },
      {
        keyword: "Real-time order",
        title: "A stale read on the replica after the commit returned",
        scene: "replica",
        body: [
          "**Real-time order** means that if A completes before B begins, B must appear to take effect after A. PostgreSQL streaming replication is asynchronous by default, so there is a small delay between a commit on the primary and the change becoming visible on the standby.",
          "This scene was recorded on a postgres:17.12 primary with one replica. Right after A committed a transaction that set v = 1 and wrote 5,000 rows, B read the replica and got 0. In 200 iterations 198 reads were stale. With writes that change a single row, 0 of 200 were stale in this run. That count can vary between runs, and even 0 is not a guarantee.",
        ],
        note: {
          kind: "limit",
          text: "B's read began after A's commit returned, so this history is not linearizable. So what if the commit waited until the replica had applied it?",
        },
      },
      {
        keyword: "remote_apply",
        title: "Make the commit wait for the replica",
        scene: "remoteApply",
        body: [
          "With synchronous_commit set to **remote_apply**, a commit returns only after the synchronous standby has received and applied it, so it is visible to queries on that standby. With __synchronous_standby_names__ empty it behaves like on, so the standby is named as well.",
          "The same loop recorded with this setting read the new value all 200 times. In this run the median commit time of the 5,000-row transaction went from 1.998 ms (asynchronous) to 3.504 ms.",
        ],
        note: {
          kind: "cost",
          text: "If the synchronous standby stops answering, commits may never complete. In the recorded run, pausing the standby container for 3 s made a commit return after 3.03 s. The PostgreSQL docs only say this setting allows load balancing with causal consistency in simple cases. So with several nodes and a network that can split, who decides the latest value?",
        },
      },
      {
        keyword: "Raft",
        title: "Read through consensus",
        scene: "etcdLinearizable",
        body: [
          "etcd linearizes key-value operations by default, and linearized requests go through the **Raft** consensus process. In the 2014 Jepsen analysis, a node that considered itself the leader answered from its local state and returned stale values.",
          "This scene was recorded on three etcd 3.6.6 members. e3 was cut off the network, then x = 2 was written through e1; e1 and e2 are a majority, so the write completed. The default read on e3 got no answer and ended after the 3 s limit with context deadline exceeded, while the read on e1 returned 2.",
        ],
        note: {
          kind: "cost",
          text: "Keeping linearizability means some nodes can't answer during a partition. This is the consistency (C) in the [CAP theorem](cap-theorem). So what if the cut-off member answered from its own data instead of waiting?",
        },
      },
      {
        keyword: "Serializable read",
        title: "Answer at once from local data",
        scene: "etcdSerializable",
        body: [
          "Passing --consistency=s to etcdctl get makes it a **serializable read**. The etcd docs say it skips consensus for lower latency but may be stale with respect to the quorum.",
          "In the same run, a serializable read sent to e3 after the x = 2 write finished returned 1 at once. The read began after the write, so this history is not linearizable. It picks answering during a partition, as [eventual consistency](eventual-consistency) and [causal consistency](causal-consistency) do.",
        ],
        note: {
          kind: "limit",
          text: "etcd's serializable shares only its name with the serializability of transactions. So does a database's SERIALIZABLE keep real-time order?",
        },
      },
      {
        keyword: "Strict serializability",
        title: "Serializable, yet not linearizable",
        scene: "serializable",
        body: [
          "Serializability asks for the same result as running transactions one at a time, with no real-time constraint. Jepsen's example: if A completes a write and B then begins a read, B is not guaranteed to observe the write.",
          "This scene was recorded on a PostgreSQL 17.12 primary. T2 began at SERIALIZABLE and read another table, then T1 committed v = 1. T2 then read v, got 0, and its COMMIT succeeded. It matches running T2, then T1, so it is serializable, but T2's read is not linearizable. T2 reads the [snapshot](snapshot-isolation) taken at its first statement.",
          "Serializability plus real-time order is **strict serializability**. Herlihy and Wing describe linearizability as strict serializability where each transaction is one operation on one object, and note that multiversion timestamp schemes don't ensure strict serializability. In this run PostgreSQL's SERIALIZABLE [isolation level](isolation-levels) kept only the former.",
        ],
      },
    ],
  },
};
