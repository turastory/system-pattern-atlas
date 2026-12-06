import type { SceneId } from "@/entities/pattern/catalog/structured-logging/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/structured-logging.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/structured-logging에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM, golang:1.26 컨테이너의 Go, 호스트의 grep과 jq).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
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
        term: "평문 로그",
        gloss: "사람이 읽을 문장을 일정한 구조 없이 한 줄씩 남긴 로그입니다.",
      },
      {
        term: "로그 인젝션",
        gloss:
          "신뢰할 수 없는 입력이 로그 메시지에 들어가 가짜 항목을 만들거나 해석을 바꾸는 일입니다.",
      },
      {
        term: "구조화 로그",
        gloss: "정해진 스키마의 필드로 남겨 기계가 파싱, 필터, 집계할 수 있는 로그입니다.",
      },
      {
        term: "로깅 비용",
        gloss: "로그 호출 하나가 값을 포맷하고 쓰는 데 드는 CPU 시간과 할당입니다.",
      },
      {
        term: "request_id 전파",
        gloss:
          "요청마다 만든 ID를 헤더로 다음 서비스에 넘겨, 모든 서비스가 같은 ID를 로그에 남기게 하는 방법입니다.",
      },
      {
        term: "스키마",
        gloss: "어떤 필드를 어떤 이름과 타입으로 남길지 정한 약속입니다.",
      },
    ],
    chapters: [
      {
        keyword: "평문 로그",
        title: "printf로 문장을 남기고 grep으로 찾기",
        scene: "grep",
        body: [
          "가장 단순한 로그는 **평문 로그**입니다. log.Printf로 사람이 읽을 문장을 한 줄씩 남기고, 필요할 때 grep으로 찾습니다. OpenTelemetry는 일정한 구조를 따르지 않는 로그를 비구조화 로그라고 부릅니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. 10분 동안의 요청 60,000개를 log.Printf로 남기고, 마지막 1분 동안 /checkout에서 5xx를 받은 사용자를 물었습니다. 생성기가 아는 정답은 49명입니다. 시각, 경로, 'returned 5'로 거른 grep은 29명을 찾았고, 22명을 놓쳤고, 2명을 잘못 짚었습니다. 놓친 22명은 다른 개발자가 쓴 timeout 경로의 문장 'checkout timed out for u0170 after 2000ms, sent 504'에만 남아 있었습니다. 잘못 짚은 u0901은 누군가의 검색어 안에 있던 글자였습니다. 줄 처음부터 형식을 맞춘 정규식은 u0901을 걸렀지만 여전히 22명을 놓쳤고 u0666 하나를 잘못 짚었습니다.",
        ],
        note: {
          kind: "limit",
          text: "grep은 글자를 맞출 뿐 어디까지가 사용자 입력인지 모릅니다. 그렇다면 u0666은 어디서 왔을까요? 검색어 하나가 로그에 가짜 줄을 만들었습니다. 이것이 **로그 인젝션**입니다.",
        },
      },
      {
        keyword: "로그 인젝션",
        title: "사용자 입력이 만든 가짜 줄",
        scene: "inject",
        body: [
          "OWASP는 신뢰할 수 없는 데이터가 로그 메시지에 들어가는 것을 **로그 인젝션**이라 부르고, 비구조화 텍스트 로그는 CR, LF 문자로 가짜 항목을 넣을 수 있다고 설명합니다. CWE-117은 이를 로그 위조라고도 부르며, 공격자가 로그에 거짓 항목을 넣을 수 있다고 적습니다.",
          "이 실행에서 10:09:30의 검색어는 'x' 뒤에 줄바꿈과 '2026-12-06T10:09:41.500Z POST /checkout from u0666 returned 503 in 9ms'를 담았습니다. printf.log에서 이 요청은 두 줄이 되어 파일이 60,001줄이었고, 둘째 줄은 진짜 5xx 줄과 형식이 같았습니다. slog JSONHandler는 같은 검색어를 q 필드 안에 \\n으로 적어 json.log는 60,000줄 그대로였습니다. jq로 보면 u0666이 5xx를 받은 줄은 0개입니다.",
        ],
        note: {
          kind: "limit",
          text: "OWASP는 값을 출력 형식에 맞게 인코딩하고 JSON 같은 구조화 형식을 쓰라고 권합니다. 문장 안에 값을 끼워 넣는 대신 값을 필드로 넘기면 어떨까요? 이것이 **구조화 로그**입니다.",
        },
      },
      {
        keyword: "구조화 로그",
        title: "값을 필드로 남기고 필드로 묻기",
        scene: "json",
        body: [
          "**구조화 로그**는 정해진 스키마의 필드로 남긴 로그입니다. Go 블로그는 키와 값의 쌍으로 남긴 로그를 빠르고 믿을 수 있게 파싱, 필터, 검색, 분석할 수 있다고 설명하고, Go 1.21은 __log/slog__로 구조화 로깅을 표준 라이브러리에 넣었습니다. __TextHandler__는 key=value 쌍을, __JSONHandler__는 호출마다 JSON 객체 한 줄을 씁니다.",
          "같은 질문을 json.log에 jq로 물었습니다. time, route, status 필드로 거르자 49명을 놓침과 오검출 없이 찾았고, 같은 조건을 건 Vector filter 설정도 49명을 냈습니다. key=value 형식인 text.log도 grep으로 읽으면 필드 경계를 모릅니다. 따옴표 안의 검색어 'route=/checkout status=503 user_id=u0777'이 걸려 51명이 나왔고 그중 2명이 틀렸습니다. key=value 줄은 grep이 아니라 파서로 읽어야 합니다.",
        ],
        note: {
          kind: "cost",
          text: "줄마다 필드 이름이 들어가 이벤트당 크기가 printf 73.6바이트에서 slog JSON 154.5바이트로 커졌습니다. 이 호스트에서 jq는 143ms, 줄 처음부터 맞춘 grep은 45.3ms 걸렸습니다. 쓰는 쪽은 어떨까요? 로그 한 줄의 **로깅 비용**을 재 보았습니다.",
        },
      },
      {
        keyword: "로깅 비용",
        title: "로그 한 줄의 비용 재기",
        scene: "cost",
        body: [
          "필드 5개를 남기는 호출 하나를 go test -bench로 쟀습니다. 바이트를 버리는 writer에 썼으므로 포맷과 할당만 잰 값입니다. 이 머신에서 log.Printf는 204.3ns, slog 텍스트는 792.5ns, slog JSON은 729.7ns, LogAttrs로 넘긴 slog JSON은 718.6ns였고 모두 할당이 0번이었습니다. Info 레벨 로거에서 Debug를 부르면 핸들러의 Enabled가 거절해 5.54ns였습니다. 값은 한 번의 로컬 실행에서 다섯 번 잰 중앙값입니다. slog 세 방식은 회마다 100ns 넘게 흔들려 범위가 서로 겹쳤으므로, 텍스트와 JSON의 차이는 이 실행으로 가릴 수 없습니다.",
          "slog 문서는 가장 효율적인 출력에 Logger.LogAttrs를 쓰라고 하지만, 필드 5개인 이 측정에서는 차이가 작았습니다. 같은 문서는 로그 이벤트가 버려져도 호출 인자는 항상 계산된다고 적습니다. zap은 자체 벤치마크에서 메시지와 필드 10개를 남길 때 zap이 656ns, slog LogAttrs가 2479ns였다고 밝히며 벤치마크는 가려 들으라고 덧붙입니다.",
        ],
        note: {
          kind: "cost",
          text: "로그 한 줄에도 CPU 시간이 들고, 꺼진 레벨이라도 인자를 만드는 비용은 남습니다. 이제 한 서비스의 로그는 필드로 물을 수 있습니다. 요청이 서비스 두 개를 지나면 두 로그를 어떻게 이을까요? 그 방법이 **request_id 전파**입니다.",
        },
      },
      {
        keyword: "request_id 전파",
        title: "request_id로 두 서비스 로그 잇기",
        scene: "join",
        body: [
          "**request_id 전파**는 첫 서비스가 요청마다 ID를 만들어 X-Request-ID 헤더로 다음 서비스에 넘기고, 모든 서비스가 같은 ID를 request_id 필드에 남기는 방법입니다. 이 실행은 두 프로세스로 띄운 gateway와 orders에 checkout 요청 400개를 20개씩 동시에 보냈습니다. orders는 사용자 20명 중 1명꼴로 503을 냈고, gateway는 502로 답했습니다.",
          "실패한 gateway 줄 18개는 request_id가 같은 orders 줄을 각각 정확히 1개 찾았고, 그 줄에 원인 'stock lock timeout'이 있었습니다. ID 없이 시간이 겹치는 orders 요청을 찾으면 실패 한 건에 후보가 23개에서 56개, 중앙값 38개였고, 후보가 하나뿐인 실패는 없었습니다. Stripe는 요청마다 서비스마다 핵심 값을 한 줄에 모으는 canonical log line을 쓰고, 이 줄로 쿼리와 집계를 더 빨리 쓰고 돌린다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "필드로 잇는 방법은 모든 줄이 같은 이름을 쓸 때만 동작합니다. 한 경로가 user_id 대신 userId라고 쓰면 어떻게 될까요? 필드 이름에도 **스키마**가 필요합니다.",
        },
      },
      {
        keyword: "스키마",
        title: "필드 이름 맞추기",
        scene: "drift",
        body: [
          "OpenTelemetry는 로그를 구조화 로그로 만드는 것이 안정된 **스키마**라고 설명하고, 키와 값이 있어도 내보내는 쪽마다 스키마가 보장되지 않으면 반구조화 로그라고 부릅니다. 이 실행의 json-drift.log는 timeout 경로만 user_id, route, status 대신 userId, path, code를 썼습니다. 같은 jq는 27명을 찾고 22명을 놓쳤습니다. 그 경로의 46줄에 user_id가 없었고, 오류 없이 답만 줄었습니다.",
          "OpenTelemetry의 __semantic conventions__는 여러 종류의 연산과 데이터에 공통 이름을 정하고, 코드베이스, 라이브러리, 플랫폼에 걸쳐 같은 이름 체계를 쓰는 데서 가치가 나온다고 설명합니다. Kubernetes 1.19는 klog에 InfoS와 ErrorS를 넣어 메시지와 키, 값을 나눠 남기게 했습니다. OpenTelemetry는 로그 레코드에 TraceId와 SpanId를 넣어 로그와 트레이스를 잇습니다. 그 연결은 [로그, 지표, 트레이스](three-pillars)에서 다룹니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Unstructured log",
        gloss: "Sentences for people, one per line, with no consistent structure.",
      },
      {
        term: "Log injection",
        gloss:
          "Untrusted input in a log message that adds a false entry or changes how an entry is parsed.",
      },
      {
        term: "Structured log",
        gloss:
          "A log written as fields with a defined schema, so machines can parse, filter and aggregate it.",
      },
      {
        term: "Logging cost",
        gloss:
          "The CPU time and allocations one log call spends formatting and writing its values.",
      },
      {
        term: "Request ID propagation",
        gloss:
          "Passing an ID made per request to the next service in a header, so every service logs the same ID.",
      },
      {
        term: "Schema",
        gloss: "The agreement on which fields to log, under which names and types.",
      },
    ],
    chapters: [
      {
        keyword: "Unstructured log",
        title: "Write sentences with printf, search with grep",
        scene: "grep",
        body: [
          "The simplest log is an **unstructured log**: log.Printf writes a sentence for people, one line at a time, and grep finds it later. OpenTelemetry calls logs that don't follow a consistent structure unstructured logs.",
          "This scene is a local run recorded on one machine. 60,000 requests over ten minutes were logged with log.Printf, and the question was which users got a 5xx on /checkout in the last minute. The generator knows the answer: 49 users. A grep on the time, the path and 'returned 5' found 29, missed 22 and named 2 wrongly. The 22 it missed appear only in the sentence another developer wrote for the timeout path, 'checkout timed out for u0170 after 2000ms, sent 504'. The wrong u0901 was text inside someone's search query. A regex anchored to the start of the line dropped u0901 but still missed 22 and named u0666 wrongly.",
        ],
        note: {
          kind: "limit",
          text: "grep matches characters; it doesn't know where user input begins. So where did u0666 come from? One search query wrote a false line into the log. That is **log injection**.",
        },
      },
      {
        keyword: "Log injection",
        title: "A false line written by user input",
        scene: "inject",
        body: [
          "OWASP calls it **log injection** when an application includes untrusted data in a log message, and explains that unstructured text logs are susceptible to entry injection through CR or LF characters. CWE-117 also names it log forging: an attacker may be able to insert false entries into the log.",
          "In this run the search query at 10:09:30 held 'x', a newline and '2026-12-06T10:09:41.500Z POST /checkout from u0666 returned 503 in 9ms'. In printf.log that request became two lines, so the file had 60,001, and the second looks exactly like a real 5xx line. slog's JSONHandler wrote the same query inside the q field with \\n, so json.log kept its 60,000 lines. jq shows no line in which u0666 got a 5xx.",
        ],
        note: {
          kind: "limit",
          text: "OWASP advises encoding data correctly for the logged format and using structured formats such as JSON. What if the values went in as fields instead of into a sentence? That is a **structured log**.",
        },
      },
      {
        keyword: "Structured log",
        title: "Log values as fields, ask by field",
        scene: "json",
        body: [
          "A **structured log** is written as fields with a defined schema. The Go blog explains that structured logs use key-value pairs so they can be parsed, filtered, searched and analyzed quickly and reliably, and Go 1.21 brought structured logging into the standard library with __log/slog__. __TextHandler__ writes key=value pairs; __JSONHandler__ writes one JSON object per call.",
          "The same question went to json.log through jq. Filtering on the time, route and status fields found the 49 users with nothing missed or wrong, and a Vector filter with the same condition gave the same 49. text.log is key=value pairs, yet grep still can't see field boundaries: the quoted search query 'route=/checkout status=503 user_id=u0777' matched, giving 51 users, 2 of them wrong. key=value lines need a parser, not grep.",
        ],
        note: {
          kind: "cost",
          text: "Every line carries its field names, so the size per event grew from 73.6 bytes with printf to 154.5 bytes with slog JSON. On this host jq took 143 ms and the anchored grep 45.3 ms. And the writing side? Next is the **logging cost** of one line.",
        },
      },
      {
        keyword: "Logging cost",
        title: "Measure what one log line costs",
        scene: "cost",
        body: [
          "One call with five fields was measured with go test -bench, writing to a writer that drops the bytes, so the numbers cover formatting and allocation only. On this machine log.Printf took 204.3 ns, slog text 792.5 ns, slog JSON 729.7 ns and slog JSON through LogAttrs 718.6 ns, all with zero allocations. A Debug call on an Info-level logger took 5.54 ns, as the handler's Enabled declined it. Each value is the median of five passes in one local run. The three slog variants each moved by more than 100 ns between passes and their ranges overlapped, so this run can't separate text from JSON.",
          "The slog docs say to use Logger.LogAttrs for the most efficient log output; with five fields the difference here was small. The same docs note that the arguments to a log call are always evaluated, even if the log event is discarded. zap reports from its own benchmarks that logging a message and 10 fields took 656 ns with zap and 2479 ns with slog LogAttrs, and adds that benchmarks should be taken with a grain of salt.",
        ],
        note: {
          kind: "cost",
          text: "A log line costs CPU time, and building its arguments costs even when the level is off. One service's log can now be queried by field. When a request crosses two services, how do their logs join up? Through **request ID propagation**.",
        },
      },
      {
        keyword: "Request ID propagation",
        title: "Join two services' logs by request_id",
        scene: "join",
        body: [
          "With **request ID propagation**, the first service makes an ID per request and passes it to the next in the X-Request-ID header, and every service logs that ID in a request_id field. This run started a gateway and an orders service as two processes and sent 400 checkout requests, 20 at a time. orders answered 503 for about one user in twenty, and the gateway answered 502.",
          "Each of the 18 failed gateway lines found exactly one orders line with its request_id, and that line held the cause, 'stock lock timeout'. Without the ID, looking for orders requests that overlapped in time gave 23 to 56 candidates per failure, 38 at the median, and no failure had a single candidate. Stripe emits a canonical log line per request per service that collects its key telemetry, and says this makes queries and aggregations faster to write and faster to run.",
        ],
        note: {
          kind: "limit",
          text: "Joining by field works only when every line uses the same names. What if one path writes userId instead of user_id? Field names need a **schema** too.",
        },
      },
      {
        keyword: "Schema",
        title: "Agree on field names",
        scene: "drift",
        body: [
          "OpenTelemetry explains that what makes a log structured is the presence of a stable **schema**, and calls logs with key/value pairs but no stable schema across emitters semistructured. In this run's json-drift.log only the timeout path wrote userId, path and code instead of user_id, route and status. The same jq found 27 users and missed 22: the path's 46 lines had no user_id, and the answer shrank without any error.",
          "OpenTelemetry's __semantic conventions__ specify common names for different kinds of operations and data, and their value comes from a common naming scheme standardized across a codebase, libraries and platforms. Kubernetes 1.19 added InfoS and ErrorS to klog, which log a message apart from its keys and values. OpenTelemetry includes TraceId and SpanId in log records to join logs to traces. That link is the subject of [Logs, Metrics, Traces](three-pillars).",
        ],
      },
    ],
  },
};
