import {
  DEFAULT_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/thundering-herd/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/thundering-herd.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run: the hourly timer with these params in the given hour, played up to `runMs`. */
export interface HerdRun {
  readonly params: SimulationParams;
  /** Which run of the hourly timer (the model's seed), from 1. */
  readonly hour: number;
  readonly runMs: number;
  /** The setting the scene names in its corner. */
  readonly setting: string;
  /** Count the hosts whose delay equals the one they had the hour before. */
  readonly compare?: boolean;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: HerdRun;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const run = (
  runMs: number,
  setting: string,
  change: Partial<SimulationParams> = {},
  hour = 1,
  compare = false,
): HerdRun => ({
  params: { ...DEFAULT_PARAMS, ...change },
  hour,
  runMs,
  setting,
  ...(compare ? { compare } : {}),
});

const SCENES = {
  start: run(5_000, "hosts 60", { hosts: 60 }),
  grow: run(5_000, "hosts 200"),
  narrow: run(9_000, "RandomizedDelaySec=5", { randomizedDelaySec: 5 }),
  wide: run(12_500, "RandomizedDelaySec=10", { randomizedDelaySec: 10 }),
  fixed: run(
    12_500,
    "FixedRandomDelay=true",
    { randomizedDelaySec: 10, fixedRandomDelay: true },
    2,
    true,
  ),
} as const satisfies Record<string, HerdRun>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "썬더링 허드",
        gloss: "같은 계기로 깨어난 클라이언트가 같은 수의 요청을 한순간에 보내는 문제입니다.",
      },
      {
        term: "동기화",
        gloss: "따로 돌던 클라이언트의 실행 시각이 장애나 같은 일정 때문에 한 시각으로 맞춰집니다.",
      },
      {
        term: "지터",
        gloss: "실행, 재연결, 연결 교체 시각에 무작위 값을 더해 클라이언트를 흩습니다.",
        slug: "jitter",
      },
      {
        term: "RandomizedDelaySec",
        gloss: "systemd 타이머가 만료된 뒤 0부터 이 값 사이에서 고른 시간만큼 늦게 실행합니다.",
      },
      {
        term: "FixedRandomDelay",
        gloss: "무작위 지연을 머신 ID, 사용자, 유닛 이름에서 정해 실행마다 같게 둡니다.",
      },
    ],
    chapters: [
      {
        keyword: "썬더링 허드",
        title: "정각에 한꺼번에 호출하기",
        scene: SCENES.start,
        body: [
          "호스트 60대가 같은 systemd 타이머 report-upload.timer(OnCalendar=hourly)로 매 정각 리포트 서비스를 한 번씩 부릅니다. 이 시뮬레이션에서 서비스는 초당 20건을 도착 순서대로 처리하고, 40건이 기다리고 있으면 새 호출에 바로 503을 돌려줍니다. 거절된 호출은 다시 보내지 않습니다.",
          "정각이 되면 모든 타이머가 함께 만료되고 60건이 같은 1초에 도착합니다. 평균 부하는 용량 안인데 그 순간에만 거절이 납니다. 이렇게 같은 수의 요청이 한순간에 몰리는 문제를 **썬더링 허드(thundering herd)**라고 합니다. 실패한 요청이 다시 와서 총량이 불어나는 [재시도 폭주](retry-storm)와는 다른 문제입니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 40건은 대기열에 들어가 2초 안에 처리되고, 20건은 503을 받습니다. 같은 일정을 쓰는 클라이언트가 늘어나면 어떻게 될까요?",
        },
      },
      {
        keyword: "동기화",
        title: "같은 일정이 늘어나며 커지는 몰림",
        scene: SCENES.grow,
        body: [
          "같은 일정은 쉽게 늘어납니다. Google SRE 책은 많은 사람이 일일 cron 작업을 자정에 잡는다고 말합니다. 작업 하나가 워커 수천 개의 MapReduce를 띄울 수 있어, 같은 데이터센터에서 여러 팀이 그렇게 하면 사용량이 크게 튑니다.",
          "흩어져 있던 클라이언트도 장애 뒤 같은 시각으로 **동기화**됩니다. Google CRE 글의 예에서 15분마다 동기화하고 실패하면 60초 뒤 다시 시도하는 앱은, 백엔드가 1분 멈추면 사용자의 2/15가 같은 동기화 일정에 묶입니다. Google의 한 폴링 시스템에서는 이렇게 맞춰진 클라이언트 때문에 최고 부하가 평균의 3배를 쉽게 넘었습니다.",
          "이 장면은 같은 서비스를 호스트 200대가 부르는 실행입니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 정각부터 2초 만에 끝나지만, 200건 중 160건이 503을 받습니다. 호출 수는 그대로 두고 도착 시각만 흩을 수는 없을까요?",
        },
      },
      {
        keyword: "지터",
        title: "실행 시각에 무작위 지연 더하기",
        scene: SCENES.narrow,
        body: [
          "**지터(jitter)**는 실행, 재연결, 연결 교체 시각에 무작위 값을 더합니다. 같은 계기로 깨어난 클라이언트가 한 시각에 몰리지 않습니다.",
          "systemd 타이머에서는 **RandomizedDelaySec=**가 그 설정입니다(systemd 229부터). 타이머가 만료되면 0부터 지정한 값 사이에서 고르게 고른 시간만큼 늦게 실행합니다. 이 장면은 RandomizedDelaySec=5인 실행입니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 초당 최대 도착은 200건에서 46건으로 줄지만, 여전히 처리량 20/s를 넘어 62건이 503을 받습니다. 펴는 폭이 좁으면 몰림이 남습니다. 폭은 얼마나 넓어야 할까요?",
        },
      },
      {
        keyword: "지터",
        title: "폭을 호스트 수에 맞추기",
        scene: SCENES.wide,
        body: [
          "펼친 뒤의 초당 도착 수가 처리량 아래로 내려가야 하므로, 폭은 호스트 수를 초당 처리량으로 나눈 값보다 넓게 잡습니다. 이 시뮬레이션에서는 200 / 20 = 10초입니다.",
          "이 장면은 RandomizedDelaySec=10인 실행입니다. 정각 뒤 10.3초에 200건이 모두 성공합니다.",
          "__AccuracySec__는 반대 방향의 설정입니다. 기본값 1분 안에서 깨어남을 모으는 전력 절약 설정이라, systemd 문서는 흩으려면 AccuracySec=1us와 큰 RandomizedDelaySec를 함께 쓰라고 권합니다.",
        ],
        note: {
          kind: "cost",
          text: "마지막 호스트는 정각보다 최대 폭만큼 늦게 실행합니다. RandomizedDelaySec=15min이면 최대 15분입니다. 그리고 지연은 실행마다 다시 고르므로, 같은 호스트도 정각마다 실행 시각이 달라집니다. 호스트마다 실행 시각을 일정하게 둘 수는 없을까요?",
        },
      },
      {
        keyword: "FixedRandomDelay",
        title: "호스트마다 지연 고정하기",
        scene: SCENES.fixed,
        body: [
          "**FixedRandomDelay=true**(systemd 247부터)는 지연을 머신 ID, 사용자, 유닛 이름에서 정해 실행마다 같게 둡니다. 머신 ID가 다르므로 호스트끼리는 여전히 다른 지연을 받습니다.",
          "이 장면은 RandomizedDelaySec=10, FixedRandomDelay=true로 두 번째 정각을 실행한 것입니다. 200대 모두 지난 정각과 같은 지연으로 호출하고, 모두 성공합니다. 이 시뮬레이션은 호스트 이름을 FNV-1a로 해시하므로 systemd(SipHash-2-4)와 다른 지연이 나옵니다.",
        ],
        note: {
          kind: "cost",
          text: "systemd 247보다 오래된 버전에는 없습니다. 또 systemd 문서는 RandomizedDelaySec를 한 시스템 안의 혼잡을 막는 용도로 설명하고, 여러 클라이언트가 원격 서비스에 몰리는 경우에는 systemd 258의 RandomizedOffsetSec=가 가장 쓸모 있다고 적습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Thundering herd",
        gloss: "Clients woken by the same trigger send the same number of requests at one moment.",
      },
      {
        term: "Synchronization",
        gloss:
          "Clients that ran at their own times line up on one moment, after an outage or through a shared schedule.",
      },
      {
        term: "Jitter",
        gloss:
          "Adds a random amount to run, reconnect and connection-replacement times to spread clients out.",
        slug: "jitter",
      },
      {
        term: "RandomizedDelaySec",
        gloss:
          "Delays a systemd timer's run by a time picked between 0 and this value once it elapses.",
      },
      {
        term: "FixedRandomDelay",
        gloss:
          "Derives the random delay from the machine ID, the user and the unit name, so every run gets the same one.",
      },
    ],
    chapters: [
      {
        keyword: "Thundering herd",
        title: "Everyone calls at the top of the hour",
        scene: SCENES.start,
        body: [
          "60 hosts run the same systemd timer, report-upload.timer (OnCalendar=hourly), and call a report service once at the top of every hour. In this simulation the service handles 20 calls a second in arrival order and answers 503 at once while 40 calls are already waiting. Rejected calls are not sent again.",
          "At the top of the hour every timer elapses together and 60 calls arrive in the same second. Average load is within capacity, yet rejections appear at that moment only. The same number of requests arriving at one moment like this is a **thundering herd**. It differs from a [retry storm](retry-storm), where failed requests come back and the total grows.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation 40 calls queue and are served within 2 s, and 20 get 503. What happens when more clients share the schedule?",
        },
      },
      {
        keyword: "Synchronization",
        title: "The herd grows as schedules line up",
        scene: SCENES.grow,
        body: [
          "Shared schedules add up easily. The Google SRE book notes that many people schedule daily cron jobs at midnight. One job can spawn a MapReduce with thousands of workers, so when several teams in the same datacenter do this, usage spikes.",
          "Clients that were spread out also fall into **synchronization** after an outage. In the Google CRE post's example, an app that syncs every 15 minutes and retries 60 seconds after an error puts 2/15ths of its users on the same sync schedule after a one-minute backend outage. In one Google polling system, clients that lined up like this pushed peak load easily past 3x the average.",
          "This scene has 200 hosts calling the same service.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation it is over 2 s after the hour, but 160 of the 200 calls get 503. Could we keep the number of calls and spread only their arrival times?",
        },
      },
      {
        keyword: "Jitter",
        title: "Add a random delay to the run time",
        scene: SCENES.narrow,
        body: [
          "**Jitter** adds a random amount to run, reconnect and connection-replacement times. Clients woken by the same trigger no longer arrive at one moment.",
          "In a systemd timer the setting is **RandomizedDelaySec=** (since systemd 229). When the timer elapses, the run waits an evenly distributed time between 0 and the value. This scene runs with RandomizedDelaySec=5.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation the peak per second drops from 200 calls to 46, but that is still above the 20/s capacity, and 62 calls get 503. A narrow window leaves part of the herd. How wide does it have to be?",
        },
      },
      {
        keyword: "Jitter",
        title: "Size the window to the fleet",
        scene: SCENES.wide,
        body: [
          "The arrivals per second after spreading have to fall below capacity, so make the window wider than the number of hosts divided by the per-second capacity. In this simulation that is 200 / 20 = 10 s.",
          "This scene runs with RandomizedDelaySec=10. All 200 calls succeed by 10.3 s after the hour.",
          "__AccuracySec__ works the other way. It is a power-saving option that coalesces wake-ups within a default of 1 minute, so the systemd docs suggest AccuracySec=1us together with a large RandomizedDelaySec to spread timers.",
        ],
        note: {
          kind: "cost",
          text: "The last host runs up to the window's width after the hour. With RandomizedDelaySec=15min that is up to 15 minutes. And the delay is picked again on every run, so the same host runs at a different time each hour. Could each host keep a steady time?",
        },
      },
      {
        keyword: "FixedRandomDelay",
        title: "Fix each host's delay",
        scene: SCENES.fixed,
        body: [
          "**FixedRandomDelay=true** (since systemd 247) derives the delay from the machine ID, the user and the unit name, so it stays the same on every run. Machine IDs differ, so hosts still get different delays from each other.",
          "This scene runs the second hour with RandomizedDelaySec=10 and FixedRandomDelay=true. All 200 hosts call with the same delay as the hour before, and all succeed. This simulation hashes the host name with FNV-1a, so its delays differ from systemd's (SipHash-2-4).",
        ],
        note: {
          kind: "cost",
          text: "Versions older than systemd 247 don't have it. And the systemd docs describe RandomizedDelaySec as avoiding congestion on the local system; for a fleet of clients converging on a remote service they name RandomizedOffsetSec= (systemd 258) as most useful.",
        },
      },
    ],
  },
};
