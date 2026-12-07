import {
  BASE_PARAMS,
  EQUAL,
  type SimulationParams,
} from "@/entities/pattern/catalog/lb-algorithms/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/lb-algorithms.tsv
// 기록한 실행: research/verify/lb-algorithms/run.sh (results.tsv, recordedRuns.ts)

/** One fixed run of the balancing model. */
export interface AlgoScene {
  readonly params: SimulationParams;
  readonly seed: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** A model run, or "hash" for the key remapping scene. */
  readonly scene: AlgoScene | "hash";
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const HERD = { ...BASE_PARAMS, backends: EQUAL, rate: 400, staleMs: 100 } as const;

export const SCENES = {
  equal: { params: { ...BASE_PARAMS, backends: EQUAL }, seed: 1 },
  slow: { params: BASE_PARAMS, seed: 1 },
  least: { params: { ...BASE_PARAMS, policy: "least-request" }, seed: 1 },
  herd: { params: { ...HERD, policy: "least-request" }, seed: 1 },
  twoChoices: { params: { ...HERD, policy: "two-choices" }, seed: 1 },
} as const satisfies Record<string, AlgoScene>;

/** Runs chapter 4's text compares against: the same stale counts with round robin, and live counts. */
export const HERD_COMPARE = {
  roundRobin: { params: { ...HERD, policy: "round-robin" }, seed: 1 },
  live: { params: { ...HERD, policy: "least-request", staleMs: 0 }, seed: 1 },
} as const satisfies Record<string, AlgoScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "라운드 로빈",
        gloss: "백엔드를 정해진 순서대로 돌아가며 하나씩 고르는 방법입니다.",
      },
      {
        term: "최소 요청",
        gloss:
          "진행 중인 요청(또는 활성 연결)이 가장 적은 백엔드를 고르는 방법입니다. nginx는 least_conn, Envoy는 LEAST_REQUEST라고 부릅니다.",
      },
      {
        term: "몰림 효과",
        gloss:
          "여러 결정이 같은 정보를 보고 같은 백엔드를 골라 그 백엔드에 요청이 한꺼번에 몰리는 현상입니다.",
      },
      {
        term: "두 개 중 고르기",
        gloss:
          "백엔드 두 개를 무작위로 뽑아 덜 바쁜 쪽을 고르는 방법입니다. power of two choices, P2C라고도 부릅니다.",
      },
      {
        term: "일관 해싱",
        gloss:
          "키와 백엔드를 같은 해시 공간에 놓아, 백엔드가 늘거나 줄 때 일부 키만 옮겨 가게 하는 방법입니다.",
        slug: "consistent-hashing",
      },
    ],
    chapters: [
      {
        keyword: "라운드 로빈",
        title: "차례대로 돌아가며 보내기",
        scene: SCENES.equal,
        body: [
          "가장 단순한 방법은 백엔드를 차례대로 고르는 **라운드 로빈**입니다. nginx의 upstream, Envoy의 클러스터, AWS Application Load Balancer의 대상 그룹이 모두 가중 라운드 로빈이나 라운드 로빈을 기본으로 씁니다. 백엔드의 상태를 묻지 않아도 되고, 요청 수가 똑같이 나뉩니다.",
          "이 장면은 같은 속도의 백엔드 4대가 워커 2개로 요청 하나를 10ms에 처리하고, 요청이 초당 180건씩 무작위 간격으로 들어오는 모델입니다. 이 시뮬레이션에서 3초 동안 564건이 141건씩 나뉘고, 어느 백엔드도 워커 수를 넘겨 쌓이지 않았습니다.",
        ],
        note: {
          kind: "limit",
          text: "라운드 로빈은 요청 수를 나눌 뿐 백엔드가 얼마나 바쁜지는 보지 않습니다. 그렇다면 백엔드 하나가 느려지면 어떻게 될까요?",
        },
      },
      {
        keyword: "라운드 로빈",
        title: "느린 서버에도 같은 몫 보내기",
        scene: SCENES.slow,
        body: [
          "이 장면에서는 d만 요청 하나에 40ms가 걸립니다. 라운드 로빈은 d에도 4분의 1을 보내고, d가 처리하는 속도보다 빨리 들어오는 순간마다 대기열이 쌓입니다. 이 시뮬레이션에서 d의 진행 요청이 최대 6개까지 쌓였고 p99는 87ms였습니다.",
          "같은 구성을 한 머신의 Docker에서 기록했습니다. 운영 트래픽이 아니라 방법마다 한 번씩 돌린 로컬 실행입니다. Go 백엔드 a, b, c는 10ms, d는 40ms에 답하고 각각 워커가 2개입니다. 초당 180건을 20초 동안 보내자 nginx 1.30.8의 라운드 로빈은 넷에 905건씩 나눴고, d의 진행 요청이 최대 9개였으며 p99는 131.1ms였습니다. Envoy 1.36.4의 ROUND_ROBIN도 p99가 128.5ms였습니다. 서버 하나의 느린 응답이 여러 요청에 퍼지는 모습은 [꼬리 지연 증폭](tail-latency-amplification)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "느린 서버는 요청을 오래 쥐고 있습니다. 그렇다면 지금 진행 중인 요청이 가장 적은 서버로 보내면 어떨까요?",
        },
      },
      {
        keyword: "최소 요청",
        title: "진행 중인 요청이 가장 적은 서버 고르기",
        scene: SCENES.least,
        body: [
          "**최소 요청**은 진행 중인 요청이 가장 적은 백엔드를 고릅니다. nginx의 least_conn은 활성 연결이 가장 적은 서버에 요청을 보내고, AWS ALB는 least_outstanding_requests를 고를 수 있습니다. 느린 백엔드는 요청을 오래 쥐므로 자연히 덜 받습니다.",
          "이 시뮬레이션에서 d는 564건 중 72건만 받았고, 어느 백엔드도 진행 요청이 3개를 넘지 않았으며 p99는 d의 처리 시간인 40ms였습니다. 기록한 실행에서 nginx least_conn은 d에 3,620건 중 468건만 보냈고 p99는 44.2ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "가장 적은 백엔드를 고르려면 요청마다 모든 백엔드의 진행 수를 정확히 알아야 합니다. 그렇다면 그 숫자가 조금 늦게 도착하면 어떻게 될까요?",
        },
      },
      {
        keyword: "몰림 효과",
        title: "늦은 숫자로 모두 같은 서버 고르기",
        scene: SCENES.herd,
        body: [
          "로드 밸런서가 여럿이면 각자 자기가 잰 값으로 고르므로, 다른 로드 밸런서가 방금 보낸 요청은 그 숫자에 없습니다. HAProxy는 여러 로드 밸런서가 따로 결정하면 같은 서버를 골라 과부하를 줄 위험이 있고, 각자 잰 값으로 가장 한가한 서버를 고를 때 특히 그렇다고 설명합니다. Mitzenmacher는 부하 정보가 주기적으로만 갱신되면 그사이 들어온 작업이 모두 한가해 보이는 몇 서버로 가서 그 서버를 과부하시킨다고 보였습니다. 이렇게 같은 숫자를 보는 결정이 모두 같은 서버로 가는 것이 **몰림 효과**(herd behavior)입니다.",
          "이 장면은 같은 속도의 백엔드 4대에 초당 400건을 보내고, 로드 밸런서는 진행 수를 100ms마다 새로 봅니다. 파란 눈금이 로드 밸런서가 보는 값입니다. 이 시뮬레이션에서 최소 요청은 갱신 사이마다 한 백엔드로 몰아 진행 요청이 최대 26개까지 쌓였고 p99는 112ms였습니다. 숫자를 보지 않는 라운드 로빈은 13ms, 진행 수를 바로 보는 최소 요청은 15ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "숫자가 늦으면 가장 한가해 보이는 서버가 가장 위험해집니다. 그렇다면 모든 서버를 비교하지 않고 무작위로 몇 개만 비교하면 어떨까요?",
        },
      },
      {
        keyword: "두 개 중 고르기",
        title: "무작위 두 서버 중 한가한 쪽 고르기",
        scene: SCENES.twoChoices,
        body: [
          "**두 개 중 고르기**는 백엔드 두 개를 무작위로 뽑아 진행 요청이 적은 쪽에 보냅니다. Mitzenmacher는 요청마다 서버 d개를 무작위로 골라 가장 짧은 줄에 서는 모델에서, d가 2이면 1일 때보다 머무는 시간이 지수적으로 줄고 3은 2보다 상수배만 낫다고 보였습니다. Azar 등이 증명한 결과로, 공 n개를 통 n개에 넣을 때 한 번만 무작위로 고르면 가장 많이 찬 통이 대략 log n / log log n개지만, 두 통 중 덜 찬 쪽에 넣으면 log log n / log 2개 정도로 줄어듭니다.",
          "Envoy의 LEAST_REQUEST는 가중치가 같으면 기본으로 호스트 2개를 뽑아 비교하고(choice_count 2), 문서는 이 방법이 전체를 훑는 O(N) 검색과 거의 같다고 설명합니다. nginx는 random two least_conn으로 씁니다. 이 시뮬레이션에서 같은 늦은 숫자로도 진행 요청은 최대 14개, p99는 49ms였습니다. 기록한 실행에서 nginx random two는 p99 48.6ms, Envoy LEAST_REQUEST는 66.3ms였고, 무작위로 하나만 고르는 Envoy RANDOM은 368.4ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "지금까지의 방법은 모두 요청마다 백엔드를 새로 고르므로, 같은 사용자나 같은 키의 요청이 다른 서버로 갈 수 있습니다. 그렇다면 캐시처럼 같은 키를 같은 서버에 보내야 할 때는 어떻게 할까요?",
        },
      },
      {
        keyword: "일관 해싱",
        title: "같은 키를 같은 서버로 보내기",
        scene: "hash",
        body: [
          "키를 해시해 서버를 고르면 같은 키는 늘 같은 서버로 갑니다. 문제는 서버 수가 바뀔 때입니다. Karger 등은 ax + b (mod p) 같은 해시로 캐시를 고르면 p가 바뀔 때 거의 모든 항목이 새 위치로 가서 캐시가 쓸모없어진다고 지적했습니다. **일관 해싱**은 서버를 더하거나 뺄 때 균형에 필요한 최소한의 키만 옮깁니다.",
          "이 장면은 키 60개를 서버 a부터 d까지에 놓은 뒤 e를 더합니다. 이 시뮬레이션에서 hash mod n은 44개, 해시 링은 12개가 옮겨 갔습니다. 기록한 실행에서 키 1만 개를 보내자 nginx hash는 80.07%, hash consistent는 16.79%가 다른 서버로 갔습니다. Envoy 1.36.4의 MAGLEV는 19.63%가 옮겨 갔습니다. RING_HASH는 30.52%가 옮겨 갔습니다. 전체 키의 20.28%는 새 서버 e로 갔고, 나머지는 기존 서버끼리 자리를 바꿨습니다. Envoy 문서는 링 해시에서 호스트 하나를 더하거나 빼면 요청의 1/N만 영향을 받는다고 설명하는데, 이 실행에서는 그보다 많이 옮겨 갔습니다. Envoy 소스를 보면 링 해시는 기본 최소 1,024칸을 호스트 수로 나눕니다. 5대가 되면 기존 서버의 칸이 256개에서 205개로 줄어, 빠진 칸의 키는 다른 기존 서버로도 갈 수 있습니다.",
        ],
        note: {
          kind: "cost",
          text: "해시는 키만 보고 서버의 부하는 보지 않습니다. 많이 쓰이는 키를 받은 서버만 바빠지고, 느린 서버도 제 몫을 그대로 받습니다. 키를 지키면서 꽉 찬 서버를 건너뛰는 부하 상한은 일관 해싱 항목에서 다룹니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Round robin",
        gloss: "Picking the backends one after another in a fixed order.",
      },
      {
        term: "Least request",
        gloss:
          "Picking the backend with the fewest requests in flight (or active connections): least_conn in nginx, LEAST_REQUEST in Envoy.",
      },
      {
        term: "Herd behavior",
        gloss:
          "Many decisions looking at the same numbers pick the same backend, so requests pile onto it at once.",
      },
      {
        term: "Power of two choices",
        gloss: "Drawing two backends at random and picking the less busy one, also called P2C.",
      },
      {
        term: "Consistent hashing",
        gloss:
          "Placing keys and backends in one hash space so that adding or removing a backend moves only some of the keys.",
        slug: "consistent-hashing",
      },
    ],
    chapters: [
      {
        keyword: "Round robin",
        title: "Take the backends in turn",
        scene: SCENES.equal,
        body: [
          "The simplest method picks backends one after another: **round robin**. An nginx upstream, an Envoy cluster and an AWS Application Load Balancer target group all default to weighted round robin or round robin. It needs nothing from the backends and splits the request count evenly.",
          "In this scene four equally fast backends each run two workers that take 10 ms per request, and requests arrive at random intervals, 180 per second. In this simulation 564 requests in 3 s split 141 each, and no backend queued beyond its workers.",
        ],
        note: {
          kind: "limit",
          text: "Round robin splits the count but never looks at how busy a backend is. So what happens when one backend slows down?",
        },
      },
      {
        keyword: "Round robin",
        title: "Send a slow server the same share",
        scene: SCENES.slow,
        body: [
          "In this scene only d takes 40 ms per request. Round robin still sends d a quarter, and whenever requests arrive faster than d finishes them its queue grows. In this simulation d held up to 6 requests in flight and p99 was 87 ms.",
          "The same setup was recorded in Docker on one machine: local runs, one per method, not production traffic. Go backends a, b and c answer in 10 ms, d in 40 ms, each with two workers. Sending 180 per second for 20 s, nginx 1.30.8's round robin gave each of the four 905 requests, d held up to 9 in flight, and p99 was 131.1 ms. Envoy 1.36.4's ROUND_ROBIN had a p99 of 128.5 ms. How one slow server's answers spread across many requests is covered in [tail latency amplification](tail-latency-amplification).",
        ],
        note: {
          kind: "limit",
          text: "A slow server holds its requests longer. So what if each request went to the server with the fewest requests in flight right now?",
        },
      },
      {
        keyword: "Least request",
        title: "Pick the server with the fewest requests in flight",
        scene: SCENES.least,
        body: [
          "**Least request** picks the backend with the fewest requests in flight. nginx's least_conn passes a request to the server with the least number of active connections, and an AWS ALB target group can use least_outstanding_requests. A slow backend holds requests longer, so it naturally gets fewer.",
          "In this simulation d took only 72 of 564 requests, no backend held more than 3 in flight, and p99 was d's own 40 ms. In the recorded runs nginx least_conn sent d only 468 of 3,620 requests, with a p99 of 44.2 ms.",
        ],
        note: {
          kind: "limit",
          text: "Picking the least busy backend needs every backend's exact count for every request. So what happens when those numbers arrive a little late?",
        },
      },
      {
        keyword: "Herd behavior",
        title: "Everyone picks the same server from late numbers",
        scene: SCENES.herd,
        body: [
          "With several load balancers, each picks from its own measurements, so requests the others just sent are missing from its numbers. HAProxy explains that when multiple load balancers make independent decisions in parallel there is a risk that they choose the same server and overload it, especially when each picks the least loaded server from a local measurement. Mitzenmacher showed that when load information is updated only periodically, all the tasks arriving in between go to the few servers that look lightly loaded and overload them. Decisions that see the same numbers all going to the same server is **herd behavior**, his name for it.",
          "In this scene four equally fast backends get 400 requests per second, and the load balancer refreshes its counts every 100 ms. The blue tick is the value the balancer sees. In this simulation least request sent each refresh interval to one backend, which held up to 26 requests in flight, and p99 was 112 ms. Round robin, which ignores the counts, had 13 ms, and least request with live counts 15 ms.",
        ],
        note: {
          kind: "limit",
          text: "With late numbers the server that looks least busy becomes the riskiest. So what if the balancer compared only a few servers drawn at random instead of all of them?",
        },
      },
      {
        keyword: "Power of two choices",
        title: "Draw two servers and take the less busy one",
        scene: SCENES.twoChoices,
        body: [
          "The **power of two choices** draws two backends at random and sends the request to the one with fewer in flight. Mitzenmacher showed, in a model where each customer picks d servers at random and joins the shortest queue, that d = 2 gives an exponential improvement in the time spent in the system over d = 1, while d = 3 is only a constant factor better than 2. In the result proven by Azar et al., throwing n balls into n bins with one random choice leaves about log n / log log n balls in the fullest bin; putting each ball in the less full of two bins cuts that to about log log n / log 2.",
          "Envoy's LEAST_REQUEST with equal weights draws two hosts by default (choice_count 2), and its docs say this is nearly as good as an O(N) full scan. nginx spells it random two least_conn. In this simulation, with the same late numbers, at most 14 requests piled up and p99 was 49 ms. In the recorded runs nginx random two had a p99 of 48.6 ms and Envoy LEAST_REQUEST 66.3 ms, while Envoy RANDOM, a single random pick, had 368.4 ms.",
        ],
        note: {
          kind: "limit",
          text: "Every method so far picks a new backend for each request, so the same user's or the same key's requests can land on different servers. So what do you do when, as with a cache, one key has to reach the same server?",
        },
      },
      {
        keyword: "Consistent hashing",
        title: "Send the same key to the same server",
        scene: "hash",
        body: [
          "Hashing the key to pick a server sends the same key to the same server every time. The trouble comes when the number of servers changes. Karger et al. pointed out that with a hash such as ax + b (mod p), when p changes almost every item is hashed to a new location and all cached data becomes useless. **Consistent hashing** moves only the minimum share of keys needed to keep the load balanced when a server is added or removed.",
          "This scene places 60 keys on servers a to d, then adds e. In this simulation hash mod n moved 44 keys and the hash ring 12. In the recorded runs with 10,000 keys, nginx hash sent 80.07% to a different server and hash consistent 16.79%. Envoy 1.36.4's MAGLEV moved 19.63%. RING_HASH moved 30.52%: 20.28% of all keys went to the new server e, and the rest changed places among the existing servers. Envoy's docs say that with a ring hash adding or removing one of N hosts affects only 1/N of requests, but this run moved more than that. In Envoy's source the ring hash splits a default minimum of 1,024 entries among the hosts. With five hosts each existing server drops from 256 entries to 205, and keys on the dropped entries can move to another existing server.",
        ],
        note: {
          kind: "cost",
          text: "A hash looks only at the key, never at the server's load. The server that gets a popular key is the only busy one, and a slow server still takes its full share. Bounded loads, which keep keys in place but skip a full server, are covered in the consistent hashing entry.",
        },
      },
    ],
  },
};
