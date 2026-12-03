import {
  BURST_SCHEDULE,
  EDGE_SCHEDULE,
  SUB_WINDOWS,
  WINDOW,
  type Algorithm,
  type SimulationParams,
} from "@/entities/pattern/catalog/sliding-window/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/sliding-window.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run: the client's schedule, and the limiters drawn as rows. */
export interface SlidingScene {
  readonly params: SimulationParams;
  readonly rows: readonly Algorithm[];
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
  /** Which schedule the caption names. */
  readonly kind: "burst" | "edge";
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: SlidingScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const burst = (rows: readonly Algorithm[]): SlidingScene => ({
  params: { window: WINDOW, subWindows: SUB_WINDOWS, schedule: BURST_SCHEDULE },
  rows,
  runMs: 3000,
  kind: "burst",
});

const edge = (rows: readonly Algorithm[]): SlidingScene => ({
  params: { window: WINDOW, subWindows: SUB_WINDOWS, schedule: EDGE_SCHEDULE },
  rows,
  runMs: 3000,
  kind: "edge",
});

export const SCENES = {
  fixed: burst(["fixed"]),
  log: burst(["fixed", "log"]),
  counter: burst(["log", "counter"]),
  edge: edge(["log", "counter"]),
  sub: edge(["log", "counter", "sub"]),
} as const satisfies Record<string, SlidingScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "레이트 리밋",
        gloss: "정해진 시간 동안 받을 수 있는 요청 수에 상한을 두는 방식입니다.",
        slug: "rate-limiting",
      },
      {
        term: "고정 윈도",
        gloss:
          "시계에 맞춘 창마다 카운터 하나를 두고, 다음 창이 시작되면 0부터 다시 세는 방식입니다.",
      },
      {
        term: "슬라이딩 윈도 로그",
        gloss:
          "요청마다 시각을 남기고, 지금부터 창 길이만큼 거슬러 올라간 범위의 기록만 세는 방식입니다.",
      },
      {
        term: "슬라이딩 윈도 카운터",
        gloss: "직전 창의 수에 아직 겹치는 비율을 곱해 현재 창의 수에 더하는 근사 방식입니다.",
      },
      {
        term: "하위 창 카운터",
        gloss:
          "창을 더 작은 고정 창으로 나눠 세고, 지난 창에 걸친 카운터를 모두 더하는 방식입니다. 표준 용어가 아니라 이 페이지에서 붙인 이름입니다.",
      },
    ],
    chapters: [
      {
        keyword: "고정 윈도",
        title: "창마다 카운터 하나 두기",
        scene: SCENES.fixed,
        body: [
          "**레이트 리밋**은 정해진 시간에 받을 요청 수에 상한을 두고, 넘는 요청을 거절합니다. HTTP에는 이때 쓰는 429 상태 코드가 있습니다(RFC 6585). 가장 단순한 셈은 **고정 윈도**입니다. 시계에 맞춘 창마다 카운터 하나를 두고, 다음 창이 시작되면 0부터 다시 셉니다.",
          "Redis 문서의 rate limiter 패턴이 이 방식입니다. IP와 현재 초를 이은 키에 __INCR__와 EXPIRE를 걸고, IP마다 초당 10건을 넘으면 거절합니다. 이 시뮬레이션은 1초 창에 10건을 한도로 둡니다. 클라이언트는 초당 2건을 보내다가 2초 경계 앞뒤 0.5초 동안 초당 40건을 몰아 보냅니다.",
        ],
        note: {
          kind: "limit",
          text: "경계 직전과 직후에 한도를 한 번씩 쓰면 짧은 시간에 한도의 2배까지 통과합니다. Figma는 분당 5건 한도에서 11:00:59에 5건, 11:01:00에 5건을 보내는 예를 듭니다. 이 시뮬레이션에서 몰림 20건 중 18건이 통과하고, 어느 1초 동안 최대 19건이 통과합니다. 그렇다면 창을 시계에 맞추지 않고, 지금부터 거꾸로 1초를 세면 어떨까요?",
        },
      },
      {
        keyword: "슬라이딩 윈도 로그",
        title: "요청 시각을 모두 기록하기",
        scene: SCENES.log,
        body: [
          "**슬라이딩 윈도 로그**는 요청마다 시각을 남기고, 지금부터 창 길이만큼 거슬러 올라간 범위의 기록만 셉니다. Figma가 검토한 구현은 사용자마다 Redis __sorted set__ 하나에 요청 시각을 점수로 넣고, 오래된 항목을 지운 뒤 남은 개수를 셉니다.",
          "이 시뮬레이션에서 로그는 같은 몰림 20건 중 9건을 통과시키고, 어느 1초에도 10건을 넘기지 않습니다. 이 페이지의 Lua 스크립트를 Redis 7.4.12에서 같은 몰림 시각으로 실행해 보니, 스크립트도 20건 중 9건을 통과시켰습니다. Redis는 스크립트를 원자적으로 실행하므로, 여러 서버가 같은 키를 갱신해도 지우기와 세기와 추가 사이에 다른 요청이 끼어들지 않습니다.",
        ],
        note: {
          kind: "cost",
          text: "요청마다 값 하나를 저장하므로 메모리가 한도에 비례해 늘어납니다. Figma의 계산으로 하루 500건 한도에 하루 사용자 10,000명이면 값 5,000,000개, 약 20MB입니다. 그렇다면 요청마다 시각을 남기지 않고, 창마다 숫자 하나씩만 두고 근사하면 어떨까요?",
        },
      },
      {
        keyword: "슬라이딩 윈도 카운터",
        title: "직전 창을 겹친 비율만큼 더하기",
        scene: SCENES.counter,
        body: [
          "Cloudflare의 **슬라이딩 윈도 카운터**는 고정 창의 카운터 두 개만 씁니다. 직전 창의 수에 아직 겹치는 비율을 곱해 현재 창의 수에 더합니다. 직전 1분에 42건, 15초 전에 시작한 현재 분에 18건이면 42 x 0.75 + 18 = 49.5건으로 셉니다.",
          "Upstash Ratelimit의 slidingWindow도 같은 근사입니다. 이 시뮬레이션에서 카운터는 몰림 20건 중 10건을 통과시키고, 어느 1초 동안 최대 11건이 통과합니다.",
        ],
        note: {
          kind: "cost",
          text: "직전 창의 요청이 고르게 왔다고 가정하는 근사입니다. Cloudflare가 270,000개 출처의 요청 4억 건으로 확인했을 때, 잘못 허용하거나 막은 요청은 0.003%였고 실제 속도와 근사치의 차이는 평균 6%였습니다. 그런데 직전 창의 요청이 창 끝에 몰려 있었다면 어떻게 될까요?",
        },
      },
      {
        keyword: "슬라이딩 윈도 카운터",
        title: "직전 창 끝에 몰린 요청에서 생기는 오차",
        scene: SCENES.edge,
        body: [
          "이 시뮬레이션에서 클라이언트는 첫 창의 마지막 0.2초에 10건을 보내고, 이어서 1초 동안 초당 20건을 보냅니다. 로그는 그 10건이 1초가 지나 빠질 때까지 새 요청을 거절합니다.",
          "카운터는 직전 창의 10건이 고르게 왔다고 보고, 시간이 지날수록 그 가중치를 줄입니다. 10건이 모두 아직 1초 안에 있는데도 자리가 생겼다고 판단합니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 카운터는 어느 1초 동안 최대 17건을 통과시킵니다. 로그는 10건입니다. 그렇다면 창을 더 잘게 나눠 세면 어떨까요?",
        },
      },
      {
        keyword: "하위 창 카운터",
        title: "창을 잘게 나눠 세기",
        scene: SCENES.sub,
        body: [
          "Figma는 한도 창의 1/60 크기인 고정 창마다 카운터를 두고, 지난 창에 걸친 카운터를 모두 더합니다. 시간 단위 한도라면 분 단위 카운터를 사용자의 Redis __hash__에 둡니다. Figma 글은 이 방식을 'Sliding window counters'라는 소제목 아래 설명합니다. 3장의 Cloudflare 방식과 구분하려고, 이 페이지는 표준 용어가 아닌 **하위 창 카운터**라는 이름을 씁니다.",
          "Figma는 현재 시각이 분의 경계가 아니면 1시간 1분 치를 더합니다. 조금 느슨하기보다 조금 엄격한 쪽을 골랐습니다. 이 시뮬레이션의 하위 창 카운터(100ms 창 10개)도 걸쳐 있는 하위 창을 모두 세어, 어느 1초에도 10건을 넘기지 않습니다.",
        ],
        note: {
          kind: "cost",
          text: "가장 오래된 하위 창을 통째로 세는 만큼 로그보다 일찍 거절합니다. 이 시뮬레이션의 1초부터 2초 사이에 로그는 4건, 하위 창 카운터는 2건을 통과시킵니다. 저장할 값은 키마다 하위 창 수만큼입니다. Figma의 같은 예에서 값 약 600,000개, 2.4MB로 로그의 20MB보다 작습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Rate limiting",
        gloss: "Capping the number of requests a client can make in a given period.",
        slug: "rate-limiting",
      },
      {
        term: "Fixed window",
        gloss:
          "One counter per window aligned to the clock, started again from 0 when the next window begins.",
      },
      {
        term: "Sliding window log",
        gloss:
          "A timestamp per request, counting only the entries within one window back from now.",
      },
      {
        term: "Sliding window counter",
        gloss:
          "An approximation that adds the previous window's count, weighted by how much of it still overlaps, to the current window's count.",
      },
      {
        term: "Sub-window counter",
        gloss:
          "Counting in smaller fixed windows and adding up every counter that overlaps the last window. Not a standard term; this page's name for it.",
      },
    ],
    chapters: [
      {
        keyword: "Fixed window",
        title: "One counter per window",
        scene: SCENES.fixed,
        body: [
          "**Rate limiting** caps the requests accepted in a given period and rejects the rest. HTTP has the 429 status code for this (RFC 6585). The simplest count is a **fixed window**. It keeps one counter per window aligned to the clock and starts again from 0 when the next window begins.",
          "The rate limiter pattern in the Redis docs works this way. It runs __INCR__ and EXPIRE on a key made of the IP and the current second, and rejects an IP over 10 requests per second. This simulation allows 10 requests per 1 s window. The client sends 2 requests per second, then 40 per second for 0.5 s across the 2 s boundary.",
        ],
        note: {
          kind: "limit",
          text: "A client can spend the limit just before and just after a boundary, getting up to twice the limit through in a short time. Figma's example is a limit of 5 per minute with 5 requests at 11:00:59 and 5 more at 11:01:00. In this simulation 18 of the 20 burst requests get through, and at most 19 pass within one second. So what if the window weren't tied to the clock, and each request counted one second back from now?",
        },
      },
      {
        keyword: "Sliding window log",
        title: "Record every request's time",
        scene: SCENES.log,
        body: [
          "A **sliding window log** stores a timestamp for each request and counts only the entries within one window back from now. The implementation Figma considered keeps one Redis __sorted set__ per user, scored by request time, removes the outdated members and counts what is left.",
          "In this simulation the log lets 9 of the same 20 burst requests through and never more than 10 within one second. Run on Redis 7.4.12 with the same burst times, this page's Lua script also let 9 of the 20 through. Redis runs a script atomically, so when several servers update the same key, no other request gets between the removal, the count and the insert.",
        ],
        note: {
          kind: "cost",
          text: "It stores a value per request, so memory grows with the limit. By Figma's calculation, a limit of 500 requests per day with 10,000 daily users means 5,000,000 values, about 20 MB. So what if, instead of a timestamp per request, each window kept a single number and the count were approximated?",
        },
      },
      {
        keyword: "Sliding window counter",
        title: "Add the overlapping share of the last window",
        scene: SCENES.counter,
        body: [
          "Cloudflare's **sliding window counter** uses just two fixed-window counters. It adds the previous window's count, weighted by how much of it still overlaps, to the current window's count. With 42 requests in the previous minute and 18 in a current minute that started 15 s ago, it counts 42 x 0.75 + 18 = 49.5.",
          "Upstash Ratelimit's slidingWindow is the same approximation. In this simulation the counter lets 10 of the 20 burst requests through, and at most 11 pass within one second.",
        ],
        note: {
          kind: "cost",
          text: "It is an approximation that assumes the previous window's requests came evenly. When Cloudflare checked it against 400 million requests from 270,000 sources, 0.003% of requests were wrongly allowed or limited, and the approximate rate differed from the real one by 6% on average. But what if the previous window's requests were bunched at its end?",
        },
      },
      {
        keyword: "Sliding window counter",
        title: "The error when the last window ended in a burst",
        scene: SCENES.edge,
        body: [
          "In this simulation the client sends 10 requests in the last 0.2 s of the first window, then 20 per second for a full second. The log rejects new requests until those 10 are a second old.",
          "The counter assumes the previous window's 10 came evenly and lowers their weight as time passes. It finds room while all 10 are still within the last second.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation the counter lets up to 17 through within one second. The log lets 10. So what if the window were counted in finer pieces?",
        },
      },
      {
        keyword: "Sub-window counter",
        title: "Count in smaller windows",
        scene: SCENES.sub,
        body: [
          "Figma keeps a counter per fixed window 1/60th the size of the limit's window and adds up every counter in the last window. For an hourly limit, that is per-minute counters in the user's Redis __hash__. Figma's post describes it under the heading 'Sliding window counters'. To keep it apart from Cloudflare's approach in chapter 3, this page uses its own name, not a standard term: **sub-window counter**.",
          "When the current time isn't on a whole minute, Figma adds up the last hour and one minute. It chose to be a little harsher rather than a little lenient. The sub-window counter in this simulation (ten 100 ms windows) also counts every sub-window that overlaps, so it never lets more than 10 through within one second.",
        ],
        note: {
          kind: "cost",
          text: "Counting the oldest sub-window whole makes it reject earlier than the log. Between 1 s and 2 s in this simulation, the log lets 4 through and the sub-window counter 2. It stores one value per sub-window for each key. In Figma's same example that is about 600,000 values, 2.4 MB, against the log's 20 MB.",
        },
      },
    ],
  },
};
