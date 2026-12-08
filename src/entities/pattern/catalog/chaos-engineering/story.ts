import type { SceneId } from "@/entities/pattern/catalog/chaos-engineering/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/chaos-engineering.tsv
// 기록한 실행: research/verify/chaos-engineering/run.sh (results.tsv, recordedRuns.ts)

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
        term: "정상 상태",
        gloss: "시스템이 정상으로 동작함을 보여 주는 측정 가능한 출력입니다.",
      },
      {
        term: "가설",
        gloss: "장애를 넣어도 정상 상태가 대조군과 실험군 모두에서 이어진다는 예측입니다.",
      },
      {
        term: "대조군",
        gloss: "실험군과 같은 조건이지만 장애를 넣지 않아 비교 기준이 되는 사용자 묶음입니다.",
      },
      {
        term: "대체 응답",
        gloss: "호출이 실패하면 캐시나 기본값 같은 미리 정한 응답을 돌려주는 패턴입니다.",
        slug: "fallback",
      },
      {
        term: "폭발 반경",
        gloss: "실험이 피해를 줄 수 있는 범위입니다. 사용자나 대상의 비율로 좁힙니다.",
      },
      {
        term: "중단 조건",
        gloss: "정상 상태 지표가 정한 선을 넘으면 실험을 스스로 멈추게 하는 조건입니다.",
      },
      {
        term: "실험 자동화",
        gloss: "실험의 실행과 분석을 자동으로 만들어 시스템이 바뀔 때마다 다시 돌리는 것입니다.",
      },
    ],
    chapters: [
      {
        keyword: "정상 상태",
        title: "장애를 넣기 전에 정상 상태 정하기",
        scene: "steady",
        body: [
          "카오스 엔지니어링은 시스템이 운영 환경의 거친 조건을 견딘다는 확신을 얻으려고 시스템에 실험하는 분야입니다. 시작은 Netflix의 __Chaos Monkey__입니다. 운영 서비스의 가상 머신 인스턴스를 무작위로 골라 종료하고, 엔지니어가 바로 대응할 수 있게 업무 시간에만 돕니다. Netflix의 Basiri 등은 이런 활동의 공통점이 운영 환경을 부수는 것보다 미묘하다고 보고, 실험의 출발점을 **정상 상태**에 둡니다.",
          "정상 상태는 시스템이 정상으로 동작함을 보여 주는 측정 가능한 출력입니다. 원칙 문서는 내부 속성 대신 처리량, 오류율, 지연 백분위 같은 출력을 보라고 합니다. Netflix는 초당 스트리밍 시작 수(SPS)를 쓰고, 이 값은 하루 동안 천천히, 예측할 수 있게 움직입니다.",
          "이 항목의 lab은 Go로 만든 checkout 서비스가 요청마다 recommendations 의존성을 부릅니다. go test 안에서 testing/synctest의 가짜 시계로 초당 요청 100개를 60초 동안 보냈습니다. 사용자 1,000명 중 해시로 고른 5%가 실험군, 다음 5%가 대조군입니다. 정상 상태는 [SLI와 SLO](sli-slo)처럼 성공률 99.5% 이상, p99 250ms 이하로 정했습니다. 장애를 넣지 않은 실행에서 두 그룹 모두 성공률 100%였고, p99는 대조군 57ms, 실험군 69ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "정상 상태를 재기만 해서는 장애를 견디는지 알 수 없습니다. 한 그룹에만 장애를 넣고 다른 그룹과 비교하면 어떨까요? 이것이 **가설**을 세운 실험입니다.",
        },
      },
      {
        keyword: "가설",
        title: "실험군에만 지연을 넣고 대조군과 비교하기",
        scene: "disproved",
        body: [
          "원칙 문서의 실험은 네 단계입니다. 정상 상태를 정의하고, 정상 상태가 **대조군**과 실험군 모두에서 이어진다는 가설을 세웁니다. 서버가 죽거나 네트워크 연결이 끊기는 것처럼 실제 사건을 반영한 변수를 넣고, 두 그룹의 정상 상태 차이를 찾아 가설을 반증하려 합니다. 정상 상태를 흔들기 어려울수록 시스템에 대한 확신이 커집니다.",
          "Basiri 등이 든 가상의 예에서 Netflix는 사용자 일부를 골라 대조군과 실험군으로 나눕니다. 실험군 사용자의 북마크 서비스 요청만 실패시키고, 일정 시간 뒤 두 그룹의 SPS를 비교합니다.",
          "lab은 실험군의 recommendations 호출에 2초 지연을 넣었습니다. checkout은 이 호출에 타임아웃이 없었고, 클라이언트는 1초에 포기했습니다. 이 시뮬레이션에서 실험군 요청 276개가 모두 실패했고 p99는 클라이언트 한도인 1,000ms였습니다. 같은 시간 대조군 300개는 모두 성공했고 p99는 57ms였습니다. 대조군이 정상 상태에 머물렀으므로 차이는 넣은 지연에서 왔고, 가설은 반증됐습니다.",
        ],
        note: {
          kind: "limit",
          text: "Go의 http.Client는 Timeout이 0이면 타임아웃이 없습니다. 약점을 찾았으면 고친 뒤 같은 실험을 다시 돌립니다. 의존성 호출에 [타임아웃](timeout)을 두고, 넘으면 **대체 응답**을 돌려주면 어떨까요?",
        },
      },
      {
        keyword: "대체 응답",
        title: "타임아웃과 대체 응답으로 고친 뒤 다시 돌리기",
        scene: "fixed",
        body: [
          "Netflix 서비스는 핵심이 아닌 서비스의 실패가 사용자 경험에 주는 영향을 줄이려고 대체 응답으로 [단계적 기능 축소](graceful-degradation)를 합니다. 개인화 콘텐츠의 대체 응답은 합리적인 기본값입니다. 북마크 서비스가 실패하면 이어 보기 대신 처음부터 재생합니다.",
          "lab의 checkout에 150ms 타임아웃을 두고, 넘거나 실패하면 인기 상품 목록을 돌려주게 고쳤습니다. 같은 실험에서 실험군 276개가 모두 성공했고 276개 모두 대체 응답이었습니다. p99는 152ms로 정상 상태 안이었고 가설이 유지됐습니다. 즉시 실패하는 오류 장애와 응답하지 않는 블랙홀 장애에서도 가설이 유지됐습니다.",
        ],
        note: {
          kind: "cost",
          text: "실험군은 개인화 추천 대신 인기 목록을 받았고, p99는 장애가 없을 때의 69ms에서 152ms로 올랐습니다. 그렇다면 고치기 전 실험에서는 사용자가 얼마나 다쳤을까요? 실험이 피해를 줄 수 있는 범위가 **폭발 반경**입니다.",
        },
      },
      {
        keyword: "폭발 반경",
        title: "장애를 일부 사용자에게만 넣어 피해 줄이기",
        scene: "radius",
        body: [
          "원칙 문서는 운영 환경 실험이 불필요한 고객 피해를 낳을 수 있다고 봅니다. 실험의 여파를 최소화하고 가두는 것은 카오스 엔지니어의 책임입니다. Basiri 등은 사건을 일부 사용자에게만 적용해 실험 범위를 줄이는 것을 위험 완화 전략으로 듭니다. Chaos Mesh는 mode: fixed-percent와 value로 대상 파드의 비율을 정하고, AWS FIS는 PERCENT(n)으로 대상 중 일부를 무작위로 고릅니다.",
          "타임아웃이 없는 checkout에서 2초 지연을 5%에 넣자 이 시뮬레이션에서 요청 6,000개 중 276개가 실패했고, 모두 실험군이었습니다. 100%에 넣자 6,000개가 모두 실패했고 비교할 대조군도 남지 않았습니다.",
          "비율만으로는 막지 못하는 경우도 있습니다. 이 시뮬레이션에서 응답하지 않는 블랙홀을 5%에 넣자 타임아웃 없는 호출이 checkout의 __작업 슬롯__ 16개를 붙잡았습니다. 대기열은 최대 5,652개까지 쌓였고 6,000개 중 5,668개가 실패했습니다. 대조군도 300개 중 282개가 실패해 판정은 판단 불가였습니다. 장애가 공유 자원으로 번지면 피해는 주입한 비율보다 넓어집니다.",
        ],
        note: {
          kind: "limit",
          text: "이 실험은 정상 상태를 크게 벗어난 채로 60초를 끝까지 돌았습니다. 정상 상태를 벗어나면 실험이 스스로 멈추게 하면 어떨까요? 이것이 **중단 조건**입니다.",
        },
      },
      {
        keyword: "중단 조건",
        title: "정상 상태를 벗어나면 자동으로 멈추기",
        scene: "abort",
        body: [
          "Chaos Mesh Workflow의 __StatusCheck__ 노드는 외부 시스템에 HTTP 요청을 보내 상태를 확인합니다. 연속 실패가 failureThreshold번에 이르면 상태 확인이 실패한 것으로 보고, abortWithStatusCheck가 true면 Workflow를 중단해 카오스 실험을 빨리 끝냅니다. AWS FIS는 CloudWatch 알람을 중단 조건으로 받습니다. 조건이 발동하면 실험을 멈추고, 멈춘 실험은 재개할 수 없습니다. FIS 문서는 중단 조건을 만들기 전에 정상 상태부터 정의하라고 합니다.",
          "lab의 모니터는 1초마다 실험군에서 끝난 요청의 성공률을 보고, 95% 아래가 3번 이어지면 주입을 멈춥니다. 1초 검사에는 끝난 실험군 요청이 없었고, 2초부터 4초까지 0/5, 0/4, 0/4로 세 번 이어져 4초에 중단했습니다. 블랙홀 장애에서 실패는 5,668개에서 15개로 줄었고 대조군은 정상 상태에 머물렀습니다. 지연 장애에서는 276개가 19개로 줄었습니다.",
        ],
        note: {
          kind: "cost",
          text: "중단 전에 보낸 요청은 그대로 실패했고, 끝난 요청이 없던 첫 검사는 정상으로 셌습니다. 중단 조건은 피해를 줄이지만 없애지는 못합니다. 시스템은 계속 바뀌는데, 한 번 통과한 실험을 어떻게 계속 믿을 수 있을까요?",
        },
      },
      {
        keyword: "실험 자동화",
        title: "실험을 코드로 두고 계속 돌리기",
        scene: "workflow",
        body: [
          "Basiri 등은 엔지니어가 서비스와 설정을 계속 바꾸므로 지난 실험 결과에 대한 확신이 시간이 지나며 줄어든다고 씁니다. 새 실험은 손으로 먼저 돌리더라도, 결국 자동화해 시스템이 바뀌는 동안 계속 다시 돌아야 합니다. Netflix는 Chaos Monkey를 평일에 계속 돌리고, Amazon EC2 리전 하나 전체의 장애를 흉내 내는 Chaos Kong은 한 달에 한 번 합니다.",
          "AWS Well-Architected의 REL12-BP04는 실험을 코드로 다루지 않는 것과 CI/CD 파이프라인 안팎에서 돌리지 않는 것을 흔한 안티 패턴으로 꼽습니다. 견뎌 낸 실험은 자동화된 회귀 테스트로 유지하라고 합니다.",
          "이 항목의 workflow.yaml은 lab의 실험을 Chaos Mesh Workflow로 옮긴 것입니다. checkout 파드 5%에서 recommendations로 가는 호출에 2초 지연을 넣고, StatusCheck가 1초마다 정상 상태 엔드포인트를 확인합니다. kubeconform v0.8.0은 Chaos Mesh v2.8.9 CRD로 만든 스키마로 이 파일을 통과시켰습니다. 필드 이름 오타, 없는 mode 값 두 가지, 문자열로 쓴 failureThreshold를 넣은 사본 네 개는 모두 거부했습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Steady state",
        gloss: "A measurable output of a system that indicates normal behavior.",
      },
      {
        term: "Hypothesis",
        gloss:
          "The prediction that the steady state continues in both the control and the experimental group while the fault is in.",
      },
      {
        term: "Control group",
        gloss:
          "Users treated like the experimental group except that they get no fault, so they are the baseline.",
      },
      {
        term: "Fallback",
        gloss:
          "A pattern that returns a prepared response, such as a cached copy or a default, when a call fails.",
        slug: "fallback",
      },
      {
        term: "Blast radius",
        gloss:
          "How far an experiment can do harm. It is narrowed by the share of users or targets it touches.",
      },
      {
        term: "Stop condition",
        gloss:
          "A condition that stops the experiment on its own when a steady-state metric crosses a set line.",
      },
      {
        term: "Continuous experiments",
        gloss:
          "Experiments whose running and analysis are automated, so they run again as the system changes.",
      },
    ],
    chapters: [
      {
        keyword: "Steady state",
        title: "Define the steady state before injecting anything",
        scene: "steady",
        body: [
          "Chaos engineering is the discipline of experimenting on a system to build confidence in its capability to withstand turbulent conditions in production. It started with Netflix's __Chaos Monkey__, which picks virtual machine instances that host production services at random and terminates them, only during working hours so engineers can respond quickly. Basiri and colleagues at Netflix saw themes in this work more subtle than breaking things in production, and start every experiment from the **steady state**.",
          "The steady state is a measurable output of a system that indicates normal behavior. The principles ask for the system's output, such as throughput, error rates and latency percentiles, rather than its internal attributes. Netflix uses stream starts per second (SPS), which varies slowly and predictably over a day.",
          "This entry's lab has a checkout service written in Go that calls a recommendations dependency for every request. Inside go test, on testing/synctest's fake clock, it sent 100 requests a second for 60 seconds. A hash picks 5% of 1,000 users for the experimental group and the next 5% for the control group. The steady state is defined like an [SLI and SLO](sli-slo): success rate at least 99.5%, p99 at most 250 ms. With no fault, both groups had a 100% success rate, and p99 was 57 ms for control and 69 ms for the experimental group.",
        ],
        note: {
          kind: "limit",
          text: "Measuring the steady state alone doesn't tell whether the system withstands a fault. What if one group gets a fault and the other is the comparison? That is an experiment built on a **hypothesis**.",
        },
      },
      {
        keyword: "Hypothesis",
        title: "Inject latency for the experimental group only and compare with control",
        scene: "disproved",
        body: [
          "An experiment in the principles has four steps. Define the steady state and hypothesize that it continues in both the **control group** and the experimental group. Introduce variables that reflect real-world events, such as servers that crash or network connections that are severed. Then try to disprove the hypothesis by looking for a difference in steady state between the groups. The harder it is to disrupt the steady state, the more confidence there is in the system.",
          "In a hypothetical example from Basiri and colleagues, Netflix picks a small share of users and divides them into a control and an experimental group. Only the experimental group's requests to the bookmark service fail, and after some time the SPS of the two groups is compared.",
          "The lab added 2 s of latency to the experimental group's recommendations calls. checkout had no timeout on that call, and the client gave up after 1 s. In this simulation all 276 experimental requests failed and p99 was the client's limit, 1,000 ms. Over the same time all 300 control requests succeeded with a p99 of 57 ms. Control stayed in the steady state, so the difference came from the injected latency, and the hypothesis was disproved.",
        ],
        note: {
          kind: "limit",
          text: "Go's http.Client has no timeout when Timeout is zero. A weakness found is fixed and the same experiment run again. What if the dependency call gets a [timeout](timeout) and returns a **fallback** past it?",
        },
      },
      {
        keyword: "Fallback",
        title: "Fix it with a timeout and a fallback, then run it again",
        scene: "fixed",
        body: [
          "Netflix services use fallbacks to ensure [graceful degradation](graceful-degradation), so failures in non-critical services have a minimal impact on the user experience. For personalized content the fallback is a reasonable default. If the bookmark service fails, the video starts from the beginning instead of resuming.",
          "The lab's checkout got a 150 ms timeout and returns a bestseller list past it or on failure. In the same experiment all 276 experimental requests succeeded, all 276 with the fallback. p99 was 152 ms, inside the steady state, and the hypothesis held. It also held with an error fault that fails at once and a blackhole fault that never answers.",
        ],
        note: {
          kind: "cost",
          text: "The experimental group got bestsellers instead of personal recommendations, and p99 rose from 69 ms with no fault to 152 ms. And before the fix, how many users did the experiment hurt? How far an experiment can do harm is its **blast radius**.",
        },
      },
      {
        keyword: "Blast radius",
        title: "Keep the harm small by injecting for a few users",
        scene: "radius",
        body: [
          "The principles note that experimenting in production can cause unnecessary customer pain, and make it the Chaos Engineer's responsibility to keep the fallout minimized and contained. Basiri and colleagues apply an event to a subset of users as a risk mitigation strategy. Chaos Mesh sets the share of target Pods with mode: fixed-percent and value, and AWS FIS picks a share of the identified targets at random with PERCENT(n).",
          "With no timeout in checkout, 2 s of latency for 5% of users failed 276 of 6,000 requests in this simulation, all in the experimental group. For 100% of users all 6,000 failed, and no control group was left to compare with.",
          "A share alone doesn't always contain it. In this simulation, with a blackhole for 5% of users, calls without a timeout held all 16 of checkout's __worker slots__. The queue peaked at 5,652 and 5,668 of 6,000 requests failed. The control group lost 282 of 300 too, so the verdict was inconclusive. When a fault spreads into a shared resource, the harm reaches beyond the injected share.",
        ],
        note: {
          kind: "limit",
          text: "This experiment ran its full 60 seconds far outside the steady state. What if the experiment stopped on its own once the steady state is gone? That is a **stop condition**.",
        },
      },
      {
        keyword: "Stop condition",
        title: "Stop on its own when the steady state is gone",
        scene: "abort",
        body: [
          "A __StatusCheck__ node in a Chaos Mesh Workflow sends HTTP requests to an external system to check its state. When failureThreshold failures come in a row the status check fails, and with abortWithStatusCheck set to true the Workflow aborts, ending the chaos experiments quickly. AWS FIS takes a CloudWatch alarm as a stop condition. When it triggers, FIS stops the experiment, and a stopped experiment can't be resumed. The FIS docs say to define the steady state first and build the stop condition from it.",
          "The lab's monitor looks at the success rate of the experimental requests that finished in the last second, and stops the injection after 3 checks in a row below 95%. The check at 1 s had no finished experimental requests; from 2 s to 4 s it saw 0/5, 0/4 and 0/4 and aborted at 4 s. With the blackhole, failures fell from 5,668 to 15, and the control group stayed in the steady state. With the latency fault, 276 fell to 19.",
        ],
        note: {
          kind: "cost",
          text: "Requests sent before the abort still failed, and the first check, with nothing finished, counted as healthy. A stop condition cuts the harm but doesn't remove it. The system keeps changing, so how does a passed experiment stay trustworthy?",
        },
      },
      {
        keyword: "Continuous experiments",
        title: "Keep the experiment as code and run it continuously",
        scene: "workflow",
        body: [
          "Basiri and colleagues write that engineers keep changing services and configuration, so confidence in past results decreases over time. A new experiment may first run by hand, but it must be automated to run over and over as the system evolves. Netflix runs Chaos Monkey continuously during weekdays and Chaos Kong, which simulates the failure of an entire Amazon EC2 region, once a month.",
          "AWS Well-Architected REL12-BP04 lists not treating experiments as code, and not running them both in the CI/CD pipeline and outside deployments, as common anti-patterns. An experiment the system withstands should be kept as an automated regression test.",
          "This entry's workflow.yaml moves the lab's experiment to a Chaos Mesh Workflow. Calls from 5% of the checkout Pods to recommendations get 2 s of latency, and a StatusCheck asks a steady-state endpoint every second. kubeconform v0.8.0 accepted the file against a schema made from the Chaos Mesh v2.8.9 CRD. It rejected all four broken copies: a misspelled field, two mode values that don't exist, and failureThreshold written as a string.",
        ],
      },
    ],
  },
};
