import type { SceneId } from "@/entities/pattern/catalog/health-check/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/health-check.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/health-check에서 Envoy 1.36.4로 기록한 실행을 다시 그립니다.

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
        term: "헬스 체크",
        gloss:
          "밖에서 정해진 간격으로 인스턴스의 엔드포인트를 물어 요청을 보내도 되는지 정하는 검사입니다.",
      },
      {
        term: "임계값",
        gloss:
          "호스트를 빼거나 되돌리기 전에 필요한 연속 실패 수와 연속 성공 수입니다. Envoy에서는 unhealthy_threshold와 healthy_threshold입니다.",
      },
      {
        term: "플래핑",
        gloss: "호스트가 빠졌다가 돌아오기를 짧은 간격으로 되풀이하는 상태입니다.",
      },
      {
        term: "깊은 헬스 체크",
        gloss:
          "프로세스가 응답하는지만 보지 않고, 요청을 처리하는 데 필요한 의존성까지 확인하는 헬스 체크입니다.",
      },
      {
        term: "fail open",
        gloss:
          "모든 대상이 헬스 체크에 실패하면 헬스 상태를 무시하고 모든 대상에 요청을 보내는 동작입니다.",
      },
    ],
    chapters: [
      {
        keyword: "헬스 체크",
        title: "엔드포인트를 물어 죽은 호스트 빼기",
        scene: "crash",
        body: [
          "Azure Architecture Center는 외부 도구가 일정한 간격으로 접근할 수 있는 엔드포인트로 애플리케이션의 상태를 확인하고, 로드 밸런서가 그 결과로 요청을 정상 인스턴스에 보낸다고 설명합니다. 이것이 **헬스 체크**입니다. Envoy의 액티브 헬스 체크는 interval마다 각 호스트에 요청을 보내고, timeout 안에 답이 없으면 실패로 셉니다.",
          "이 장면은 Envoy 1.36.4 뒤에 호스트 a, b, c를 두고 초당 20건을 보내다가 b를 SIGKILL로 죽인 기록입니다. 헬스 체크는 1초마다 /healthz를 묻고, 3번 연속 실패하면 호스트를 뺍니다. Envoy는 kill 뒤 2.96초에 b를 뺐고, 그때까지 b로 보낸 요청 20건이 503으로 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "호스트가 빠지기까지 걸리는 시간은 대략 간격에 연속 실패 수를 곱한 값이고, 그동안 그 호스트로 간 요청은 실패합니다. 그렇다면 한 번만 실패해도 바로 빼면 어떨까요?",
        },
      },
      {
        keyword: "임계값",
        title: "한 번 실패에 바로 빼기",
        scene: "threshold",
        body: [
          "Envoy에서 호스트를 빼는 연속 실패 수는 unhealthy_threshold, 되돌리는 연속 성공 수는 healthy_threshold입니다(**임계값**). 같은 kill을 unhealthy_threshold 1로 기록했을 때 Envoy는 0.97초에 b를 뺐고, 실패한 요청은 6건이었습니다.",
          "대가는 잠깐 느린 응답에도 호스트가 빠진다는 점입니다. 이 장면의 b는 요청을 모두 정상 처리하지만 /healthz 5번 중 2번을 0.7초 늦게 답해 timeout 0.5초를 넘깁니다. 임계값이 1, 1이면 Envoy는 26초 동안 b를 9번 뺐다가 되돌렸고(**플래핑**), b가 처리한 요청은 118건이었습니다. 임계값이 3, 2이면 b는 한 번도 빠지지 않고 173건을 처리했습니다.",
          "AWS Application Load Balancer의 instance, ip 대상 기본값은 30초 간격, 5초 timeout, 연속 실패 2번에 제외, 연속 성공 5번에 복귀입니다.",
        ],
        note: {
          kind: "cost",
          text: "임계값을 낮추면 빨리 빼지만 멀쩡한 호스트도 자주 빠집니다. 그런데 /healthz가 200을 돌려준다고 그 호스트가 요청을 처리할 수 있을까요?",
        },
      },
      {
        keyword: "깊은 헬스 체크",
        title: "헬스 체크로 의존성까지 확인하기",
        scene: "deep",
        body: [
          "AWS Builders' Library는 헬스 체크를 깊이로 나눕니다. 라이브니스 체크는 서버 프로세스가 있고 연결되는지만 보고, 로컬 헬스 체크는 애플리케이션이 동작할 수 있는지, 의존성 헬스 체크는 이웃 시스템과 통신할 수 있는지까지 봅니다. 의존성을 확인하는 검사를 이 항목에서는 **깊은 헬스 체크**라고 부릅니다. 헬스 체크는 통과하는데 요청이 실패하는 장애는 [회색 장애](gray-failure)에서 따로 다룹니다.",
          "이 장면에서 b는 0초부터 DB에 닿지 못해 쓰기 요청에 500을 돌려줍니다. /healthz만 묻는 검사는 b를 정상으로 두었고, 8초 동안 쓰기 160건 중 54건이 b에서 실패했습니다. DB까지 확인하는 /healthz/deep은 0.94초에 b를 뺐고 실패는 6건이었습니다.",
          "unhealthy_threshold가 3인데도 한 번에 빠진 이유는 Envoy 규칙에 있습니다. timeout과 연결 실패는 임계값까지 세지만, 기대한 상태 코드(기본 200)가 아닌 응답은 retriable_statuses에 넣지 않는 한 바로 unhealthy로 처리합니다.",
        ],
        note: {
          kind: "limit",
          text: "AWS Builders' Library는 의존성 헬스 체크가 [연쇄 장애](cascading-failure)를 부를 수 있다고 경고합니다. 공유 DB가 멈추면 모든 호스트가 함께 검사에 실패합니다. 그러면 로드 밸런서는 누구에게 요청을 보내야 할까요?",
        },
      },
      {
        keyword: "fail open",
        title: "모두 실패하면 모두에게 보내기",
        scene: "panic",
        body: [
          "Envoy는 건강한 호스트 비율이 panic threshold(기본 50%)보다 낮아지면 헬스 상태를 무시하고 모든 호스트에 부하를 나눕니다. panic threshold가 0이면 이 모드가 꺼지고, 모든 호스트가 unhealthy일 때 바로 503 no healthy upstream으로 답합니다. AWS의 ALB, NLB, Route 53도 모든 대상이 실패하면 모두에게 보내는 **fail open**을 지원합니다.",
          "이 장면은 세 호스트 모두 /healthz/deep으로 DB를 확인하는 상태에서 공유 DB를 SIGKILL로 멈춘 기록입니다. 읽기 요청은 DB가 필요 없습니다. Envoy의 /clusters는 0.98초에 세 호스트를 모두 unhealthy로 보였지만, 로드 밸런서는 a만 바로 뺐고 b와 c는 약 1초 뒤에 뺐습니다. Envoy는 첫 헬스 상태 변화를 바로 적용하고, 그 뒤 update_merge_window(기본 1초) 안에 생긴 변화는 모았다가 한 번에 적용합니다. panic threshold 0에서는 읽기 80건 중 19건만 성공했고, 1.94초부터는 모든 요청이 503 no healthy upstream으로 끝났습니다. 기본값 50에서는 읽기 80건이 모두 성공했고 쓰기만 실패했습니다.",
        ],
        note: {
          kind: "cost",
          text: "fail open은 정말 망가진 호스트에도 요청을 보냅니다. 헬스 체크가 실제 요청의 실패를 보지 못하는 경우도 남습니다. Envoy의 [이상치 감지](outlier-detection)는 따로 묻지 않고 실제 응답으로 나쁜 호스트를 뺍니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Health check",
        gloss:
          "A check that asks an instance's endpoint from outside at a set interval to decide whether to send it requests.",
      },
      {
        term: "Threshold",
        gloss:
          "The consecutive failures needed to take a host out and the consecutive successes needed to bring it back: unhealthy_threshold and healthy_threshold in Envoy.",
      },
      {
        term: "Flapping",
        gloss: "A host going out and coming back again and again at short intervals.",
      },
      {
        term: "Deep health check",
        gloss:
          "A health check that verifies the dependencies needed to serve requests, not only that the process answers.",
      },
      {
        term: "Fail open",
        gloss:
          "When every target fails its health check, ignoring health and sending requests to all of them.",
      },
    ],
    chapters: [
      {
        keyword: "Health check",
        title: "Ask an endpoint and take dead hosts out",
        scene: "crash",
        body: [
          "The Azure Architecture Center describes checking an application's status through endpoints that external tools access at regular intervals, with load balancers using the results to direct requests to healthy instances. That is a **health check**. Envoy's active health check sends a request to each host every interval and counts no answer within the timeout as a failure.",
          "This scene records Envoy 1.36.4 in front of hosts a, b and c, taking 20 requests per second until b was killed with SIGKILL. The health check asks /healthz every second and takes a host out after 3 failures in a row. Envoy took b out 2.96 s after the kill, and the 20 requests sent to b until then failed with 503.",
        ],
        note: {
          kind: "limit",
          text: "Taking a host out takes about the interval times the failures in a row, and requests to that host fail meanwhile. So why not take it out after a single failure?",
        },
      },
      {
        keyword: "Threshold",
        title: "Take a host out after one failure",
        scene: "threshold",
        body: [
          "In Envoy the failures in a row that take a host out are unhealthy_threshold, and the successes in a row that bring it back are healthy_threshold (the **threshold**). Recording the same kill with unhealthy_threshold 1, Envoy took b out at 0.97 s, and 6 requests failed.",
          "The cost is that a briefly slow answer takes a host out too. In this scene b serves every request fine but answers 2 of every 5 /healthz probes 0.7 s late, past the 0.5 s timeout. With thresholds of 1 and 1, Envoy took b out and back 9 times in 26 s (**flapping**), and b served 118 requests. With 3 and 2, b never went out and served 173.",
          "For instance and ip targets, the AWS Application Load Balancer defaults to a 30 s interval, a 5 s timeout, out after 2 failures in a row and back after 5 successes in a row.",
        ],
        note: {
          kind: "cost",
          text: "A lower threshold takes hosts out sooner but takes healthy ones out often. And does a 200 from /healthz mean the host can serve requests?",
        },
      },
      {
        keyword: "Deep health check",
        title: "Check the dependencies in the health check",
        scene: "deep",
        body: [
          "The AWS Builders' Library sorts health checks by depth. Liveness checks test basic connectivity and the presence of a server process, local health checks verify that the application is likely to be able to function, and dependency health checks inspect its ability to interact with adjacent systems. This entry calls a check that verifies dependencies a **deep health check**. Failures where the health check passes while requests fail are covered in [gray failure](gray-failure).",
          "In this scene b cannot reach the database from 0 s and answers writes with 500. A check that only asks /healthz kept b healthy, and 54 of 160 writes failed on b in 8 s. /healthz/deep, which also checks the database, took b out at 0.94 s with 6 failures.",
          "It went out at once even with unhealthy_threshold 3 because of an Envoy rule. Timeouts and connection failures count toward the threshold, but a response whose status is not expected (200 by default) marks the host unhealthy immediately unless it is listed in retriable_statuses.",
        ],
        note: {
          kind: "limit",
          text: "The AWS Builders' Library warns that dependency health checks can cause a [cascading failure](cascading-failure). When a shared database stops, every host fails the check together. Where should the load balancer send requests then?",
        },
      },
      {
        keyword: "Fail open",
        title: "Send to everyone when everyone fails",
        scene: "panic",
        body: [
          "When the share of healthy hosts falls below the panic threshold (50% by default), Envoy ignores health and balances across all hosts. A panic threshold of 0 turns this mode off, and with every host unhealthy Envoy answers 503 no healthy upstream at once. On AWS, ALB, NLB and Route 53 also support **fail open**, sending to every target when all of them fail.",
          "This scene records the shared database stopped with SIGKILL while all three hosts check it through /healthz/deep. Reads need no database. Envoy's /clusters showed all three hosts unhealthy at 0.98 s, but the load balancer took only a out at once and b and c about a second later. Envoy applies the first health change at once and merges the changes within update_merge_window (1 s by default) after it into one update. With a panic threshold of 0, only 19 of 80 reads succeeded, and from 1.94 s every request ended in 503 no healthy upstream. With the default of 50, all 80 reads succeeded and only writes failed.",
        ],
        note: {
          kind: "cost",
          text: "Failing open also sends requests to hosts that are truly broken. A health check can still miss failures of real requests. Envoy's [outlier detection](outlier-detection) takes bad hosts out by their real responses instead of asking separately.",
        },
      },
    ],
  },
};
