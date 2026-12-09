import type { Pattern } from "@/entities/pattern/model/pattern";

export const synchronousIoPattern: Pattern = {
  slug: "synchronous-io",
  name: "Synchronous I/O",
  nameKo: "동기 I/O",
  aliases: ["blocking I/O", "blocking call", "블로킹 I/O", "스레드 풀 고갈"],
  kind: "antipattern",
  category: "ops-anti",
  summary: "I/O가 끝날 때까지 호출 스레드를 막아 스레드 풀이 고갈되고 요청이 줄을 섭니다",
  description:
    "DB, 웹 서비스, 큐, 파일 I/O가 끝날 때까지 스레드가 막힌 채 기다려 그동안 아무 일도 하지 못하는 안티패턴입니다. Tomcat이나 ASP.NET 스레드 풀처럼 요청 스레드 수가 정해진 서버에서는 도착률과 I/O 시간의 곱이 스레드 수를 넘는 순간 CPU가 놀아도 스레드가 모자라 요청이 줄을 서고 타임아웃 납니다. Azure 아키텍처 센터의 해결책은 비동기 I/O이고, Java 가상 스레드와 Go의 런타임 폴러는 블로킹처럼 쓴 코드가 OS 스레드를 쥐지 않고 기다리게 합니다. 가상 시계 위 스레드 200개 모델로 동기와 비동기를 비교하고, go test로 네트워크를 기다리는 고루틴과 read(2)에 막힌 고루틴 뒤의 OS 스레드 수를 셉니다.",
  tags: ["TypeScript", "Go", "Spring Boot", "Tomcat", "ASP.NET", "Java", "Node.js"],
  loadGuide: () => import("@/entities/pattern/catalog/synchronous-io/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/synchronous-io/SynchronousIoStory").then(
      (m) => m.SynchronousIoStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/synchronous-io/SynchronousIoThumbnail").then(
      (m) => m.SynchronousIoThumbnail,
    ),
  sources: [
    {
      fileName: "threads.ts",
      role: "TypeScript (a fixed pool of request threads on a virtual clock, blocking or giving the thread back during I/O; the story replays it)",
      language: "typescript",
      load: () => import("@/snippets/synchronous-io/threads.ts?raw"),
    },
    {
      fileName: "goroutines.go",
      role: "Go (synchronous net/http calls parked by the runtime poller, thread counts from runtime/metrics, and a limit on calls in flight; the recorded run used it inside go test)",
      language: "go",
      load: () => import("@/snippets/synchronous-io/goroutines.go?raw"),
    },
    {
      fileName: "application.properties",
      role: "Spring Boot with embedded Tomcat: request threads, connection queue and virtual threads; keys and defaults checked against the Spring Boot 4.2.0 property appendix",
      language: "config",
      load: () => import("@/snippets/synchronous-io/application.properties?raw"),
    },
  ],
};
