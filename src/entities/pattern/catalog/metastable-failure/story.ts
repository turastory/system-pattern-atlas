import {
  CACHE_PARAMS,
  MetastableFailureSimulation,
  RETRY_PARAMS,
  SIM_CODEL,
  type SimulationParams,
} from "@/entities/pattern/catalog/metastable-failure/simulation";
import { Operator } from "@/entities/pattern/catalog/metastable-failure/stage";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/metastable-failure.tsv (guide.ts와 같은 주장만 씁니다)

/** When the trigger starts: a 2 s database stop (retry case) or a cache flush (cache case). */
export const TRIGGER_AT_MS = 2000;
const STALL_MS = 2000;

/**
 * One fixed run: the detail stage's trigger at 2 s with these params, an optional load cut by
 * the operator, played up to `runMs`.
 */
export interface MetastableRun {
  readonly params: SimulationParams;
  readonly runMs: number;
  /** The setting the scene names in its corner. */
  readonly setting: string;
  readonly cut?: { readonly atMs: number; readonly loadPerSecond: number; readonly forMs: number };
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: MetastableRun;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** Replays `run` from the start up to `ms` (at most its runMs), in the model's 100 ms ticks. */
export function replayScene(
  run: MetastableRun,
  ms: number,
): { readonly sim: MetastableFailureSimulation; readonly operator: Operator } {
  const until = Math.min(ms, run.runMs);
  const sim = new MetastableFailureSimulation(run.params);
  const operator = new Operator();
  const events: { readonly at: number; readonly apply: () => void }[] = [
    {
      at: TRIGGER_AT_MS,
      apply: () =>
        run.params.sustainingEffect === "cache"
          ? sim.flushCache()
          : sim.startTrigger("capacity", 0, STALL_MS),
    },
  ];
  const cut = run.cut;
  if (cut) {
    events.push({
      at: cut.atMs,
      apply: () => operator.startCut(sim, cut.loadPerSecond, cut.forMs),
    });
  }
  for (const event of events) {
    if (until < event.at) break;
    operator.advance(sim, event.at - sim.now);
    event.apply();
  }
  operator.advance(sim, until - sim.now);
  return { sim, operator };
}

const SCENES = {
  below: {
    params: { ...RETRY_PARAMS, loadPerSecond: 140 },
    runMs: 12_000,
    setting: "140/s",
  },
  above: { params: RETRY_PARAMS, runMs: 10_000, setting: "280/s" },
  lookAside: { params: CACHE_PARAMS, runMs: 10_000, setting: "look-aside" },
  codel: {
    params: { ...RETRY_PARAMS, codel: SIM_CODEL },
    runMs: 8_000,
    setting: "Codel 100ms / 500ms",
  },
  readThrough: {
    params: { ...CACHE_PARAMS, cacheMode: "read-through" },
    runMs: 15_000,
    setting: "read-through",
  },
  cut: {
    params: RETRY_PARAMS,
    runMs: 16_000,
    setting: "10s: 100/s, 4s",
    cut: { atMs: 10_000, loadPerSecond: 100, forMs: 4_000 },
  },
} as const satisfies Record<string, MetastableRun>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "숨은 용량",
        gloss:
          "계기 뒤에 스스로 회복할 수 있는 부하의 상한입니다. 이 예에서는 재시도가 부하를 두 배로 만들 수 있어 처리량 300의 절반인 150입니다.",
      },
      {
        term: "준안정 장애",
        gloss:
          "계기가 사라져도 나쁜 상태가 남고, 쓸모 있는 처리량(goodput)이 쓸 수 없을 만큼 낮은 장애입니다.",
      },
      {
        term: "유지 효과",
        gloss:
          "계기가 끝난 뒤에도 나쁜 상태를 붙잡는 되먹임입니다. 재시도와 비어서 채워지지 않는 캐시가 예입니다.",
      },
      {
        term: "look-aside 캐시",
        gloss: "애플리케이션이 DB에서 제때 받은 답으로만 채우는 캐시입니다.",
        slug: "cache-aside",
      },
      {
        term: "Codel",
        gloss:
          "일정 구간의 최소 큐 대기 시간으로 과부하를 알아보고, 과부하 동안 오래 기다린 요청을 버리는 큐 관리 방식입니다.",
      },
      {
        term: "read-through 캐시",
        gloss:
          "캐시가 DB에서 직접 답을 받아 채우므로, 애플리케이션이 포기한 답으로도 차는 캐시입니다.",
        slug: "read-through",
      },
      {
        term: "부하 차단",
        gloss: "과부하일 때 요청 일부를 거절해 받는 부하를 줄입니다.",
        slug: "load-shedding",
      },
    ],
    chapters: [
      {
        keyword: "숨은 용량",
        title: "숨은 용량 아래에서 스스로 회복하기",
        scene: SCENES.below,
        body: [
          "웹 앱이 DB에 쿼리를 보내고, 1초 안에 답이 없으면 한 번 [재시도](retry)합니다. Bronson 등의 예에서 초당 300건을 처리하는 DB에 이 정책을 두면, 부하가 150 미만일 때만 계기 뒤에 회복합니다. 재시도가 부하를 두 배로 만들 수 있기 때문입니다.",
          "이 장면은 2초에 DB가 2초 동안 멈추는 실행이고, 사용자 요청은 140/s입니다. 이 시뮬레이션에서 같은 2초 중단 뒤 100/s는 2초, 140/s는 7초 만에 회복합니다.",
        ],
        note: {
          kind: "limit",
          text: "부하가 **숨은 용량**을 넘으면 같은 계기에서 회복하지 못합니다. 시스템은 이런 취약 상태에서 몇 달, 몇 년 동안 정상으로 돌 수 있고, Bronson 등은 효율이 높아서 많은 시스템이 일부러 취약 상태로 운영한다고 지적합니다. 그렇다면 부하가 숨은 용량을 넘은 상태에서 같은 계기가 오면 어떻게 될까요?",
        },
      },
      {
        keyword: "준안정 장애",
        title: "계기가 끝나도 남는 장애",
        scene: SCENES.above,
        body: [
          "같은 DB 멈춤을 사용자 요청 280/s에서 일으킵니다. 멈춘 동안 쌓인 쿼리가 시간 초과되고, 재시도가 더해져 DB에 도착하는 쿼리가 처리량 300/s를 넘습니다. DB는 호출자가 이미 포기한 쿼리까지 처리하므로, 제때 답하는 요청이 거의 없습니다.",
          "Bronson 등은 계기가 사라져도 나쁜 상태가 남고 goodput이 쓸 수 없을 만큼 낮은 장애를 **준안정 장애**로 정의합니다. 상태를 붙잡는 되먹임은 **유지 효과**이고, Huang 등의 조사에서 재시도는 절반이 넘는 사례의 유지 효과였습니다. 이 시뮬레이션에서 280/s는 회복하지 못합니다.",
        ],
        note: {
          kind: "limit",
          text: "유지 효과는 재시도만이 아닙니다. Huang 등은 작업을 늘리는 증폭(재시도, 요청당 비용 증가)과 용량을 줄이는 증폭(가비지 컬렉션, 비어서 채워지지 않는 캐시)으로 나눕니다. 그렇다면 비어 버린 캐시는 어떻게 장애를 붙잡을까요?",
        },
      },
      {
        keyword: "look-aside 캐시",
        title: "채워지지 않는 빈 캐시",
        scene: SCENES.lookAside,
        body: [
          "Bronson 등의 예에서 90% 적중률 캐시로 3,000건을 받는 시스템도 캐시를 잃으면 DB의 300건이 한계입니다. **look-aside 캐시**는 애플리케이션이 제때 받은 답으로만 채워져, DB 응답이 늦으면 비어 있는 채로 남습니다.",
          "이 장면은 90% 적중률 캐시 앞에 사용자 요청 2,000/s를 두고 2초에 캐시를 비우는 실행입니다. 이 시뮬레이션에서 캐시는 26%에서 더 차지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서는 DB를 재시작해도 캐시가 차지 않아 회복하지 못합니다. 그렇다면 먼저 재시도 고리로 돌아가, 과부하일 때 정책을 바꾸면 어떨까요?",
        },
      },
      {
        keyword: "Codel",
        title: "과부하 때 정책 바꾸기",
        scene: SCENES.codel,
        body: [
          "Bronson 등은 과부하 때 재시도 끄기, [재시도 예산](retry-budget), LIFO, 짧은 내부 큐, 우선순위, 부하 차단으로 goodput을 지키라고 하고, 지속 과부하는 일정 구간의 최소 큐 대기 시간으로 알아보라고 합니다. folly의 **Codel**은 기본값에서 지난 100ms 동안 최소 큐 대기가 5ms를 넘으면 과부하로 보고, 그동안 10ms 넘게 기다린 요청을 버립니다.",
          "이 장면은 280/s에서 DB 대기열에 Codel을 켠 실행입니다. 이 시뮬레이션은 100ms 틱에 맞춰 target 100ms, interval 500ms를 씁니다. 계기가 끝난 뒤 2초 안에 빠져나옵니다.",
        ],
        note: {
          kind: "cost",
          text: "과부하 동안 오래 기다린 쿼리는 버려져 바로 실패합니다. 같은 시뮬레이션에서 Envoy 기본 재시도 예산(20%, 최소 3)으로는 300 중 280의 부하에서 빠져나오지 못합니다. 그렇다면 캐시가 붙잡은 고리는 어떻게 끊을까요?",
        },
      },
      {
        keyword: "read-through 캐시",
        title: "늦은 답으로도 캐시 채우기",
        scene: SCENES.readThrough,
        body: [
          "Bronson 등은 너그러운 타임아웃을 둔 **read-through 캐시**라면 애플리케이션이 포기한 답으로도 캐시가 차 회복한다고 설명합니다.",
          "이 장면은 3장과 같은 실행에서 캐시만 read-through로 바꾼 것입니다. 이 시뮬레이션에서 캐시를 비운 뒤 12초 만에 회복합니다.",
        ],
        note: {
          kind: "limit",
          text: "look-aside 캐시에서는 애플리케이션이 포기한 쿼리의 답을 캐시에 넣도록 강제할 수 없습니다. 그렇다면 이미 갇힌 뒤에는 어떻게 빠져나올까요?",
        },
      },
      {
        keyword: "부하 차단",
        title: "갇힌 뒤에는 부하를 크게 줄이기",
        scene: SCENES.cut,
        body: [
          "Bronson 등은 준안정 상태를 벗어나려면 재부팅이나 부하의 대폭 감소 같은 강한 조치가 필요하다고 씁니다. Huang 등이 공개 장애 보고서에서 찾은 사례의 절반이 넘는 곳에서 **부하 차단**으로 회복했습니다.",
          "이 장면은 2장과 같은 280/s 실행에서 10초에 부하를 4초 동안 100/s로 줄인 것입니다. 이 시뮬레이션에서 대기열이 비어 고리가 끊기고, 다시 280/s를 받아도 정상입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Hidden capacity",
        gloss:
          "The highest load from which a system still recovers by itself after a trigger. In this example retries can double the load, so it is 150, half the throughput of 300.",
      },
      {
        term: "Metastable failure",
        gloss:
          "A failure whose bad state persists after the trigger is gone, with goodput (throughput of useful work) unusably low.",
      },
      {
        term: "Sustaining effect",
        gloss:
          "The feedback that holds the bad state after the trigger ends. Retries and a cache that stays empty are examples.",
      },
      {
        term: "Look-aside cache",
        gloss: "A cache filled only by the answers the application gets from the database in time.",
        slug: "cache-aside",
      },
      {
        term: "Codel",
        gloss:
          "Queue management that spots overload by the minimum queueing delay over a window and drops requests that waited long during it.",
      },
      {
        term: "Read-through cache",
        gloss:
          "A cache that gets answers from the database itself, so it fills even with answers the application gave up on.",
        slug: "read-through",
      },
      {
        term: "Load shedding",
        gloss: "Rejects part of the requests under overload to cut the load taken on.",
        slug: "load-shedding",
      },
    ],
    chapters: [
      {
        keyword: "Hidden capacity",
        title: "Below the hidden capacity it recovers by itself",
        scene: SCENES.below,
        body: [
          "A web app sends queries to a database and [retries](retry) once when no answer comes within 1 second. In Bronson et al.'s example, a database that serves 300 queries per second under this policy recovers after a trigger only while the load stays under 150. Retries can double the load.",
          "This scene stops the database for 2 seconds at 2 s, with users sending 140/s. In this simulation the same 2 s stop takes 2 seconds to recover from at 100/s and 7 seconds at 140/s.",
        ],
        note: {
          kind: "limit",
          text: "Above the **hidden capacity**, the same trigger doesn't heal. A system can run normally in this vulnerable state for months or years, and Bronson et al. point out that many systems choose to run there because it is far more efficient. So what happens when the same trigger comes while the load is above the hidden capacity?",
        },
      },
      {
        keyword: "Metastable failure",
        title: "The failure outlasts its trigger",
        scene: SCENES.above,
        body: [
          "The same database stop happens with users sending 280/s. Queries that piled up during the stop time out, retries join them, and more queries reach the database than its 300/s. The database also serves queries whose callers already gave up, so hardly any request gets its answer in time.",
          "Bronson et al. define a **metastable failure** as one where the bad state persists after the trigger is gone and goodput is unusably low. The feedback that holds the state is the **sustaining effect**, and in Huang et al.'s study retries were the sustaining effect in more than half of the cases. In this simulation 280/s doesn't recover.",
        ],
        note: {
          kind: "limit",
          text: "Retries are not the only sustaining effect. Huang et al. split them into workload amplification (retries, more cost per request) and capacity degradation amplification (garbage collection, a cache that stays empty). So how does an emptied cache hold a failure in place?",
        },
      },
      {
        keyword: "Look-aside cache",
        title: "An emptied cache doesn't fill",
        scene: SCENES.lookAside,
        body: [
          "In Bronson et al.'s example, a system serving 3,000 requests per second behind a 90% hit-rate cache is limited to the database's 300 once it loses the cache. A **look-aside cache** is filled only by answers the application gets in time, so with slow database answers it stays empty.",
          "This scene puts 2,000 user requests per second in front of a 90% hit-rate cache and empties the cache at 2 s. In this simulation the cache stops filling at 26%.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation even restarting the database doesn't fill the cache, and it never recovers. So, back to the retry loop first: what if the policy changed under overload?",
        },
      },
      {
        keyword: "Codel",
        title: "Change policy under overload",
        scene: SCENES.codel,
        body: [
          "Bronson et al. list turning retries off, [retry budgets](retry-budget), LIFO, short internal queues, priorities and load shedding to protect goodput under overload, and suggest spotting persistent overload by the minimum queueing delay over a window. With its defaults, folly's **Codel** treats the queue as overloaded when the minimum wait over the last 100 ms passed 5 ms, and drops requests that waited longer than 10 ms meanwhile.",
          "This scene turns Codel on for the database queue at 280/s. To match the 100 ms tick, this simulation uses a target of 100 ms and an interval of 500 ms. It gets out within 2 seconds after the trigger ends.",
        ],
        note: {
          kind: "cost",
          text: "Under overload, queries that waited long are dropped and fail at once. In the same simulation, Envoy's default retry budget (20%, at least 3) doesn't get out at a load of 280 out of 300. So how do we break the loop the cache holds?",
        },
      },
      {
        keyword: "Read-through cache",
        title: "Fill the cache from late answers too",
        scene: SCENES.readThrough,
        body: [
          "Bronson et al. explain that a **read-through cache** with a generous timeout gets filled even by answers the application gave up on, and recovers.",
          "This scene is the run of chapter 3 with only the cache changed to read-through. In this simulation it recovers 12 seconds after the cache was emptied.",
        ],
        note: {
          kind: "limit",
          text: "A look-aside cache can't be made to store the answers to queries the application gave up on. So how does a system get out once it is already stuck?",
        },
      },
      {
        keyword: "Load shedding",
        title: "Once stuck, cut the load hard",
        scene: SCENES.cut,
        body: [
          "Bronson et al. write that leaving a metastable state takes strong action such as rebooting or cutting the load sharply. In more than half of the cases Huang et al. found in public incident reports, **load shedding** was used to recover.",
          "This scene is the 280/s run of chapter 2 with the load cut to 100/s for 4 seconds at 10 s. In this simulation the queue empties, the loop breaks, and the same 280/s is served fine again.",
        ],
      },
    ],
  },
};
