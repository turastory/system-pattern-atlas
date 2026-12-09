import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/synchronous-io.tsv
// 스레드 풀 수치는 snippets/synchronous-io/threads.ts 모델의 출력이고, Go 스레드 수는
// research/verify/synchronous-io의 로컬 실행입니다(evidence/verify/synchronous-io).
export const guide: PatternGuide = {
  whenToUse: [
    "요청 큐가 길어지고 HTTP 503이나 타임아웃이 날 때. Azure 아키텍처 센터는 스레드가 빌 때까지 요청이 막혀 큐가 지나치게 길어지고 HTTP 503이 나는 것을 증상으로 듭니다. 사용자 쪽에서는 앱이 주기적으로 응답하지 않거나 타임아웃과 HTTP 500으로 실패합니다.",
    "CPU는 남는데 작업자 스레드가 모두 차 있을 때. Azure는 막힌 작업자 스레드가 처리량을 제한하는지 운영 시스템에서 보라고 합니다. 이 시뮬레이션에서 초당 150건이 오자 스레드 200개가 모두 찼지만, 같은 부하를 비동기로 돌리면 쥔 스레드는 평균 0.74개였습니다.",
    "스레드 하나가 요청 하나를 맡는 서버에서 느린 의존성을 부를 때. Apache Tomcat은 비동기가 아닌 요청마다 요청이 끝날 때까지 스레드 하나를 쓰고, maxThreads 기본값은 200입니다. Spring Boot의 server.tomcat.threads.max 기본값도 200입니다.",
    "동기 메서드만 있는 라이브러리를 요청 경로에서 부를 때. Azure는 라이브러리가 동기 메서드만 주거나 내부에서 동기 I/O를 하는 경우를 흔한 원인으로 들고, 동기 I/O 호출 하나가 호출 사슬 전체를 막을 수 있다고 합니다.",
  ],
  whenNotToUse: [
    "짧고 경합이 적은 I/O일 때. Azure는 SSD의 작은 파일 읽기처럼 짧고 경합이 적은 I/O는 다른 스레드로 넘기고 동기화하는 부담 때문에 동기가 더 빠를 수 있다고 합니다. 그런 경우는 드물고 대부분의 I/O는 비동기로 하라고 덧붙입니다.",
    "Go에서 네트워크 I/O를 기다릴 때. Go의 net과 os 패키지는 런타임 폴러를 써서 I/O가 고루틴만 막고 OS 스레드는 막지 않습니다. 이 항목의 로컬 실행에서 HTTP 호출 100개를 동시에 붙잡아도 OS 스레드는 5개에서 7개가 됐습니다.",
    "부하가 스레드 수에 한참 못 미칠 때. 이 시뮬레이션에서 초당 80건에서는 동기와 비동기 모두 모든 요청에 2,005ms로 답했습니다. 다만 쥔 스레드는 평균 157.02개로 200개 한도에 가까웠습니다.",
    "서버가 아닌 스크립트일 때. Node.js 문서는 동기 fs, crypto, zlib, child_process API가 스크립트 편의를 위한 것이고 서버에서 쓰기 위한 것이 아니라고 합니다.",
  ],
  cases: [
    {
      title: "Azure 아키텍처 센터: 동기 GetUserProfile",
      scenario:
        "비동기로 바꾸자 같은 시간 동안 처리량이 10배 가까이 늘었습니다. ASP.NET 앱의 동기 메서드가 2초 sleep으로 I/O를 흉내 냈고, 동시 사용자 4,000명까지의 부하에서 IIS 큐의 요청은 ASP.NET 스레드 풀의 막힌 스레드를 기다렸습니다. 비동기 버전의 평균 응답 시간은 약 25분의 1로 비교적 일정했습니다.",
      sourceLabel: "Azure Architecture Center: Synchronous I/O antipattern",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/antipatterns/synchronous-io/",
    },
    {
      title: "Apache Tomcat: 요청마다 스레드 하나",
      scenario:
        "비동기가 아닌 요청은 요청이 끝날 때까지 스레드 하나를 씁니다. 스레드는 maxThreads(기본 200)까지 만들고, 그 뒤에는 maxConnections(기본 8192)까지 연결을 받아 스레드가 빌 때까지 둡니다. 그다음은 OS 큐(acceptCount, 기본 100)이고, 이 큐가 차면 연결이 거절되거나 타임아웃 날 수 있습니다.",
      sourceLabel: "Apache Tomcat 10.1: The HTTP Connector",
      sourceUrl: "https://tomcat.apache.org/tomcat-10.1-doc/config/http.html",
    },
    {
      title: "Java 가상 스레드와 Spring Boot",
      scenario:
        "가상 스레드는 블로킹 I/O 동안 OS 스레드를 놓아 줍니다. 가상 스레드에서 블로킹 I/O를 부르면 Java 런타임이 가상 스레드를 멈추고 OS 스레드를 다른 일에 씁니다. Oracle Java 21 문서는 이것이 지연이 아니라 처리량을 높이고, synchronized 블록이나 native 메서드에서는 OS 스레드를 막는다고 설명합니다. JDK 24부터는 synchronized가 더는 가상 스레드를 고정하지 않습니다(JEP 491). Spring Boot는 spring.threads.virtual.enabled로 켜고, 켜면 server.tomcat.threads.max는 효과가 없습니다.",
      sourceLabel: "Oracle Java SE 21 Core Libraries: Virtual Threads",
      sourceUrl: "https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html",
    },
    {
      title: "Node.js: 이벤트 루프를 막지 않기",
      scenario:
        "Node.js 문서는 서버에서 동기 API를 쓰지 말라고 합니다. Node.js는 이벤트 루프 하나와 작업자 k개의 작업자 풀로 모든 클라이언트를 처리합니다. 문서가 드는 예는 crypto.pbkdf2Sync, zlib.inflateSync, 동기 파일 시스템 API, child_process.execSync입니다. NFS 같은 분산 파일 시스템에서는 파일 접근 시간이 크게 달라질 수 있다는 이유도 듭니다.",
      sourceLabel: "Node.js: Don't Block the Event Loop (or the Worker Pool)",
      sourceUrl: "https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop",
    },
  ],
  alternatives: [
    {
      name: "동기 호출 사슬",
      slug: "synchronous-chain",
      reason:
        "이름이 비슷하지만 서비스 사이 호출 구조의 문제입니다. 동기 I/O는 한 프로세스 안에서 스레드를 막는 방식의 문제이고, Azure는 동기 I/O 호출 하나가 호출 사슬 전체를 막을 수 있다고 합니다.",
    },
    {
      name: "리틀의 법칙",
      slug: "littles-law",
      reason:
        "쥔 스레드 수는 도착률과 요청당 쥐는 시간의 곱입니다. 이 시뮬레이션에서 초당 79.48건이 2,005ms씩 스레드를 쥐자 평균 157.02개의 스레드가 쥐어져 있었고, 두 값의 곱인 약 159개에 가까웠습니다.",
    },
    {
      name: "타임아웃 없음",
      slug: "no-timeout",
      reason:
        "동기 I/O가 스레드를 쥐는 시간은 I/O가 끝나는 시간입니다. 응답하지 않는 의존성을 타임아웃 없이 부르면 그 스레드는 돌아오지 않습니다.",
    },
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason:
        "스레드가 풀린 뒤에는 의존성마다 동시 호출 수를 따로 제한합니다. Oracle 문서는 가상 스레드에서 서비스 접근의 동시성을 제한하려면 스레드 풀 대신 Semaphore를 쓰라고 합니다.",
    },
  ],
};
