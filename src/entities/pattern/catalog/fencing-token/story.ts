import type { SceneId } from "@/entities/pattern/catalog/fencing-token/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/fencing-token.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/fencing-token에서 기록한 실행입니다
// (etcd 3.6.6, postgres:17.12, cp-zookeeper 7.5.0의 ZooKeeper 3.6.4).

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
        term: "분산 락",
        gloss: "여러 프로세스 중 하나만 공유 자원을 다루도록 조정 서비스에서 잡는 잠금입니다.",
        slug: "distributed-lock",
      },
      {
        term: "펜싱 토큰",
        gloss:
          "잠금을 내줄 때마다 커지는 번호입니다. 저장소는 이미 본 번호보다 작은 번호의 쓰기를 거절합니다.",
      },
      {
        term: "조건부 쓰기",
        gloss: "저장소가 조건 비교와 쓰기를 한 번에 해서, 조건이 맞을 때만 값을 바꾸는 쓰기입니다.",
      },
      {
        term: "낙관적 잠금",
        gloss: "잠그지 않고 버전 값을 비교해 그사이 바뀌었으면 쓰기를 실패시키는 방법입니다.",
        slug: "optimistic-locking",
      },
      {
        term: "클라이언트 쪽 검사",
        gloss:
          "저장소가 비교하지 못해 클라이언트가 저장된 토큰을 읽고 비교한 뒤 쓰는 방법입니다. 비교와 쓰기 사이에 틈이 남습니다.",
      },
      {
        term: "Txn 비교",
        gloss:
          "etcd 트랜잭션에 revision이나 리스 ID 조건을 걸어, 잠금 키가 그대로일 때만 쓰게 하는 방법입니다.",
      },
    ],
    chapters: [
      {
        keyword: "분산 락",
        title: "잠금만 믿고 쓰기",
        scene: "plain",
        body: [
          "가장 단순한 방법은 **분산 락**을 쥔 클라이언트만 저장소에 쓰게 하는 것입니다. 잠금에는 보통 만료 시간이 있는 [리스](lease)를 붙여, 죽은 클라이언트가 잠금을 영원히 쥐지 않게 합니다.",
          "이 장면은 etcd 3.6.6의 잠금 API로 기록한 실행입니다. A는 2초 리스로 잠금을 얻고 리스가 남았는지 확인한 직후 SIGSTOP으로 5초 멈췄습니다. 리스가 끝나자 B가 잠금을 얻어 PostgreSQL 행에 B를 썼습니다. 다시 움직인 A는 A를 써서 B의 쓰기를 덮었습니다.",
          "etcd 문서는 리스를 가졌다는 것만으로 자원의 잠금을 쥐었다고 보장할 수 없다고 설명합니다. 리스가 어떻게 끝나고 두 보유자가 생기는지는 [스플릿 브레인](split-brain) 항목에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "A는 잠금을 잃은 줄 모르고 씁니다. 저장소가 늦게 도착한 쓰기를 알아보려면 쓰기에 무엇이 붙어 있어야 할까요?",
        },
      },
      {
        keyword: "펜싱 토큰",
        title: "잠금마다 커지는 번호 받기",
        scene: "tokens",
        body: [
          "**펜싱 토큰**은 잠금을 내줄 때마다 커지는 번호입니다. 클라이언트는 쓰기마다 토큰을 함께 보냅니다. Kleppmann의 예에서 토큰 34의 쓰기를 처리한 저장소는 뒤늦게 온 토큰 33의 쓰기를 거절합니다.",
          "etcd에서는 revision 번호가 토큰 역할을 합니다. 기록한 실행에서 A의 잠금 키는 revision 6에, B의 잠금 키는 7에 만들어졌습니다. ZooKeeper는 모든 변경에 zxid를 붙이고, 작은 zxid가 먼저 일어난 변경입니다. 기록한 ZooKeeper 3.6.4 실행에서 A와 B가 차례로 만든 znode의 czxid는 5와 7이었습니다.",
          "PostgreSQL에서는 __시퀀스__로 번호를 낼 수 있습니다. 기록한 실행에서 A는 1을 받았고, A의 리스 중에 B가 시도한 잠금은 NULL로 거절됐지만 번호 하나를 썼습니다. 리스가 끝난 뒤 B는 3을 받았습니다. PostgreSQL 문서는 ON CONFLICT가 있는 INSERT도 충돌을 판단하기 전에 nextval을 불러 빈 번호가 생긴다고 설명합니다. Kleppmann은 잠금 서비스가 엄격하게 단조 증가하는 토큰을 내면 잠금이 안전해진다고 설명합니다. 빈 번호는 이 조건을 깨지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "번호를 받기만 해서는 아무것도 막지 못합니다. 번호는 누가, 언제 비교해야 할까요?",
        },
      },
      {
        keyword: "조건부 쓰기",
        title: "저장소가 번호 비교하기",
        scene: "fenced",
        body: [
          "**조건부 쓰기**는 비교와 쓰기를 저장소 안에서 한 번에 합니다. 이 항목의 SQL 예제 __fenced_write()__는 행에 저장된 fence가 토큰보다 크지 않을 때만 UPDATE하고, 쓴 토큰을 fence에 남깁니다.",
          "이 장면은 첫 장면과 같은 실행에서 쓰기만 fenced_write()로 바꾼 기록입니다. B가 토큰 7로 쓴 뒤, 멈췄다 돌아온 A의 토큰 6 쓰기는 false를 돌려받았습니다. 행에는 B와 fence 7이 남았습니다.",
          "Kleppmann은 펜싱을 하려면 저장소가 토큰을 확인하는 적극적인 역할을 해야 한다고 설명합니다. 버전 컬럼을 비교하는 **낙관적 잠금**과 모양이 같습니다. 다만 낙관적 잠금은 읽을 때 본 버전과 같은지 보고, 펜싱은 이미 본 가장 큰 토큰보다 작은지 봅니다.",
        ],
        note: {
          kind: "cost",
          text: "저장소가 토큰을 받아 비교할 수 있어야 하고, 잠금이 지키는 모든 쓰기 경로가 토큰을 넘겨야 합니다. 그렇다면 비교 기능이 없는 저장소에서는 클라이언트가 대신 비교하면 될까요?",
        },
      },
      {
        keyword: "클라이언트 쪽 검사",
        title: "클라이언트가 대신 검사할 때 남는 틈",
        scene: "file",
        body: [
          "파일이나 외부 API처럼 토큰을 비교하지 못하는 저장소도 있습니다. 이때 떠올리기 쉬운 방법이 **클라이언트 쪽 검사**입니다. 클라이언트가 저장된 토큰을 먼저 읽고, 자기 토큰이 작지 않으면 씁니다.",
          "이 장면은 파일 저장소에서 그렇게 한 기록입니다. A는 fence 파일이 0인 것을 보고 검사를 통과한 직후 멈췄습니다. B는 토큰 11로 본문을 쓰고 fence를 11로 바꿨습니다. 돌아온 A는 다시 확인하지 않고 본문과 fence 10을 썼습니다. 최종 값은 A였고, fence는 11에서 10으로 되돌아갔습니다.",
          "검사와 쓰기 사이에 틈이 있으면 잠금의 문제가 그 틈으로 옮겨 갈 뿐입니다. etcd 문서는 etcd 밖의 자원을 지키려면 그 자원이 버전 번호 검증과 복제본 일관성을 직접 제공해야 한다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "저장소가 검사하지 못하면 토큰으로 막을 수 없습니다. 보호할 값을 비교 기능이 있는 저장소, 예를 들어 잠금 서비스 자체에 두면 어떨까요?",
        },
      },
      {
        keyword: "Txn 비교",
        title: "잠금 서비스 안의 값에 조건 걸기",
        scene: "txn",
        body: [
          "etcd의 Put과 Txn에는 revision과 리스 ID에 대한 조건을 걸 수 있습니다. 보호할 값이 etcd 안에 있으면 **Txn 비교**로 잠금 키가 아직 내 revision으로 남아 있을 때만 쓰게 할 수 있습니다.",
          "이 장면은 같은 잠금으로 etcd 키 doc을 쓴 기록입니다. A의 txn은 잠금 키의 create revision이 15인지 비교했습니다. A의 리스가 끝나 잠금 키가 지워졌으므로 비교가 실패했고, doc에는 B가 남았습니다.",
          "비교가 쓰기와 같은 txn 안에서 일어나므로 검사와 쓰기 사이의 틈이 없습니다. etcd 문서는 잠금 API만으로는 상호 배제 장치가 되지 못하고, 상호 배제의 최적화 수단으로 쓸 수 있다고 설명합니다. 상호 배제는 revision 조건이 맡습니다. 이 방법은 보호할 값이 etcd 안에 있을 때만 쓸 수 있습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Distributed lock",
        gloss:
          "A lock taken in a coordination service so that only one of several processes works on a shared resource.",
        slug: "distributed-lock",
      },
      {
        term: "Fencing token",
        gloss:
          "A number that grows each time the lock is granted. The store refuses writes with a lower number than one it has seen.",
      },
      {
        term: "Conditional write",
        gloss:
          "A write the store compares and applies in one step, changing the value only when the condition holds.",
      },
      {
        term: "Optimistic locking",
        gloss:
          "Taking no lock and comparing a version value instead, failing the write if it changed in between.",
        slug: "optimistic-locking",
      },
      {
        term: "Client-side check",
        gloss:
          "The client reads the stored token, compares it and then writes, because the store cannot compare. A gap remains between the check and the write.",
      },
      {
        term: "Txn compare",
        gloss:
          "Conditions on revision or lease ID in an etcd transaction, so the write happens only while the lock key is unchanged.",
      },
    ],
    chapters: [
      {
        keyword: "Distributed lock",
        title: "Trust the lock and write",
        scene: "plain",
        body: [
          "The simplest approach lets only the client holding a **distributed lock** write to the store. The lock usually comes with a [lease](lease) that expires, so a crashed client does not hold it forever.",
          "This scene is a recorded run with the lock API of etcd 3.6.6. A got the lock with a 2 s lease, checked that its lease still had time left, and was then stopped with SIGSTOP for 5 s. When the lease ended B got the lock and wrote B to a PostgreSQL row. A woke up, wrote A, and overwrote B's write.",
          "The etcd docs say that owning a lease does not guarantee holding the lock on the resource. How a lease ends and two holders appear is covered in the [split brain](split-brain) entry.",
        ],
        note: {
          kind: "limit",
          text: "A writes without knowing it lost the lock. What must a write carry for the store to recognise one that arrives late?",
        },
      },
      {
        keyword: "Fencing token",
        title: "Get a number that grows with every grant",
        scene: "tokens",
        body: [
          "A **fencing token** is a number that grows each time the lock is granted. The client sends the token with every write. In Kleppmann's example the store, having processed a write with token 34, refuses a write with token 33 that arrives later.",
          "In etcd the revision number plays the role of the token. In the recorded run A's lock key was created at revision 6 and B's at 7. ZooKeeper stamps every change with a zxid, and a smaller zxid happened first. In the recorded ZooKeeper 3.6.4 run the znodes A and B created one after the other had czxid 5 and 7.",
          "PostgreSQL can hand out numbers from a __sequence__. In the recorded run A got 1, and B's attempt during A's lease was refused with NULL but still used up a number. After the lease ended B got 3. The PostgreSQL docs say that an INSERT with ON CONFLICT calls nextval before it detects the conflict, which leaves gaps. Kleppmann says the lock is safe provided the lock service generates strictly monotonically increasing tokens. Gaps do not break that condition.",
        ],
        note: {
          kind: "limit",
          text: "Getting a number stops nothing by itself. Who compares the numbers, and when?",
        },
      },
      {
        keyword: "Conditional write",
        title: "The store compares the number",
        scene: "fenced",
        body: [
          "A **conditional write** compares and writes in one step inside the store. This entry's SQL example __fenced_write()__ runs the UPDATE only when the row's stored fence is not greater than the token, and keeps the token it wrote in the fence.",
          "This scene is the first run with only the write changed to fenced_write(). After B wrote with token 7, A's write with token 6 after its pause returned false. The row kept B and fence 7.",
          "Kleppmann notes that fencing requires the storage server to take an active role in checking tokens. It has the same shape as **optimistic locking** with a version column. The difference is that optimistic locking checks for the version it read, while fencing checks against the highest token it has seen.",
        ],
        note: {
          kind: "cost",
          text: "The store must accept the token and compare it, and every write path the lock protects must pass the token along. So for a store with no compare, can the client do the comparing instead?",
        },
      },
      {
        keyword: "Client-side check",
        title: "The gap when the client checks instead",
        scene: "file",
        body: [
          "Some stores cannot compare a token, such as a file or an external API. The obvious workaround is a **client-side check**: the client first reads the stored token and writes only if its own is not lower.",
          "This scene is a recorded run of that on a file store. A saw a fence file of 0, passed its check and was stopped right after. B wrote the body with token 11 and set the fence to 11. A resumed, did not check again, and wrote its body and fence 10. The final value was A, and the fence went back from 11 to 10.",
          "A gap between the check and the write only moves the lock's problem into that gap. The etcd docs say that to protect a resource outside etcd, the resource itself must provide version number validation and consistency of replicas.",
        ],
        note: {
          kind: "limit",
          text: "If the store cannot check, a token cannot protect it. What if the protected value lives in a store that can compare, such as the lock service itself?",
        },
      },
      {
        keyword: "Txn compare",
        title: "Put a condition on a value inside the lock service",
        scene: "txn",
        body: [
          "etcd's Put and Txn can carry conditions on revision and lease ID. When the protected value lives in etcd, a **Txn compare** lets the write happen only while the lock key still exists with my revision.",
          "This scene is a recorded run with the same lock writing the etcd key doc. A's txn compared the lock key's create revision with 15. A's lease had ended and its lock key was deleted, so the compare failed and doc kept B.",
          "The compare runs in the same txn as the write, so no gap is left between check and write. The etcd docs say the lock API cannot be used as a mutual exclusion mechanism by itself, but can serve as an optimisation mechanism of mutual exclusion. Mutual exclusion comes from the revision conditions. This works only when the protected value lives in etcd.",
        ],
      },
    ],
  },
};
