import { DEFAULT_PARAMS, type Params } from "@/entities/pattern/catalog/gray-failure/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/gray-failure.tsv (guide.ts와 같은 주장만 씁니다)
// Envoy 실행 기록은 research/verify/gray-failure/results.txt (envoyproxy/envoy:v1.36.4)입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: Params;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  shallow: DEFAULT_PARAMS,
  leastRequest: { ...DEFAULT_PARAMS, lbPolicy: "LEAST_REQUEST" },
  deep: { ...DEFAULT_PARAMS, healthCheck: "deep" },
  outlier: { ...DEFAULT_PARAMS, consecutive5xx: 3 },
} as const satisfies Record<string, Params>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "차등 관찰 가능성",
        gloss:
          "같은 시스템을 두고 앱은 장애로, 장애 감지기는 정상으로 보는 관찰 차이입니다. 회색 장애의 핵심 특징입니다.",
      },
      {
        term: "블랙홀",
        gloss:
          "빨리 실패하는 서버가 빠른 서버로 보여 정상 서버보다 많은 요청을 끌어들이는 현상입니다.",
      },
      {
        term: "깊은 헬스 체크",
        gloss:
          "프로세스가 떠 있는지만이 아니라 실제 요청 경로나 의존성까지 확인하는 헬스 체크입니다.",
      },
      {
        term: "이상치 감지",
        gloss:
          "따로 검사하지 않고 실제 요청의 응답으로 다른 호스트와 다르게 실패하는 호스트를 골라 뺍니다.",
        slug: "outlier-detection",
      },
    ],
    chapters: [
      {
        keyword: "차등 관찰 가능성",
        title: "헬스 체크는 통과하고 요청은 실패하기",
        scene: SCENES.shallow,
        body: [
          "회색 장애는 겉으로 드러나는 증상이 미묘해 빠르고 확실하게 감지하기 어려운 부품 장애입니다. Huang 등(HotOS 2017)은 심한 성능 저하, 무작위 패킷 손실, 불안정한 I/O, 메모리 스래싱, 용량 압박, 치명적이지 않은 예외를 예로 듭니다. 논문은 앱 하나라도 시스템을 비정상으로 관찰하는데 장애 감지기는 정상으로 관찰하는 상태를 회색 장애로 정의하고, 이 관찰 차이를 **차등 관찰 가능성**이라 부릅니다.",
          "이 장면에서 b는 1초부터 /checkout에 모두 503을 돌려주지만 /healthz에는 200을 돌려줍니다. [헬스 체크](health-check)가 b를 정상으로 보니 LB는 b에게 계속 요청을 보내고, 이 시뮬레이션에서 사용자 요청 57건 중 17건이 실패합니다.",
          "Envoy 1.36.4로 실행한 기록에서도 /healthz만 묻는 헬스 체크는 checkout-b를 healthy로 두었습니다. 라운드 로빈으로 보낸 30건 중 12건이 checkout-b에서 503으로 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "헬스 체크가 실패를 보지 못하면 아무도 b를 빼지 않습니다. 부하 분산 방식에 따라서는 더 나빠집니다. 빨리 실패하는 호스트를 빠른 호스트로 보면 어떻게 될까요?",
        },
      },
      {
        keyword: "블랙홀",
        title: "빨리 실패하는 호스트로 몰리는 요청",
        scene: SCENES.leastRequest,
        body: [
          "AWS Builders' Library는 망가진 서버가 요청을 빨리 실패시키면서 정상 서버보다 많은 요청을 끌어들이는 **블랙홀**이 생길 수 있다고 설명합니다. least request처럼 빠른 서버에 일을 더 주는 부하 분산 알고리즘에서 이 일이 생깁니다.",
          "이 장면의 LB는 처리 중인 요청이 가장 적은 호스트를 고릅니다. b는 30ms 만에 실패해 처리 중인 요청이 늘 적어 보이고, 이 시뮬레이션에서 실패가 17건에서 26건으로 늡니다. Envoy의 LEAST_REQUEST로 6건씩 동시에 보낸 실행 기록에서는 60건 중 50건이 checkout-b로 가서 503으로 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "문제는 헬스 체크가 사용자 요청과 다른 경로를 본다는 점입니다. 그렇다면 헬스 체크가 실제 요청 경로까지 확인하면 어떨까요?",
        },
      },
      {
        keyword: "깊은 헬스 체크",
        title: "헬스 체크로 실제 경로까지 확인하기",
        scene: SCENES.deep,
        body: [
          "Huang 등은 하트비트 하나로 살았는지만 보지 말고 여러 지표로 건강을 살피고, 앱이 관찰하는 것을 시스템이 근사해서 재라고 제안합니다. 서버 사이 지연과 도달 가능성을 프로브로 재는 Pingmesh를 그 예로 듭니다. AWS Builders' Library도 프로세스가 응답하는지만 보는 헬스 체크는 응답이 올바른지 확인하지 못한다는 예를 듭니다.",
          "이 장면의 **깊은 헬스 체크**는 /checkout 경로를 묻습니다. b는 1초 간격의 검사에 3번 연속 실패해 3초에 빠지고, 이 시뮬레이션에서 실패는 7건으로 줄어듭니다.",
        ],
        note: {
          kind: "cost",
          text: "AWS Builders' Library는 fail open 보호가 없으면 의존성까지 보는 헬스 체크가 그 의존성을 강한 의존성으로 만든다고 경고합니다. 공유 DB가 멈추면 모든 서버가 함께 검사에 실패하고, 이때 ALB와 NLB 같은 로드 밸런서는 모든 서버로 다시 보내는 fail open으로 버팁니다. 논문은 너무 잦은 프로브가 이미 나빠진 시스템에 부담을 더한다고 지적합니다. 그렇다면 따로 묻지 않고 실제 요청의 결과로 판단하면 어떨까요?",
        },
      },
      {
        keyword: "이상치 감지",
        title: "실제 응답으로 나쁜 호스트 빼기",
        scene: SCENES.outlier,
        body: [
          "Envoy의 **이상치 감지**는 수동 헬스 체크입니다. 클러스터의 호스트 가운데 다른 호스트와 다르게 동작하는 호스트를 실제 응답으로 골라 부하 분산 대상에서 뺍니다. consecutive_5xx(기본 5)번 연속 5xx가 나면 base_ejection_time(기본 30초)에 퇴출 횟수를 곱한 시간만큼 빼고, 빼는 호스트 비율은 max_ejection_percent(기본 10%)를 넘지 않습니다.",
          "이 장면은 consecutive_5xx를 3으로 둡니다. 세 번째 503에서 b가 빠지고, 이미 보낸 요청 하나까지 이 시뮬레이션에서 실패는 4건입니다.",
          "Envoy 1.36.4 실행 기록에서 이 설정은 checkout-b를 failed_outlier_check로 뺐고, 3초 뒤 보낸 30건은 모두 성공했습니다. successful_active_health_check_uneject_host를 기본값 true로 두면 /healthz 성공이 퇴출을 풀어, 같은 30건 중 7건이 다시 checkout-b에서 실패했습니다.",
        ],
        note: {
          kind: "cost",
          text: "이상치 감지는 실제 사용자 요청이 몇 건 실패한 뒤에야 움직입니다. 호스트가 3개뿐이면 max_ejection_percent 기본값 10%로는 한 대도 빠지지 않아, 이 설정에서는 50으로 올렸습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Differential observability",
        gloss:
          "The gap where an app sees a system as failing while the failure detector sees it as healthy. It is the key trait of gray failure.",
      },
      {
        term: "Black hole",
        gloss:
          "A server that fails fast looks fast, so it attracts more requests than the healthy servers.",
      },
      {
        term: "Deep health check",
        gloss:
          "A health check that exercises the real request path or dependencies, not just whether the process answers.",
      },
      {
        term: "Outlier detection",
        gloss:
          "Picks out hosts that fail unlike the others from the responses to real requests, with no separate probe, and removes them.",
        slug: "outlier-detection",
      },
    ],
    chapters: [
      {
        keyword: "Differential observability",
        title: "Health checks pass while requests fail",
        scene: SCENES.shallow,
        body: [
          "Gray failure is a component failure whose manifestations are subtle and defy quick and definitive detection. Huang et al. (HotOS 2017) list severe performance degradation, random packet loss, flaky I/O, memory thrashing, capacity pressure and non-fatal exceptions as examples. The paper defines gray failure as a state where at least one app observes the system as unhealthy while the failure detector observes it as healthy, and calls that gap **differential observability**.",
          "In this scene b answers every /checkout with 503 from 1 s on, but answers /healthz with 200. The health check sees b as healthy, so the LB keeps sending it requests, and in this simulation 17 of 57 user requests fail.",
          "In a recorded run on Envoy 1.36.4, a health check that asked only /healthz also kept checkout-b healthy. Of 30 round-robin requests, 12 failed with 503 on checkout-b.",
        ],
        note: {
          kind: "limit",
          text: "If the health check can't see the failure, nothing removes b. Some load balancing makes it worse. So what happens when a host that fails fast looks like a fast host?",
        },
      },
      {
        keyword: "Black hole",
        title: "Requests pile onto the host that fails fast",
        scene: SCENES.leastRequest,
        body: [
          "The AWS Builders' Library explains that a broken server often fails requests quickly, creating a **black hole** that attracts more requests than the healthy servers. It happens with [load balancing algorithms](lb-algorithms) such as least requests, which give more work to the fastest server.",
          "The LB in this scene picks the host with the fewest requests in flight. b fails in 30 ms, so it always looks least busy, and in this simulation failures grow from 17 to 26. In a recorded run with Envoy's LEAST_REQUEST, sending 6 at a time, 50 of 60 requests went to checkout-b and failed with 503.",
        ],
        note: {
          kind: "limit",
          text: "The trouble is that the health check looks at a different path from user requests. So what if the health check exercised the real request path?",
        },
      },
      {
        keyword: "Deep health check",
        title: "Check the real path in the health check",
        scene: SCENES.deep,
        body: [
          "Huang et al. propose moving from a single heartbeat to multi-dimensional health monitoring, and having the system measure metrics that approximate what its apps observe. Their example is Pingmesh, which sends probes to measure server-to-server latency and reachability. The AWS Builders' Library also gives an example of a health check that saw the process respond but couldn't tell whether its responses were correct.",
          "The **deep health check** in this scene asks the /checkout path. b fails 3 checks in a row at 1 s intervals and is out at 3 s, and in this simulation failures drop to 7.",
        ],
        note: {
          kind: "cost",
          text: "The AWS Builders' Library warns that without fail-open protection, a health check that covers a dependency makes it a hard dependency. When a shared database stops, every server fails its check at once, and load balancers such as ALB and NLB then fail open, sending traffic to all servers. The paper notes that overly active probing can further burden an already degraded system. So what if the decision came from the results of real requests, with no separate probe?",
        },
      },
      {
        keyword: "Outlier detection",
        title: "Remove bad hosts by their real responses",
        scene: SCENES.outlier,
        body: [
          "Envoy's **outlier detection** is a form of passive health checking. It finds hosts in a cluster that perform unlike the others from real responses and removes them from load balancing. After consecutive_5xx (default 5) 5xx responses in a row, a host is ejected for base_ejection_time (default 30 s) times the number of its ejections, and the share of ejected hosts stays within max_ejection_percent (default 10%).",
          "This scene sets consecutive_5xx to 3. The third 503 ejects b, and with one request already on its way, 4 requests fail in this simulation.",
          "In the recorded Envoy 1.36.4 run this configuration ejected checkout-b (failed_outlier_check), and 30 requests sent 3 s later all succeeded. With successful_active_health_check_uneject_host at its default of true, a passing /healthz unejected the host, and 7 of the same 30 failed on checkout-b again.",
        ],
        note: {
          kind: "cost",
          text: "Outlier detection acts only after some real user requests have failed. With only 3 hosts, the default max_ejection_percent of 10% ejects none, so this configuration raises it to 50.",
        },
      },
    ],
  },
};
