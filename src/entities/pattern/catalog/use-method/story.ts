import type { SceneId } from "@/entities/pattern/catalog/use-method/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/use-method.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/use-method에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, Linux 6.8, cgroup v2).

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
        term: "사용률",
        gloss: "자원이 일을 처리하느라 바빴던 시간의 평균 비율입니다.",
      },
      {
        term: "포화도",
        gloss: "자원이 처리하지 못해 쌓아 둔 일의 정도입니다. 대개 대기열로 나타납니다.",
      },
      {
        term: "CPU 스로틀링",
        gloss: "cgroup의 CPU 할당량을 주기 안에 다 쓴 작업을 다음 주기까지 멈춰 두는 일입니다.",
      },
      {
        term: "PSI",
        gloss: "Linux가 CPU, 메모리, IO를 기다리느라 작업이 멈춘 시간의 비율을 재는 기능입니다.",
      },
      {
        term: "오류",
        gloss: "자원에서 일어난 오류 사건의 수입니다. 메모리는 OOM kill이 예입니다.",
      },
      {
        term: "소프트웨어 자원",
        gloss: "커넥션 풀, 스레드 풀, 잠금처럼 소프트웨어가 만든 한정된 자원입니다.",
      },
      {
        term: "RED 방법",
        gloss: "요청을 받는 서비스마다 요청 수, 오류, 소요 시간을 보는 방법입니다.",
        slug: "red-method",
      },
    ],
    chapters: [
      {
        keyword: "사용률",
        title: "평균 사용률로 CPU 보기",
        scene: "average",
        body: [
          "USE 방법은 Brendan Gregg가 성능 문제를 빠르게 풀도록 만든 방법입니다. 모든 자원마다 **사용률**, 포화도, 오류를 확인합니다. 사용률은 자원이 일을 처리하느라 바빴던 시간의 평균 비율입니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. CPU 1개로 제한한 컨테이너(docker --cpus 1) 둘에 평균이 비슷한 일을 시켰습니다. 고른 부하는 스레드 하나가 6ms 계산하고 4ms 쉬기를 되풀이합니다. 몰린 부하는 250ms마다 스레드 넷이 동시에 40ms씩 계산합니다. 옆 컨테이너에서 두 컨테이너의 cgroup 파일을 100ms마다 읽었고, 18초 동안의 사용률은 57.5%와 64.5%였습니다.",
        ],
        note: {
          kind: "limit",
          text: "두 평균은 비슷했지만 일이 끝나는 시간은 달랐습니다. 고른 부하의 6ms 계산은 중앙값 6ms에 끝났고, 몰린 부하의 40ms 계산은 92.9ms가 걸렸습니다. Gregg는 사용률 70%가 짧은 100% 구간을 가릴 수 있다고 적습니다. 처리하지 못하고 기다린 일을 재면 어떨까요? 이것이 **포화도**입니다.",
        },
      },
      {
        keyword: "포화도",
        title: "할당량이 바닥난 주기 세기",
        scene: "throttle",
        body: [
          "**포화도**는 자원이 처리하지 못해 쌓아 둔 일의 정도이고, 대개 대기열로 나타납니다. Gregg의 Linux 체크리스트는 CPU 포화도로 실행 대기열 길이가 CPU 수를 넘는지 봅니다. Kubernetes 문서는 CPU limit이 커널의 **CPU 스로틀링**으로 지켜지는 강제 상한이라고 적습니다.",
          "cgroup v2의 cpu.max는 주기마다 쓸 수 있는 CPU 시간이고, 기본 주기는 100ms입니다. cpu.stat의 nr_throttled를 nr_periods로 나누면 할당량이 바닥난 주기의 비율이 나옵니다. 몰린 부하는 179주기 가운데 71주기(39.7%)에서 스로틀됐고, 고른 부하는 한 주기도 스로틀되지 않았습니다. 100ms마다 읽은 사용률은 0%에서 할당량을 넘는 값까지 오갔습니다. cpu.max는 커널의 주기 경계마다 한도를 다시 채우므로, 경계에 걸친 읽기 창에는 두 주기의 사용량이 함께 들어갈 수 있습니다.",
        ],
        note: {
          kind: "cost",
          text: "같은 몰린 부하를 CPU 4개(--cpus 4)로 돌리자 스로틀된 주기는 0이었고 40ms 계산이 44.9ms에 끝났습니다. 대신 할당량 대비 사용률은 16.0%로 떨어졌습니다. 그런데 스로틀 비율은 주기를 셀 뿐, 일이 얼마나 오래 기다렸는지는 말하지 않습니다. 기다린 시간을 직접 재면 어떨까요? 이것이 **PSI**입니다.",
        },
      },
      {
        keyword: "PSI",
        title: "기다린 시간의 비율 재기",
        scene: "psi",
        body: [
          "**PSI**(pressure stall information)는 Linux 커널이 자원을 기다리며 멈춘 시간을 재는 기능입니다. some 줄은 작업 하나 이상이 그 자원을 기다린 시간의 비율이고, full 줄은 쉬지 않는 작업이 모두 동시에 멈춘 시간의 비율입니다. 10초, 60초, 300초 평균과 마이크로초 단위 누적값 total을 내고, cgroup v2는 그룹마다 cpu.pressure, memory.pressure, io.pressure 파일을 둡니다.",
          "같은 18초 동안 cpu.pressure some의 total이 늘어난 몫은 고른 부하 0.3%, 몰린 부하 21.0%, CPU 4개의 몰린 부하 1.9%였습니다. 사용률은 57.5%와 64.5%로 비슷했던 두 부하가 기다린 시간에서는 크게 갈렸습니다. 이 VM에는 이 실행과 무관한 컨테이너 13개가 함께 돌고 있었습니다. 머신 전체의 /proc/pressure/cpu에는 그 기다림도 들어가므로, 컨테이너 하나는 자기 cgroup의 파일로 봅니다. 같은 머신의 다른 일이 자원을 차지하는 문제는 [시끄러운 이웃](noisy-neighbor)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "CPU는 기다리면 결국 차례가 옵니다. 메모리는 다릅니다. 상한에 닿은 메모리는 기다림 대신 실패를 낳습니다. 이것이 USE의 세 번째 질문인 **오류**입니다.",
        },
      },
      {
        keyword: "오류",
        title: "메모리가 바닥나면 생기는 오류 세기",
        scene: "memory",
        body: [
          "**오류**는 오류 사건의 수입니다. cgroup v2 문서는 메모리 사용량이 memory.max에 닿고 줄일 수 없으면 그룹 안에서 OOM killer가 불린다고 적습니다. memory.events의 max는 사용량이 상한을 넘으려 한 횟수, oom_kill은 OOM killer에 죽은 프로세스 수입니다.",
          "메모리를 64MiB로 제한하고 스왑을 막은 컨테이너(--memory 64m --memory-swap 64m)에서 48MiB 파일을 써서 페이지 캐시를 채운 뒤, 자식 프로세스가 300ms마다 8MiB씩 잡았습니다. memory.current는 2.7초쯤 64MiB에 닿았고, max 이벤트는 331번 올랐습니다. 자식이 56MiB를 잡은 뒤에도 전체는 64MiB 안에 있었고, 자식이 죽은 뒤 memory.current는 3.8MiB였습니다. 48MiB였던 페이지 캐시가 그사이 회수됐다는 계산입니다. 다음 할당에서 자식은 OOM killer에 죽었고 oom_kill은 1이 됐습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 실행에서 memory.pressure some은 모두 11.5ms에 그쳤습니다. 메모리의 포화는 기다림보다 회수와 OOM으로 나타났습니다. Gregg의 체크리스트도 메모리 포화도로 스와핑, 페이지 스캔, OOM killer를 봅니다. 그렇다면 하드웨어가 아닌 자원에도 같은 세 질문을 던질 수 있을까요? 이것이 **소프트웨어 자원**입니다.",
        },
      },
      {
        keyword: "소프트웨어 자원",
        title: "커넥션 풀의 대기열 보기",
        scene: "pool",
        body: [
          "Gregg는 USE를 **소프트웨어 자원**에도 씁니다. 뮤텍스는 잠금을 잡고 있던 시간을 사용률로, 스레드 풀은 처리를 기다리는 요청 수를 포화도로 봅니다. 이 실행은 [커넥션 풀](connection-pooling)을 같은 틀로 쟀습니다. 사용 중인 커넥션의 비율이 사용률, 커넥션을 기다리는 호출자 수가 포화도, 획득 타임아웃이 오류입니다.",
          "커넥션 4개를 50ms씩 쓰는 풀은 초당 80명까지 받습니다. 초당 72명이 오자 사용률 88.8%, 평균 대기 2.9명, 타임아웃 0건이었습니다. 초당 100명이 오자 사용률은 99.9%로 11%p 올랐을 뿐이지만, 평균 대기는 79.3명, 타임아웃은 20초 동안 252건이었습니다. 사용률은 100%에서 더 오르지 못하고, 넘친 양은 대기열과 오류에만 나타났습니다. 이 상태가 이어지는 것이 [커넥션 풀 고갈](connection-pool-exhaustion)입니다.",
          "Gregg는 USE가 모든 자원을 훑어 놓치는 문제가 적지만, 찾는 문제는 병목과 오류뿐이라고 적습니다. 사용자가 겪는 실패와 지연은 **RED 방법**으로 봅니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Utilization",
        gloss: "The average time a resource was busy servicing work.",
      },
      {
        term: "Saturation",
        gloss: "The degree to which a resource has extra work it can't service, often queued.",
      },
      {
        term: "CPU throttling",
        gloss:
          "Holding a cgroup's tasks until the next period once they have used its CPU quota for this one.",
      },
      {
        term: "PSI",
        gloss:
          "Linux's measure of the share of time tasks were stalled waiting for CPU, memory or IO.",
      },
      {
        term: "Errors",
        gloss: "The count of error events on a resource, such as OOM kills for memory.",
      },
      {
        term: "Software resources",
        gloss:
          "Limited resources made by software, such as connection pools, thread pools and locks.",
      },
      {
        term: "RED Method",
        gloss:
          "A method that watches requests, errors and duration for every request-driven service.",
        slug: "red-method",
      },
    ],
    chapters: [
      {
        keyword: "Utilization",
        title: "Watch CPU by average utilization",
        scene: "average",
        body: [
          "Brendan Gregg developed the USE Method to solve performance issues quickly. For every resource you check **utilization**, saturation and errors. Utilization is the average time the resource was busy servicing work.",
          "This scene is a local run recorded on one machine. Two containers limited to one CPU (docker --cpus 1) got loads with similar averages. The steady load is one thread computing for 6 ms and resting 4 ms, over and over. The bursty load is four threads computing 40 ms each at once every 250 ms. A sampler container read both containers' cgroup files every 100 ms, and over 18 s their utilization was 57.5% and 64.5%.",
        ],
        note: {
          kind: "limit",
          text: "The averages were close, but the work did not finish in the same time. The steady load's 6 ms of computing took a median 6 ms; the bursty load's 40 ms took 92.9 ms. Gregg notes that a utilization of 70% can hide short bursts of 100%. What if you measured the work that waited instead? That is **saturation**.",
        },
      },
      {
        keyword: "Saturation",
        title: "Count the periods the quota ran out",
        scene: "throttle",
        body: [
          "**Saturation** is the degree to which a resource has extra work it can't service, often queued. Gregg's Linux checklist reads CPU saturation as a run queue longer than the CPU count. The Kubernetes docs say a CPU limit is a hard limit the kernel enforces by **CPU throttling**.",
          "In cgroup v2, cpu.max is the CPU time a group may use in each period, and the default period is 100 ms. nr_throttled over nr_periods in cpu.stat gives the share of periods in which the quota ran out. The bursty load was throttled in 71 of 179 periods (39.7%); the steady load in none. Utilization read every 100 ms swung from 0% to above the quota. cpu.max refills the quota at each kernel period boundary, so a read window that straddles a boundary can hold use from two periods.",
        ],
        note: {
          kind: "cost",
          text: "Run with four CPUs (--cpus 4), the same bursts were throttled in no period and the 40 ms of computing finished in 44.9 ms. Utilization of the quota fell to 16.0% instead. Yet the throttled share only counts periods; it does not say how long work waited. What if the waiting time were measured directly? That is **PSI**.",
        },
      },
      {
        keyword: "PSI",
        title: "Measure the share of time spent waiting",
        scene: "psi",
        body: [
          "**PSI** (pressure stall information) is the Linux kernel's measure of time stalled waiting for a resource. The some line is the share of time in which at least some tasks are stalled on the resource; the full line, the share in which all non-idle tasks are stalled at once. It reports averages over 10, 60 and 300 s and the total stall time in microseconds, and cgroup v2 gives every group its own cpu.pressure, memory.pressure and io.pressure files.",
          "Over the same 18 s, cpu.pressure some grew by 0.3% of the time for the steady load, 21.0% for the bursty one and 1.9% for the bursty one with four CPUs. Two loads with similar utilization, 57.5% and 64.5%, parted widely on waiting. Thirteen unrelated containers shared this VM. The machine-wide /proc/pressure/cpu includes their waiting too, so one container is read from its own cgroup files. Other work on the same machine taking a resource is covered in [Noisy Neighbor](noisy-neighbor).",
        ],
        note: {
          kind: "limit",
          text: "Waiting for CPU ends with a turn. Memory is different: memory at its limit produces failures, not waiting. That is the third question of USE, **errors**.",
        },
      },
      {
        keyword: "Errors",
        title: "Count the errors when memory runs out",
        scene: "memory",
        body: [
          "**Errors** is the count of error events. The cgroup v2 docs say that if a cgroup's memory usage reaches memory.max and can't be reduced, the OOM killer is invoked in the cgroup. In memory.events, max is the number of times usage was about to go over the limit, and oom_kill the number of processes killed by any OOM killer.",
          "A container limited to 64 MiB with no swap (--memory 64m --memory-swap 64m) wrote a 48 MiB file to fill the page cache, then a child process took 8 MiB more every 300 ms. memory.current reached 64 MiB at about 2.7 s and the max event count rose 331 times. The child held 56 MiB while the whole group stayed within 64 MiB, and after the child died memory.current read 3.8 MiB. By that arithmetic, the 48 MiB of page cache had been reclaimed in between. At the next allocation the OOM killer killed the child and oom_kill became 1.",
        ],
        note: {
          kind: "limit",
          text: "In this run memory.pressure some added up to only 11.5 ms. Memory saturation showed as reclaim and an OOM kill rather than waiting. Gregg's checklist likewise reads memory saturation from swapping, page scanning and the OOM killer. Can the same three questions be asked of resources that are not hardware? That is **software resources**.",
        },
      },
      {
        keyword: "Software resources",
        title: "Watch a connection pool's wait queue",
        scene: "pool",
        body: [
          "Gregg applies USE to **software resources** too: for a mutex lock, utilization is the time the lock was held; for a thread pool, saturation is the number of requests waiting to be serviced. This run measured a [connection pool](connection-pooling) the same way: the share of connections in use as utilization, callers waiting for a connection as saturation, acquire timeouts as errors.",
          "A pool of 4 connections, each used for 50 ms, serves at most 80 callers per second. At 72 callers per second it showed 88.8% utilization, 2.9 callers waiting on average and no timeouts. At 100 per second utilization rose only 11 points to 99.9%, but 79.3 callers waited on average and 252 timed out in 20 s. Utilization stopped at 100%; the excess showed only in the queue and the errors. When this lasts, it is [connection pool exhaustion](connection-pool-exhaustion).",
          "Gregg says that by considering all resources you are unlikely to overlook issues, but USE finds only bottlenecks and errors. The failures and latency users see are watched with the **RED Method**.",
        ],
      },
    ],
  },
};
