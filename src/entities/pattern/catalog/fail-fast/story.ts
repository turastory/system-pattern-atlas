import type { SceneId } from "@/entities/pattern/catalog/fail-fast/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/fail-fast.tsv
// 기록한 실행: research/verify/fail-fast/run.sh (results.tsv, recordedRuns.ts)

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
        term: "느린 실패",
        gloss:
          "오류가 난 뒤에도 프로그램이 계속 돌다가 나중에 엉뚱한 곳에서 이상하게 실패하는 것입니다.",
      },
      {
        term: "빠른 실패",
        gloss: "문제가 생기면 그 자리에서 즉시, 눈에 띄게 실패하게 만드는 설계 원칙입니다.",
      },
      {
        term: "막다른 스택 트레이스",
        gloss:
          "실패한 줄은 가리키지만 원인이 된 코드는 담고 있지 않아 원인으로 이어지지 않는 스택 트레이스입니다.",
      },
      {
        term: "어서션",
        gloss: "조건을 확인하고 조건이 맞지 않으면 실패하는 작은 코드입니다.",
      },
      {
        term: "errcheck",
        gloss: "Go 코드에서 확인하지 않은 오류 반환값을 찾는 린터입니다.",
      },
      {
        term: "전역 오류 처리기",
        gloss:
          "예상하지 못한 예외를 한곳에서 받아 개발자에게 알리고 프로그램을 계속 돌게 하는 처리기입니다.",
      },
      {
        term: "대체 응답",
        gloss: "호출이 실패하면 캐시나 기본값 같은 미리 정한 응답을 돌려주는 패턴입니다.",
        slug: "fallback",
      },
    ],
    chapters: [
      {
        keyword: "느린 실패",
        title: "잘못된 설정으로도 일단 띄우기",
        scene: "lazy",
        body: [
          "서비스가 설정 값을 읽을 때 가장 쉬운 길은 값을 그대로 들고 시작하는 것입니다. 값이 틀렸는지는 그 값을 처음 쓰는 요청이 알게 됩니다. Jim Shore는 문제를 자동으로 우회하며 계속 도는 방식을 **느린 실패**라고 부릅니다. 프로그램은 오류 직후에도 잘 돌다가 나중에 이상한 방식으로 실패합니다.",
          "이 항목의 기록은 Go로 만든 작은 shop 서비스를 REFUND_WEBHOOK_URL=hooks.example.com/refund로 띄웠습니다. 스킴이 빠진 값입니다. 서비스는 /healthz에 200을 돌려줬고, 트레이스 1초에 요청 하나씩 600개를 보내자 주문 591개가 성공했습니다. 환불 요청 9개는 모두 실패했고, 첫 실패는 52번째 요청이었습니다.",
        ],
        note: {
          kind: "limit",
          text: '실패 메시지는 Post "hooks.example.com/refund": unsupported protocol scheme ""였고, 어느 환경 변수가 틀렸는지는 적혀 있지 않았습니다. 그렇다면 요청을 받기 전에 설정을 검사하면 어떨까요? 이것이 **빠른 실패**입니다.',
        },
      },
      {
        keyword: "빠른 실패",
        title: "시작할 때 설정을 검사하고 바로 종료하기",
        scene: "startup",
        body: [
          "**빠른 실패**는 문제가 생기면 즉시, 눈에 띄게 실패합니다. Shore는 이것이 소프트웨어를 약하게 만들 것처럼 들리지만, 버그를 찾고 고치기 쉬워져 실제로는 더 견고해진다고 씁니다. 그의 예에서 설정 파일의 오타를 기본값 10으로 덮으면 고객이 쓸 때 원인 모를 느려짐이 됩니다. 빠르게 실패하면 속성 이름과 설정 파일 경로를 적은 오류로 바로 멈춥니다.",
          "lab의 shop -check는 시작할 때 값을 검사하고, 틀리면 표준 오류에 이유를 쓴 뒤 os.Exit(1)로 끝납니다. 기록한 실행에서 프로세스는 포트를 열지 않고 종료 코드 1로 끝났고, 메시지는 REFUND_WEBHOOK_URL을 가리켰습니다. 종료까지는 기기 한 대에서 잰 5회 중앙값 13ms였고, 실행마다 달라집니다. Go의 url.Parse만으로는 막지 못했습니다. 문서대로 스킴 없는 호스트와 경로를 오류 없이 받았고, scheme과 host는 빈 값이었습니다.",
          "Kubernetes 문서는 애플리케이션 실행 설정 오류와 [레디니스 프로브](liveness-readiness) 실패를 Deployment 롤아웃이 멈추는 원인으로 듭니다. 문서의 예는 앱이 시작하다 죽는 경우가 아니라, 이미지 이름을 잘못 적어 새 파드가 이미지를 받지 못한 경우입니다. 이때 컨트롤러는 새 ReplicaSet을 더 늘리지 않았고, 기존 파드 3개는 계속 Running이었습니다. progressDeadlineSeconds(기본 600초)를 넘기면 Progressing 조건의 이유가 ProgressDeadlineExceeded가 되고, kubectl rollout status는 0이 아닌 종료 코드를 돌려줍니다.",
        ],
        note: {
          kind: "limit",
          text: "검사는 검사한 것만 막습니다. 숫자로는 읽히지만 뜻이 틀린 값이 들어오면 어디서 실패할까요?",
        },
      },
      {
        keyword: "막다른 스택 트레이스",
        title: "고장 난 값이 여러 층을 지나 터지는 문제",
        scene: "propagate",
        body: [
          "lab의 주문 처리는 config, pricing, invoice, tax 네 층을 지납니다. DISCOUNT_RATE는 0.15처럼 비율로 써야 하는데, 15%를 뜻하는 15가 들어왔습니다. config는 숫자인지만 확인했고 pricing은 가격에 (1 - 15)를 곱해 음수 가격을 만들었습니다. invoice는 음수 합계를 tax에 넘겼고, tax는 합계를 10만 원 단위 구간표의 인덱스로 쓰다가 첫 주문에서 panic했습니다.",
          "panic 메시지는 runtime error: index out of range [-1]이었습니다. 그때 스택에 있던 lab 함수는 tax.For와 invoice.Build뿐입니다. 값을 읽은 config와 음수를 만든 pricing은 이미 반환해 스택에 없었습니다. 이렇게 실패한 줄만 가리키고 원인으로 이어지지 않는 것이 **막다른 스택 트레이스**입니다. Shore는 스택 트레이스가 이렇게 막다른 길로 이어지는 일이 느리게 실패하도록 짠 코드에서 흔하다고 씁니다.",
          "구간이 0 아래로 내려가지 않게 고정하는 방어 코드를 넣으면 panic은 사라집니다. 기록한 실행에서 주문 100개가 오류 없이 모두 청구됐고, 100개 모두 합계가 음수였습니다. 가장 낮은 합계는 -3,570,000원이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "panic은 원인에서 멀고, 방어 코드는 실패를 아예 감춥니다. 값이 처음 들어오는 경계에서 확인하면 어떨까요? Shore는 이 검사를 **어서션**이라고 부릅니다.",
        },
      },
      {
        keyword: "어서션",
        title: "값이 들어오는 경계에서 검사하기",
        scene: "guard",
        body: [
          "**어서션**은 조건을 확인하고 맞지 않으면 실패하는 작은 코드입니다. Shore는 어서션이 시스템의 이음매에서 빛난다고 보고, 메서드 하나의 정확성은 테스트로 확인하라고 합니다. 그의 경험칙은 매개변수를 인스턴스 변수에 저장할 때 null이 아닌지 확인하는 것입니다. 저장된 값은 도움 없이는 빠르게 실패하지 않기 때문입니다.",
          'lab에서 할인율을 읽는 곳에 0 이상 1 미만이라는 조건을 넣었습니다. 기록한 실행에서 청구는 0건이었고, 오류 메시지는 DISCOUNT_RATE="15"와 기대한 형식을 적었습니다. Shore는 어서션 메시지가 조건을 되풀이하지 말고, 키와 설정 파일처럼 디버거 없이 고칠 수 있는 맥락을 담아야 한다고 씁니다.',
          "어서션을 둘 곳은 주석에서도 찾을 수 있습니다. Shore는 코드가 어떻게 동작하거나 불려야 하는지 가정을 적은 주석을 보면, 그것을 어서션으로 바꿀 수 있는지 생각하라고 합니다.",
        ],
        note: {
          kind: "cost",
          text: "Shore는 모든 변수 대입 뒤에 null 검사를 넣으면 코드가 쓸모없는 어서션에 묻힌다고 경고합니다. 검사를 넣어도 남는 구멍이 있습니다. 함수가 돌려준 오류를 호출한 쪽이 버리면 어떻게 될까요?",
        },
      },
      {
        keyword: "errcheck",
        title: "버려진 오류를 린터로 찾기",
        scene: "errcheck",
        body: [
          "Go는 오류를 반환값으로 돌려줍니다. 받은 쪽이 _에 담거나 반환값을 무시하면 실패는 그 자리에서 사라지고 느린 실패가 됩니다. golangci-lint의 **errcheck**는 확인하지 않은 오류를 찾는 린터이고, 문서는 확인하지 않은 오류가 경우에 따라 심각한 버그가 될 수 있다고 적습니다.",
          "lab의 한 패키지는 설정을 읽으며 오류를 모두 버립니다. golangci-lint 2.15.0에서 이 항목의 설정(check-blank, check-type-assertions)은 6건을 보고했습니다. 같은 패키지에 errcheck 기본 설정은 json.Unmarshal과 os.Setenv 2건만 보고했습니다. 기본값은 _ 대입과 타입 단언을 보고하지 않습니다. 오류를 돌려주게 고친 패키지는 0건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "오류를 모두 드러내면 다음 질문이 남습니다. 어떤 오류든 프로세스를 멈춰야 할까요?",
        },
      },
      {
        keyword: "전역 오류 처리기",
        title: "없어도 되는 의존성 때문에 멈추지 않기",
        scene: "optional",
        body: [
          "Shore도 설정 파일 오타 하나로 배포된 프로그램이 죽기를 바라지 않습니다. 그는 현장에서 어서션을 끄지 말라고 하면서도 크래시는 결코 적절하지 않다고 씁니다. 중간 지점은 **전역 오류 처리기**입니다. 예상하지 못한 예외를 받아 개발자에게 알리고, 배치 시스템이라면 관리자를 호출한 뒤 다음 트랜잭션을 계속합니다. 다른 곳의 catch-all 처리기는 예외가 전역 처리기에 닿지 못하게 막으니 피하라고 합니다.",
          "lab에서는 지표를 보내는 exporter를 트레이스 120초부터 300초까지 닫았습니다. exporter를 필수로 두면 실패한 flush에서 서비스가 멈춥니다. 재시작은 10초마다 시도하는 모델로 두었고, exporter에 연결하지 못하는 동안은 실패합니다. 이 시뮬레이션에서 600개 요청 중 420개에 응답해 70.0%였습니다. 선택으로 두면 실패한 flush 18번을 세고 지표를 버린 채 600개 모두에 응답했습니다. 연결 실패는 두 경우 모두 실제 연결 시도에서 나온 connect: connection refused였습니다.",
          "지표처럼 없어도 요청을 처리할 수 있는 의존성은 실패를 기록하고 **대체 응답**이나 [단계적 기능 축소](graceful-degradation)로 넘깁니다. 상태가 깨졌을 수 있는 실패는 다릅니다. Node.js 문서는 uncaughtException 뒤에 정상 동작을 이어 가는 것은 안전하지 않다고 적고, 이 이벤트는 자원을 정리하고 프로세스를 끝내는 데 쓰라고 합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Failing slowly",
        gloss:
          "The program keeps working right after an error and then fails in strange ways later, somewhere else.",
      },
      {
        term: "Fail fast",
        gloss: "A design principle: when a problem occurs, fail immediately and visibly.",
      },
      {
        term: "Dead-end stack trace",
        gloss:
          "A stack trace that points at the failing line but doesn't contain the code that caused it, so it doesn't lead to the cause.",
      },
      {
        term: "Assertion",
        gloss: "A tiny piece of code that checks a condition and fails if the condition isn't met.",
      },
      {
        term: "errcheck",
        gloss: "A linter that finds unchecked error return values in Go code.",
      },
      {
        term: "Global exception handler",
        gloss:
          "A handler that catches unexpected exceptions in one place, brings them to the developers' attention and keeps the program running.",
      },
      {
        term: "Fallback",
        gloss:
          "When a call fails, return a response chosen in advance, such as a cached or default value.",
        slug: "fallback",
      },
    ],
    chapters: [
      {
        keyword: "Failing slowly",
        title: "Start with a bad setting anyway",
        scene: "lazy",
        body: [
          "The easiest way for a service to read a setting is to take the value as it is and start. Whether it is wrong is found out by the first request that uses it. Jim Shore calls working around problems automatically **failing slowly**: the program continues working right after an error but fails in strange ways later on.",
          "The recorded runs for this entry started a small Go shop service with REFUND_WEBHOOK_URL=hooks.example.com/refund, a value with no scheme. The service answered /healthz with 200, and of 600 requests, one per trace second, 591 orders succeeded. All 9 refund requests failed, the first of them at request 52.",
        ],
        note: {
          kind: "limit",
          text: 'The failure read Post "hooks.example.com/refund": unsupported protocol scheme "", which doesn\'t say which environment variable was wrong. What if the settings were checked before any request? That is **fail fast**.',
        },
      },
      {
        keyword: "Fail fast",
        title: "Check the settings at start-up and exit",
        scene: "startup",
        body: [
          "A system that **fails fast** fails immediately and visibly when a problem occurs. Shore writes that this sounds like it would make software more fragile, but it makes it more robust, because bugs are easier to find and fix. In his example, a typo in a configuration file covered by a default of 10 turns into mysterious slowdowns once customers use the software. Failing fast stops at once with an error naming the property and the configuration file path.",
          "The lab's shop -check checks the value at start-up and, if it is wrong, writes the reason to standard error and ends with os.Exit(1). In the recorded run the process never opened a port, exited with code 1, and the message named REFUND_WEBHOOK_URL. It exited in 13 ms, the median of 5 runs on one machine; the time varies from run to run. Go's url.Parse alone didn't catch it: as its docs say, it accepted a host and path without a scheme with no error, leaving scheme and host empty.",
          "The Kubernetes docs list application runtime misconfiguration and [readiness probe](liveness-readiness) failures among the reasons a Deployment rollout gets stuck. The docs' example is not an app crashing at start-up but a mistyped image name, so the new Pod can't pull its image. There the controller stopped scaling up the new ReplicaSet and the 3 old Pods kept Running. Past progressDeadlineSeconds (600 by default) the Progressing condition gets reason ProgressDeadlineExceeded, and kubectl rollout status returns a non-zero exit code.",
        ],
        note: {
          kind: "limit",
          text: "A check only stops what it checks. Where does a value fail when it reads as a number but means the wrong thing?",
        },
      },
      {
        keyword: "Dead-end stack trace",
        title: "A bad value travels through layers before it breaks",
        scene: "propagate",
        body: [
          "The lab's order code passes through four layers: config, pricing, invoice and tax. DISCOUNT_RATE should be a fraction such as 0.15, but 15, meaning 15%, came in. config checked only that it was a number, and pricing multiplied the price by (1 - 15), making it negative. invoice passed the negative subtotal to tax, which used it as an index into a table of 100,000-won bands and panicked on the first order.",
          "The panic read runtime error: index out of range [-1]. The only lab functions on the stack were tax.For and invoice.Build. config, which read the value, and pricing, which made the negative price, had already returned. A trace that points at the failing line but not at the cause is a **dead-end stack trace**. Shore writes that a stack trace leading to a dead end like this is typical of code designed to fail slowly.",
          "A defensive clamp that keeps the band from going below 0 removes the panic. In the recorded run all 100 orders were billed with no error, and all 100 had a negative total. The lowest was -3,570,000 won.",
        ],
        note: {
          kind: "limit",
          text: "The panic is far from the cause, and the defensive code hides the failure entirely. What if the value were checked at the boundary where it enters? Shore calls that check an **assertion**.",
        },
      },
      {
        keyword: "Assertion",
        title: "Check the value where it enters",
        scene: "guard",
        body: [
          "An **assertion** is a tiny piece of code that checks a condition and fails if it isn't met. Shore says assertions shine in the seams of the system, and that tests are the better way to ensure a single method is correct. His rule of thumb is to assert that a parameter is not null when assigning it to an instance variable, because the program won't fail fast there without help.",
          'The lab put a condition, at least 0 and below 1, where the discount rate is read. In the recorded run 0 orders were billed, and the error named DISCOUNT_RATE="15" and the expected form. Shore writes that an assertion message shouldn\'t repeat the condition but should put the error in context, such as the key and the config file, enough to fix it without a debugger.',
          "Comments also show where assertions belong. Shore suggests that when you see a comment documenting an assumption about how code works or should be called, you think about turning it into an assertion.",
        ],
        note: {
          kind: "cost",
          text: "Shore warns that an assertion after every assignment would drown the code in useless assertions. Even with checks in place, a gap remains. What if the caller throws away the error a function returned?",
        },
      },
      {
        keyword: "errcheck",
        title: "Find dropped errors with a linter",
        scene: "errcheck",
        body: [
          "Go returns errors as values. When the caller assigns one to _ or ignores the return value, the failure disappears on the spot and becomes a slow failure. golangci-lint's **errcheck** is a linter for unchecked errors, and its docs note that these unchecked errors can be critical bugs in some cases.",
          "One lab package reads its settings and drops every error. With golangci-lint 2.15.0, this entry's config (check-blank, check-type-assertions) reported 6 issues. errcheck's default settings reported only 2 on the same package, json.Unmarshal and os.Setenv, because by default they don't report _ assignments or type assertions. The package rewritten to return its errors had 0.",
        ],
        note: {
          kind: "limit",
          text: "Once every error is visible, a question remains. Should every error stop the process?",
        },
      },
      {
        keyword: "Global exception handler",
        title: "Don't stop for a dependency you can do without",
        scene: "optional",
        body: [
          "Shore doesn't want deployed software to crash over a typo in a configuration file either. He says not to disable assertions in the field, and also that a crash is never appropriate. The middle ground is a **global exception handler** that catches unexpected exceptions and brings them to the developers' attention; a batch system might page a system administrator and continue with the next transaction. He says to avoid catch-all handlers elsewhere, because they keep exceptions from reaching the global handler.",
          "The lab closed the metrics exporter from trace second 120 to 300. With the exporter required, the service stops at the failed flush. Restarts are modelled as one try every 10 seconds, and they fail while the exporter can't be reached. In this simulation it answered 420 of 600 requests, 70.0%. With the exporter optional, it counted 18 failed flushes, dropped the metrics and answered all 600. Both saw connect: connection refused from real connection attempts.",
          "A dependency such as metrics, without which requests can still be served, logs the failure and moves on to a **fallback** or [graceful degradation](graceful-degradation). A failure that may have left the state broken is different. The Node.js docs say it is not safe to resume normal operation after 'uncaughtException', and that the event is for cleaning up resources before shutting down the process.",
        ],
      },
    ],
  },
};
