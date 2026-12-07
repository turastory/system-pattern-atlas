import {
  BASE_PARAMS,
  BREAKER,
  FallbackSimulation,
  TICK_MS,
  type SimulationParams,
} from "@/entities/pattern/catalog/fallback/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/fallback.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run: the order page asks the shipping service every 200 ms; it fails from 0.8 s. */
export interface FallbackScene {
  readonly params: SimulationParams;
  /** Model time the run plays before its last frame holds. */
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: FallbackScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const RUN_MS = 3200;
const ERRORS = { mode: "error", fromMs: 800 } as const;
const HANGS = { mode: "hang", fromMs: 800 } as const;

export const SCENES = {
  passOn: { params: { ...BASE_PARAMS, fallback: "none", outage: ERRORS }, runMs: RUN_MS },
  fixed: { params: { ...BASE_PARAMS, outage: HANGS }, runMs: RUN_MS },
  breaker: { params: { ...BASE_PARAMS, breaker: BREAKER, outage: HANGS }, runMs: RUN_MS },
  database: { params: { ...BASE_PARAMS, fallback: "database", outage: ERRORS }, runMs: RUN_MS },
  failover: {
    params: {
      ...BASE_PARAMS,
      fallback: "database",
      failover: true,
      databaseCapacityPerSec: 10,
      outage: ERRORS,
    },
    runMs: RUN_MS,
  },
} as const satisfies Record<string, FallbackScene>;

/**
 * The scene's run moved forward tick by tick; starts over when asked for an earlier time, so a
 * looping scene costs a few ticks a frame.
 */
export class SceneReplay {
  sim!: FallbackSimulation;

  constructor(readonly scene: FallbackScene) {
    this.reset();
  }

  at(ms: number): this {
    const target = Math.floor(Math.min(ms, this.scene.runMs) / TICK_MS) * TICK_MS;
    if (this.sim.now > target) this.reset();
    if (target > this.sim.now) this.sim.advance(target - this.sim.now);
    return this;
  }

