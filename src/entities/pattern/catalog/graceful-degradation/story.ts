import {
  GracefulDegradationSimulation,
  HEALTHY,
  type Degradation,
  type Fault,
  type FinishedPage,
  type Part,
} from "@/entities/pattern/catalog/graceful-degradation/simulation";
import { liveParams, setKillSwitch } from "@/entities/pattern/catalog/graceful-degradation/stage";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/graceful-degradation.tsv (guide.ts와 같은 주장만 씁니다)

/**
 * One fixed run of the thumbnail's page (10 pages/s, product essential, reviews and
 * recommendations optional): from `faultFromMs` one dependency is slow or failing, and from
 * `killFromMs` the kill switch of recommendations is on.
 */
export interface DegradationScene {
  readonly degradation: Degradation;
  readonly faultPart: Part;
  readonly fault: "slow" | "error";
  readonly faultFromMs: number;
  readonly killFromMs?: number;
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: DegradationScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const FAULT_FROM_MS = 1000;
const RUN_MS = 4500;

const SCENES = {
  allEssential: {
    degradation: "off",
    faultPart: "recommendations",
    fault: "slow",
    faultFromMs: FAULT_FROM_MS,
    runMs: RUN_MS,
  },
  shortTimeout: {
    degradation: "on",
    faultPart: "recommendations",
    fault: "slow",
    faultFromMs: FAULT_FROM_MS,
    runMs: RUN_MS,
  },
  staleCopy: {
    degradation: "on",
    faultPart: "reviews",
    fault: "error",
    faultFromMs: FAULT_FROM_MS,
    runMs: RUN_MS,
  },
  killSwitch: {
    degradation: "on",
    faultPart: "recommendations",
    fault: "slow",
    faultFromMs: FAULT_FROM_MS,
    killFromMs: 2500,
    runMs: RUN_MS,
  },
} as const satisfies Record<string, DegradationScene>;

/** Replay step, as in the thumbnail. */
const STEP_MS = 50;

export function faultAt(scene: DegradationScene, ms: number): Fault {
  return ms >= scene.faultFromMs ? { [scene.faultPart]: scene.fault } : HEALTHY;
}

/**
 * The scene's run moved forward in the thumbnail's 50 ms steps; starts over when asked for an
 * earlier time, so a looping scene costs a few ticks a frame. It also keeps when a page last got
 * fresh reviews, the age of the copy a stale page shows.
 */
export class SceneReplay {
  sim!: GracefulDegradationSimulation;
  reviewsCopyAt: number | null = null;
  private params = liveParams();

  constructor(readonly scene: DegradationScene) {
    this.reset();
  }

  at(ms: number): this {
    const target = Math.floor(Math.min(ms, this.scene.runMs) / STEP_MS) * STEP_MS;
    if (this.sim.now > target) this.reset();
    while (this.sim.now + STEP_MS <= target) this.step();
    return this;
  }

  get killed(): boolean {
    return this.sim.params.killSwitch.length > 0;
  }

  get lastPage(): FinishedPage | undefined {
    return this.sim.recent.at(-1);
  }

  private reset(): void {
    this.params = { ...liveParams(), degradation: this.scene.degradation };
    this.sim = new GracefulDegradationSimulation(this.params);
    this.reviewsCopyAt = null;
  }

