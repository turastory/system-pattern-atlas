import type { SceneId } from "@/entities/pattern/catalog/cap-theorem/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/cap-theorem.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 모델의 고정 실행이고, 수는 research/verify/cap-theorem에서 기록한 실행(recordedRuns.ts)입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed model run the chapter's animation replays. */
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
        term: "CAP 정리",
        gloss:
          "메시지를 잃을 수 있는 네트워크에서는 모든 요청에 응답하면서 선형화 가능성까지 지키는 읽기/쓰기 객체를 만들 수 없다는 정리입니다.",
      },
      {
        term: "선형화 가능성",
        gloss:
          "모든 연산이 한 순간에 끝난 것처럼 하나의 순서로 놓이는 조건입니다. CAP의 일관성(C)이 이것입니다.",
        slug: "linearizability",
      },
      {
        term: "CP",
        gloss: "분할 중 일관성을 지키고, 과반이 없는 쪽의 요청에는 답하지 않는 선택입니다.",
      },
      {
        term: "AP",
        gloss:
          "분할 중 모든 쪽이 자기 상태로 답하고, 분할이 끝난 뒤 갈라진 상태를 합치는 선택입니다.",
      },
      {
        term: "마지막 쓰기 승리",
        gloss:
          "갈라진 상태를 합칠 때 타임스탬프가 가장 늦은 쪽을 남기는 방법입니다. 다른 쪽 갱신은 버려집니다.",
      },
      {
        term: "CRDT",
        gloss: "분할 뒤 합치면 같은 상태로 수렴함이 증명된 자료 구조입니다.",
        slug: "crdt",
      },
      {
        term: "분할 모드",
        gloss:
          "분할을 감지한 쪽이 일부 연산만 제한하며 버티다가, 분할이 끝나면 복구 과정을 시작하는 방식입니다.",
      },
    ],
    chapters: [
      {
        keyword: "CAP 정리",
        title: "분할 중에는 일관성과 가용성을 함께 지킬 수 없기",
        scene: "connected",
        body: [
          "**CAP 정리**는 메시지를 잃을 수 있는 네트워크에서는 모든 요청에 응답하면서 **선형화 가능성**까지 지키는 읽기/쓰기 객체를 만들 수 없다는 정리입니다. Brewer가 2000년 PODC 기조연설에서 추측으로 내놓았고, Gilbert와 Lynch가 2002년에 비동기 네트워크 모델에서 증명했습니다.",
          "증명에서 일관성(C)은 모든 연산이 한 순간에 끝난 것처럼 하나의 순서로 놓이는 것입니다. 쓰기가 끝난 뒤 시작한 읽기는 그 값이나 더 새 값을 돌려줘야 합니다. 가용성(A)은 고장 나지 않은 노드가 받은 모든 요청에 응답하는 것이고, 분할 내성(P)은 노드 사이 메시지를 얼마든지 잃어도 이 둘을 지키라는 조건입니다.",
          "이 장면은 모델입니다. 복제본 r1, r2, r3가 카운터 하나를 나눠 들고, 연결돼 있으면 증가는 곧바로 모두에게 반영됩니다. 이 시뮬레이션에서 분할 없이 요청 300개를 보내면 세 방식 모두 300개에 답하고 옛 값 읽기는 0개입니다.",
        ],
        note: {
          kind: "limit",
          text: "이제 r3를 떼어 내고 r1에 증가를 보내면 r3는 그 증가가 있었는지 알 수 없습니다. Gilbert와 Lynch의 증명이 이 상황입니다. r3에 읽기가 오면 답하지 말아야 할까요, 가진 값으로 답해야 할까요?",
        },
      },
      {
        keyword: "CP",
        title: "과반이 없는 쪽은 답하지 않기",
        scene: "cp",
        body: [
          "**CP**는 분할 중 일관성을 지키려고 가용성을 내주는 선택입니다. Brewer의 2000년 발표는 그 예로 과반 프로토콜과, 소수 쪽 분할을 쓸 수 없게 만드는 방식을 들었습니다. 이 모델의 CP 복제본은 자기 쪽에 [쿼럼](quorum)인 과반(3개 중 2개)이 있을 때만 답합니다.",
          "장면에서 r3는 분할 동안 받은 요청 3개에 답하지 않고, r1과 r2는 계속 답합니다. 기록한 실행에서는 분할 동안 r3로 간 요청 23개가 하나도 응답받지 못했고, r1과 r2로 간 77개는 모두 응답받았습니다. 옛 값 읽기와 잃은 증가는 0개였습니다.",
          "MySQL Group Replication이 이렇게 동작합니다. 과반을 잃은 쪽은 받은 트랜잭션을 쿼럼에 이를 수 없어 막아 둡니다. __group_replication_unreachable_majority_timeout__을 정하지 않으면 소수 쪽 멤버는 스스로 ERROR 상태로 가지 않으므로 직접 멈춰야 합니다.",
        ],
        note: {
          kind: "cost",
          text: "r3 쪽 클라이언트는 분할이 끝날 때까지 기다리거나 실패합니다. 그렇다면 양쪽 모두 가진 값으로 답하게 하면 어떨까요?",
        },
      },
      {
        keyword: "AP",
        title: "양쪽 모두 답하고 마지막 쓰기로 합치기",
        scene: "lww",
        body: [
          "**AP**는 분할 중 가용성을 지키려고 일관성을 내주는 선택입니다. 각 복제본은 자기 상태로 답하고, 분할이 끝나면 갈라진 상태를 합칩니다. 가장 단순한 방법은 타임스탬프가 가장 늦은 상태를 남기는 **마지막 쓰기 승리**(last writer wins)입니다.",
          "장면에서 r3는 분할 동안 옛 값으로 답하고 자기 쪽 증가도 받아 줍니다. 분할이 끝나면 r2의 증가가 마지막이라 이기고 r3의 증가는 사라집니다.",
          "기록한 실행에서 분할 동안 r3로 간 요청 23개는 모두 응답받았습니다. 대신 분할 동안 읽기 47개가 옛 값이었습니다. r3 쪽 10개와 r1, r2 쪽 37개로, 과반 쪽도 r3가 받은 증가를 보지 못했습니다. 분할이 끝나자 응답받은 증가 160개 중 13개가 사라져 카운터가 147이 됐고, 그 뒤 읽기 44개도 응답받은 증가 수와 달랐습니다.",
        ],
        note: {
          kind: "cost",
          text: "Brewer는 마지막 쓰기 승리가 일부 갱신을 무시한다고 씁니다. 그렇다면 합칠 때 어느 쪽 증가도 버리지 않는 방법은 없을까요?",
        },
      },
      {
        keyword: "CRDT",
        title: "합칠 때 갱신을 잃지 않기",
        scene: "merge",
        body: [
          "**CRDT**(commutative replicated data type)는 분할 뒤 합치면 같은 상태로 수렴함이 증명된 자료 구조입니다. Brewer는 2012년 글에서 Shapiro 등의 CRDT를 분할 뒤 상태를 고치는 방법으로 소개합니다.",
          "이 모델의 카운터는 복제본마다 자기 증가 수를 따로 세고, 합칠 때 복제본별로 큰 값을 골라 더합니다. 기록한 실행에서 잃은 증가는 0개였고 카운터는 160이 됐습니다.",
          "분할 중 옛 값 읽기는 마지막 쓰기 승리와 같은 47개였습니다. 합치는 방법은 분할 뒤의 손실을 막을 뿐, 분할 중에 상대편 증가를 보여 주지는 못합니다. Amazon Dynamo도 갈라진 장바구니 버전을 합쳐 '장바구니 담기'를 잃지 않지만, 지운 상품이 다시 나타날 수 있다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "세 실행 모두 분할 중 r3의 응답과 옛 값 없는 읽기를 함께 얻지 못했습니다. 그렇다면 시스템은 C, A, P 셋 중 둘을 골라야 할까요?",
        },
      },
      {
        keyword: "분할 모드",
        title: "셋 중 둘 대신 분할 중에만 연산별로 고르기",
        scene: "partitionMode",
        body: [
          "Brewer는 2012년 글에서 '셋 중 둘'이라는 표현이 처음부터 오해를 불렀다고 씁니다. 분할은 드물어 분할이 없을 때 C나 A를 포기할 이유가 없고, 같은 시스템 안에서도 연산마다 다르게 고를 수 있으며, 세 성질은 있고 없고가 아니라 정도의 문제라는 것입니다. 노드끼리 통신할 때만 C와 A를 함께 지킬 수 있습니다. CA를 고른다는 말은 분할이 다른 시스템 장애보다 훨씬 드물다고 본다는 뜻이고, 분할이 나면 결국 C나 A 중 하나로 돌아가야 합니다.",
          "Brewer는 분할을 감지하면 일부 연산을 제한하는 명시적인 **분할 모드**로 들어가고, 분할이 끝나면 복구 과정을 시작하라고 권합니다. 분할 결정은 응답을 기다리던 쪽이 시간 제한에 걸리는 순간에 내려집니다. ATM은 분할 중 순인출액을 정해진 한도까지만 허용하고, 잔액이 음수가 되면 은행이 수수료로 보상받습니다.",
          "이 장면은 모델입니다. r3는 분할 동안 증가를 거부하고 읽기에는 답하되, 그 읽기 2개는 옛 값입니다. Abadi는 CAP이 분할이 없을 때는 아무 제약도 두지 않는다고 지적합니다. 그래도 복제된 시스템은 분할이 없을 때 지연과 일관성 사이에서 고르고, 이것을 더한 것이 [PACELC](pacelc)입니다. 분할 자체는 [네트워크 파티션](network-partition), 두 쪽이 모두 쓰기를 받는 위험은 [스플릿 브레인](split-brain)에서 다룹니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "CAP theorem",
        gloss:
          "In a network that can lose messages, no read/write object can answer every request and stay linearizable.",
      },
      {
        term: "Linearizability",
        gloss:
          "All operations fit one total order, each as if completed at a single instant. It is the consistency (C) of CAP.",
        slug: "linearizability",
      },
      {
        term: "CP",
        gloss:
          "The choice to stay consistent during a partition and not answer requests on the side without a majority.",
      },
      {
        term: "AP",
        gloss:
          "The choice to let every side answer from its own state during a partition and reconcile the diverged states afterwards.",
      },
      {
        term: "Last writer wins",
        gloss:
          "Reconciling diverged states by keeping the one with the latest timestamp. The other side's updates are dropped.",
      },
      {
        term: "CRDT",
        gloss:
          "A data structure that provably converges to the same state when merged after a partition.",
        slug: "crdt",
      },
      {
        term: "Partition mode",
        gloss:
          "The side that detects a partition limits some operations, and starts a recovery process once the partition ends.",
      },
    ],
    chapters: [
      {
        keyword: "CAP theorem",
        title: "No consistency and availability together during a partition",
        scene: "connected",
        body: [
          "The **CAP theorem** says that in a network that can lose messages, no read/write object can answer every request and also keep **linearizability**. Brewer put it forward as a conjecture in his PODC 2000 keynote, and Gilbert and Lynch proved it in the asynchronous network model in 2002.",
          "In the proof, consistency (C) means all operations fit one total order, each as if completed at a single instant. A read that begins after a write completes must return that value or a later one. Availability (A) means every request received by a non-failing node gets a response, and partition tolerance (P) asks for both while the network loses arbitrarily many messages between nodes.",
          "This scene is a model. Replicas r1, r2 and r3 hold one counter, and while they are connected every increment reaches all of them at once. In this simulation, 300 requests with no partition are all answered in each of the three modes, with 0 stale reads.",
        ],
        note: {
          kind: "limit",
          text: "Now cut r3 off and send an increment to r1: r3 can't tell whether that increment happened. This is the situation in Gilbert and Lynch's proof. When a read reaches r3, should it stay silent or answer with what it has?",
        },
      },
      {
        keyword: "CP",
        title: "No answer on the side without a majority",
        scene: "cp",
        body: [
          "**CP** gives up availability to stay consistent during a partition. Brewer's 2000 talk lists majority protocols and making minority partitions unavailable as examples. In this model a CP replica answers only when its side holds a majority, a [quorum](quorum) of 2 out of 3.",
          "In the scene r3 leaves the 3 requests it gets during the partition unanswered, while r1 and r2 keep answering. In the recorded run none of the 23 requests sent to r3 during the partition got an answer, and all 77 sent to r1 and r2 did. There were 0 stale reads and 0 lost increments.",
          "MySQL Group Replication behaves this way. The side that lost the majority blocks the transactions it accepts because it cannot reach quorum. Without __group_replication_unreachable_majority_timeout__, members in the minority never enter the ERROR state on their own and must be stopped by hand.",
        ],
        note: {
          kind: "cost",
          text: "Clients on r3's side wait until the partition ends, or fail. So what if both sides answered with what they have?",
        },
      },
      {
        keyword: "AP",
        title: "Answer on both sides, reconcile by the last write",
        scene: "lww",
        body: [
          "**AP** gives up consistency to stay available during a partition. Each replica answers from its own state, and the diverged states are reconciled once the partition ends. The simplest way keeps the state with the latest timestamp: **last writer wins**.",
          "In the scene r3 answers with old values during the partition and accepts an increment on its side. When the partition ends, r2's increment is the last one and wins, and r3's increment disappears.",
          "In the recorded run all 23 requests sent to r3 during the partition were answered. In exchange, 47 reads during the partition were stale: 10 on r3's side and 37 on r1 and r2, which never saw the increments r3 accepted either. After the partition 13 of the 160 acknowledged increments were gone and the counter read 147, so the 44 reads after that also differed from the number of acknowledged increments.",
        ],
        note: {
          kind: "cost",
          text: "Brewer writes that last writer wins ignores some updates. So is there a way to reconcile without dropping either side's increments?",
        },
      },
      {
        keyword: "CRDT",
        title: "Reconcile without losing updates",
        scene: "merge",
        body: [
          "A **CRDT** (commutative replicated data type) is a data structure that provably converges to the same state when merged after a partition. Brewer's 2012 article presents the CRDTs of Shapiro and colleagues as a way to fix state after a partition.",
          "The counter in this model counts each replica's own increments separately, and a merge takes the larger count per replica and adds them up. In the recorded run 0 increments were lost and the counter reached 160.",
          "Stale reads during the partition were 47, the same as with last writer wins. Merging prevents the loss after the partition; it can't show the other side's increments during it. Amazon Dynamo also merges diverged shopping cart versions so an \"add to cart\" is never lost, and notes that deleted items can resurface.",
        ],
        note: {
          kind: "limit",
          text: "None of the three runs got answers from r3 and no stale reads during the partition at once. So must a system pick two of C, A and P?",
        },
      },
      {
        keyword: "Partition mode",
        title: "Choose per operation, and only during a partition",
        scene: "partitionMode",
        body: [
          'Brewer\'s 2012 article says the "2 of 3" formulation was always misleading. Partitions are rare, so there is little reason to give up C or A when the system is not partitioned; the choice can differ per operation within one system; and all three properties are more continuous than binary. Only when nodes communicate can a system keep both C and A. Choosing CA should mean that a partition is far less likely than other systemic failures, and if a partition does happen the choice must revert to C or A.',
          "Brewer suggests detecting partitions, entering an explicit **partition mode** that limits some operations, and starting a recovery process when the partition ends. The partition decision happens when a side waiting for a response hits its time bound. ATMs allow net withdrawals only up to a limit during a partition, and if a balance goes negative the bank compensates by charging a fee.",
          "This scene is a model. During the partition r3 refuses increments and answers reads, and 2 of those reads are stale. Abadi points out that CAP imposes no restrictions when there is no partition. A replicated system still trades latency against consistency then, and adding that choice gives [PACELC](pacelc). The partition itself is covered in [network partition](network-partition), and the risk of both sides taking writes in [split brain](split-brain).",
        ],
      },
    ],
  },
};
