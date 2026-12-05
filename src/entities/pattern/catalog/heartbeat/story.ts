import type { SceneId } from "@/entities/pattern/catalog/heartbeat/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/heartbeat.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/heartbeat에서 기록한 하트비트 도착 시각을 이 항목의 감지기로 다시 계산합니다.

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
        term: "하트비트",
        gloss:
          "감시받는 쪽이 정해진 간격으로 보내는 생존 신호입니다. 받는 쪽은 신호가 끊긴 시간으로 장애를 추정합니다.",
      },
      {
        term: "타임아웃",
        gloss:
          "마지막 하트비트 뒤로 기다리는 최대 시간입니다. 이 시간이 지나면 보낸 쪽을 의심합니다.",
        slug: "timeout",
      },
      {
        term: "오탐",
        gloss: "살아 있는 노드를 죽었다고 의심하는 일입니다.",
      },
      {
        term: "실패 감지기",
        gloss:
          "죽었다고 의심되는 프로세스 목록을 내놓는 모듈입니다. 완전성과 정확성이라는 두 성질로 나눕니다.",
      },
      {
        term: "φ accrual 실패 감지기",
        gloss:
          "살았다, 죽었다 대신 연속된 의심 수준 φ를 내놓는 실패 감지기입니다. 최근 도착 간격의 분포로 φ를 계산합니다.",
      },
    ],
    chapters: [
      {
        keyword: "하트비트",
        title: "신호가 끊기면 죽었다고 보기",
        scene: "crash",
        body: [
          "가장 단순한 장애 감지는 상대가 정해진 간격으로 신호를 보내게 하고(**하트비트**), 신호가 일정 시간 끊기면 죽었다고 보는 것입니다. 받는 쪽은 마지막 신호 뒤로 기다릴 최대 시간(**타임아웃**)만 정하면 됩니다. Unmesh Joshi는 요청 간격을 서버 사이 왕복 시간보다 길게 잡고, 타임아웃은 요청 간격의 배수로 잡는다고 설명합니다.",
          "이 장면은 한 컨테이너 안에서 UDP 하트비트를 100ms마다 보내다가, 보내는 프로세스를 SIGKILL로 죽인 기록입니다(Go 1.26, Linux 6.8). 타임아웃이 300ms인 감지기는 kill 뒤 0.30초에 죽었다고 판단했습니다. 마지막 하트비트가 kill 직전에 도착했으므로 감지 시간은 거의 타임아웃과 같습니다.",
        ],
        note: {
          kind: "limit",
          text: "감지는 타임아웃보다 빨라질 수 없습니다. 그렇다면 간격과 타임아웃을 줄이면 될까요?",
        },
      },
      {
        keyword: "오탐",
        title: "간격과 타임아웃 줄여 빨리 알아채기",
        scene: "tradeoff",
        body: [
          "Hayashibara 외는 타임아웃이 짧으면 장애를 빨리 감지하지만 잘못 의심할 가능성이 높고, 길면 잘못된 의심이 줄지만 감지가 늦어진다고 설명합니다. 살아 있는 노드를 죽었다고 의심하는 일을 이 항목에서는 **오탐**이라고 부릅니다.",
          "이 장면은 tc netem으로 지연 50±30ms(정규분포)와 손실 5%를 넣은 경로에서 60초씩 기록한 세 실행입니다. 간격은 50, 100, 200ms였고, 같은 기록에 타임아웃을 간격의 2, 3, 5, 8배로 바꿔 적용했습니다. 간격 100ms에 타임아웃 200ms는 kill 뒤 0.23초에 감지했지만, 보내는 쪽이 살아 있는 동안 18번 오탐했습니다. 타임아웃 500ms는 오탐이 없었고 0.53초에 감지했습니다. 간격 50ms에 타임아웃 100ms는 111번 오탐했습니다.",
        ],
        note: {
          kind: "cost",
          text: "한 타임아웃으로 빠른 감지와 적은 오탐을 함께 얻을 수 없습니다. etcd는 하트비트 간격을 멤버 사이 왕복 시간의 0.5배에서 1.5배로, 선거 타임아웃은 왕복 시간의 10배 이상으로 잡으라고 권합니다. 그런데 하트비트가 늦는 이유가 꼭 네트워크일까요?",
        },
      },
      {
        keyword: "실패 감지기",
        title: "멈췄을 뿐인 프로세스를 죽었다고 보기",
        scene: "pause",
        body: [
          "Chandra와 Toueg는 **실패 감지기**를 두 성질로 나눕니다. 완전성은 실제로 죽은 프로세스를 언젠가 의심하는 성질이고, 정확성은 감지기가 할 수 있는 실수를 제한하는 성질입니다. 감지기는 아직 돌고 있는 프로세스를 죽었다고 의심하는 실수를 할 수 있습니다. 비동기 시스템에서 합의가 불가능하다는 결과도 프로세스가 정말 죽었는지 아주 느릴 뿐인지 가리기 어렵다는 데서 나옵니다.",
          "이 장면의 아래 줄은 보내는 프로세스를 SIGSTOP으로 2초 멈췄다가 SIGCONT로 다시 돌린 기록입니다. 받는 쪽에서는 하트비트가 끊긴 순간부터 SIGKILL 기록과 똑같아 보입니다. 타임아웃 300ms 감지기는 0.30초에 의심했지만, 멈췄던 프로세스는 2.01초에 다시 하트비트를 보냈습니다. Akka는 GC 멈춤이나 잠깐의 네트워크 끊김을 견디도록 acceptable-heartbeat-pause(기본 3초)만큼 여유를 둡니다.",
        ],
        note: {
          kind: "limit",
          text: "의심받은 노드가 실제로는 다시 일할 수 있습니다. 그 노드가 쓰기를 계속 받으면 [스플릿 브레인](split-brain)이 됩니다. 고정 타임아웃은 한 경로에 맞춰 고른 값이라, 조용한 경로에서는 너무 길고 흔들리는 경로에서는 너무 짧습니다. 하트비트가 실제로 도착해 온 간격을 보고 기다릴 시간을 정하면 어떨까요?",
        },
      },
      {
        keyword: "φ accrual 실패 감지기",
        title: "도착 간격 분포로 의심 정도 재기",
        scene: "phi",
        body: [
          "**φ accrual 실패 감지기**는 살았다, 죽었다 대신 연속된 의심 수준을 내놓습니다(Hayashibara 외, 2004). 최근 하트비트 도착 간격으로 정규분포의 평균과 분산을 추정하고, 마지막 하트비트 뒤 지난 시간으로 φ = -log10(P_later)를 계산합니다. P_later는 다음 하트비트가 지금보다 더 늦게 올 확률입니다. φ가 1일 때 의심이 틀릴 가능성은 약 10%, 2일 때 1%, 3일 때 0.1%입니다.",
          "이 장면은 앞의 두 기록에 같은 φ 감지기를 적용한 결과입니다. 기준은 8이고, 최근 간격 100개와 표준편차 하한 10ms는 이 항목이 고른 값입니다. 논문의 실험은 표본 1000개 창을 쓰고 하한을 두지 않았으며, Akka 기본값은 max-sample-size 1000, min-std-deviation 100ms입니다. 조용한 루프백에서는 kill 뒤 0.15초에, 지연과 손실을 넣은 경로에서는 0.37초에 의심했고, 두 기록 모두 오탐이 없었습니다. 같은 두 기록에서 타임아웃 200ms는 0.20초에 감지했지만 흔들리는 경로에서 18번 오탐했고, 타임아웃 500ms는 오탐 없이 0.50초가 걸렸습니다. 같은 기록을 Akka 기본값(1000개, 100ms)으로 다시 계산하면 오탐은 없지만 조용한 루프백 0.66초, 흔들리는 경로 0.70초로 두 경로의 차이가 거의 사라집니다.",
          "Akka Cluster는 φ accrual 감지기를 쓰고 기준의 기본값은 8입니다. Akka 문서는 Amazon EC2 같은 클라우드에서는 12로 올릴 수 있다고 설명합니다. Cassandra도 φ accrual 감지기의 변형을 쓰고, phi_convict_threshold의 기본값은 8입니다.",
        ],
        note: {
          kind: "cost",
          text: "φ도 멈춘 프로세스와 죽은 프로세스를 구별하지 못합니다. 조용한 경로에 맞춰진 분포는 짧은 멈춤에도 금방 의심하므로, Akka는 표준편차 하한(min-std-deviation)과 acceptable-heartbeat-pause를 둡니다. 노드가 많으면 모두가 모두에게 하트비트를 보내는 부하도 문제입니다. SWIM 논문은 이런 방식의 네트워크 부하가 그룹 크기의 제곱으로 늘어난다고 설명합니다. 이 부하를 줄이는 방법이 [가십 프로토콜](gossip-protocol)입니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Heartbeat",
        gloss:
          "A liveness signal the watched side sends at a set interval. The receiver infers a failure from how long the signal has been missing.",
      },
      {
        term: "Timeout",
        gloss:
          "The longest the receiver waits after the last heartbeat. Once it passes, the sender is suspected.",
        slug: "timeout",
      },
      {
        term: "Wrong suspicion",
        gloss: "Suspecting a node that is still alive.",
      },
      {
        term: "Failure detector",
        gloss:
          "A module that outputs the processes it suspects to have crashed, described by two properties, completeness and accuracy.",
      },
      {
        term: "φ accrual failure detector",
        gloss:
          "A failure detector that outputs a suspicion level φ on a continuous scale instead of alive or dead, computed from the distribution of recent inter-arrival times.",
      },
    ],
    chapters: [
      {
        keyword: "Heartbeat",
        title: "Call it dead when the signal stops",
        scene: "crash",
        body: [
          "The simplest failure detection has the other side send a signal at a set interval (a **heartbeat**) and calls it dead once the signal has been missing for a while. The receiver only has to pick the longest wait after the last signal (the **timeout**). Unmesh Joshi says to choose the request interval longer than the network round trip between the servers, and a timeout that is a multiple of the request interval.",
          "This scene records a UDP heartbeat sent every 100 ms inside one container until the sending process was killed with SIGKILL (Go 1.26, Linux 6.8). A detector with a 300 ms timeout called it dead 0.30 s after the kill. The last heartbeat arrived just before the kill, so detection took almost exactly the timeout.",
        ],
        note: {
          kind: "limit",
          text: "Detection can never be faster than the timeout. So why not shorten the interval and the timeout?",
        },
      },
      {
        keyword: "Wrong suspicion",
        title: "Shorten the interval and the timeout to notice sooner",
        scene: "tradeoff",
        body: [
          "Hayashibara et al. say that with a short timeout crashes are detected quickly but wrong suspicions are likely, while a long timeout makes wrong suspicions less frequent at the expense of detection time. This entry calls suspecting a node that is still alive a **wrong suspicion**.",
          "This scene shows three 60 s recordings on a path where tc netem added a 50±30 ms delay (normal distribution) and 5% loss. The intervals were 50, 100 and 200 ms, and each recording was replayed with a timeout of 2, 3, 5 and 8 intervals. With a 100 ms interval, a 200 ms timeout detected the kill after 0.23 s but wrongly suspected the living sender 18 times. A 500 ms timeout made no wrong suspicions and detected after 0.53 s. A 50 ms interval with a 100 ms timeout made 111 wrong suspicions.",
        ],
        note: {
          kind: "cost",
          text: "No single timeout gives both fast detection and few wrong suspicions. etcd recommends a heartbeat interval of 0.5 to 1.5 times the round trip between members, and an election timeout of at least 10 times the round trip. But is the network always why a heartbeat is late?",
        },
      },
      {
        keyword: "Failure detector",
        title: "Call a merely paused process dead",
        scene: "pause",
        body: [
          "Chandra and Toueg describe a **failure detector** by two properties. Completeness requires that it eventually suspects every process that actually crashes; accuracy restricts the mistakes it can make. A failure detector can suspect a process that is still running. The impossibility of consensus in asynchronous systems also stems from the difficulty of telling whether a process has crashed or is only very slow.",
          "The lower row of this scene records the sending process stopped with SIGSTOP for 2 s and resumed with SIGCONT. To the receiver it looks exactly like the SIGKILL recording from the moment the heartbeats stop. The 300 ms timeout detector suspected it at 0.30 s, and the paused process sent heartbeats again at 2.01 s. Akka keeps a margin, acceptable-heartbeat-pause (3 s by default), to survive garbage collection pauses and transient network failures.",
        ],
        note: {
          kind: "limit",
          text: "A suspected node may in fact work again. If it keeps taking writes, that is [split brain](split-brain). A fixed timeout is picked for one path: too long on a quiet path, too short on a jittery one. What if the wait came from the intervals at which heartbeats have actually been arriving?",
        },
      },
      {
        keyword: "φ accrual failure detector",
        title: "Measure suspicion from the inter-arrival distribution",
        scene: "phi",
        body: [
          "A **φ accrual failure detector** outputs a suspicion level on a continuous scale instead of alive or dead (Hayashibara et al., 2004). It estimates the mean and variance of a normal distribution from recent heartbeat inter-arrival times and computes φ = -log10(P_later) from the time since the last heartbeat. P_later is the probability that the next heartbeat arrives even later than now. With φ at 1 the chance that the suspicion is a mistake is about 10%, at 2 about 1%, at 3 about 0.1%.",
          "This scene applies one φ detector to the two recordings above. The threshold is 8; the last 100 intervals and a 10 ms floor on the standard deviation are this entry's choices. The paper's experiments used a window of 1,000 samples and no floor, and Akka's defaults are max-sample-size 1000 and min-std-deviation 100 ms. It suspected the sender 0.15 s after the kill on the quiet loopback and 0.37 s after it on the path with delay and loss, with no wrong suspicions in either. On the same two recordings a 200 ms timeout detected after 0.20 s but made 18 wrong suspicions on the jittery path, and a 500 ms timeout made none but took 0.50 s. Replayed with Akka's defaults (1,000 samples, 100 ms) the same recordings give no wrong suspicions either, but 0.66 s on the quiet loopback and 0.70 s on the jittery path, so the two paths barely differ.",
          "Akka Cluster uses a φ accrual failure detector with a default threshold of 8. The Akka docs say it could be increased to 12 in cloud environments such as Amazon EC2. Cassandra runs a variant of the φ accrual failure detector, and its phi_convict_threshold defaults to 8.",
        ],
        note: {
          kind: "cost",
          text: "φ cannot tell a paused process from a crashed one either. A distribution fitted to a quiet path suspects even a short pause quickly, so Akka adds a floor on the standard deviation (min-std-deviation) and acceptable-heartbeat-pause. With many nodes, everyone sending heartbeats to everyone is a load problem too. The SWIM paper says such schemes impose network loads that grow quadratically with group size. A [gossip protocol](gossip-protocol) is how that load is cut.",
        },
      },
    ],
  },
};
