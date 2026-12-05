import type { SceneName } from "@/entities/pattern/catalog/clock-skew/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/clock-skew.tsv (guide.ts와 같은 주장만 씁니다)
// 실행 기록은 research/verify/clock-skew/results.tsv (PostgreSQL 17.12, Redis 7.4.12, libfaketime)입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed timeline the chapter's animation loops. */
  readonly scene: SceneName;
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
        term: "시계 드리프트",
        gloss: "시계마다 빠르기가 조금씩 달라 시간이 갈수록 시각이 벌어지는 현상입니다.",
      },
      {
        term: "LWW",
        gloss: "같은 키에 쓴 값 가운데 타임스탬프가 가장 큰 값을 남기는 충돌 해결 규칙입니다.",
      },
      {
        term: "리스",
        gloss: "정해진 시간 동안만 유효한 권한입니다. 만료 뒤에는 다른 노드가 받을 수 있습니다.",
        slug: "lease",
      },
      {
        term: "단조 시계",
        gloss:
          "시스템 시각을 바꿔도 뒤로 가거나 건너뛰지 않아 경과 시간을 재는 데 쓰는 시계입니다.",
      },
      {
        term: "커밋 대기",
        gloss:
          "커밋 타임스탬프가 확실히 지난 시각이 될 때까지 기다린 뒤 쓰기를 보여 주는 Spanner의 규칙입니다.",
      },
      {
        term: "하이브리드 논리 시계",
        gloss:
          "물리 시각에 논리 카운터를 더해 시계 오차가 있어도 인과 순서를 지키는 타임스탬프입니다.",
        slug: "hybrid-logical-clock",
      },
    ],
    chapters: [
      {
        keyword: "시계 드리프트",
        title: "시계가 조금씩 어긋나기",
        scene: "drift",
        body: [
          "서버 시계는 저마다 빠르기가 조금씩 달라 시간이 갈수록 벌어집니다. 이것을 **시계 드리프트**라 합니다. Spanner 논문은 시계 오차 상한을 계산할 때 로컬 시계 드리프트를 최악의 경우 초당 200μs로 잡습니다. VMware 문서는 가상 머신이 실행되지 못하는 동안 타이머 인터럽트가 밀리고, 인터럽트 수로 시각을 세는 게스트 OS는 그동안 실제 시각보다 늦어진다고 설명합니다.",
          "__NTP__ 동기화가 벌어진 시계를 다시 맞춥니다. chrony는 보통 시계를 조금 빠르게 하거나 느리게 해서 맞추고, makestep을 설정하면 차이가 문턱보다 클 때 시계를 한 번에 옮깁니다. 윤초를 넣을 때 chrony의 기본 모드에서는 커널이 시스템 시계를 1초 뒤로 돌립니다.",
          "이 장면에서 B의 시계는 1.2배 빠르게 갑니다. 실제 서버보다 훨씬 크게 키운 값입니다. 실제 시각 150에 동기화가 B의 시계를 30 뒤로 돌리자, B의 다음 사건은 앞 사건의 168보다 작은 162를 받습니다.",
        ],
        note: {
          kind: "limit",
          text: "시계가 뒤로 가면 한 노드 안에서도 시각 순서가 뒤집힙니다. 그렇다면 여러 노드의 시계 값으로 쓰기 순서를 정하면 어떻게 될까요? 흔히 쓰는 규칙이 **LWW(마지막 쓰기 승리)**입니다.",
        },
      },
      {
        keyword: "LWW",
        title: "시계 값으로 마지막 쓰기 고르기",
        scene: "lww",
        body: [
          "**LWW**(last write wins)는 같은 키에 쓴 값 가운데 타임스탬프가 가장 큰 값을 남깁니다. Apache Cassandra는 컬럼마다 LWW로 동시 변경을 풀고, 타임스탬프는 클라이언트나 코디네이터 노드의 시계에서 옵니다. 문서는 Cassandra의 정확성이 이 시계에 달려 있으니 NTP 같은 동기화를 돌리라고 합니다.",
          "이 장면에서 B의 시계는 50 늦습니다. A가 x=1을 쓰고 30 뒤에 B가 x=2를 쓰지만, B의 타임스탬프가 80이라 저장소는 x=1을 남깁니다.",
          "PostgreSQL 17.12에서 같은 규칙을 실행한 기록이 있습니다. libfaketime으로 5초 늦춘 쓰기 컨테이너가 1초 뒤에 쓴 값은 INSERT 0 0으로 반영되지 않았고, 두 시계를 맞춘 대조 실행에서는 나중 값이 남았습니다.",
        ],
        note: {
          kind: "limit",
          text: "버려진 쓰기는 오류 없이 사라집니다. 시계가 정하는 것은 순서만이 아닙니다. 그렇다면 만료와 리스를 시계로 판단하면 어떻게 될까요?",
        },
      },
      {
        keyword: "리스",
        title: "벽시계로 리스 만료 판단하기",
        scene: "leaseWall",
        body: [
          "**리스**는 정해진 시간 동안만 유효한 권한입니다. 리더나 락을 쥔 노드는 리스가 남은 동안만 쓰고, 리스를 준 쪽은 만료 뒤 다른 노드에 리스를 줍니다. Kleppmann은 Redlock 분석에서 한 Redis 노드의 시계가 앞으로 뛰어 락이 일찍 만료되면, 두 클라이언트가 함께 락을 쥐었다고 믿는 예를 듭니다.",
          "Redis 문서는 키 만료 시각을 절대 Unix 시각으로 저장하고, 실행 중에도 컴퓨터 시계를 본다고 설명합니다. Redis 7.4.12를 libfaketime 아래에서 실행한 기록에서 서버 시계를 120초 앞으로 옮기자, EX 60 키는 바로 사라졌고(TTL -2) EX 300 키의 TTL은 180이 됐습니다.",
          "이 장면에서 S는 A에게 실제 시각 100부터 100 동안 리스를 주고, 200에 B에게 새 리스를 줍니다. 150에 A의 시계가 40 뒤로 가자, 벽시계로 판단한 A는 240까지 리스가 남았다고 보고 계속 씁니다. 200에서 240 사이에는 A와 B가 함께 쓰는 [스플릿 브레인](split-brain)이 됩니다.",
        ],
        note: {
          kind: "limit",
          text: "만료 판단에 필요한 것은 지금이 몇 시인지가 아니라 얼마나 지났는지입니다. 그렇다면 벽시계 대신 뒤로 가지 않는 시계로 경과 시간을 재면 어떨까요?",
        },
      },
      {
        keyword: "단조 시계",
        title: "경과 시간은 단조 시계로 재기",
        scene: "leaseMonotonic",
        body: [
          "리눅스 clock_gettime 문서에서 CLOCK_REALTIME은 시스템 시각의 불연속 점프와 NTP 조정의 영향을 받고, CLOCK_MONOTONIC은 불연속 점프의 영향을 받지 않습니다. 이런 시계를 **단조 시계**라 합니다. Go의 time.Now는 벽시계와 단조 시계 값을 함께 담고, 시각끼리 빼거나 비교할 때 단조 시계 값을 씁니다.",
          "Python에서 같은 차이를 실행한 기록이 있습니다. libfaketime으로 벽시계를 30초 뒤로 돌리자 4초 동안 time.time()의 경과 시간은 -26초, time.monotonic()은 4초였습니다. 3초 리스를 벽시계로 판단하면 아직 유지, 단조 시계로 판단하면 만료였습니다.",
          "이 장면에서 A는 단조 시계로 경과 시간을 재고, S와 A의 시계 빠르기 차이를 덮으려고 여유 10을 뺍니다. A는 190에 멈추고 B의 리스는 200에 시작해 두 리스가 겹치지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "단조 시계 값은 한 노드 안에서만 뜻이 있습니다. 다른 노드의 값과 비교할 수 없어 노드 사이의 쓰기 순서는 정하지 못합니다. 그렇다면 시계 오차의 상한을 알고 그만큼 기다리면 어떨까요?",
        },
      },
      {
        keyword: "커밋 대기",
        title: "오차 상한만큼 기다리기",
        scene: "commitWait",
        body: [
          "Spanner의 __TrueTime__은 현재 시각을 [earliest, latest] 구간으로 돌려주고, 실제 시각이 그 안에 있다고 보장합니다. 쓰기는 latest 이상을 커밋 타임스탬프로 고르고, 그 시각이 확실히 지날 때까지 기다린 뒤에야 결과를 보여 줍니다. 이 규칙이 **커밋 대기**이고, 기다리는 시간은 평균 오차 상한의 2배 이상입니다.",
          "논문에서 TrueTime은 GPS와 원자 시계를 쓰는 타임 마스터와 머신마다 도는 데몬으로 이뤄집니다. 오차 상한은 30초 폴링 주기마다 약 1ms에서 7ms 사이를 오가고, 1개 복제본 실험에서 커밋 대기는 약 5ms였습니다.",
          "이 장면에서 오차 상한은 55이고 B의 시계는 50 늦습니다. A의 x=1은 155를 받고 111을 기다린 뒤 보입니다. 그 뒤에 B가 쓴 x=2는 225를 받아 x=1보다 뒤에 놓입니다. 원자 시계 없이 인과 순서만 지키는 방법은 **하이브리드 논리 시계**입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Clock drift",
        gloss:
          "Each clock runs at a slightly different rate, so their readings move apart over time.",
      },
      {
        term: "LWW",
        gloss:
          "A conflict rule that keeps, among the values written to a key, the one with the largest timestamp.",
      },
      {
        term: "Lease",
        gloss:
          "A right that holds only for a set time. After it expires, another node may take it.",
        slug: "lease",
      },
      {
        term: "Monotonic clock",
        gloss:
          "A clock that doesn't go back or jump when the system time is changed, used to measure elapsed time.",
      },
      {
        term: "Commit wait",
        gloss:
          "Spanner's rule of waiting until the commit timestamp has certainly passed before showing a write.",
      },
      {
        term: "Hybrid logical clock",
        gloss:
          "A timestamp that adds a logical counter to physical time, keeping causal order despite clock skew.",
        slug: "hybrid-logical-clock",
      },
    ],
    chapters: [
      {
        keyword: "Clock drift",
        title: "Clocks slowly drift apart",
        scene: "drift",
        body: [
          "Server clocks each run at a slightly different rate, so they move apart over time. This is **clock drift**. The Spanner paper bounds clock uncertainty assuming a worst-case local clock drift of 200 μs per second. VMware's documentation explains that while a virtual machine isn't running, timer interrupts back up, and a guest OS that keeps time by counting them falls behind real time.",
          "__NTP__ synchronization pulls the clocks back together. chrony normally corrects the clock by speeding it up or slowing it down, and with makestep it steps the clock at once when the error is larger than a threshold. When a leap second is inserted in chrony's default mode, the kernel steps the system clock back one second.",
          "In this scene B's clock runs 1.2 times as fast, far more than any real server. At true time 150, synchronization steps B's clock back 30, and B's next event gets 162, smaller than the 168 of the one before.",
        ],
        note: {
          kind: "limit",
          text: "When a clock goes back, timestamps reverse order even within one node. So what happens when clocks on several nodes decide the order of writes? A common rule for that is **LWW (last write wins)**.",
        },
      },
      {
        keyword: "LWW",
        title: "Pick the last write by clock",
        scene: "lww",
        body: [
          "**LWW** (last write wins) keeps, among the values written to a key, the one with the largest timestamp. Apache Cassandra resolves concurrent updates per column with LWW, and the timestamp comes from the client's or the coordinator node's clock. Its documentation says Cassandra's correctness depends on these clocks and asks for time synchronization such as NTP.",
          "In this scene B's clock is 50 behind. A writes x=1 and B writes x=2 30 later, but B's timestamp is 80, so the store keeps x=1.",
          "The same rule ran on PostgreSQL 17.12. A writer container set 5 s behind with libfaketime wrote 1 s later, and its write got INSERT 0 0 and was not applied. In a control run with both clocks equal, the later value stayed.",
        ],
        note: {
          kind: "limit",
          text: "The dropped write disappears without an error. Clocks decide more than order. So what happens when expiry and leases are judged by clock?",
        },
      },
      {
        keyword: "Lease",
        title: "Judge lease expiry on the wall clock",
        scene: "leaseWall",
        body: [
          "A **lease** is a right that holds only for a set time. A leader or lock holder writes only while its lease lasts, and the grantor gives the lease to another node once it expires. In his analysis of Redlock, Kleppmann gives an example where one Redis node's clock jumps forward, the lock expires early, and two clients both believe they hold it.",
          "Redis documents that key expiry is stored as an absolute Unix time and that a running instance keeps checking the computer clock. In a recorded run of Redis 7.4.12 under libfaketime, moving the server clock 120 s forward removed an EX 60 key at once (TTL -2) and left an EX 300 key with a TTL of 180.",
          "In this scene S grants A a lease for 100 from true time 100, and grants B a new one at 200. At 150 A's clock goes back 40, so A, judging by its wall clock, thinks the lease lasts until 240 and keeps writing. From 200 to 240 A and B both write: a [split brain](split-brain).",
        ],
        note: {
          kind: "limit",
          text: "Expiry needs to know how much time has passed, not what time it is. So what if elapsed time were measured on a clock that never goes back?",
        },
      },
      {
        keyword: "Monotonic clock",
        title: "Measure elapsed time on a monotonic clock",
        scene: "leaseMonotonic",
        body: [
          "In the Linux clock_gettime documentation, CLOCK_REALTIME is affected by discontinuous jumps in the system time and by NTP adjustments, while CLOCK_MONOTONIC is not affected by discontinuous jumps. A clock like that is a **monotonic clock**. Go's time.Now holds both a wall clock and a monotonic clock reading, and subtracting or comparing times uses the monotonic one.",
          "The same difference ran in Python. With the wall clock stepped back 30 s by libfaketime, over 4 s time.time() showed -26 s elapsed and time.monotonic() 4 s. A 3 s lease judged on the wall clock was still held; judged on the monotonic clock it had expired.",
          "In this scene A measures elapsed time on a monotonic clock and subtracts a margin of 10 to cover the rate difference between the clocks of S and A. A stops at 190 and B's lease starts at 200, so the two leases don't overlap.",
        ],
        note: {
          kind: "limit",
          text: "A monotonic reading means something only within one node. It can't be compared with another node's, so it can't order writes across nodes. So what if we knew a bound on clock error and waited it out?",
        },
      },
      {
        keyword: "Commit wait",
        title: "Wait out the error bound",
        scene: "commitWait",
        body: [
          "Spanner's __TrueTime__ returns the current time as an interval [earliest, latest] and guarantees that true time lies inside it. A write picks a commit timestamp no less than latest and shows its result only after that timestamp has certainly passed. This rule is **commit wait**, and the expected wait is at least twice the average error bound.",
          "In the paper, TrueTime runs on time masters with GPS and atomic clocks and a daemon on every machine. The error bound swings between about 1 and 7 ms over each 30-second poll interval, and in the one-replica experiments commit wait was about 5 ms.",
          "In this scene the error bound is 55 and B's clock is 50 behind. A's x=1 gets 155 and becomes visible after waiting 111. B's x=2, written after that, gets 225 and lands after x=1. Keeping causal order without atomic clocks is the job of the **hybrid logical clock**.",
        ],
      },
    ],
  },
};
