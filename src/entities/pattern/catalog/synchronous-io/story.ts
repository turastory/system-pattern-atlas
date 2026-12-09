import type { SceneId } from "@/entities/pattern/catalog/synchronous-io/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/synchronous-io.tsv
// 스레드 풀 수치는 snippets/synchronous-io/threads.ts 모델의 출력이고, Go 스레드 수는
// research/verify/synchronous-io에서 한 머신으로 기록한 로컬 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The scene the chapter's animation plays. */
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
        term: "동기 I/O",
        gloss: "I/O가 끝날 때까지 호출한 스레드를 막아 두는 방식입니다.",
      },
      {
        term: "스레드 풀 고갈",
        gloss:
          "정해진 수의 스레드가 모두 다른 요청을 붙잡고 있어 새 요청이 스레드를 받지 못하는 상태입니다.",
      },
      {
        term: "비동기 I/O",
        gloss: "I/O를 시작한 뒤 스레드를 돌려주고, I/O가 끝나면 이어서 처리하는 방식입니다.",
      },
      {
        term: "가상 스레드",
        gloss:
          "Java 런타임이 관리하는 가벼운 스레드입니다. 블로킹 I/O를 부르면 런타임이 멈춰 두고 OS 스레드를 다른 일에 씁니다.",
      },
      {
        term: "런타임 폴러",
        gloss:
          "Go 런타임에 들어 있는 I/O 대기 장치입니다. net과 os 패키지의 I/O가 고루틴만 막고 OS 스레드는 막지 않게 합니다.",
      },
      {
        term: "동시성 제한",
        gloss: "한 의존성으로 동시에 나가는 호출 수에 상한을 두는 일입니다.",
      },
    ],
    chapters: [
      {
        keyword: "동기 I/O",
        title: "I/O가 끝날 때까지 스레드를 붙잡기",
        scene: "hold",
        body: [
          "Azure 아키텍처 센터는 I/O가 끝날 때까지 호출한 스레드를 막는 **동기 I/O**를 성능과 수직 확장성을 해치는 안티패턴으로 듭니다. 막힌 스레드는 대기 상태로 들어가 그동안 쓸모 있는 일을 하지 못합니다. DB 읽기와 쓰기, 웹 서비스 호출, 큐 메시지 주고받기, 로컬 파일 읽기와 쓰기가 모두 해당합니다. 가장 직관적인 방법처럼 보이고, 라이브러리가 동기 메서드만 주기도 하며, 동기 I/O 호출 하나가 호출 사슬 전체를 막을 수 있다고 설명합니다. 이름이 비슷한 [동기 호출 사슬](synchronous-chain)은 서비스 간 호출 구조의 문제입니다.",
          "이 항목의 모델은 요청마다 CPU 5ms와 2초짜리 I/O 호출 하나를 씁니다. 2초는 Azure 예시가 동기 I/O를 흉내 내려고 넣은 sleep 길이이고, CPU 5ms는 이 시뮬레이션에서 정한 값입니다. 동기 I/O에서 요청은 스레드를 2,005ms 쥐고, 그중 CPU를 쓰는 시간은 5ms입니다.",
        ],
        note: {
          kind: "limit",
          text: "스레드 하나가 2초에 요청 하나밖에 받지 못합니다. 스레드 수가 정해진 풀이라면 요청이 늘 때 어떻게 될까요?",
        },
      },
      {
        keyword: "스레드 풀 고갈",
        title: "도착이 스레드를 넘어서면 줄 서고 타임아웃 나기",
        scene: "exhaust",
        body: [
          "Azure 예시에서 IIS는 들어온 요청을 큐에 넣었다가 ASP.NET 스레드 풀의 스레드에 넘깁니다. 작업마다 동기 I/O를 하니 부하가 늘면 결국 모든 스레드가 할당돼 막히고, 이후 요청은 큐에서 기다리다 큐가 길어지면 타임아웃 납니다. 사용자는 응답 없는 앱과 타임아웃, HTTP 500을 보고, 서버는 큐가 넘쳐 HTTP 503을 냅니다. Apache Tomcat도 비동기가 아닌 요청마다 스레드 하나를 요청이 끝날 때까지 쓰고, maxThreads의 기본값은 200입니다. 스레드가 모자라면 maxConnections까지 연결을 받아 두고, 그 뒤로는 OS 큐(acceptCount)가 차면 연결이 거절되거나 타임아웃 날 수 있습니다. 이렇게 스레드가 모두 묶인 상태가 **스레드 풀 고갈**입니다.",
          "이 시뮬레이션은 Tomcat 기본값인 스레드 200개에 1분 동안 무작위로 요청을 보냅니다. 초당 80건이 오면 평균 157.02개의 스레드가 쥐어져 있었고, 거의 모두 I/O를 기다리는 중이었습니다. 도착률에 요청당 쥐는 시간을 곱한 값에 가깝고, [리틀의 법칙](littles-law)이 말하는 관계입니다. 초당 150건이 오면 200개가 모두 찼고 대기 요청이 최대 2,983건까지 쌓였습니다. 호출자가 10초 뒤 포기한다고 정하면(이 시뮬레이션에서 정한 값) 8,983건 중 6,383건이 타임아웃 났고 응답 중앙값은 16,523ms였습니다. 서버는 포기한 요청도 끝까지 처리하느라 제때 답한 요청은 초당 43.33건에 그쳤습니다.",
        ],
        note: {
          kind: "limit",
          text: "CPU는 거의 놀고 있는데 스레드가 모자랍니다. 그렇다면 기다리는 동안 스레드를 돌려주면 어떨까요?",
        },
      },
      {
        keyword: "비동기 I/O",
        title: "기다리는 동안 스레드를 돌려주기",
        scene: "async",
        body: [
          "Azure의 해결책은 동기 I/O를 **비동기 I/O**로 바꾸는 것입니다. 스레드가 막히지 않고 다른 일을 할 수 있어 자원을 더 잘 쓰고, 갑자기 몰리는 요청을 처리할 때 특히 효율적이라고 합니다. C#의 await는 비동기 작업이 도는 동안 제어를 호출한 쪽에 돌려주고, 그 뒤의 코드는 작업이 끝나면 이어서 실행됩니다. 동기 메서드를 Task.Run으로 감싼 비동기 래퍼는 호출한 스레드의 응답성은 높여도 스레드를 하나 더 쓰고 동기화 부담이 붙어 자원을 더 쓴다고 경고합니다.",
          "이 시뮬레이션에서 같은 초당 150건을 I/O 동안 스레드를 돌려주며 처리하자 쥔 스레드는 평균 0.74개, 최대 9개였고 8,983건 모두 2,005ms에 답했습니다. Azure 예시에서도 비동기 버전은 같은 시간 동안 처리량이 10배 가까이 늘었고, 평균 응답 시간은 앞선 테스트의 약 25분의 1로 비교적 일정했습니다.",
        ],
        note: {
          kind: "cost",
          text: "스레드가 풀리면 병목이 다른 곳으로 옮겨 갑니다. Azure는 더 많은 동시 요청이 공유 자원에 몰려 자원 고갈이나 스로틀링이 생길 수 있다고 경고합니다. 그런데 코드를 모두 비동기로 바꾸지 않고 런타임이 대신 기다려 줄 수는 없을까요?",
        },
      },
      {
        keyword: "가상 스레드",
        title: "런타임이 대신 기다리기: 가상 스레드와 고루틴",
        scene: "go",
        body: [
          "Java 21 문서에 따르면 **가상 스레드**에서 블로킹 I/O를 부르면 Java 런타임이 그 가상 스레드를 멈춰 두고, 연결된 OS 스레드는 다른 가상 스레드를 돌립니다. 스레드 하나가 요청 하나를 맡는 서버의 처리량을 높이지만 지연을 줄이지는 않습니다. Java 21에서는 synchronized 블록 안이나 native 메서드에서 가상 스레드가 OS 스레드에 고정돼 블로킹 동안 OS 스레드를 막습니다. JDK 24부터는 synchronized가 더는 가상 스레드를 고정하지 않고(JEP 491), native 메서드는 여전히 고정합니다. Spring Boot에서는 spring.threads.virtual.enabled(기본값 false)로 켜고, 켜면 server.tomcat.threads.max는 효과가 없습니다.",
          "Go는 처음부터 이렇게 동작합니다. net과 os 패키지는 런타임에 들어 있는 **런타임 폴러**를 써서 I/O가 OS 스레드가 아니라 고루틴만 막게 합니다. 그래서 Go에서 net/http를 동기로 부르는 코드는 이 안티패턴이 아닙니다. 다른 작업과 함께 쓰던 머신 한 대의 로컬 실행(Go 1.26, GOMAXPROCS 4)에서 HTTP 호출 100개를 동시에 붙잡아 두자 기다리는 고루틴은 511개였고 OS 스레드는 5개에서 7개가 됐습니다. 폴러가 다루지 않는 블로킹 파이프에서 고루틴 50개가 read(2)에 막히자 OS 스레드는 7개에서 52개로 늘었습니다. 시스템 호출에서 막힌 스레드는 GOMAXPROCS 한도에 들어가지 않고 수에 제한도 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "고루틴이 가볍다고 기다림이 공짜는 아닙니다. Go 서비스는 스레드 풀 대신 무엇을 봐야 할까요?",
        },
      },
      {
        keyword: "동시성 제한",
        title: "Go 서비스가 대신 볼 것과 동기로 충분한 경우",
        scene: "limits",
        body: [
          "첫째, 시스템 호출이나 cgo에서 막힌 고루틴은 OS 스레드를 하나씩 붙잡습니다. runtime/debug의 SetMaxThreads 기본값은 10,000이고, 이를 넘으면 프로그램이 죽습니다. runtime/metrics의 /sched/threads/total:threads와 /sched/goroutines/not-in-go:goroutines로 이 수를 볼 수 있습니다. 둘째, 막힘이 사라진 만큼 동시 호출이 의존성에 몰립니다. 의존성 호출에는 **동시성 제한**을 둡니다. Oracle 문서도 가상 스레드에서 서비스 접근의 동시성을 제한하려면 스레드 풀 대신 Semaphore를 쓰라고 합니다. 셋째, 응답하지 않는 의존성을 기다리는 호출에는 [타임아웃](no-timeout)을 둡니다.",
          "동기 I/O가 늘 문제는 아닙니다. Azure는 짧고 경합이 적은 I/O, 예를 들어 SSD의 작은 파일 읽기는 동기가 더 빠를 수 있지만 그런 경우는 드물다고 합니다. Node.js는 이벤트 루프 하나에서 JavaScript를 돌리고, 문서는 동기 fs, crypto, zlib, child_process API가 스크립트 편의를 위한 것이지 서버용이 아니라고 합니다. 이 시뮬레이션에서도 초당 80건에서는 동기와 비동기 모두 모든 요청에 2,005ms로 답했습니다. 찾을 때는 Azure가 권하는 대로 요청 큐 길이와 막힌 작업자 스레드를 보고, 요청 흐름 추적이나 스레드 프로파일링으로 막히는 호출을 찾습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Synchronous I/O",
        gloss: "Blocking the calling thread while the I/O completes.",
      },
      {
        term: "Thread pool exhaustion",
        gloss:
          "Every thread of a fixed pool is held by some request, so a new request cannot get one.",
      },
      {
        term: "Asynchronous I/O",
        gloss:
          "Starting the I/O, giving the thread back, and continuing the work when the I/O completes.",
      },
      {
        term: "Virtual threads",
        gloss:
          "Lightweight threads managed by the Java runtime, which suspends one that calls blocking I/O and uses its OS thread for other work.",
      },
      {
        term: "Runtime poller",
        gloss:
          "The I/O waiting built into the Go runtime that lets I/O in the net and os packages block only a goroutine, not an OS thread.",
      },
      {
        term: "Concurrency limit",
        gloss: "An upper bound on calls in flight to one dependency at the same time.",
      },
    ],
    chapters: [
      {
        keyword: "Synchronous I/O",
        title: "Hold the thread until the I/O completes",
        scene: "hold",
        body: [
          "The Azure Architecture Center lists **synchronous I/O**, blocking the calling thread while the I/O completes, as an antipattern that can reduce performance and affect vertical scalability. The blocked thread enters a wait state and cannot do useful work in that interval. Reading or writing a database, calling a web service, posting or retrieving queue messages and reading or writing a local file all count. It appears to be the most intuitive way, a library may offer only synchronous methods, and a single synchronous I/O call can block an entire call chain. The similarly named [synchronous call chain](synchronous-chain) is a problem of how services call each other.",
          "This entry's model gives each request 5 ms of CPU and one 2-second I/O call. Two seconds is the sleep the Azure sample uses to simulate synchronous I/O; the 5 ms of CPU is set by this simulation. With synchronous I/O a request holds its thread for 2,005 ms, of which 5 ms use the CPU.",
        ],
        note: {
          kind: "limit",
          text: "One thread takes one request per two seconds. With a fixed pool of threads, what happens as requests grow?",
        },
      },
      {
        keyword: "Thread pool exhaustion",
        title: "Queues and timeouts once arrivals outrun the threads",
        scene: "exhaust",
        body: [
          "In the Azure example, IIS queues incoming requests and hands them to a thread in the ASP.NET thread pool. Because each operation performs I/O synchronously, as the workload increases all of the threads are eventually allocated and blocked; further requests wait in the queue, and as it grows they start to time out. Users see an unresponsive application, timeouts and HTTP 500 errors; the server's growing request queue shows as HTTP 503. Apache Tomcat likewise uses one thread for the duration of each non-asynchronous request, with maxThreads defaulting to 200. Beyond that it accepts connections up to maxConnections, and once the operating system's queue (acceptCount) fills, connections may be refused or time out. All threads tied up this way is **thread pool exhaustion**.",
          "This simulation sends requests at random for one minute to 200 threads, Tomcat's default. At 80 arrivals per second a mean of 157.02 threads were held, almost all of them waiting on I/O. That is close to the arrival rate times the time each request holds a thread, the relation [Little's law](littles-law) states. At 150 per second all 200 were taken and up to 2,983 requests queued. With callers giving up after 10 seconds (a value this simulation sets), 6,383 of 8,983 requests timed out and the median response was 16,523 ms. The server still finished the abandoned requests, so only 43.33 requests per second were answered in time.",
        ],
        note: {
          kind: "limit",
          text: "The CPU is almost idle while threads run out. So why not give the thread back while it waits?",
        },
      },
      {
        keyword: "Asynchronous I/O",
        title: "Give the thread back while waiting",
        scene: "async",
        body: [
          "Azure's fix is to replace synchronous I/O with **asynchronous I/O**. The thread is freed to do meaningful work rather than block, which improves the use of compute resources and is particularly efficient for an unexpected surge in requests. In C#, await returns control to the caller while the operation runs, and the code after it runs as a continuation when the operation completes. Azure warns that an asynchronous wrapper around a synchronous method with Task.Run may improve responsiveness on the calling thread but consumes more resources, with an extra thread and synchronization overhead.",
          "In this simulation, the same 150 requests per second handled with the thread given back during the I/O held a mean of 0.74 threads and at most 9, and all 8,983 requests were answered in 2,005 ms. In the Azure example the asynchronous version handled a nearly tenfold increase in throughput over the same duration, with an average response time relatively constant and about 25 times smaller than before.",
        ],
        note: {
          kind: "cost",
          text: "Freed threads move the bottleneck elsewhere. Azure warns that more concurrent requests reach shared resources, which can lead to resource starvation or throttling. But could the runtime do the waiting, without rewriting every call as asynchronous?",
        },
      },
      {
        keyword: "Virtual threads",
        title: "Let the runtime wait: virtual threads and goroutines",
        scene: "go",
        body: [
          "According to the Java 21 documentation, when code running in one of the **virtual threads** calls a blocking I/O operation, the Java runtime suspends the virtual thread and its OS thread is free to run other virtual threads. That raises the throughput, not the latency, of servers written in the thread-per-request style. In Java 21, inside a synchronized block or a native method the virtual thread is pinned to its OS thread and blocks it during the operation. From JDK 24, synchronized no longer pins virtual threads (JEP 491), while native methods still do. Spring Boot turns them on with spring.threads.virtual.enabled (default false), and server.tomcat.threads.max then has no effect.",
          "Go works this way from the start. The net and os packages use the **runtime poller** built into the runtime, so I/O blocks only a goroutine, not an OS thread. Calling net/http synchronously in Go is therefore not this antipattern. In a local run on one machine that other work was also using (Go 1.26, GOMAXPROCS 4), holding 100 HTTP calls open at once left 511 goroutines waiting, and OS threads went from 5 to 7. With 50 goroutines blocked in read(2) on blocking pipes, which the poller does not handle, OS threads went from 7 to 52. Threads blocked in system calls do not count against the GOMAXPROCS limit, and there is no limit on their number.",
        ],
        note: {
          kind: "limit",
          text: "Goroutines are cheap, but waiting is not free. What should a Go service watch instead of a thread pool?",
        },
      },
      {
        keyword: "Concurrency limit",
        title: "What a Go service watches, and when synchronous is fine",
        scene: "limits",
        body: [
          "First, a goroutine blocked in a system call or cgo holds an OS thread. runtime/debug's SetMaxThreads starts at 10,000, and a program that uses more crashes. runtime/metrics shows the count as /sched/threads/total:threads and /sched/goroutines/not-in-go:goroutines. Second, with the blocking gone, concurrent calls pile onto dependencies, so calls to a dependency get a **concurrency limit**. Oracle's documentation likewise says to limit concurrent access to a service from virtual threads with a Semaphore, not a thread pool. Third, a call to a dependency that may never answer gets a [timeout](no-timeout).",
          "Synchronous I/O is not always a problem. Azure says short-lived I/O unlikely to cause contention, such as reading small files on an SSD, might be faster synchronously, though such cases are rare. Node.js runs JavaScript on one Event Loop, and its documentation says the synchronous fs, crypto, zlib and child_process APIs are for scripting convenience, not for use in a server. In this simulation, at 80 requests per second both synchronous and asynchronous I/O answered every request in 2,005 ms. To find it, follow Azure: watch the request queue length and blocked worker threads, and trace requests or profile threads to find the blocking calls.",
        ],
      },
    ],
  },
};
