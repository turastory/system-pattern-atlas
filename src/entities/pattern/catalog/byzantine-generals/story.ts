import type { SceneId } from "@/entities/pattern/catalog/byzantine-generals/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/byzantine-generals.tsv
// 기록한 실행: research/verify/byzantine-generals/run.sh (results.tsv, recordedRuns.ts)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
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
        term: "구두 메시지",
        gloss:
          "보내는 쪽이 내용을 마음대로 정할 수 있는 메시지입니다. 배신자는 무엇이든 보낼 수 있습니다.",
      },
      {
        term: "상호 일관성",
        gloss:
          "충성스러운 부관이 모두 같은 명령을 따르고(IC1), 사령관이 충성스러우면 그 명령을 따르는(IC2) 조건입니다.",
      },
      {
        term: "OM(m)",
        gloss:
          "부관이 받은 값을 서로 전하고 다수결로 고르는 재귀 알고리즘입니다. 장군 3m+1명 이상에서 배신자 m명을 견딥니다.",
      },
      {
        term: "서명 메시지",
        gloss:
          "충성스러운 장군의 서명은 위조할 수 없고, 누구나 서명을 확인할 수 있는 메시지입니다.",
      },
      {
        term: "멈춤 장애",
        gloss: "노드가 틀린 값을 보내지 않고 응답을 멈추기만 하는 장애입니다.",
      },
      {
        term: "쿼럼",
        gloss: "결정에 필요한 최소 응답 수입니다. 비잔틴 장애를 견디려면 과반보다 커야 합니다.",
        slug: "quorum",
      },
    ],
    chapters: [
      {
        keyword: "구두 메시지",
        title: "장군 셋 가운데 배신자 하나",
        scene: "three",
        body: [
          "사령관이 부관 n-1명에게 명령을 보내고, 장군 가운데 일부는 배신자일 수 있습니다. 충성스러운 부관은 모두 같은 명령을 따라야 하고(IC1), 사령관이 충성스러우면 그 명령을 따라야 합니다(IC2). 논문은 이 두 조건을 **상호 일관성**이라고 부릅니다.",
          "**구두 메시지**는 내용을 보내는 쪽이 완전히 정하는 메시지로, 컴퓨터가 서로 보내는 보통 메시지가 이렇습니다. 논문은 구두 메시지만 쓰면 장군의 3분의 2 넘게 충성스러울 때만 풀 수 있고, 장군이 셋이면 배신자 하나를 견딜 해법이 없다고 보입니다.",
          "이 항목의 모델로 장군 3명에서 OM(1)을 배신자의 모든 전략에 돌렸습니다. 충성 사령관이 공격을 명령했는데 배신한 부관 2가 부관 1에게 후퇴라고 전하면, 부관 1은 공격과 후퇴 가운데 과반을 찾지 못해 기본값인 후퇴를 따릅니다. 이 시뮬레이션에서 전략 21개 가운데 4개가 IC2를 깨뜨렸고, 4개 모두 배신자가 부관일 때였습니다.",
        ],
        note: {
          kind: "limit",
          text: "부관 1이 보기에는 사령관이 배신자인 경우와 구별할 수 없습니다. 다수결 대신 다른 규칙을 쓰면 풀릴까요? 가능한 규칙을 모두 시험해 봅니다.",
        },
      },
      {
        keyword: "멈춤 장애",
        title: "모든 규칙이 실패하는 것을 확인하기",
        scene: "rules",
        body: [
          "사령관이 부관 둘에게 보내고, 각 부관이 받은 것을 한 번 서로 전하는 경우로 좁혔습니다. 부관의 규칙은 (사령관에게서 받은 것, 다른 부관이 전한 것)의 9가지 조합마다 공격이나 후퇴를 고르는 표이므로 512가지이고, 두 부관의 규칙 쌍은 262,144개입니다.",
          "거짓말하는 장군 하나의 전략 21개를 모두 견딘 쌍은 이 시뮬레이션에서 0개였습니다. 같은 장군이 아무것도 보내지 않고 멈추기만 하는 **멈춤 장애**라면 전략 16개를 모두 견딘 쌍이 32개였습니다. 한 번 전달하는 경우만 본 모델입니다. 논문은 일반적인 경우를 논증하고, 엄밀한 증명은 Pease, Shostak, Lamport의 1980년 논문에 맡깁니다. 장군이 3m명 이하에서 배신자 m명을 견딘다면 그것으로 장군 3명이 배신자 1명을 견디는 해법을 만들 수 있어 모순이므로, 3m+1명이 필요합니다.",
        ],
        note: {
          kind: "limit",
          text: "거짓말 한 번을 이기려면 충성스러운 목소리가 더 필요합니다. 장군을 한 명 더하면 어떨까요? 이것이 **OM(m)** 알고리즘입니다.",
        },
      },
      {
        keyword: "OM(m)",
        title: "장군 넷이면 다수결로 배신자 이기기",
        scene: "four",
        body: [
          "OM(m)에서 사령관은 모든 부관에게 값을 보내고, 각 부관은 받은 값을 OM(m-1)로 다른 부관에게 전합니다. 마지막에 부관은 자기가 받은 값과 다른 부관이 전한 값의 다수결을 따릅니다. 이 항목은 논문이 드는 선택대로 과반이 없으면 후퇴합니다. 정리 1은 장군이 3m명보다 많고 배신자가 m명 이하면 OM(m)이 IC1과 IC2를 지킨다는 것입니다.",
          "장군 4명에서 배신한 부관 3이 둘 모두에게 후퇴라고 전해도 부관 1과 2는 공격, 공격, 후퇴의 다수결로 공격을 따릅니다. 이 시뮬레이션에서 장군 4명의 배신 전략 81개와 장군 5명의 297개를 모두 돌렸고 깨진 경우는 0개였습니다. 장군 7명에 배신자 2명인 OM(2)는 전략이 너무 많아 시드로 뽑은 2,000개씩 두 배치를 돌렸고, 역시 0개였습니다.",
        ],
        note: {
          kind: "cost",
          text: "부관마다 받은 값을 다시 OM(m-1)로 전하므로 배신자 하나를 더 견딜 때마다 메시지가 곱으로 늘어납니다. 얼마나 늘어날까요?",
        },
      },
      {
        title: "배신자 하나를 더할 때마다 곱으로 느는 메시지",
        scene: "messages",
        body: [
          "논문은 OM(m)과 SM(m)이 최대 (n-1)(n-2)...(n-m-1)개의 메시지를 보낸다고 씁니다. 이 시뮬레이션에서 배신자 없이 장군 3m+1명으로 세어 보니 OM(1)은 9개, OM(2)는 156개, OM(3)은 3,609개였습니다. 마지막 단계만 세면 6개, 120개, 3,024개로 논문의 곱과 같습니다.",
          "메시지는 사령관에게서 시작해 부관 m명을 거친 경로로 길이 m+1까지 이어집니다. 논문은 배신자 m명을 견디는 해법이면 이 길이가 꼭 필요하다는 Fischer와 Lynch의 결과를 인용하고, 임의의 고장을 견디는 일은 본질적으로 비싸다고 맺습니다.",
        ],
        note: {
          kind: "limit",
          text: "문제를 어렵게 만드는 것은 배신자가 거짓말을 할 수 있다는 점입니다. 거짓말할 능력을 제한하면 어떨까요? 위조할 수 없는 **서명 메시지**를 쓰는 방법입니다.",
        },
      },
      {
        keyword: "서명 메시지",
        title: "서명으로 장군 셋이 배신자 하나를 견디기",
        scene: "signed",
        body: [
          "SM(m)에서 사령관은 서명한 명령을 보내고, 부관은 처음 본 명령에 자기 서명을 더해 아직 서명하지 않은 부관에게 전합니다. 각 부관은 본 명령이 하나면 그것을, 하나도 없으면 후퇴를 따릅니다. 둘 이상일 때의 선택은 논문이 열어 두었고, 이 항목은 후퇴를 고릅니다. 충성스러운 장군의 서명은 위조할 수 없으므로 배신한 부관은 받은 명령을 전하지 않을 수는 있어도 바꿀 수는 없습니다. 논문은 이 알고리즘이 장군 수와 상관없이 배신자 m명을 견딘다고 씁니다.",
          "배신한 사령관이 부관 1에게 공격, 부관 2에게 후퇴를 서명해 보내도, 서로 전한 뒤 두 부관은 같은 집합 {공격, 후퇴}를 보고 둘 다 후퇴를 따릅니다. 이 시뮬레이션에서 장군 3명의 전략 24개와 장군 4명의 88개를 모두 돌렸고 깨진 경우는 0개였습니다.",
        ],
        note: {
          kind: "cost",
          text: "서명은 전하는 쪽의 거짓말을 막지만, 위조할 수 없는 서명과 메시지가 오지 않았음을 아는 수단이 있어야 합니다. 논문은 그 수단으로 지연 상한과 동기화된 시계를 듭니다. 실제 시스템은 장애 하나를 견디는 데 노드를 몇 개 둘까요?",
        },
      },
      {
        keyword: "쿼럼",
        title: "멈춤은 2f+1, 비잔틴은 3f+1",
        scene: "comet",
        body: [
          "[Raft](raft)는 서버가 멈추는 방식으로만 장애가 난다고 가정하고, 과반이 살아 있으면 동작합니다. 서버 5대로 2대의 장애를 견딥니다. Dwork, Lynch, Stockmeyer의 표에서 부분 동기일 때 필요한 프로세서 수는 멈춤 장애 t개에 2t+1, 비잔틴 장애 t개에 3t+1입니다. PBFT도 복제본 3f+1개로 장애 f개를 견디고 이것이 최소라고 씁니다.",
          "CometBFT는 투표력 2/3 초과가 같은 블록에 투표해야 진행하는 **쿼럼**을 씁니다. 이 항목의 genesis.json은 검증자 4개에 투표력 10씩을 두고, CometBFT v0.38.17의 GenesisDocFromFile이 통과시켰습니다. 같은 코드의 VoteSet에서 prevote 2개(20/40)는 2/3 초과가 아니었고 3개(30/40)는 2/3 초과였습니다. 한 검증자가 한 라운드에 두 블록에 투표하자 충돌 투표 오류가 났습니다.",
          "BFT를 쓸지는 장애 유형에 대한 판단입니다. Cloudflare는 일부만 고장 난 스위치 때문에 etcd 클러스터가 읽기 전용이 된 장애를 겪고도, 드문 장애에 취약하다고 알려진 단순한 프로토콜이 복잡한 프로토콜보다 안전한 경우가 많다고 씁니다. 지연 상한이 없는 시스템에서 무엇이 불가능한지는 [FLP 불가능성](flp-impossibility)이 다룹니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Oral message",
        gloss:
          "A message whose contents are completely under the sender's control, so a traitor can send anything.",
      },
      {
        term: "Interactive consistency",
        gloss:
          "The conditions that all loyal lieutenants obey the same order (IC1) and, if the commander is loyal, obey his order (IC2).",
      },
      {
        term: "OM(m)",
        gloss:
          "The recursive algorithm in which lieutenants relay what they got and take a majority; it handles m traitors with 3m+1 or more generals.",
      },
      {
        term: "Signed message",
        gloss:
          "A message whose loyal signer's signature can't be forged and can be checked by anyone.",
      },
      {
        term: "Crash fault",
        gloss: "A fault in which a node never sends wrong values and only stops responding.",
      },
      {
        term: "Quorum",
        gloss:
          "The minimum number of responses a decision needs; to tolerate Byzantine faults it must exceed a majority.",
        slug: "quorum",
      },
    ],
    chapters: [
      {
        keyword: "Oral message",
        title: "Three generals, one traitor",
        scene: "three",
        body: [
          "A commanding general sends an order to his n-1 lieutenants, and some generals may be traitors. All loyal lieutenants must obey the same order (IC1), and if the commander is loyal they must obey the order he sends (IC2). The paper calls these the **interactive consistency** conditions.",
          "An **oral message** is one whose contents are completely under the sender's control, like the messages computers normally send each other. The paper shows that with oral messages the problem is solvable only if more than two-thirds of the generals are loyal, so three generals have no solution against a single traitor.",
          "This entry's model ran OM(1) with 3 generals against every traitor strategy. When the loyal commander orders attack and the traitorous lieutenant 2 tells lieutenant 1 it was retreat, lieutenant 1 finds no majority between attack and retreat and obeys the default, retreat. In this simulation 4 of 21 strategies broke IC2, all of them with a traitorous lieutenant.",
        ],
        note: {
          kind: "limit",
          text: "To lieutenant 1 this looks the same as a traitorous commander. Would a rule other than majority work? We try every possible rule.",
        },
      },
      {
        keyword: "Crash fault",
        title: "Check that every rule fails",
        scene: "rules",
        body: [
          "The case was narrowed to the commander sending to two lieutenants and each lieutenant relaying once what it got. A lieutenant's rule picks attack or retreat for each of the 9 combinations of (what the commander sent, what the other lieutenant relayed), so there are 512 rules and 262,144 pairs of rules for the two lieutenants.",
          "In this simulation 0 pairs survived all 21 strategies of one lying general. If the same general only stops and sends nothing, a **crash fault**, 32 pairs survived all 16 strategies. The model covers only one relay. The paper argues the general case and leaves the rigorous proof to Pease, Shostak and Lamport's 1980 paper. If 3m or fewer generals could handle m traitors, that would give a solution for 3 generals and 1 traitor, a contradiction, so 3m+1 are needed.",
        ],
        note: {
          kind: "limit",
          text: "Beating one lie needs more loyal voices. What if there is one more general? That is the **OM(m)** algorithm.",
        },
      },
      {
        keyword: "OM(m)",
        title: "Four generals outvote the traitor",
        scene: "four",
        body: [
          "In OM(m) the commander sends his value to every lieutenant, and each lieutenant passes on what it got to the others with OM(m-1). Each lieutenant then takes the majority of its own value and the relayed ones. Following one choice the paper gives, this entry retreats if there is none. Theorem 1 says OM(m) satisfies IC1 and IC2 if there are more than 3m generals and at most m traitors.",
          "With 4 generals, even when the traitorous lieutenant 3 tells both others retreat, lieutenants 1 and 2 take the majority of attack, attack and retreat and attack. In this simulation all 81 traitor strategies with 4 generals and all 297 with 5 were run, and 0 broke a condition. OM(2) with 7 generals and 2 traitors has too many strategies, so two batches of 2,000 seeded ones were run; again 0 broke.",
        ],
        note: {
          kind: "cost",
          text: "Every lieutenant relays what it got with OM(m-1), so each extra traitor multiplies the messages. By how much?",
        },
      },
      {
        title: "Messages multiply with each extra traitor",
        scene: "messages",
        body: [
          "The paper says OM(m) and SM(m) involve sending up to (n-1)(n-2)...(n-m-1) messages. In this simulation, with no traitor and 3m+1 generals, OM(1) sent 9 messages, OM(2) 156 and OM(3) 3,609. The last step alone is 6, 120 and 3,024, the paper's product.",
          "Messages travel paths of length up to m+1, from the commander through m lieutenants. The paper cites Fischer and Lynch for this length being necessary for any solution that copes with m traitors, and concludes that handling arbitrary malfunctions seems inherently expensive.",
        ],
        note: {
          kind: "limit",
          text: "What makes the problem hard is the traitors' ability to lie. What if that ability is restricted? That is the idea of unforgeable **signed messages**.",
        },
      },
      {
        keyword: "Signed message",
        title: "Signatures let three generals handle one traitor",
        scene: "signed",
        body: [
          "In SM(m) the commander sends a signed order, and a lieutenant adds its signature to an order it sees for the first time and passes it to lieutenants who have not signed it. Each lieutenant obeys the order if it saw exactly one and retreats if it saw none. The paper leaves the choice for two or more open, and this entry retreats. A loyal general's signature can't be forged, so a traitorous lieutenant can withhold an order but can't change it. The paper says this algorithm copes with m traitors for any number of generals.",
          "When a traitorous commander signs attack for lieutenant 1 and retreat for lieutenant 2, after relaying both lieutenants see the same set {attack, retreat} and both retreat. In this simulation all 24 strategies with 3 generals and all 88 with 4 were run, and 0 broke a condition.",
        ],
        note: {
          kind: "cost",
          text: "Signatures stop lies in relayed orders, but they need unforgeable signatures and a way to know that a message did not come. The paper's way is a delay bound and synchronized clocks. How many nodes do real systems run to tolerate one fault?",
        },
      },
      {
        keyword: "Quorum",
        title: "2f+1 for crashes, 3f+1 for Byzantine faults",
        scene: "comet",
        body: [
          "[Raft](raft) assumes servers fail by stopping and works while a majority is up; five servers tolerate two failures. In the table of Dwork, Lynch and Stockmeyer, partially synchronous systems need 2t+1 processors for t fail-stop faults and 3t+1 for t Byzantine faults. PBFT also tolerates f faults with 3f+1 replicas and says that is the minimum.",
          "CometBFT uses a **quorum** of more than 2/3 of the voting power voting for the same block. This entry's genesis.json has 4 validators with power 10 each and passed GenesisDocFromFile of CometBFT v0.38.17. In a VoteSet from the same code, 2 prevotes (20/40) were not more than 2/3 and 3 (30/40) were. A validator voting for two blocks in one round got a conflicting votes error.",
          "Whether to use BFT is a judgement about failure types. Cloudflare, after a partially failed switch made an etcd cluster read-only, still writes that a simple protocol known to be vulnerable to a rare failure mode is often safer than a complex one. What is impossible without a delay bound is the subject of [FLP Impossibility](flp-impossibility).",
        ],
      },
    ],
  },
};