  private reset(): void {
    this.sim = new FallbackSimulation(this.scene.params);
  }
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "빠른 실패",
        gloss: "의존성이 실패하면 기다리거나 우회하지 않고 바로 예외를 던지는 처리입니다.",
        slug: "fail-fast",
      },
      {
        term: "대체 응답",
        gloss:
          "호출이 실패했을 때 원래 결과 대신 돌려주는 미리 정한 값입니다. 고정값, 캐시의 오래된 값, 빈 결과가 흔합니다.",
      },
      {
        term: "서킷 브레이커",
        gloss: "실패가 이어지는 의존성을 잠시 부르지 않고 호출을 바로 거절합니다.",
        slug: "circuit-breaker",
      },
      {
        term: "CallNotPermittedException",
        gloss: "Resilience4j 서킷 브레이커가 OPEN일 때 호출을 거절하며 던지는 예외입니다.",
      },
      {
        term: "대체 경로",
        gloss: "주 경로가 실패할 때만 실행되는 코드와 그 코드가 부르는 시스템입니다.",
      },
      {
        term: "페일오버",
        gloss:
          "같은 일을 다른 사본에 맡기는 방식입니다. AWS는 두 경로를 늘 함께 돌리면 대체가 아니라 페일오버라고 봅니다.",
      },
    ],
    chapters: [
      {
        keyword: "빠른 실패",
        title: "오류를 그대로 돌려주기",
        scene: SCENES.passOn,
        body: [
          "주문 화면은 배송 서비스에 배송 예정일을 묻습니다. 이 장면은 0.8초부터 배송 서비스가 모든 호출에 오류로 답하고, 주문 화면은 그 오류를 그대로 사용자에게 돌려줍니다.",
          "Netflix는 이렇게 바로 예외를 던지는 **빠른 실패**가 요청이 쌓이는 것보다 낫다고 설명합니다. 요청 스레드가 묶이지 않아, 의존성이 돌아오면 빨리 회복합니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 0.8초 뒤 호출 12건이 모두 오류로 끝납니다. 사용자는 배송 예정일 하나 때문에 주문 화면에서 오류를 봅니다. 그렇다면 실패한 호출에 미리 정한 값을 돌려주면 어떨까요?",
        },
      },
      {
        keyword: "대체 응답",
        title: "실패하면 미리 정한 값 돌려주기",
        scene: SCENES.fixed,
        body: [
          "**대체 응답**은 호출이 실패했을 때 원래 결과 대신 돌려주는 미리 정한 값입니다. Spring Cloud Circuit Breaker의 run은 감쌀 코드와 함께 fallback 함수를 받고, 그 함수에 실패 원인인 Throwable을 넘깁니다. Netflix는 사용자 영향이 적은 순서로 캐시의 오래된 값, 쓰기를 큐에 넣어 나중에 반영, 기본값, 빈 응답(fail silent)을 씁니다.",
          "이 장면은 0.8초부터 배송 서비스가 답하지 않습니다. 주문 화면은 [타임아웃](timeout) 600ms가 지나면 '3~5일 내 도착' 같은 고정 문구를 돌려줍니다. 이 시뮬레이션에서 오류는 0건이지만, 장애 뒤 호출은 모두 600ms 걸립니다.",
          "어떤 기능을 줄여 서비스를 운영할지는 [단계적 기능 축소](graceful-degradation)가 정합니다. 대체 응답은 그 안에서 호출 하나의 실패를 무엇으로 바꿀지 정합니다.",
        ],
        note: {
          kind: "limit",
          text: "장애가 이어지는 동안 모든 호출이 600ms를 기다린 뒤에야 대체 응답을 받습니다. 그렇다면 실패가 이어질 때는 부르지 않고 바로 대체 응답을 주면 어떨까요?",
        },
      },
      {
        keyword: "CallNotPermittedException",
        title: "열린 회로에서 바로 대체 응답 주기",
        scene: SCENES.breaker,
        body: [
          "Resilience4j **서킷 브레이커**는 OPEN일 때 호출을 **CallNotPermittedException**으로 바로 거절합니다. Resilience4j의 fallback은 회로 상태와 상관없이 실행되므로, 거절된 호출도 대체 응답을 받습니다. Netflix도 회로가 열리면 모든 요청이 타임아웃을 기다리게 하지 않고 바로 실패하거나 대체 응답을 준다고 설명합니다.",
          "이 장면은 최근 4회 중 절반이 실패하면 회로를 엽니다. 이 시뮬레이션에서 처음 4건은 600ms를 기다린 뒤 고정 문구를 받고, 회로가 열린 뒤 8건은 기다리지 않고 바로 받습니다.",
          "Resilience4j는 예외 타입이 가장 가까운 fallback 메서드를 고르고, 맞는 메서드가 없으면 원래 예외를 다시 던집니다. TimeoutException과 CallNotPermittedException에만 fallback을 두면 잘못된 주소 같은 입력 오류는 호출한 쪽까지 갑니다.",
        ],
        note: {
          kind: "limit",
          text: "고정 문구는 실제 배송 예정일이 아닙니다. 그렇다면 같은 값을 다른 시스템에서 직접 가져오면 어떨까요?",
        },
      },
      {
        keyword: "대체 경로",
        title: "실패하면 DB에 직접 묻기",
        scene: SCENES.database,
        body: [
          "2001년 무렵 Amazon.com 웹 서버는 배송 정보를 서버별 캐시에 두고, 캐시가 실패하면 공급망 DB를 직접 조회했습니다. 캐시들이 거의 함께 실패하자 모든 웹 서버가 DB로 몰려 DB가 멈췄습니다. 사이트 전체가 내려갔고, 같은 DB를 쓰는 전 세계 풀필먼트 센터도 멈췄습니다.",
          "이 장면의 공급망 DB는 초당 6건까지 처리하고, 풀필먼트가 평소 초당 3건을 보냅니다. 0.8초부터 배송 서비스가 실패하면 주문 화면이 호출마다 DB를 묻습니다. 이 시뮬레이션에서 DB 부하가 초당 8건이 되자 DB가 과부하로 모든 조회에 실패하고, 호출 9건과 풀필먼트 조회 5건이 실패합니다.",
          "Netflix는 fallback이 호출한 스레드에서 돌고 네트워크를 부르면 안 된다고 정했습니다. 이 규칙을 어긴 fallback이 앱 전체를 멈추지 못하게 세마포어로 동시 실행 수도 묶었습니다.",
        ],
        note: {
          kind: "cost",
          text: "AWS는 이런 **대체 경로**가 장애의 영향 범위를 넓히고 회복을 늦춘다고 말합니다. 대체 로직은 테스트하기 어렵고, 운영에서 거의 실행되지 않게 만들기 쉽습니다. 그렇다면 대체 경로를 평소에도 돌리면 어떨까요?",
        },
      },
      {
        keyword: "페일오버",
        title: "두 경로를 평소에도 함께 돌리기",
        scene: SCENES.failover,
        body: [
          "AWS Builders' Library는 대체 경로의 잠재 장애를 막으려면 대체 경로와 주 경로를 늘 함께 돌리고, 대체 경로의 결과도 똑같이 유효한 데이터로 다루라고 합니다. 그렇게 하면 더는 대체가 아니라 **페일오버**라고 봅니다. 같은 요청을 처음부터 여러 곳에 보내는 [헤지 요청](hedged-requests)의 병렬 요청도 같은 생각입니다.",
          "이 장면은 매 호출을 배송 서비스와 DB에 함께 보내고, 배송 서비스가 답하면 그 답을 씁니다. DB는 평소에도 초당 8건을 받으므로 용량 부족이 장애 전에 드러납니다. 이 장면은 용량을 초당 10건으로 둡니다. 이 시뮬레이션에서 배송 서비스가 실패해도 DB 부하는 그대로이고, 장애 뒤 호출 12건이 모두 DB의 답을 받습니다.",
        ],
        note: {
          kind: "cost",
          text: "DB는 장애가 없을 때도 매 호출을 받습니다. AWS는 다른 방법도 듭니다. 주 경로를 더 견고하게 만들고, 호출한 쪽이 [재시도](retry)로 오류를 처리하게 하고, EC2 인스턴스의 IAM 자격 증명처럼 필요한 데이터를 미리 밀어 넣어 요청 시점에 가져올 일을 없앱니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Fail fast",
        gloss:
          "Throwing an exception at once when a dependency fails, instead of waiting or working around it.",
        slug: "fail-fast",
      },
      {
        term: "Fallback",
        gloss:
          "A predefined value returned in place of the real result when a call fails. A fixed default, a stale cached value and an empty result are common.",
      },
      {
        term: "Circuit breaker",
        gloss:
          "Stops calling a dependency that keeps failing for a while and rejects calls at once.",
        slug: "circuit-breaker",
      },
      {
        term: "CallNotPermittedException",
        gloss:
          "The exception a Resilience4j circuit breaker throws when it rejects a call while OPEN.",
      },
      {
        term: "Fallback path",
        gloss:
          "The code that runs only when the primary path fails, and the systems that code calls.",
      },
      {
        term: "Failover",
        gloss:
          "Handing the same work to another copy. AWS says that once both paths always run, it is failover rather than fallback.",
      },
    ],
    chapters: [
      {
        keyword: "Fail fast",
        title: "Pass the error on",
        scene: SCENES.passOn,
        body: [
          "The order page asks the shipping service for a delivery estimate. In this scene the shipping service answers every call with an error from 0.8 s, and the order page passes that error on to the user.",
          "Netflix describes throwing an exception at once like this, a **fail fast**, as preferable to requests piling up. Request threads stay free, so the app recovers quickly when the dependency returns.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation all 12 calls after 0.8 s end in errors. The user sees an error on the order page because of one delivery estimate. So what if a failed call returned a predefined value instead?",
        },
      },
      {
        keyword: "Fallback",
        title: "Return a predefined value on failure",
        scene: SCENES.fixed,
        body: [
          "A **fallback** is a predefined value returned in place of the real result when a call fails. Spring Cloud Circuit Breaker's run takes the code to wrap and a fallback function, and passes that function the Throwable that caused it. Netflix uses, in order of their impact on users, stale data from a cache, writes queued to be applied later, default values, and an empty response (fail silent).",
          "In this scene the shipping service stops answering from 0.8 s. After a 600 ms [timeout](timeout), the order page returns a fixed text such as 'arrives in 3 to 5 days'. In this simulation no call ends in an error, but every call after the outage takes 600 ms.",
          "Which features a service runs without is decided by [graceful degradation](graceful-degradation). A fallback decides, within that, what one failed call returns instead.",
        ],
        note: {
          kind: "limit",
          text: "While the outage lasts, every call waits 600 ms before getting the fallback. So what if, while failures keep coming, calls returned the fallback at once without calling?",
        },
      },
      {
        keyword: "CallNotPermittedException",
        title: "Fall back at once while the circuit is open",
        scene: SCENES.breaker,
        body: [
          "A Resilience4j **circuit breaker** rejects calls at once with **CallNotPermittedException** while OPEN. Resilience4j runs the fallback whatever the state of the circuit breaker, so rejected calls get the fallback too. Netflix also says an open circuit fails fast, or returns a fallback, instead of making every request wait for the timeout.",
          "In this scene the circuit opens when half of the last 4 calls failed. In this simulation the first 4 calls wait 600 ms for the fixed text, and the 8 calls after the circuit opens get it at once.",
          "Resilience4j picks the fallback method with the closest exception type and throws the original exception again when none matches. With fallbacks only for TimeoutException and CallNotPermittedException, input errors such as an invalid address still reach the caller.",
        ],
        note: {
          kind: "limit",
          text: "The fixed text is not the real delivery estimate. So what if the caller fetched the same value from another system directly?",
        },
      },
      {
        keyword: "Fallback path",
        title: "Ask the database directly on failure",
        scene: SCENES.database,
        body: [
          "Around 2001, Amazon.com web servers kept shipping data in a per-server cache and queried the supply chain database directly when the cache failed. When the caches failed at about the same time, every web server went to the database and it locked up. The whole site went down, and fulfillment centers worldwide that used the same database stopped too.",
          "In this scene the supply database handles up to 6 queries per second, and fulfillment sends it 3 per second as usual. When the shipping service fails from 0.8 s, the order page queries the database on every call. In this simulation the load reaches 8 per second, the overloaded database fails every query, and 9 calls and 5 fulfillment queries fail.",
          "Netflix runs fallbacks on the calling thread and requires that they make no network calls. To keep a fallback that breaks this rule from taking down the app, it also caps their concurrency with a semaphore.",
        ],
        note: {
          kind: "cost",
          text: "AWS says a **fallback path** like this increases the scope of impact of failures and the time to recover. Fallback logic is hard to test, and it is easy to build fallbacks that rarely run in production. So what if the fallback path ran all the time?",
        },
      },
      {
        keyword: "Failover",
        title: "Run both paths all the time",
        scene: SCENES.failover,
        body: [
          "The Amazon Builders' Library says that to catch latent failures in a fallback, a service must run both the fallback and the primary logic continuously, and treat the fallback's results as an equally valid source of data. At that point it no longer counts as fallback but as **failover**. Sending the same request to several places from the start, the parallel form of [hedged requests](hedged-requests), follows the same idea.",
          "This scene sends every call to both the shipping service and the database, and uses the shipping service's answer when it has one. The database gets 8 queries per second even on a normal day, so a lack of capacity shows before an outage; this scene gives it 10 per second. In this simulation the database load stays the same when the shipping service fails, and all 12 calls after the outage get the database's answer.",
        ],
        note: {
          kind: "cost",
          text: "The database receives every call even without an outage. AWS names other options too: make the primary path more robust, let the caller handle the error by [retrying](retry), and push the data ahead of time, as with IAM credentials on EC2 instances, so nothing has to be fetched at request time.",
        },
      },
    ],
  },
};
