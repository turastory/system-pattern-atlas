import type { SceneId } from "@/entities/pattern/catalog/solid/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/solid.tsv
// 기록한 실행: research/verify/solid/run.sh (results.tsv, recordedRuns.ts)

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
        term: "단일 책임 원칙",
        gloss: "한 모듈은 한 가지 이유로만 바뀌도록 같은 이유로 바뀌는 것끼리 모읍니다.",
      },
      {
        term: "개방 폐쇄 원칙",
        gloss: "새 동작은 동작하던 코드를 고치지 않고 새 코드를 더해서 넣습니다.",
      },
      {
        term: "리스코프 치환 원칙",
        gloss:
          "상위 타입으로 쓰던 자리에 하위 타입을 넣어도 프로그램의 동작이 바뀌지 않아야 합니다.",
      },
      {
        term: "계약 테스트",
        gloss: "인터페이스가 약속하는 동작을 모든 구현에 똑같이 돌리는 테스트입니다.",
        slug: "contract-testing",
      },
      {
        term: "인터페이스 분리 원칙",
        gloss: "클라이언트가 쓰지 않는 메서드에 의존하지 않도록 인터페이스를 작게 나눕니다.",
      },
      {
        term: "의존성 역전 원칙",
        gloss: "상위 정책과 하위 세부가 모두 추상에 의존하고, 추상은 세부에 의존하지 않습니다.",
      },
    ],
    chapters: [
      {
        keyword: "단일 책임 원칙",
        title: "바뀌는 이유가 다른 코드를 나누기",
        scene: "srp",
        body: [
          "급여 계산과 회계용 CSV 보고서가 한 패키지에 있다고 합시다. 세율은 급여 담당이, 보고서 형식은 재무 담당이 바꿔 달라고 합니다. **단일 책임 원칙**은 이렇게 바뀌는 이유가 다른 코드를 나눕니다. Robert C. Martin은 클래스가 바뀌는 이유는 하나뿐이어야 하고, 책임은 곧 변경의 이유라고 정의합니다. 2020년 글에서는 같은 이유로 바뀌는 것은 모으고 다른 이유로 바뀌는 것은 나누라고 다시 적었습니다.",
          "이 항목의 실행은 Go 1.26으로 한 머신에서 돌린 로컬 실행입니다. 기록한 실행에서 CSV 구분자를 세미콜론으로 바꾸자, 합친 패키지는 payroll.go와 payroll_test.go를 고쳤고 go test가 테스트 4개를 모두 다시 돌렸습니다. 계산과 보고서를 pay와 csvreport 패키지로 나눈 쪽은 csvreport의 파일 2개만 고쳤고, pay 테스트 2개는 캐시된 결과를 썼습니다. 원천징수율을 바꾸는 변경에서는 나눈 쪽도 4개를 다시 돌렸습니다. csvreport가 pay에 의존하기 때문입니다.",
        ],
        note: {
          kind: "limit",
          text: "책임을 나눠도 새 형식을 더할 때마다 export 함수의 switch를 고쳐야 합니다. 그렇다면 동작하던 코드를 고치지 않고 형식을 더할 수는 없을까요?",
        },
      },
      {
        keyword: "개방 폐쇄 원칙",
        title: "기존 코드를 고치지 않고 새 형식을 더하기",
        scene: "ocp",
        body: [
          "Martin은 1996년 C++ Report 칼럼에서 **개방 폐쇄 원칙**을 Bertrand Meyer가 1988년에 만든 원칙으로 소개합니다. 그는 이를 소프트웨어 개체는 확장에는 열려 있고 수정에는 닫혀 있어야 한다고 풀어 쓰고, 요구가 바뀌면 동작하던 코드를 고치지 않고 새 코드를 더해 동작을 넓히라고 설명합니다. 흔한 모양은 인터페이스 뒤에 구현을 두고 이름으로 고르는 [전략](strategy)입니다.",
          "기록한 실행에서 보고서 내보내기에 TSV를 더했습니다. 형식마다 switch로 나눈 쪽은 export.go의 switch 2곳을 고쳤습니다. 형식마다 Exporter를 등록하는 쪽은 tsv.go와 테스트 파일을 더했고 기존 파일은 하나도 고치지 않았습니다. 두 쪽 모두 기존 테스트와 새 테스트가 통과했습니다.",
        ],
        note: {
          kind: "cost",
          text: "Martin도 의미 있는 프로그램은 100% 닫힐 수 없으니, 설계자가 어떤 변경에 닫을지 경험으로 골라야 한다고 적습니다. 닫는 방법은 추상화입니다. 그런데 같은 인터페이스를 구현한 새 타입이 호출자의 기대와 다르게 동작하면 어떻게 될까요?",
        },
      },
      {
        keyword: "리스코프 치환 원칙",
        title: "하위 타입이 호출자의 기대를 지키는지 계약 테스트로 확인하기",
        scene: "lsp",
        body: [
          "**리스코프 치환 원칙**은 상위 타입으로 쓰던 자리에 하위 타입을 넣어도 동작이 바뀌지 않아야 한다는 원칙입니다. Liskov와 Wing은 1994년 논문에서 상위 타입 객체에 대해 증명할 수 있는 성질은 하위 타입 객체에서도 참이어야 한다고 정의합니다. 같은 논문은 타입 검사가 프로그램이 맞다는 것의 작은 부분만 잡는다고 지적합니다. put과 get이 있는 스택과 큐는 타입 규칙으로는 서로의 하위 타입이 될 수 있지만, 스택을 기대한 프로그램은 큐로 바꾸면 제대로 동작하기 어렵습니다.",
          "기록한 실행의 Store 인터페이스는 넣은 값을 덮어쓰기 전까지 돌려준다고 약속합니다. 키를 3개까지만 두고 오래된 키를 버리는 BoundedStore도 컴파일은 통과합니다. 모든 구현에 같은 검사 4개를 돌리는 **계약 테스트**에서 MapStore는 4개를 통과했고 BoundedStore는 넣은 키 5개를 모두 유지하는 검사에서 실패했습니다. Store를 쓰는 Sessions에 사용자 5명을 로그인시키자 MapStore에서는 5명, BoundedStore에서는 3명만 세션이 남았습니다.",
        ],
        note: {
          kind: "limit",
          text: "계약을 지키려면 구현은 인터페이스의 모든 메서드를 제대로 채워야 합니다. 인터페이스가 크면 클라이언트가 부르지도 않는 메서드까지 채워야 합니다. 그렇다면 인터페이스를 클라이언트에 맞게 나누면 어떨까요?",
        },
      },
      {
        keyword: "인터페이스 분리 원칙",
        title: "클라이언트가 부르는 메서드만 담아 인터페이스 나누기",
        scene: "isp",
        body: [
          "**인터페이스 분리 원칙**은 클라이언트가 쓰지 않는 인터페이스에 의존하게 만들지 말라는 원칙입니다. Martin은 1996년 칼럼에서 응집하지 않은 큰 인터페이스를 다루며, 쓰지 않는 인터페이스에 의존하는 클라이언트는 그 인터페이스의 변경에 영향을 받는다고 설명합니다. Go의 io 패키지는 Read 하나를 감싼 Reader, Write 하나를 감싼 Writer를 두고, 둘을 묶은 ReadWriter를 따로 둡니다.",
          "기록한 실행의 Storage 인터페이스는 메서드가 8개입니다. 보고서, 업로드, 정리 클라이언트의 테스트 가짜는 각각 8개씩 24개 메서드를 적었고, 그중 19개는 부르지 않는 빈 메서드였습니다. 클라이언트마다 부르는 메서드만 담은 인터페이스로 나누자 가짜의 메서드는 5개, 빈 메서드는 0개가 됐습니다. Storage에 Compact()를 더하자 큰 인터페이스 쪽은 가짜 3개가 missing method Compact로 빌드에 실패했고, 나눈 쪽은 그대로 통과했습니다. 이 페이지의 golangci.yml에서 interfacebloat(max: 4)는 Storage를 메서드 8개로 보고했습니다.",
        ],
        note: {
          kind: "limit",
          text: "작은 인터페이스를 누가 정의하느냐가 남습니다. 청구 정책 패키지가 SMTP 패키지를 직접 import하면 정책은 메일 세부를 따라 바뀝니다. 그렇다면 정책이 필요한 추상을 직접 소유하면 어떨까요?",
        },
      },
      {
        keyword: "의존성 역전 원칙",
        title: "상위 정책이 추상을 소유하고 세부가 따르기",
        scene: "dip",
        body: [
          "**의존성 역전 원칙**은 Martin의 1996년 칼럼에서 두 문장입니다. 상위 모듈은 하위 모듈에 의존하지 말고 둘 다 추상에 의존해야 합니다. 추상은 세부에 의존하지 말고 세부가 추상에 의존해야 합니다. 그는 구조적 설계가 만드는 의존 방향을 뒤집는다는 뜻에서 역전이라고 불렀고, C의 stdio.h가 주는 장치 독립성도 그 예로 듭니다. Microsoft는 이 원칙이 [의존성 주입](dependency-injection)을 가능하게 한다고 설명하고, [클린 아키텍처](clean-architecture)의 의존 규칙도 이 원칙에 기댑니다.",
          "기록한 실행에서 청구 정책 billing이 SMTP 클라이언트 패키지를 import하자 go list -deps가 billing의 의존 패키지를 164개로 셌고, 그 안에 net/smtp와 crypto/tls가 있었습니다. 메일 서버 없이 보낸 알림은 connection refused로 실패했습니다. billing이 Notifier 인터페이스를 선언하고 SMTP 패키지가 billing을 import해 구현하자 billing의 의존 패키지는 60개였고 net/smtp는 없었습니다. billing의 테스트는 기록용 Notifier로 메일 서버 없이 통과했습니다. 이 페이지의 golangci.yml에서 depguard는 직접 import한 billing 파일을 보고했습니다.",
          "다섯 원칙은 규칙이 아니라 설계 휴리스틱입니다. Martin도 2009년 글에서 SOLID 원칙은 규칙도 법칙도 아니라고 적습니다. Microsoft는 우연히 반복되는 동작까지 묶지 말라며 잘못된 추상에 결합하는 것보다 중복이 낫다고 적습니다. 이 항목의 실행도 각 모양이 대비한 변경이 실제로 왔을 때의 차이만 보여 줍니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Single responsibility principle",
        gloss:
          "Gather what changes for the same reason, so that a module changes for one reason only.",
      },
      {
        term: "Open-closed principle",
        gloss: "Add new behaviour by adding new code, not by changing code that already works.",
      },
      {
        term: "Liskov substitution principle",
        gloss:
          "A subtype put where its supertype was used must not change how the program behaves.",
      },
      {
        term: "Contract test",
        gloss:
          "A test of what an interface promises, run the same way against every implementation.",
        slug: "contract-testing",
      },
      {
        term: "Interface segregation principle",
        gloss: "Split interfaces so that clients do not depend on methods they do not use.",
      },
      {
        term: "Dependency inversion principle",
        gloss:
          "High-level policy and low-level details both depend on abstractions; abstractions do not depend on details.",
      },
    ],
    chapters: [
      {
        keyword: "Single responsibility principle",
        title: "Separate code that changes for different reasons",
        scene: "srp",
        body: [
          "Say pay calculation and the CSV report for accounting live in one package. Payroll asks for changes to the withholding rate, finance for changes to the report format. The **single responsibility principle** separates code that changes for different reasons. Robert C. Martin states that there should never be more than one reason for a class to change, and defines a responsibility as a reason for change. In a 2020 post he put it as: gather together the things that change for the same reasons, separate things that change for different reasons.",
          "The runs in this entry are local runs on one machine with Go 1.26. In the recorded run, changing the CSV delimiter to a semicolon edited payroll.go and payroll_test.go in the single package, and go test ran all 4 tests again. With calculation and report split into pay and csvreport packages, the same change edited 2 files in csvreport only, and the 2 pay tests came from the cache. A change to the withholding rate ran all 4 again in the split shape too, because csvreport depends on pay.",
        ],
        note: {
          kind: "limit",
          text: "Even with responsibilities split, every new format means editing the switch in the export function. So can a format be added without changing code that works?",
        },
      },
      {
        keyword: "Open-closed principle",
        title: "Add a format without editing existing code",
        scene: "ocp",
        body: [
          "In a 1996 C++ Report column Martin introduces the **open-closed principle** as one Bertrand Meyer coined in 1988, and paraphrases it as: software entities should be open for extension but closed for modification. When requirements change, you extend the behaviour by adding new code, not by changing old code that already works. A common shape is a [strategy](strategy): implementations behind an interface, picked by name.",
          "In the recorded run a TSV format was added to the report export. The shape with a switch per format edited two switches in export.go. The shape that registers one Exporter per format added tsv.go and a test file and edited no existing file. Both passed the old tests and the new one.",
        ],
        note: {
          kind: "cost",
          text: "Martin also writes that no significant program can be 100% closed, so the designer must choose, from experience, the kinds of changes to close against. Closure comes from abstraction. But what if a new type implementing the same interface behaves differently from what callers expect?",
        },
      },
      {
        keyword: "Liskov substitution principle",
        title: "Check with a contract test that a subtype keeps the caller's expectations",
        scene: "lsp",
        body: [
          "The **Liskov substitution principle** says that putting a subtype where its supertype was used must not change the program's behaviour. In their 1994 paper Liskov and Wing define it as: a property provable about objects of type T should be true for objects of a subtype S. The same paper notes that type checking captures only a small part of what it means for a program to be correct. Stacks and queues with put and get could each be a legal subtype of the other under the type rules, yet a program written for a stack is unlikely to work with a queue.",
          "The Store interface in the recorded run promises to return a value until it is overwritten. A BoundedStore that keeps 3 keys and drops the oldest compiles as a Store too. In a **contract test** that runs the same 4 checks against every implementation, MapStore passed 4 and BoundedStore failed the check that keeps all 5 keys put. Logging 5 users into Sessions, a caller written against Store, left 5 sessions on MapStore and 3 on BoundedStore.",
        ],
        note: {
          kind: "limit",
          text: "To keep the contract, an implementation has to fill in every method of the interface. With a large interface that includes methods the client never calls. So what if interfaces were split to fit their clients?",
        },
      },
      {
        keyword: "Interface segregation principle",
        title: "Split interfaces down to the methods each client calls",
        scene: "isp",
        body: [
          "The **interface segregation principle** says clients should not be forced to depend upon interfaces that they do not use. In his 1996 column Martin deals with fat, non-cohesive interfaces, and explains that clients forced to depend on interfaces they don't use are subject to changes to those interfaces. Go's io package has a Reader that wraps the single Read method and a Writer that wraps Write, and a separate ReadWriter that groups the two.",
          "The Storage interface in the recorded run has 8 methods. The test fakes of the report, upload and sweep clients wrote 8 methods each, 24 in all, and 19 of them were empty stubs nobody calls. Split into interfaces with only the methods each client calls, the fakes had 5 methods and 0 stubs. When Storage gained Compact(), the fat shape failed to build with 3 fakes missing method Compact, and the split shape still passed. With this page's golangci.yml, interfacebloat (max: 4) reported Storage with 8 methods.",
        ],
        note: {
          kind: "limit",
          text: "That leaves who defines the small interfaces. If the billing policy package imports the SMTP package directly, the policy changes along with mail details. So what if the policy owned the abstraction it needs?",
        },
      },
      {
        keyword: "Dependency inversion principle",
        title: "Let the high-level policy own the abstraction",
        scene: "dip",
        body: [
          "The **dependency inversion principle** is two sentences in Martin's 1996 column. High level modules should not depend upon low level modules; both should depend upon abstractions. Abstractions should not depend upon details; details should depend upon abstractions. He calls it inversion because it turns around the dependency structure that structured methods produce, and cites the device independence of C's stdio.h as another example. Microsoft explains that the principle makes [dependency injection](dependency-injection) possible, and the dependency rule of [clean architecture](clean-architecture) relies on it.",
          "In the recorded run, with the billing policy importing the SMTP client package, go list -deps counted 164 packages under billing, net/smtp and crypto/tls among them. A reminder sent with no mail server failed with connection refused. With billing declaring a Notifier interface and the SMTP package importing billing to implement it, billing pulled in 60 packages and no net/smtp. Billing's test passed with a recording Notifier and no mail server. With this page's golangci.yml, depguard reported the billing file that imported the mail package.",
          "The five principles are design heuristics, not rules. Martin himself wrote in 2009 that the SOLID principles are not rules and not laws. Microsoft warns against binding together behaviour that only happens to repeat, and writes that duplication is always preferable to coupling to the wrong abstraction. The runs in this entry also show only the difference each shape makes once the change it prepares for arrives.",
        ],
      },
    ],
  },
};
