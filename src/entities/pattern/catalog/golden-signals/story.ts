import type { SceneId } from "@/entities/pattern/catalog/golden-signals/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/golden-signals.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/golden-signals에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, Prometheus 3.8.0, client_golang v1.25.0, nginx 1.30.8).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The view of the recorded run the chapter's animation replays. */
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
        term: "지연",
        gloss: "요청 하나를 처리하는 데 걸린 시간입니다. 평균 대신 p99 같은 백분위수로 봅니다.",
      },
      {
        term: "오류",
        gloss: "실패한 요청의 비율입니다. 500 같은 명시적 실패와 정책상 실패를 함께 셉니다.",
      },
      {
        term: "실패한 요청의 지연",
        gloss:
          "실패한 요청이 걸린 시간입니다. 성공한 요청의 지연과 나눠 봐야 빠른 실패가 지연을 낮춰 보이게 하지 않습니다.",
      },
      {
        term: "트래픽",
        gloss: "시스템에 들어오는 수요입니다. 웹 서비스라면 초당 HTTP 요청 수로 셉니다.",
      },
      {
        term: "포화도",
        gloss:
          "서비스가 얼마나 찼는지입니다. 가장 먼저 바닥나는 자원, 이 실행에서는 작업자 풀의 사용률로 봅니다.",
      },
      {
        term: "증상과 원인",
        gloss:
          "증상은 무엇이 고장 났는지, 원인은 왜 고장 났는지입니다. 사람을 부르는 알림은 증상에 겁니다.",
      },
    ],
    chapters: [
      {
        keyword: "지연",
        title: "사용자가 기다린 시간 보기",
        scene: "latency",
        body: [
          "Google SRE 책은 사용자 대면 시스템에서 지표를 넷만 잴 수 있다면 지연, 트래픽, 오류, 포화도를 재라고 합니다. 이것이 네 가지 황금 신호입니다. 첫째인 **지연**은 요청 하나를 처리하는 데 걸린 시간입니다. 평균은 느린 소수를 가리므로 [백분위수](percentiles)로 봅니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. 작업자 8개로 요청을 처리하는 Go 서비스를 nginx 뒤에 두고, 초당 100건을 보내며 장애를 하나씩 넣었습니다. Prometheus 3.8.0이 1초마다 수집했고, 신호는 10초 창으로 읽었습니다. 평소 성공한 요청의 p99는 48.2ms였습니다. 20초부터 30초 동안 요청 20%가 백엔드에서 150ms를 더 기다리자 p99는 2초 만에 임계값 100ms를 넘었고 최대 198.7ms까지 올랐습니다. 중앙값은 24.3ms로 조금만 움직였습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 구간에서 오류 비율은 0이었고 트래픽도 초당 100건 그대로였습니다. 지연은 요청이 얼마나 오래 걸렸는지만 말합니다. 요청이 빠르게 실패하면 어떻게 될까요? 실패를 따로 세는 신호가 **오류**입니다.",
        },
      },
      {
        keyword: "오류",
        title: "실패한 요청의 비율 보기",
        scene: "errors",
        body: [
          "**오류**는 실패한 요청의 비율입니다. Google SRE 책은 HTTP 500 같은 명시적 실패, 200으로 답했지만 내용이 틀린 암묵적 실패, 약속한 응답 시간을 넘긴 요청처럼 정책으로 정한 실패를 모두 오류로 셉니다. 서비스는 요청마다 상태 코드 라벨을 단 카운터를 올렸고, 5xx의 비율을 오류로 읽었습니다.",
          "70초부터 30초 동안 요청 40%가 백엔드 연결을 잃은 것처럼 곧바로 500으로 끝났습니다. 오류 비율은 2초 만에 임계값 1%를 넘었고 최대 43.7%였습니다. 성공한 요청의 p99는 최대 59.5ms로 임계값 아래였습니다. 실패한 요청은 작업자를 잡지 않아서 포화도는 오히려 27.6%에서 15.8%까지 내려갔습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 구간에서 모든 요청을 한데 모은 평균 지연은 평소 22.1ms에서 14.0ms로 내려갔습니다. 서비스가 요청의 40%를 실패하는 동안 지연 그래프는 더 좋아 보였습니다. 지연을 어떻게 재야 이 착시를 피할까요?",
        },
      },
      {
        keyword: "실패한 요청의 지연",
        title: "성공과 실패의 지연 나누기",
        scene: "split",
        body: [
          "Google SRE 책은 성공한 요청의 지연과 실패한 요청의 지연을 구별하라고 합니다. DB 연결을 잃어 생긴 500은 매우 빨리 나갈 수 있어서, 500을 전체 지연에 섞으면 계산이 틀어집니다. 반대로 느린 오류는 빠른 오류보다 더 나쁘므로, 오류를 걸러 버리지 말고 **실패한 요청의 지연**을 따로 추적하라고 합니다.",
          "서비스는 지연 히스토그램에 결과 라벨(ok, error)을 달았습니다. 오류 구간에서 전체 평균은 14.0ms, 성공한 요청만의 평균은 22.4ms, 실패한 요청의 중앙값은 1.7ms였습니다. 전체 중앙값도 15.5ms로, 성공한 요청의 21.3ms보다 낮았습니다. OpenTelemetry HTTP 지표 규약도 요청 지속 시간 히스토그램에 상태 코드와 error.type 속성을 붙여 둘을 나눌 수 있게 합니다.",
        ],
        note: {
          kind: "cost",
          text: "결과 라벨 하나로 지연 히스토그램의 시계열이 두 배가 됩니다. 여기까지는 요청 하나하나가 어땠는지를 봤습니다. 그렇다면 요청이 갑자기 많아지면 무엇이 보일까요? 수요를 재는 신호가 **트래픽**입니다.",
        },
      },
      {
        keyword: "트래픽",
        title: "들어오는 요청량 보기",
        scene: "traffic",
        body: [
          "**트래픽**은 시스템에 걸리는 수요입니다. Google SRE 책은 시스템에 맞는 높은 수준의 지표로 재라고 하고, 웹 서비스라면 대개 초당 HTTP 요청 수입니다. 이 실행에서는 요청 카운터에 rate()를 씌워 읽었습니다.",
          "120초부터 30초 동안 초당 250건을 보냈습니다. 트래픽은 4초 만에 임계값 초당 150건을 넘었습니다. 같은 구간에서 성공한 요청의 p99는 최대 71.4ms, 오류는 0이었고, 포화도는 최대 71.0%였습니다. 사용자는 아무 문제를 겪지 않았습니다.",
        ],
        note: {
          kind: "limit",
          text: "트래픽은 얼마나 많이 오는지만 말하고, 얼마나 더 받을 수 있는지는 말하지 않습니다. 초당 250건은 괜찮았지만, 이 서비스의 한계가 어디인지는 트래픽만으로 알 수 없습니다. 남은 여유를 재는 신호가 **포화도**입니다.",
        },
      },
      {
        keyword: "포화도",
        title: "얼마나 찼는지 보기",
        scene: "saturation",
        body: [
          "**포화도**는 서비스가 얼마나 찼는지입니다. Google SRE 책은 가장 먼저 바닥나는 자원을 강조해 재라고 하고, 많은 시스템은 사용률 100%에 이르기 전에 성능이 떨어지므로 사용률 목표가 꼭 필요하다고 적습니다. Prometheus 문서는 스레드 풀이라면 대기 중인 요청 수, 쓰는 스레드 수, 전체 스레드 수를 재라고 합니다. 이 서비스에서 바닥나는 자원은 작업자 8개이고, 작업자가 바쁜 시간의 비율을 포화도로 읽었습니다.",
          "170초부터 60초 동안 초당 요청을 100건에서 420건으로 늘렸습니다. 포화도는 212초에 80%를 넘었고, 성공한 요청의 p99는 그보다 12초 늦은 224초에 100ms를 넘었습니다. 그 뒤 대기 요청은 최대 335건, p99는 최대 1,593.7ms까지 올랐습니다. 서버가 센 트래픽은 초당 358.2건에서 더 오르지 않았지만, 부하 생성기는 초당 417건까지 보냈습니다. 서버의 요청 카운터는 끝난 요청만 셉니다.",
        ],
        note: {
          kind: "cost",
          text: "포화도는 서비스가 무엇에 막히는지 알아야 잴 수 있습니다. 이 서비스는 작업자 풀을 직접 계측했습니다. Google SRE 책은 지연이 오르는 것이 포화의 앞선 신호인 경우가 많다며, 짧은 창의 p99를 그 신호로 듭니다. 네 신호는 각자 다른 장애를 잡았습니다. 그렇다면 어떤 신호에 사람을 부를까요?",
        },
      },
      {
        keyword: "증상과 원인",
        title: "증상에 알리고 원인으로 찾기",
        scene: "matrix",
        body: [
          "Google SRE 책은 모니터링이 두 질문에 답해야 한다고 합니다. 무엇이 고장 났는지(증상)와 왜 고장 났는지(원인)입니다. 이것이 **증상과 원인**의 구분입니다. 사람을 부르는 알림은 주로 증상에 걸고, 원인을 가리키는 지표는 디버깅을 돕는 데 씁니다. Prometheus 문서도 지연과 오류율은 스택의 가능한 높은 곳에서 알리고, 용량에 가까워진 것은 당장 사용자에게 영향이 없는 경우로 나눕니다.",
          "이 실행의 처음 세 장애에서는 지연, 오류, 트래픽이 각각 하나씩만 임계값을 넘었습니다. 점진 증가에서는 트래픽이 16초, 포화도가 42초, 지연이 54초에 넘었습니다. 장애 밖 구간에서 임계값을 넘은 점은 네 신호 모두 0개였습니다. 이 항목의 규칙 파일은 증상인 지연과 오류에는 사람을 부르고, 트래픽과 포화도에는 티켓을 겁니다. 요청을 받는 서비스만 본다면 [RED 방법](red-method)이 같은 세 신호를 쓰고, 자원마다 보려면 [USE 방법](use-method)이 있습니다. 서버에 닿지 않은 요청은 안에서 잰 신호에 보이지 않으므로 [블랙박스 모니터링](black-box-monitoring)으로 밖에서 잽니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Latency",
        gloss:
          "The time it takes to service a request, read as a percentile such as p99, not a mean.",
      },
      {
        term: "Errors",
        gloss:
          "The rate of requests that fail, explicitly such as with a 500, implicitly, or by policy.",
      },
      {
        term: "Error latency",
        gloss:
          "How long failed requests took. Kept apart from successful requests so fast failures do not make latency look better.",
      },
      {
        term: "Traffic",
        gloss:
          "How much demand is placed on the system; for a web service, HTTP requests per second.",
      },
      {
        term: "Saturation",
        gloss:
          "How full the service is, measured on its most constrained resource, here the worker pool's utilization.",
      },
      {
        term: "Symptoms and causes",
        gloss:
          "A symptom is what is broken, a cause is why. Alerts that page a person go on symptoms.",
      },
    ],
    chapters: [
      {
        keyword: "Latency",
        title: "Watch how long users wait",
        scene: "latency",
        body: [
          "The Google SRE book says that if you can only measure four metrics of your user-facing system, focus on latency, traffic, errors and saturation: the four golden signals. The first, **latency**, is the time it takes to service a request. A mean hides the slow few, so you read it as a [percentile](percentiles).",
          "This scene is a local run recorded on one machine. A Go service that serves requests on 8 workers sat behind nginx and got 100 requests per second while incidents came one at a time. Prometheus 3.8.0 scraped it every second, and every signal was read over a 10 s window. The p99 of successful requests was 48.2 ms at rest. From 20 s for 30 s, 20% of requests waited 150 ms more on the backend: the p99 crossed the 100 ms threshold within 2 s and peaked at 198.7 ms. The median moved only to 24.3 ms.",
        ],
        note: {
          kind: "limit",
          text: "Meanwhile the error ratio stayed 0 and traffic stayed at 100 requests per second. Latency only says how long requests took. What if requests fail fast instead? The signal that counts failures is **errors**.",
        },
      },
      {
        keyword: "Errors",
        title: "Watch the share of failed requests",
        scene: "errors",
        body: [
          "**Errors** are the rate of requests that fail. The Google SRE book counts explicit failures such as HTTP 500s, implicit ones such as a 200 with the wrong content, and failures by policy, such as any request over a committed response time. The service counted every request with its status code as a label, and the share of 5xx was read as the error ratio.",
          "From 70 s for 30 s, 40% of requests ended at once with a 500, as if the backend connection were lost. The error ratio crossed the 1% threshold within 2 s and peaked at 43.7%. The p99 of successful requests peaked at 59.5 ms, under its threshold. Failed requests took no worker, so saturation even fell from 27.6% to 15.8%.",
        ],
        note: {
          kind: "limit",
          text: "Over this window the mean latency of all requests together fell from 22.1 ms at rest to 14.0 ms. While the service failed 40% of its requests, the latency graph looked better. How should latency be measured to avoid that?",
        },
      },
      {
        keyword: "Error latency",
        title: "Split latency into successes and failures",
        scene: "split",
        body: [
          "The Google SRE book says to distinguish between the latency of successful requests and the latency of failed requests. A 500 triggered by a lost database connection might be served very quickly, so factoring 500s into overall latency gives misleading calculations. A slow error is even worse than a fast one, so it says to track **error latency** rather than filter errors out.",
          "The service put an outcome label (ok, error) on its latency histogram. Over the error window the mean of all requests was 14.0 ms, the mean of successful requests 22.4 ms and the median of failed requests 1.7 ms. The overall median, 15.5 ms, was also below the successful median of 21.3 ms. The OpenTelemetry HTTP metric conventions put the status code and error.type on the request duration histogram, so the two can be told apart.",
        ],
        note: {
          kind: "cost",
          text: "One outcome label doubles the latency histogram's series. So far the signals looked at how each request went. What shows when requests suddenly multiply? The signal for demand is **traffic**.",
        },
      },
      {
        keyword: "Traffic",
        title: "Watch the demand coming in",
        scene: "traffic",
        body: [
          "**Traffic** is how much demand is placed on the system. The Google SRE book says to measure it in a high-level, system-specific metric; for a web service that is usually HTTP requests per second. This run read it with rate() over the request counter.",
          "From 120 s for 30 s the load was 250 requests per second. Traffic crossed its threshold of 150 per second within 4 s. In the same window the p99 of successful requests peaked at 71.4 ms, there were no errors, and saturation peaked at 71.0%. Users saw no problem.",
        ],
        note: {
          kind: "limit",
          text: "Traffic says how much comes in, not how much more the service can take. 250 per second was fine, but where this service's limit lies is not in the traffic figure. The signal for the room left is **saturation**.",
        },
      },
      {
        keyword: "Saturation",
        title: "Watch how full the service is",
        scene: "saturation",
        body: [
          "**Saturation** is how full the service is. The Google SRE book says to emphasize the resources that are most constrained, and notes that many systems degrade in performance before they reach 100% utilization, so a utilization target is essential. The Prometheus docs list, for a thread pool, the number of queued requests, the threads in use and the total threads. This service runs out of its 8 workers first, and the share of worker time in use was read as saturation.",
          "From 170 s for 60 s the load climbed from 100 to 420 requests per second. Saturation crossed 80% at 212 s, and the p99 of successful requests crossed 100 ms 12 s later, at 224 s. After that, up to 335 requests queued and the p99 peaked at 1,593.7 ms. The traffic the server counted stopped rising at 358.2 per second while the load generator sent up to 417 per second: the server's request counter counts only finished requests.",
        ],
        note: {
          kind: "cost",
          text: "Saturation can only be measured once you know what the service runs out of; this service instrumented its worker pool. The Google SRE book adds that latency increases are often a leading indicator of saturation, and names the p99 over a small window as that signal. Each of the four signals caught a different incident. Which should page a person?",
        },
      },
      {
        keyword: "Symptoms and causes",
        title: "Page on symptoms, debug with causes",
        scene: "matrix",
        body: [
          "The Google SRE book says monitoring should answer two questions: what is broken (the symptom) and why (the cause). That is the split between **symptoms and causes**. Paging focuses on symptoms, and cause-oriented metrics serve as aids to debugging. The Prometheus docs likewise say to alert on high latency and error rates as high up in the stack as possible, and treat being close to capacity as having no immediate user impact.",
          "In this run's first three incidents, latency, errors and traffic each crossed alone. In the ramp, traffic crossed after 16 s, saturation after 42 s and latency after 54 s. Outside the incidents no signal crossed its threshold once. This entry's rule file pages on latency and errors, the symptoms, and opens a ticket for traffic and saturation. For services that take requests, the [RED method](red-method) uses the same three request signals; for each resource there is the [USE method](use-method). Requests that never reach the server are invisible to signals measured inside, so [black-box monitoring](black-box-monitoring) measures from outside.",
        ],
      },
    ],
  },
};