  private step(): void {
    const { killFromMs } = this.scene;
    if (killFromMs !== undefined && this.sim.now >= killFromMs) setKillSwitch(this.params, true);
    this.sim.advance(STEP_MS, faultAt(this.scene, this.sim.now));
    for (const page of this.sim.recent) {
      if (page.sources.reviews === "fresh" && page.endedAt > (this.reviewsCopyAt ?? -1)) {
        this.reviewsCopyAt = page.endedAt;
      }
    }
  }
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "부가 기능",
        gloss: "없어도 페이지의 핵심 동작은 되는 기능입니다. 이 예에서는 recommendations입니다.",
      },
      {
        term: "대체 응답",
        gloss:
          "의존성이 실패하거나 늦을 때 원래 결과 대신 넣는 값입니다. 오래된 값, 고정값, 빈 값 중에서 고릅니다.",
        slug: "fallback",
      },
      {
        term: "킬 스위치",
        gloss: "부하가 클 때 운영자가 비핵심 기능을 끄는 장기 Ops 토글입니다.",
        slug: "feature-flag",
      },
      {
        term: "서킷 브레이커",
        gloss: "실패가 쌓이면 열려서, 의존성을 부르지 않고 호출을 바로 거절합니다.",
        slug: "circuit-breaker",
      },
      {
        term: "오래된 사본",
        gloss:
          "마지막으로 받은 결과를 두었다가 의존성이 실패할 때 내주는 값입니다. 시간이 갈수록 나이가 늘어납니다.",
      },
    ],
    chapters: [
      {
        keyword: "부가 기능",
        title: "모든 부분을 필수로 두기",
        scene: SCENES.allEssential,
        body: [
          "상품 페이지 하나를 product, reviews, recommendations 세 의존성의 결과로 만듭니다. 이 시뮬레이션은 초당 10페이지를 받고, 페이지마다 세 의존성을 동시에 부릅니다.",
          "이 장면은 모든 부분을 필수로 두고 타임아웃 2초 하나만 줍니다. 1초부터 recommendations가 약 3초 걸려 답합니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 recommendations가 느린 동안 모든 페이지가 2초를 기다린 뒤 실패합니다. **부가 기능** 하나 때문에 페이지 전체가 실패합니다. 그렇다면 부가 기능은 짧게만 기다리고, 늦으면 다른 값으로 채우면 어떨까요?",
        },
      },
      {
        keyword: "대체 응답",
        title: "부가 기능에 짧은 타임아웃과 대체 응답 주기",
        scene: SCENES.shortTimeout,
        body: [
          "AWS Well-Architected는 추천 서비스를 잃은 상품 페이지도 상품, 가격, 구매 버튼은 보여 줘야 한다고 예를 듭니다. 부분 결과가 쓸모 있으면 오류 페이지 대신 가장 중요한 데이터를 돌려주라고 합니다.",
          "이 장면은 product만 필수로 두고, recommendations에 __proxy_read_timeout__ 300ms를 걸고 고정 목록 bestsellers를 **대체 응답**으로 줍니다. 이 시뮬레이션에서 recommendations가 느려진 동안에도 페이지가 300ms 안에 bestsellers를 넣어 답합니다.",
          "nginx의 proxy_read_timeout은 응답 전체가 아니라 연속된 두 읽기 사이의 시간에 걸립니다.",
        ],
        note: {
          kind: "limit",
          text: "페이지마다 느린 recommendations를 계속 부르고 타임아웃 300ms를 기다립니다. 그렇다면 recommendations가 느린 동안에는 아예 부르지 않으면 어떨까요?",
        },
      },
      {
        keyword: "킬 스위치",
        title: "킬 스위치로 호출 멈추기",
        scene: SCENES.killSwitch,
        body: [
          "Pete Hodgson은 부하가 클 때 운영자가 비핵심 기능을 끄는 장기 Ops 토글을 **킬 스위치**라 부르고, 홈 화면 추천 패널을 예로 듭니다. 수동으로 다루는 **서킷 브레이커**로 볼 수 있다고도 합니다.",
          "이 장면은 1초부터 recommendations가 느리고, 2.5초에 킬 스위치를 켭니다. 이 시뮬레이션에서 킬 스위치를 켜면 recommendations 호출이 0이 되고 페이지가 타임아웃을 기다리지 않습니다.",
        ],
        note: {
          kind: "cost",
          text: "Google SRE 책은 설정을 Chubby 같은 일관된 저장소에 두면 빨리 퍼지지만, 모든 서버가 함께 실패할 위험도 생긴다고 합니다. 지금까지 대체 응답은 고정 목록이었습니다. 의존성에게 마지막으로 받은 결과가 있다면 그것을 내주면 어떨까요?",
        },
      },
      {
        keyword: "오래된 사본",
        title: "오래된 사본 내주기",
        scene: SCENES.staleCopy,
        body: [
          "대체 응답은 오래된 값, 고정값, 빈 값 중에서 고릅니다. Hystrix 문서는 빈 응답이나 기능 제거(fail silent), 코드에 넣은 기본값(static), 원격 캐시의 오래된 값 같은 방식을 나눕니다.",
          "nginx는 __proxy_cache_use_stale__에 error, timeout을 주면 오류와 타임아웃 때 오래된 캐시를 돌려줍니다. 이 장면은 1초부터 reviews가 오류로 답하고, 페이지는 마지막으로 받은 reviews 사본을 넣습니다. 이런 **오래된 사본**의 나이는 시간이 갈수록 늘어납니다.",
          "AWS는 캐시 갱신에 실패했다고 로컬 상태를 비워, 계속 내줄 수 있던 데이터까지 잃는 것을 흔한 안티패턴으로 꼽습니다.",
        ],
        note: {
          kind: "cost",
          text: "원격 캐시도 실패할 수 있습니다. Hystrix 문서는 원격 캐시 대체를 별도 명령으로 감싸고 다른 스레드 풀에서 돌리라고 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Optional feature",
        gloss: "A feature the page's core works without. In this example it is recommendations.",
      },
      {
        term: "Fallback",
        gloss:
          "A value put in place of the real result when a dependency fails or is late. It is a stale value, a fixed default or an empty result.",
        slug: "fallback",
      },
      {
        term: "Kill switch",
        gloss:
          "A long-lived Ops toggle operators use to turn off non-critical features under heavy load.",
        slug: "feature-flag",
      },
      {
        term: "Circuit breaker",
        gloss:
          "Opens once failures pile up, and then rejects calls at once without calling the dependency.",
        slug: "circuit-breaker",
      },
      {
        term: "Stale copy",
        gloss:
          "The last result received, kept and served when the dependency fails. It gets older as time goes on.",
      },
    ],
    chapters: [
      {
        keyword: "Optional feature",
        title: "Make every part essential",
        scene: SCENES.allEssential,
        body: [
          "A product page is built from three dependencies: product, reviews and recommendations. This simulation takes 10 pages per second and calls all three at once for each page.",
          "This scene makes every part essential with one 2 s timeout. From 1 s on, recommendations takes about 3 s to answer.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation every page waits 2 s and fails while recommendations is slow. One **optional feature** fails the whole page. So what if optional parts were waited on only briefly, and filled with something else when late?",
        },
      },
      {
        keyword: "Fallback",
        title: "A short timeout and a fallback for optional parts",
        scene: SCENES.shortTimeout,
        body: [
          "AWS Well-Architected gives the example of a product page that lost its recommendation service and should still show the product, price and buy button. When a partial result is useful, it says to return the most important data instead of an error page.",
          "This scene makes only product essential and gives recommendations a __proxy_read_timeout__ of 300 ms and the fixed list bestsellers as its **fallback**. In this simulation the page still answers within 300 ms with bestsellers while recommendations is slow.",
          "Nginx's proxy_read_timeout applies between two successive reads, not to the whole response.",
        ],
        note: {
          kind: "limit",
          text: "Every page still calls the slow recommendations and waits out the 300 ms timeout. So what if recommendations were not called at all while it is slow?",
        },
      },
      {
        keyword: "Kill switch",
        title: "Stop the calls with a kill switch",
        scene: SCENES.killSwitch,
        body: [
          "Pete Hodgson calls a long-lived Ops toggle that lets operators turn off non-critical features under heavy load a **kill switch**, with a home page recommendations panel as the example. He says it can be seen as a manually managed **circuit breaker**.",
          "In this scene recommendations is slow from 1 s on, and the kill switch goes on at 2.5 s. In this simulation the kill switch takes recommendations calls to 0, and pages stop waiting for the timeout.",
        ],
        note: {
          kind: "cost",
          text: "The Google SRE book says keeping the setting in a consistent store such as Chubby spreads it quickly, but adds the risk of every server failing together. So far the fallback has been a fixed list. What if the page served the last result it got from the dependency instead?",
        },
      },
      {
        keyword: "Stale copy",
        title: "Serve the stale copy",
        scene: SCENES.staleCopy,
        body: [
          "Pick the fallback from stale values, fixed defaults and empty results. The Hystrix docs separate an empty response or a removed feature (fail silent), a default value in code (static), and a stale value from a remote cache.",
          "With error and timeout in __proxy_cache_use_stale__, nginx returns the stale cached copy on errors and timeouts. In this scene reviews answers with errors from 1 s on, and the page uses the last reviews copy it got. Such a **stale copy** gets older as time goes on.",
          "AWS lists clearing local state when a cache refresh fails, which loses data that could still have been served, as a common anti-pattern.",
        ],
        note: {
          kind: "cost",
          text: "The remote cache can fail too. The Hystrix docs say to wrap a remote cache fallback in its own command and run it on a different thread pool.",
        },
      },
    ],
  },
};
