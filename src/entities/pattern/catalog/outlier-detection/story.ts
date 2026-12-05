import type { SceneId } from "@/entities/pattern/catalog/outlier-detection/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/outlier-detection.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/outlier-detection에서 Envoy 1.36.4로 기록한 실행을 다시 그립니다.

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
        term: "회색 장애",
        gloss: "시스템의 한 부분은 정상으로 보는데 다른 부분은 실패를 겪는 장애입니다.",
        slug: "gray-failure",
      },
      {
        term: "이상치 감지",
        gloss:
          "따로 묻지 않고 실제 요청의 결과를 세어 다른 호스트보다 나쁜 호스트를 부하 분산 대상에서 잠시 빼는 기능입니다.",
      },
      {
        term: "퇴출 시간",
        gloss:
          "퇴출된 호스트가 밖에 머무는 시간입니다. Envoy에서는 base_ejection_time에 연속 퇴출 횟수를 곱합니다.",
      },
      {
        term: "실패 비율",
        gloss:
          "한 interval 동안 호스트가 받은 요청 중 실패한 요청의 비율입니다. 연달아 실패하지 않는 호스트도 잡습니다.",
      },
      {
        term: "최대 퇴출 비율",
        gloss:
          "이상치 감지로 한꺼번에 뺄 수 있는 호스트의 최대 비율입니다. Envoy에서는 max_ejection_percent입니다.",
      },
    ],
    chapters: [
      {
        keyword: "회색 장애",
        title: "헬스 체크를 통과한 채 실패하는 호스트",
        scene: "gray",
        body: [
          "헬스 체크는 정해진 경로만 묻습니다. AWS Builders' Library는 렌더링 프로세스가 돌고 응답하는지는 확인했지만 올바르게 응답하는지는 확인하지 못한 헬스 체크를 예로 듭니다. 이처럼 구성 요소마다 시스템의 가용성을 다르게 보는 장애를 **회색 장애**라고 부릅니다.",
          "이 장면은 Envoy 1.36.4 뒤에 호스트 a부터 e를 두고 초당 50건을 보내다가, b가 /work에는 503을, /healthz에는 200을 돌려주게 바꾼 기록입니다. 액티브 헬스 체크는 1초마다 /healthz를 묻고 b를 끝까지 정상으로 두었습니다. 8초 동안 b로 간 요청 79건이 모두 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "헬스 체크가 보지 못하는 실패는 실제 요청의 결과에만 남습니다. 그렇다면 로드 밸런서가 요청 결과를 세어 나쁜 호스트를 빼면 어떨까요?",
        },
      },
      {
        keyword: "이상치 감지",
        title: "연속 5xx로 호스트 빼기",
        scene: "consecutive",
        body: [
          "Envoy는 실제 요청의 결과로 호스트를 빼는 기능을 **이상치 감지**라고 부르고, 수동 헬스 체크의 한 형태로 설명합니다. 호스트가 5xx를 consecutive_5xx(기본 5)번 연속으로 돌려주면 그 호스트를 부하 분산 대상에서 뺍니다. 이를 퇴출(ejection)이라고 합니다. 기본 설정에서는 timeout이나 연결 실패 같은 로컬 오류도 같은 카운터에 셉니다.",
          "같은 고장에 consecutive_5xx 5와 base_ejection_time 2초를 켠 기록입니다. 액티브 헬스 체크도 함께 켜져 있고, Envoy는 기본으로 액티브 헬스 체크를 통과한 호스트의 퇴출을 바로 되돌립니다. 위쪽 기록에서 b는 8초 동안 6번 빠졌다가 매번 1초 안에 돌아왔고, b로 간 요청 51건이 실패했습니다. successful_active_health_check_uneject_host를 false로 둔 아래쪽 기록에서 b는 0.44초에 빠져 2.51초 동안 밖에 머물렀고, 실패는 21건이었습니다.",
          "느린 호스트도 같은 규칙에 걸립니다. b가 1초 늦게 답한 기록에서 route timeout 0.5초에 걸린 요청은 Envoy가 504로 답했고, 이 504가 쌓여 0.93초에 b가 빠졌습니다.",
        ],
        note: {
          kind: "cost",
          text: "퇴출된 호스트는 시간이 지나면 돌아오고, 아직 망가져 있으면 다시 5번 실패해야 빠집니다. 계속 망가진 호스트는 어떻게 다룰까요?",
        },
      },
      {
        keyword: "퇴출 시간",
        title: "다시 빠질 때마다 더 오래 빼기",
        scene: "backoff",
        body: [
          "Envoy는 **퇴출 시간**을 base_ejection_time에 연속 퇴출 횟수를 곱해 정하고, max_ejection_time(기본 300초)에서 멈춥니다. 퇴출이 끝났는지는 interval마다 확인하므로 실제 시간은 interval 단위로 올림됩니다. 돌아온 호스트가 interval 동안 빠지지 않으면 곱하는 횟수가 하나 줄어듭니다.",
          "이 장면은 b가 24초 동안 계속 503을 돌려준 기록입니다(base_ejection_time 2초, interval 1초). b는 2.51초, 4.59초, 6.59초, 8.53초 동안 빠졌고, 24초 동안 b로 간 요청 50건이 실패했습니다.",
          "두 번째 퇴출부터는 /clusters가 b를 퇴출로 보인 뒤에도 약 1초 동안 b로 요청이 더 갔습니다. Envoy는 첫 헬스 상태 변화를 바로 적용하고, 그 뒤 update_merge_window(기본 1초) 안에 생긴 변화는 모았다가 한 번에 적용합니다. 돌아온 직후 다시 빠진 변화가 그 창에 들어갔습니다.",
        ],
        note: {
          kind: "limit",
          text: "연속 실패를 세는 규칙은 띄엄띄엄 실패하는 호스트를 보지 못합니다. 그렇다면 실패의 비율을 보면 어떨까요?",
        },
      },
      {
        keyword: "실패 비율",
        title: "실패 비율로 빼기",
        scene: "percentage",
        body: [
          "Envoy는 interval마다 호스트별 요청 결과를 모아 두 가지 통계 감지를 합니다. 성공률 감지는 클러스터 평균에서 크게 벗어난 호스트를, **실패 비율** 감지는 실패 비율이 failure_percentage_threshold(기본 85%) 이상인 호스트를 뺍니다. 실패 비율 감지는 enforcing_failure_percentage 기본값이 0이라 켜야 동작합니다. 두 감지 모두 한 interval에 요청이 충분한 호스트가 일정 수 이상이어야 돕니다.",
          "이 장면의 b는 요청 10건 중 3건에 503을 돌려주되 연달아 실패하지 않습니다. 연속 5xx 규칙만 켠 기록에서 b는 한 번도 빠지지 않았고 8초 동안 24건이 실패했습니다. 실패 비율 20%(한 interval에 요청 8건 이상)를 함께 켜자 Envoy는 0.93초에 b를 뺐고, 실패는 6건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "여러 호스트가 함께 나빠지면 감지는 그 호스트들을 모두 뺄 수 있습니다. 공유 의존성이 멈춰 모든 호스트가 실패하면 어떻게 될까요?",
        },
      },
      {
        keyword: "최대 퇴출 비율",
        title: "한꺼번에 많이 빼지 않기",
        scene: "cap",
        body: [
          "max_ejection_percent는 이상치 감지로 뺄 수 있는 호스트의 **최대 퇴출 비율**입니다. Envoy 1.36.4 코드는 (퇴출된 호스트 + 1) / 전체 호스트가 이 값 이하일 때만 퇴출합니다. 기본값 10에서는 호스트가 10개보다 적으면 아무도 빠지지 않습니다. always_eject_one_host를 켜면 이 값과 상관없이 적어도 한 호스트는 뺍니다.",
          "위쪽은 b가 모든 요청에 503을 돌려주는데 max_ejection_percent를 기본값으로 둔 기록입니다. 호스트 5개에서 b는 한 번도 빠지지 않았고 b로 간 요청 80건이 모두 실패했습니다. 아래쪽은 다섯 호스트가 모두 503을 돌려준 기록입니다. 20%에서 Envoy는 한 번에 한 호스트만 뺐고, 요청 400건이 모두 실패했습니다.",
          "모든 호스트가 실패할 때는 호스트를 빼도 요청을 받을 곳이 없습니다. 이 실패는 공유 의존성 쪽에서 막아야 하고, 같은 이유로 [헬스 체크](health-check)는 fail open을 둡니다.",
        ],
        note: {
          kind: "cost",
          text: "상한은 공유 장애에서 호스트를 모두 빼는 일을 막지만, 작은 클러스터에서는 나쁜 호스트 하나도 빼지 못하게 합니다. 호스트 수에 맞춰 값을 정합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Gray failure",
        gloss:
          "A failure in which different components have different views of the availability of the system.",
        slug: "gray-failure",
      },
      {
        term: "Outlier detection",
        gloss:
          "Counting the results of real requests, instead of asking separately, to take hosts that do worse than the rest out of load balancing for a while.",
      },
      {
        term: "Ejection time",
        gloss:
          "How long an ejected host stays out: in Envoy, base_ejection_time times the number of times in a row it was ejected.",
      },
      {
        term: "Failure percentage",
        gloss:
          "The share of a host's requests in one interval that failed. It also catches hosts that do not fail twice in a row.",
      },
      {
        term: "Max ejection percent",
        gloss:
          "The largest share of hosts that outlier detection may eject at once: max_ejection_percent in Envoy.",
      },
    ],
    chapters: [
      {
        keyword: "Gray failure",
        title: "A host that fails while passing its health check",
        scene: "gray",
        body: [
          "A health check asks only the path it was given. The AWS Builders' Library gives the example of a health check that ensured the rendering process was running and responding, but not that it was responding correctly. A failure in which different components have different views of the availability of the system is called a **gray failure**.",
          "This scene records Envoy 1.36.4 in front of hosts a to e, taking 50 requests per second until b was switched to answer /work with 503 and /healthz with 200. The active health check asked /healthz every second and kept b healthy throughout. All 79 requests sent to b in 8 s failed.",
        ],
        note: {
          kind: "limit",
          text: "A failure the health check cannot see shows up only in the results of real requests. So why not let the load balancer count those results and take bad hosts out?",
        },
      },
      {
        keyword: "Outlier detection",
        title: "Eject a host after 5xx in a row",
        scene: "consecutive",
        body: [
          "Envoy calls taking hosts out by the results of real requests **outlier detection** and describes it as a form of passive health checking. When a host returns consecutive_5xx (5 by default) server errors in a row, Envoy takes it out of load balancing. That is called ejection. In the default mode, local errors such as timeouts and connection failures go into the same counter.",
          "These runs turned on consecutive_5xx 5 and base_ejection_time 2 s for the same fault. The active health check is also on, and by default Envoy unejects a host as soon as it passes an active health check. In the upper run b went out 6 times in 8 s and came back within a second each time, and 51 requests to b failed. In the lower run, with successful_active_health_check_uneject_host set to false, b went out at 0.44 s and stayed out for 2.51 s, and 21 failed.",
          "A slow host falls under the same rule. In a run where b answered 1 s late, Envoy answered the requests that hit the 0.5 s route timeout with 504, and those 504s took b out at 0.93 s.",
        ],
        note: {
          kind: "cost",
          text: "An ejected host comes back when its time is up and, if it is still broken, must fail 5 times again to go out. How should a host that stays broken be handled?",
        },
      },
      {
        keyword: "Ejection time",
        title: "Eject longer each time it fails again",
        scene: "backoff",
        body: [
          "Envoy sets the **ejection time** to base_ejection_time times the number of times the host was ejected in a row, capped at max_ejection_time (300 s by default). It checks for expired ejections every interval, so the real time rounds up to the interval. A host that stays in for an interval after it came back lowers the count by one.",
          "This scene records b answering 503 for 24 s (base_ejection_time 2 s, interval 1 s). b was out for 2.51 s, 4.59 s, 6.59 s and 8.53 s, and 50 requests to b failed in 24 s.",
          "From the second ejection on, requests kept going to b for about a second after /clusters showed it ejected. Envoy applies the first health change at once and merges the changes within update_merge_window (1 s by default) after it into one update. The ejection right after b came back fell into that window.",
        ],
        note: {
          kind: "limit",
          text: "A rule that counts failures in a row misses a host that fails now and then. So why not look at the share of failures?",
        },
      },
      {
        keyword: "Failure percentage",
        title: "Eject by the share of failures",
        scene: "percentage",
        body: [
          "Every interval Envoy aggregates each host's request results for two statistical detections. Success rate ejects hosts far below the cluster mean, and **failure percentage** ejects hosts whose share of failed requests is at least failure_percentage_threshold (85% by default). Failure percentage is off until turned on, since enforcing_failure_percentage defaults to 0. Both run only when enough hosts had enough requests in the interval.",
          "In this scene b answers 3 of every 10 requests with 503, never two in a row. In the run with only the consecutive 5xx rule, b never went out and 24 requests failed in 8 s. With failure percentage 20% (at least 8 requests in an interval) turned on as well, Envoy took b out at 0.93 s, and 6 failed.",
        ],
        note: {
          kind: "limit",
          text: "When several hosts go bad together, detection can eject all of them. What happens when a shared dependency stops and every host fails?",
        },
      },
      {
        keyword: "Max ejection percent",
        title: "Do not eject too many at once",
        scene: "cap",
        body: [
          "max_ejection_percent is the **max ejection percent** of hosts that outlier detection may take out. The Envoy 1.36.4 code ejects only while (ejected hosts + 1) / all hosts stays at or below this value. With the default of 10, nobody goes out in a cluster of fewer than 10 hosts. always_eject_one_host ejects at least one host regardless of the value.",
          "The upper run has b answering every request with 503 and max_ejection_percent left at its default. With 5 hosts, b never went out and all 80 requests to b failed. The lower run has all five hosts answering 503. At 20%, Envoy ejected one host at a time, and all 400 requests failed.",
          "When every host fails, ejecting hosts leaves nowhere to send requests. That failure has to be stopped at the shared dependency, which is also why a [health check](health-check) can fail open.",
        ],
        note: {
          kind: "cost",
          text: "The cap keeps a shared failure from ejecting every host, but in a small cluster it can keep even one bad host in. Set it for the number of hosts.",
        },
      },
    ],
  },
};
