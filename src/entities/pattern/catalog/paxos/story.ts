import type { SceneId } from "@/entities/pattern/catalog/paxos/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/paxos.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/paxos에서 기록한 실행입니다
// (site/src/snippets/paxos의 수락자 3개를 debian:trixie-slim 컨테이너에서 HTTP로 실행, Go 1.26).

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
        term: "수락자 과반",
        gloss:
          "값이 선택되려면 같은 제안을 받아들여야 하는 수락자 수입니다. 어떤 두 과반도 수락자 하나를 함께 가집니다.",
      },
      {
        term: "제안 번호",
        gloss:
          "제안마다 붙는 번호입니다. 제안자마다 서로 겹치지 않는 번호 집합에서 고르므로 두 제안이 같은 번호를 갖지 않습니다.",
      },
      {
        term: "두 단계",
        gloss:
          "1단계에서 prepare로 수락자 과반의 약속을 받고, 2단계에서 accept로 값을 받아들이게 하는 Paxos의 진행 순서입니다.",
      },
      {
        term: "재제안 규칙",
        gloss:
          "1단계 응답에 이미 받아들여진 제안이 있으면, 그중 번호가 가장 큰 제안의 값을 자기 값 대신 제안해야 한다는 규칙입니다.",
      },
      {
        term: "안정 저장소",
        gloss:
          "장애 뒤에도 남는 저장소입니다. 수락자는 응답을 보내기 전에 약속과 수락한 제안을 여기에 기록합니다.",
      },
      {
        term: "라이브락",
        gloss:
          "제안자 둘이 번갈아 더 큰 번호로 prepare를 보내 서로의 accept를 막아, 아무 값도 선택되지 않는 상태입니다.",
      },
      {
        term: "Multi-Paxos",
        gloss:
          "Paxos 인스턴스를 이어 붙여 명령의 순서를 정하는 방식입니다. 안정된 리더가 1단계를 한 번만 하고 이후에는 2단계만 실행합니다.",
      },
    ],
    chapters: [
      {
        keyword: "수락자 과반",
        title: "과반이 받아들이면 값 선택하기",
        scene: "basic",
        body: [
          "Paxos는 여러 프로세스가 제안한 값 가운데 하나만 선택되게 하는 합의 알고리즘입니다. Lamport는 역할을 제안자(proposer), 수락자(acceptor), 학습자(learner)로 나눕니다. 수락자 하나가 처음 받은 값을 고르게 하는 방법이 가장 간단하지만, 그 수락자가 멈추면 더 진행할 수 없습니다.",
          "수락자를 여럿 두고, 한 제안을 **수락자 과반**이 받아들이면 그 값이 선택된 것으로 봅니다. 어떤 두 과반도 수락자 하나를 함께 가지므로 값은 하나만 선택됩니다. 이 겹침은 [쿼럼](quorum) 항목에서 다룹니다.",
          "이 장면은 snippet의 수락자 3개를 컨테이너에서 HTTP로 띄워 기록한 실행입니다. P1이 **제안 번호** 1.1로 세 수락자의 약속을 받고 값 A를 보내자, 셋 모두 받아들여 A가 선택됐습니다. 1.1은 라운드 1, 제안자 1이라는 뜻입니다. Lamport는 제안자마다 서로 겹치지 않는 번호 집합에서 고르게 해 두 제안이 같은 번호를 갖지 않게 합니다.",
        ],
        note: {
          kind: "limit",
          text: "Lamport는 여러 제안자가 거의 동시에 다른 값을 내면 어느 값도 과반을 얻지 못할 수 있다고 설명합니다. 수락자가 제안을 여러 개 받아들일 수 있어야 하는데, 그러면 이미 선택된 값은 어떻게 지킬까요?",
        },
      },
      {
        keyword: "두 단계",
        title: "약속을 먼저 받고 값 보내기",
        scene: "oneDown",
        body: [
          "Paxos는 **두 단계**로 진행합니다. 1단계에서 제안자는 번호 n의 prepare를 보냅니다. 수락자는 n이 지금까지 응답한 prepare 번호보다 크면, n보다 작은 제안은 더 받지 않겠다고 약속하고 자기가 받아들인 가장 큰 번호의 제안을 함께 알려 줍니다.",
          "2단계에서 제안자는 과반의 약속을 받은 경우에만 번호 n과 값으로 accept를 보냅니다. 수락자는 n보다 큰 번호의 prepare에 응답한 적이 없으면 그 제안을 받아들입니다.",
          "이 장면은 a3를 멈춘 채 기록한 실행입니다. a1과 a2의 약속만으로 1단계를 넘었고, 두 수락자가 1.1=A를 받아들여 A가 선택됐습니다. 이어서 a2도 멈추자 prepare 2.1에 약속이 하나만 돌아왔고, P1은 2단계를 시작하지 못했습니다.",
        ],
        note: {
          kind: "limit",
          text: "1단계 응답에는 이미 받아들여진 제안이 들어 있습니다. 새 제안자가 이 보고를 무시하고 자기 값을 보내면 어떻게 될까요?",
        },
      },
      {
        keyword: "재제안 규칙",
        title: "보고를 무시해 두 값이 선택되기",
        scene: "broken",
        body: [
          "Lamport는 안전성 요구를 셋으로 둡니다. 제안된 값만 선택되고, 값은 하나만 선택되며, 실제로 선택되지 않은 값을 선택됐다고 알게 되는 프로세스는 없어야 합니다.",
          "이 장면은 규칙을 일부러 어긴 제안자로 기록한 실행입니다. P1의 accept 1.1=A가 a1과 a2에만 닿아 A가 선택됐습니다. P2는 a2와 a3에서 약속을 받았고, a2가 1.1=A를 보고했는데도 자기 값 B로 accept 1.2를 보냈습니다. a2와 a3가 1.2=B를 받아들여, 과반이 받아들인 제안이 1.1=A와 1.2=B 둘이 됐습니다.",
        ],
        note: {
          kind: "limit",
          text: "A가 선택된 뒤 다른 과반이 B를 받아들였습니다. 두 과반은 a2에서 겹쳤지만, P2가 a2의 보고를 쓰지 않아 겹침이 소용없었습니다. 그렇다면 보고를 어떻게 써야 할까요?",
        },
      },
      {
        keyword: "재제안 규칙",
        title: "이미 받은 값을 다시 제안하기",
        scene: "repropose",
        body: [
          "Paxos의 **재제안 규칙**은 이렇습니다. 과반의 약속을 받은 제안자는, 응답들 가운데 번호가 가장 큰 제안의 값을 제안해야 합니다. 응답에 받아들인 제안이 하나도 없을 때만 자기 값을 고를 수 있습니다.",
          "A가 과반에게 받아들여졌다면, 새 제안자가 약속을 받은 과반에는 A를 받아들인 수락자가 적어도 하나 있습니다. 그 뒤에 나온 제안도 모두 이 규칙으로 A를 담았으므로, 응답 가운데 번호가 가장 큰 제안의 값은 A입니다. 그래서 더 큰 번호의 제안도 A를 담습니다.",
          "이 장면은 앞 장과 같은 순서에서 P2가 규칙을 따른 실행입니다. a2가 1.1=A를 보고하자 P2는 B를 버리고 accept 1.2로 A를 보냈습니다. a2와 a3가 1.2=A를 받아들여 선택된 값은 계속 A였습니다.",
        ],
        note: {
          kind: "cost",
          text: "이 규칙은 수락자가 약속과 수락을 잊지 않는다는 전제 위에 있습니다. 수락자가 재시작하면 그 기억은 어디에 남을까요?",
        },
      },
      {
        keyword: "안정 저장소",
        title: "재시작해도 약속 지키기",
        scene: "restart",
        body: [
          "Lamport의 모델에서 프로세스는 멈추고 다시 시작할 수 있습니다. 수락자는 받아들인 가장 큰 번호의 제안과 응답한 가장 큰 prepare 번호를 기억해야 하고, 장애 뒤 재시작해도 이를 잃으면 안 됩니다. 구현에서는 응답을 보내기 전에 응답 내용을 **안정 저장소**에 기록합니다.",
          "이 장면의 수락자는 응답 전에 자기 상태를 파일에 쓰고 fsync합니다. a1이 P2에게 1.2를 약속한 뒤 docker restart로 다시 시작했고, 그 뒤 도착한 P1의 accept 1.1=A를 약속 1.2 때문에 거절했습니다.",
          "Paxos Made Live는 디스크가 손상돼 상태를 잃은 복제본이 예전에 한 약속을 어길 수 있다고 설명합니다. Google은 그런 복제본을 투표하지 않는 멤버로 두고 따라잡게 했고, 재구축을 시작한 뒤에 시작된 Paxos 인스턴스 하나가 끝나는 것을 본 다음에야 다시 약속에 응답하게 했습니다.",
        ],
        note: {
          kind: "limit",
          text: "안전성은 이렇게 지킵니다. 하지만 두 제안자가 서로 더 큰 번호를 내기 시작하면 어떻게 될까요?",
        },
      },
      {
        keyword: "라이브락",
        title: "경쟁 제안자가 서로 막기",
        scene: "duel",
        body: [
          "Lamport는 두 제안자가 번호를 계속 올리며 아무것도 선택되지 않는 상황을 설명합니다. p가 1단계를 마치면 q가 더 큰 번호로 1단계를 마치고, p의 accept는 무시됩니다. p가 다시 더 큰 번호로 1단계를 마치면 이번엔 q의 accept가 무시됩니다. 이 상태가 **라이브락**입니다.",
          "이 장면은 그 순서를 그대로 보낸 실행입니다. 이 수락자는 무시하는 대신 거절을 알립니다. 제안자마다 4번씩 보낸 accept 8번이 모두 거절됐고, 학습자가 확인한 선택된 값은 없었습니다. P2가 멈추자 P1의 accept 9.1=A를 세 수락자가 받아들였습니다.",
          "Lamport는 진행을 보장하려면 제안을 내는 [제안자 하나를 뽑아야](leader-election) 한다고 설명합니다. [FLP 결과](flp-impossibility)에 따라 그 선출에는 무작위성이나 타임아웃 같은 실시간이 필요합니다. 선출이 실패해도 안전성은 지켜집니다.",
        ],
        note: {
          kind: "limit",
          text: "제안자 하나를 리더로 두면 값마다 두 단계를 다 돌 필요가 있을까요?",
        },
      },
      {
        keyword: "Multi-Paxos",
        title: "안정된 리더가 1단계를 한 번만 하기",
        scene: "multi",
        body: [
          "복제된 상태 기계는 Paxos 인스턴스를 차례로 실행해 i번째 인스턴스에서 선택된 값을 i번째 명령으로 씁니다. Lamport는 새 리더가 남은 모든 인스턴스의 1단계를 같은 제안 번호로 한 번에 실행할 수 있다고 설명합니다. 그 뒤 명령 하나의 비용은 2단계뿐입니다. 이 방식을 **Multi-Paxos**라고 부릅니다.",
          "이 장면은 값 5개를 정한 요청 수입니다. 값마다 두 단계를 돌면 수락자 3개에 요청 30개가 갔고, 리더가 1단계를 한 번 하고 2단계만 반복하면 18개였습니다.",
          "Paxos Made Live는 알고리즘 설명과 실제 시스템의 요구 사이에 큰 간극이 있다고 설명합니다. Chubby는 리더(master)를 오래 유지하고, [master lease](lease)로 읽기를 로컬에서 처리하고, 뒤처진 복제본을 따라잡게 하는 장치를 직접 만들었습니다. [래프트](raft) 논문은 Multi-Paxos에 널리 합의된 알고리즘이 없다고 지적하고, 리더 선출과 로그 복제를 처음부터 알고리즘 안에 넣었습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Majority of acceptors",
        gloss:
          "How many acceptors must accept the same proposal for its value to be chosen. Any two majorities share an acceptor.",
      },
      {
        term: "Proposal number",
        gloss:
          "The number each proposal carries. Proposers draw from disjoint sets of numbers, so no two proposals share one.",
      },
      {
        term: "Two phases",
        gloss:
          "Paxos's order of work: phase 1 collects promises from a majority with prepare, phase 2 gets the value accepted with accept.",
      },
      {
        term: "Value rule",
        gloss:
          "If any phase 1 response reports an accepted proposal, the proposer must propose the value of the highest-numbered one instead of its own.",
      },
      {
        term: "Stable storage",
        gloss:
          "Storage that survives failures. An acceptor records its promise or acceptance there before sending its response.",
      },
      {
        term: "Livelock",
        gloss:
          "Two proposers take turns to prepare with higher numbers, each blocking the other's accept, so no value is ever chosen.",
      },
      {
        term: "Multi-Paxos",
        gloss:
          "Paxos instances chained to order a sequence of commands. A stable leader runs phase 1 once and then only phase 2.",
      },
    ],
    chapters: [
      {
        keyword: "Majority of acceptors",
        title: "A value is chosen when a majority accepts it",
        scene: "basic",
        body: [
          "Paxos is a consensus algorithm that ensures a single one among the proposed values is chosen. Lamport splits the roles into proposers, acceptors and learners. The easiest way is a single acceptor that chooses the first value it receives, but its failure makes any further progress impossible.",
          "With several acceptors, a value is chosen when a **majority of acceptors** accepts one proposal with it. Because any two majorities have at least one acceptor in common, only a single value is chosen. The [quorum](quorum) entry covers that overlap.",
          "This scene is a recorded run of three acceptors from the snippet, served over HTTP in containers. P1 got promises from all three for **proposal number** 1.1 and sent value A; all three accepted it and A was chosen. 1.1 means round 1, proposer 1. Lamport has proposers draw from disjoint sets of numbers so that no two proposals share one.",
        ],
        note: {
          kind: "limit",
          text: "Lamport notes that when several proposers propose different values at about the same time, no value may get a majority. Acceptors must be allowed to accept more than one proposal; then how does a chosen value stay chosen?",
        },
      },
      {
        keyword: "Two phases",
        title: "Get promises first, then send the value",
        scene: "oneDown",
        body: [
          "Paxos runs in **two phases**. In phase 1 a proposer sends a prepare request with number n. If n is greater than any prepare it has answered, an acceptor promises not to accept any more proposals numbered less than n and reports the highest-numbered proposal it has accepted.",
          "In phase 2 the proposer sends an accept request with n and a value, but only after promises from a majority. An acceptor accepts it unless it has answered a prepare with a number greater than n.",
          "This scene was recorded with a3 stopped. Promises from a1 and a2 were enough for phase 1, both accepted 1.1=A, and A was chosen. With a2 stopped as well, prepare 2.1 got a single promise and P1 could not start phase 2.",
        ],
        note: {
          kind: "limit",
          text: "Phase 1 responses report proposals already accepted. What if a new proposer ignores them and sends its own value?",
        },
      },
      {
        keyword: "Value rule",
        title: "Ignoring the report chooses two values",
        scene: "broken",
        body: [
          "Lamport states three safety requirements: only a proposed value may be chosen, only a single value is chosen, and no process learns that a value has been chosen unless it actually has been.",
          "This scene was recorded with a proposer that breaks the rule on purpose. P1's accept 1.1=A reached only a1 and a2, so A was chosen. P2 got promises from a2 and a3, and although a2 reported 1.1=A, it sent accept 1.2 with its own value B. a2 and a3 accepted 1.2=B, so two proposals, 1.1=A and 1.2=B, were each accepted by a majority.",
        ],
        note: {
          kind: "limit",
          text: "After A was chosen, another majority accepted B. The two majorities overlapped at a2, but the overlap did not help because P2 did not use what a2 reported. How should the report be used?",
        },
      },
      {
        keyword: "Value rule",
        title: "Propose the value already accepted",
        scene: "repropose",
        body: [
          "Paxos's **value rule**: a proposer with promises from a majority must propose the value of the highest-numbered proposal among the responses. It may pick its own value only when none of them reported an accepted proposal.",
          "If A was accepted by a majority, the majority a new proposer hears from includes at least one acceptor that accepted A. Every proposal issued since then carried A by the same rule, so the highest-numbered proposal among the responses has value A. A higher-numbered proposal therefore carries A as well.",
          "This scene runs the same order as the previous chapter, with P2 following the rule. a2 reported 1.1=A, so P2 dropped B and sent A with accept 1.2. a2 and a3 accepted 1.2=A and the chosen value stayed A.",
        ],
        note: {
          kind: "cost",
          text: "The rule assumes acceptors never forget what they promised and accepted. When an acceptor restarts, where does that memory live?",
        },
      },
      {
        keyword: "Stable storage",
        title: "Keep promises across a restart",
        scene: "restart",
        body: [
          "In Lamport's model processes may stop and restart. An acceptor must remember the highest-numbered proposal it accepted and the highest-numbered prepare it answered, even if it fails and restarts. An implementation records its intended response in **stable storage** before sending it.",
          "The acceptors in this scene write their state to a file and fsync it before answering. a1 promised 1.2 to P2, was restarted with docker restart, and then refused P1's accept 1.1=A because of its promise for 1.2.",
          "Paxos Made Live says a replica whose disk is corrupted and loses its state may renege on promises it made. Google had such a replica rejoin as a non-voting member that catches up, and let it answer with promises again only after it had seen one complete Paxos instance that started after it began rebuilding.",
        ],
        note: {
          kind: "limit",
          text: "That keeps Paxos safe. But what happens when two proposers keep outbidding each other?",
        },
      },
      {
        keyword: "Livelock",
        title: "Duelling proposers block each other",
        scene: "duel",
        body: [
          "Lamport describes two proposers that keep issuing higher numbers, none of which is chosen. p completes phase 1, q completes phase 1 with a higher number, and p's accept requests are ignored. p completes phase 1 again with a still higher number, and now q's are ignored. This is **livelock**.",
          "This scene sends exactly that order. These acceptors answer with a refusal instead of ignoring the request. All eight accepts, four from each proposer, were refused, and the learner found nothing chosen. Once P2 stopped, all three acceptors accepted P1's 9.1=A.",
          "Lamport says that progress needs a distinguished proposer, the only one that tries to issue proposals. By the [FLP result](flp-impossibility), [electing it](leader-election) needs randomness or real time, such as timeouts. Safety holds whether or not the election succeeds.",
        ],
        note: {
          kind: "limit",
          text: "With one proposer as the leader, does every value still need both phases?",
        },
      },
      {
        keyword: "Multi-Paxos",
        title: "A stable leader runs phase 1 once",
        scene: "multi",
        body: [
          "A replicated state machine runs a sequence of Paxos instances and uses the value chosen by the i-th instance as the i-th command. Lamport notes that a new leader can execute phase 1 for all remaining instances at once with the same proposal number. After that a command costs only phase 2. This is called **Multi-Paxos**.",
          "This scene counts the requests for five values. Running both phases per value sent 30 requests to three acceptors; a leader that ran phase 1 once and then only phase 2 sent 18.",
          "Paxos Made Live reports significant gaps between the algorithm and a real system. Chubby keeps a long-lived master, serves reads locally under [master leases](lease), and needed its own catch-up mechanism for lagging replicas. The [Raft](raft) paper notes there is no widely agreed-upon algorithm for multi-Paxos, and builds leader election and log replication into the algorithm itself.",
        ],
      },
    ],
  },
};
