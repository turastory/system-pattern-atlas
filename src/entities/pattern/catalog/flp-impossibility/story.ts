import type { SceneId } from "@/entities/pattern/catalog/flp-impossibility/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/flp-impossibility.tsv
// 기록한 실행: research/verify/flp-impossibility/run.sh (results.tsv, recordedRuns.ts)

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
        term: "비동기 시스템",
        gloss:
          "프로세스의 상대 속도와 메시지 지연에 상한이 없고, 동기화된 시계도 없는 시스템입니다.",
      },
      {
        term: "이가 상태",
        gloss: "이후 실행에 따라 0으로도 1로도 결정될 수 있는 구성입니다.",
      },
      {
        term: "FLP 불가능성",
        gloss:
          "비동기 시스템에서 프로세스 하나만 멈출 수 있어도 언제나 끝나는 결정적 합의 프로토콜은 없다는 결과입니다.",
      },
      {
        term: "안전성",
        gloss: "두 정상 프로세스가 서로 다른 값을 결정하는 일이 절대 없다는 성질입니다.",
      },
      {
        term: "무작위 합의",
        gloss: "동전을 던져 값을 고르고, 확률 1로 끝나기를 요구하는 합의 방식입니다.",
      },
      {
        term: "부분 동기",
        gloss:
          "지연 상한이 있지만 모르거나, 알지만 알 수 없는 시점부터만 지켜지는 시스템 모델입니다.",
      },
      {
        term: "리더 선출",
        gloss: "여러 노드 가운데 하나를 골라 조정 역할을 맡기는 패턴입니다.",
        slug: "leader-election",
      },
    ],
    chapters: [
      {
        keyword: "비동기 시스템",
        title: "모두가 모두를 기다리면 결정하기",
        scene: "timely",
        body: [
          "합의 문제에서 각 프로세스는 0이나 1을 가지고 시작하고, 정상 프로세스는 모두 같은 값을 결정해야 합니다. FLP 논문은 증명에 필요한 최소 요구로 어떤 프로세스든 결국 결정하기만 하면 된다고 둡니다. 항상 0을 고르는 식의 답은 0과 1이 모두 결정값이 될 수 있어야 한다는 조건으로 막습니다.",
          "이 항목의 모델은 세 프로세스 p0, p1, p2가 라운드마다 자기 값을 보고하고 제안하는 투표입니다. 2개를 받으면 다음으로 넘어가고, 같은 값 보고가 2개면 그 값을 제안하고, 같은 값 제안이 2개면 결정합니다. 값이 있는 제안이 하나면 그 값을 다음 라운드에 가져가고, 받은 제안이 모두 비어 있으면 받은 보고 가운데 그 라운드 코디네이터(라운드마다 p0, p1, p2 차례)의 값을 따르고 없으면 자기 값을 유지합니다. 입력은 0, 1, 1입니다. 모두가 나머지 둘의 메시지를 기다리면 이 시뮬레이션에서 6단계 만에 세 프로세스가 1을 결정합니다.",
          "FLP가 다루는 **비동기 시스템**에서는 이렇게 기다릴 수 없습니다. 프로세스의 상대 속도와 메시지 지연에 아무 가정이 없고, 동기화된 시계가 없어 타임아웃을 쓸 수 없고, 다른 프로세스가 죽었는지 느린지 알 수 없습니다. 하나가 멈출 수 있으니 셋을 모두 기다리면 영원히 기다릴 수 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "프로세스는 2개만 받고 넘어가야 하고, 어떤 2개를 받을지는 메시지 순서를 정하는 스케줄러가 고릅니다. 그렇다면 결과가 아직 정해지지 않은 상태가 처음부터 있을까요? FLP는 이를 **이가 상태**라고 부릅니다.",
        },
      },
      {
        keyword: "이가 상태",
        title: "결과가 아직 정해지지 않은 시작 구성",
        scene: "valence",
        body: [
          "FLP는 구성에서 도달할 수 있는 결정값이 0과 1 둘이면 이가(bivalent), 하나면 일가(univalent)라고 부릅니다. 보조정리 2는 프로세스 하나가 멈출 수 있어도 모든 실행이 결정하는 프로토콜이라면 이가인 시작 구성이 반드시 있다고 보입니다.",
          "이 시뮬레이션에서 입력 8가지를 3라운드까지 전부 탐색하자 4가지가 이가였습니다. 입력 0 0 1은 0만 결정할 수 있고, p1의 입력만 다른 0 1 1은 0과 1 모두 가능했습니다. 증명도 이렇게 입력 하나만 다른 이웃 구성을 잇는 사슬에서 이가인 구성을 찾습니다.",
        ],
        note: {
          kind: "limit",
          text: "이가로 시작해도 결국 어느 한쪽으로 기울면 결정할 수 있습니다. 스케줄러가 계속 이가 상태에 머무르게 할 수 있을까요? 이것이 **FLP 불가능성**의 핵심입니다.",
        },
      },
      {
        keyword: "FLP 불가능성",
        title: "스케줄러가 이가 상태를 계속 유지하기",
        scene: "adversary",
        body: [
          "FLP의 정리 1은 어떤 합의 프로토콜도 프로세스 하나의 장애를 견디며 항상 끝날 수는 없다는 것입니다. 증명은 이가 구성에서 어떤 메시지를 언제 전달할지 골라, 다음 구성도 이가가 되게 하는 실행을 끝없이 이어 붙입니다. 모든 프로세스가 계속 걸음을 옮기고 모든 메시지가 결국 전달되므로, 이 실행은 규칙을 어기지 않으면서 결정하지 않습니다.",
          "이 항목의 스케줄러는 그 증명을 앞으로 돌립니다. 매 단계 가장 오래 기다린 프로세스부터, 2라운드 앞을 탐색해 다음 구성이 이가로 남는 선택을 고릅니다. 이 시뮬레이션에서 아무 프로세스도 멈추게 하지 않고 120단계, 20라운드 동안 모든 구성을 이가로 유지했습니다. 움직일 수 있는 프로세스가 차례를 기다린 시간은 최대 2단계였습니다.",
          "모든 스케줄을 다 따져 봐도 같습니다. 멈춤 1번을 허용하고 4라운드까지 탐색하자 구성 45,019개가 나왔고, 결정 없이 가는 가장 긴 실행은 24단계였습니다. 한 라운드에 6단계이므로, 4라운드 내내 아무도 결정하지 않는 실행이 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "FLP는 끝나지 않을 수 있다고 말할 뿐, 틀린 답을 낸다고 말하지 않습니다. 이 모델에서 두 값을 결정한 구성은 몇 개였을까요? 이 질문이 **안전성**과 진행을 나눕니다.",
        },
      },
      {
        keyword: "안전성",
        title: "안전성은 지키고 종료만 내주기",
        scene: "explore",
        body: [
          "탐색한 1라운드부터 4라운드까지 모든 구성에서 두 프로세스가 다른 값을 결정한 경우는 0개였습니다. 같은 값 보고 2개는 세 보고 가운데 한 값만 모을 수 있어, 한 라운드에 서로 다른 제안이 나올 수 없기 때문입니다. 이 모델이 잃은 것은 종료뿐입니다.",
          "Dwork, Lynch, Stockmeyer는 합의 조건을 안전성과 종료로 나눕니다. 안전성은 메시지 시스템이 얼마나 비동기든 지키고, 종료는 지연 상한이 결국 성립할 때만 요구합니다. Raft 논문은 안전성이 타이밍에 의존하면 안 되고 가용성은 타이밍에 의존할 수밖에 없다고 씁니다. [팍소스](paxos)도 안전성은 제안자 선출의 성패와 상관없이 지킵니다.",
        ],
        note: {
          kind: "limit",
          text: "종료를 포기할 수는 없습니다. FLP 논문 결론은 확률 1로만 끝나기를 요구하는 방법을 예로 듭니다. 값을 정하지 못한 프로세스가 동전을 던지면 어떨까요? 이것이 **무작위 합의**입니다.",
        },
      },
      {
        keyword: "무작위 합의",
        title: "동전을 던져 확률 1로 끝내기",
        scene: "coin",
        body: [
          "모델의 규칙을 바꿔, 받은 제안이 모두 비어 있으면 동전으로 다음 값을 고르게 했습니다. 스케줄러는 동전을 던지기 전에는 결과를 보지 못하고, 매번 자기 값과 다른 메시지를 골라 건네 표를 가릅니다. 이 시뮬레이션에서 시드 1,000개가 모두 결정했고, 모두 결정한 라운드는 평균 4.762, 최대 21이었습니다.",
          "같은 스케줄러에서 자기 값을 유지하는 규칙은 50라운드까지 결정하지 못했습니다. 동전은 스케줄러가 표를 계속 가를 수 없게 만들지만, 몇 라운드 안에 끝난다는 상한은 주지 않습니다.",
        ],
        note: {
          kind: "cost",
          text: "끝날 확률은 1이지만 이 시뮬레이션에서 21라운드가 걸린 시드도 있었습니다. 실무 시스템은 대신 타이밍 가정을 더합니다. 지연에 상한이 언젠가 생긴다면 어떨까요? 이것이 **부분 동기**입니다.",
        },
      },
      {
        keyword: "부분 동기",
        title: "안정화 뒤 타임아웃으로 결정하기",
        scene: "gst",
        body: [
          "Dwork, Lynch, Stockmeyer의 한 모델은 지연 상한을 알지만, 알 수 없는 시점(GST) 이후에만 지켜진다고 둡니다. 이 모델에서 멈춤 장애 t개를 견디는 합의는 프로세스가 2t+1개 이상일 때만 가능하다는 것을 보였습니다. 타임아웃이 충분히 길면 GST 이후 프로세스는 살아 있는 모두의 메시지를 기다리고, 멈춘 프로세스만 포기합니다.",
          "이 시뮬레이션에서 120단계 뒤의 이가 구성을 GST로 두고 모든 실행을 탐색했습니다. 멈춤이 없으면 4단계 안에 결정했습니다. 한 프로세스가 멈출 수 있으면 코디네이터를 보지 않고 자기 값을 유지하는 규칙은 24라운드까지 탐색하는 동안 결정하지 못한 실행이 4개 남았고, 라운드의 코디네이터 보고를 따르는 규칙은 모든 실행이 9단계 안에 결정했습니다. 살아남은 둘이 다른 값을 들고 있을 때 하나를 따라가게 하는 역할이 필요합니다.",
          "실무 합의는 이 역할을 **리더 선출**과 타임아웃으로 채웁니다. Lamport는 FLP에 따라 믿을 만한 제안자 선출에는 무작위성이나 타임아웃이 필요하다고 씁니다. [래프트](raft)는 broadcastTime ≪ electionTimeout ≪ MTBF 조건을 두고, etcd는 이를 heartbeat-interval과 election-timeout 설정으로 노출합니다. 이 항목의 etcd.conf.yml은 etcd v3.6.6의 설정 로더가 통과시켰고, election-timeout이 heartbeat-interval의 5배보다 작거나 50000ms를 넘는 사본은 거부했습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Asynchronous system",
        gloss:
          "A system with no bound on relative process speeds or message delays, and no synchronized clocks.",
      },
      {
        term: "Bivalent",
        gloss: "A configuration from which some runs decide 0 and others decide 1.",
      },
      {
        term: "FLP Impossibility",
        gloss:
          "The result that no deterministic consensus protocol always terminates in an asynchronous system where one process may crash.",
      },
      {
        term: "Safety",
        gloss: "The property that no two correct processes ever decide different values.",
      },
      {
        term: "Randomized consensus",
        gloss:
          "Consensus that picks values by coin flips and asks to terminate with probability 1.",
      },
      {
        term: "Partial synchrony",
        gloss:
          "A model where a delay bound exists but is unknown, or is known but holds only from an unknown time on.",
      },
      {
        term: "Leader election",
        gloss: "A pattern that picks one node among many to take the coordinating role.",
        slug: "leader-election",
      },
    ],
    chapters: [
      {
        keyword: "Asynchronous system",
        title: "Decide when everyone waits for everyone",
        scene: "timely",
        body: [
          "In the consensus problem each process starts with 0 or 1, and all correct processes must decide the same value. For the proof, the FLP paper requires only that some process eventually decides. The trivial answer of always choosing 0 is ruled out by requiring that both 0 and 1 are possible decision values.",
          "This entry's model is a vote among three processes p0, p1 and p2 that report and then propose in each round. A process moves on after 2 messages, proposes a value that 2 reports carry, and decides a value that 2 proposals carry. A process that got one proposal with a value carries it into the next round; if every proposal it got was empty, it takes the value reported by the round's coordinator (p0, p1 and p2 in turn) when that report was among those it got, and keeps its own value otherwise. The inputs are 0, 1 and 1. When everyone waits for both others, in this simulation all three decide 1 in 6 steps.",
          "In the **asynchronous system** of FLP nobody can wait like that. There are no assumptions about the relative speeds of processes or the delay of messages, no synchronized clocks so time-outs can't be used, and no way to tell whether another process has died or is just slow. Since one may stop, waiting for all three may mean waiting forever.",
        ],
        note: {
          kind: "limit",
          text: "A process must move on after 2 messages, and the scheduler that orders messages picks which 2. Is there then a state whose outcome is not yet fixed, right from the start? FLP calls it **bivalent**.",
        },
      },
      {
        keyword: "Bivalent",
        title: "Initial configurations whose outcome is still open",
        scene: "valence",
        body: [
          "FLP calls a configuration bivalent when the decision values reachable from it are both 0 and 1, and univalent when there is one. Lemma 2 shows that a protocol in which every run decides despite one possible crash must have a bivalent initial configuration.",
          "In this simulation an exhaustive search of all 8 inputs up to 3 rounds found 4 bivalent ones. Inputs 0 0 1 can only decide 0, while 0 1 1, which differs only in p1's input, can decide 0 or 1. The proof finds a bivalent configuration the same way, along a chain of neighbours that differ in one input.",
        ],
        note: {
          kind: "limit",
          text: "A bivalent start can still lean one way and decide. Can the scheduler keep the system bivalent? That is the heart of **FLP Impossibility**.",
        },
      },
      {
        keyword: "FLP Impossibility",
        title: "The scheduler keeps the configuration bivalent",
        scene: "adversary",
        body: [
          "Theorem 1 of FLP says no consensus protocol is totally correct in spite of one fault. The proof chooses, from a bivalent configuration, which message to deliver when so that the next configuration is bivalent too, and keeps extending the run forever. Every process keeps taking steps and every message is eventually delivered, so the run breaks no rule and never decides.",
          "This entry's scheduler runs that proof forward. At each step it starts with the process that has waited longest and picks a choice whose next configuration stays bivalent, judged by exploring 2 rounds ahead. In this simulation it kept every configuration bivalent for 120 steps and 20 rounds without crashing any process. No process that could act waited more than 2 steps for its turn.",
          "Checking every schedule gives the same answer. With one crash allowed, the exploration up to 4 rounds reached 45,019 configurations, and the longest run without a decision was 24 steps. A round takes 6 steps, so some run goes all 4 rounds without anyone deciding.",
        ],
        note: {
          kind: "limit",
          text: "FLP says a run may not terminate, not that it gives a wrong answer. How many configurations in this model decided two values? That question separates **safety** from progress.",
        },
      },
      {
        keyword: "Safety",
        title: "Keep safety, give up only termination",
        scene: "explore",
        body: [
          "In every configuration explored from 1 to 4 rounds, the number where two processes decided different values was 0. Two equal reports out of three can gather only one value, so one round never has two different proposals. What the model loses is termination alone.",
          "Dwork, Lynch and Stockmeyer split the conditions of consensus into safety and termination. Safety must hold however asynchronously the message system behaves; termination is required only when the delay bound eventually holds. The Raft paper says safety must not depend on timing while availability inevitably does. [Paxos](paxos) also ensures safety regardless of whether electing a proposer succeeds.",
        ],
        note: {
          kind: "limit",
          text: "Termination can't simply be dropped. The FLP paper's conclusion gives requiring termination only with probability 1 as an example. What if a process that has no value to adopt flips a coin? That is **randomized consensus**.",
        },
      },
      {
        keyword: "Randomized consensus",
        title: "Flip coins and terminate with probability 1",
        scene: "coin",
        body: [
          "The model's rule was changed so that a process whose proposals were all empty picks its next value by a coin. The scheduler can't see a coin before it is flipped, and keeps splitting the vote by handing each process a message that differs from its own value. In this simulation all 1,000 seeds decided; the round in which all had decided was 4.762 on average and 21 at most.",
          "Under the same scheduler the rule that keeps its own value had not decided after 50 rounds. Coins stop the scheduler from splitting the vote forever, but give no bound on how many rounds it takes.",
        ],
        note: {
          kind: "cost",
          text: "It terminates with probability 1, yet one seed in this simulation took 21 rounds. Production systems add a timing assumption instead. What if a delay bound appears at some point? That is **partial synchrony**.",
        },
      },
      {
        keyword: "Partial synchrony",
        title: "Decide with timeouts after stabilization",
        scene: "gst",
        body: [
          "One model of Dwork, Lynch and Stockmeyer has a known delay bound that holds only from an unknown global stabilization time (GST) on. In this model they show consensus tolerating t fail-stop faults is possible if and only if there are at least 2t+1 processes. With a long enough timeout, after GST a process waits for every live process and gives up only on a crashed one.",
          "In this simulation the bivalent configuration after 120 steps was taken as GST and every run from it was explored. With no crash, a decision came within 4 steps. With one possible crash, the rule that ignores the coordinator and keeps its own value left 4 runs undecided through round 24, the end of the search, while the rule that follows the round's coordinator's report decided within 9 steps in every run. When the two survivors hold different values, someone has to be followed.",
          "Production consensus fills that role with **leader election** and timeouts. Lamport writes that by FLP a reliable way to elect a proposer needs randomness or timeouts. [Raft](raft) states the requirement broadcastTime ≪ electionTimeout ≪ MTBF, and etcd exposes it as the heartbeat-interval and election-timeout settings. This entry's etcd.conf.yml passed etcd v3.6.6's config loader, which refused copies with an election-timeout under 5 times heartbeat-interval or over 50000 ms.",
        ],
      },
    ],
  },
};
