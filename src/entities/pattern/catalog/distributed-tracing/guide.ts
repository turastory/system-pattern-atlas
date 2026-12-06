import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/distributed-tracing.tsv
// 수치는 research/verify/distributed-tracing에서 한 머신의 Docker(colima VM 4 vCPU)로 기록한
// 로컬 실행입니다(OpenTelemetry Go SDK v1.48.0, Collector contrib 0.166.0, Jaeger 2.23.0).
export const guide: PatternGuide = {
  whenToUse: [
    "요청 하나가 여러 서비스를 지나갈 때. 서비스별 지표는 어느 서비스가 느린지는 보여 주지만 요청의 시간이 어디에 쓰였는지는 보여 주지 않습니다. 기록한 로컬 실행에서 세 서비스의 서버 지연 p99는 모두 333.89~340.35ms였고, 트레이스에서는 느린 요청 95건 모두 payments의 fraud.check가 시간을 차지했습니다.",
    "큐를 건넌 비동기 작업을 요청과 이어 봐야 할 때. OpenTelemetry의 스팬 링크는 한 스팬을 다른 스팬 여러 개와 인과 관계로 잇습니다. 기록한 실행에서 배치 컨슈머 스팬 98개가 단 링크 1,944개는 모두 수집된 producer 스팬을 가리켰습니다.",
    "언어나 도구가 다른 서비스를 한 트레이스로 이을 때. W3C Trace Context는 traceparent 헤더의 형식과 받은 쪽이 지킬 규칙을 표준으로 정하고, OpenTelemetry의 기본 전파기가 이 헤더를 씁니다.",
  ],
  whenNotToUse: [
    "컨텍스트를 넘길 수 없는 홉이 경로에 있을 때. 그 홉에서 트레이스가 끊겨 뒤쪽 서비스는 새 트레이스를 시작합니다. 기록한 실행에서 orders 한 곳이 traceparent를 빠뜨리자 요청 2,000건이 트레이스 4,000개로 나뉘었습니다. Dapper도 계측되지 않은 통신 라이브러리(raw TCP 소켓 등)를 쓰는 프로그램은 트레이스하지 못했습니다.",
    "느린 원인이 앞선 요청들의 대기일 때. Dapper 논문은 트레이싱이 시스템의 어느 부분이 느린지는 잘 찾지만, 요청이 앞에 쌓인 다른 요청 때문에 느린 경우처럼 근본 원인까지는 늘 찾지 못한다고 씁니다. 큐 길이 같은 정보는 애플리케이션이 따로 기록해야 합니다.",
    "스팬마다 바로 내보내려 할 때. 기록한 실행에서 스팬마다 OTLP/HTTP로 동기 전송하면 스팬 하나에 72,635ns가 들었고, 아무것도 하지 않는 익스포터로 넘기면 932~1,052ns였습니다. OpenTelemetry Go SDK는 동기 처리기(SimpleSpanProcessor)를 운영에 권하지 않고 BatchSpanProcessor를 권합니다.",
  ],
  cases: [
    {
      title: "Google Dapper: 공통 라이브러리 계측과 1/1024 샘플링",
      scenario:
        "Google은 계측을 공통 스레딩, 제어 흐름, RPC 라이브러리에 두어 애플리케이션 개발자가 신경 쓰지 않아도 트레이스가 이어지게 했습니다. 트레이스는 trace ID를 공유하는 스팬의 트리이고, 스팬마다 span ID와 부모 ID를 기록합니다. 첫 운영 버전은 모든 프로세스에서 후보 1,024개 중 하나를 샘플링했습니다.",
      sourceLabel:
        "Sigelman et al.: Dapper, a Large-Scale Distributed Systems Tracing Infrastructure (2010)",
      sourceUrl:
        "https://research.google/pubs/dapper-a-large-scale-distributed-systems-tracing-infrastructure/",
    },
    {
      title: "Uber Jaeger: 마이크로서비스 2,000개를 이은 트레이싱",
      scenario:
        "마이크로서비스가 2015년 가을 약 500개에서 2017년 초 2,000개 넘게 늘자 서비스 사이의 상호작용이 보이지 않게 되었습니다. Uber는 언어마다 일관된 계측 API를 주려고 Jaeger 클라이언트 라이브러리를 직접 만들었고, 컨텍스트 전파는 RPC 프레임워크 TChannel에 넣었습니다. 기술 스택이 제각각이라 Google이나 Twitter보다 배포가 훨씬 어려웠다고 씁니다.",
      sourceLabel: "Uber Engineering: Evolving Distributed Tracing at Uber Engineering (2017)",
      sourceUrl: "https://www.uber.com/blog/distributed-tracing/",
    },
    {
      title: "Facebook Canopy: 하루 10억 개가 넘는 트레이스",
      scenario:
        "요청의 실행 경로 전체에 걸쳐 인과 관계로 이어진 성능 데이터를 기록하고, 거의 실시간으로 트레이스에서 사용자가 정한 특징을 뽑아 집계합니다. 논문 시점에 하루 10억 개가 넘는 트레이스를 기록하고 처리했습니다.",
      sourceLabel:
        "Kaldor et al.: Canopy, An End-to-End Performance Tracing And Analysis System (SOSP 2017)",
      sourceUrl:
        "https://research.facebook.com/publications/canopy-end-to-end-performance-tracing-at-scale/",
    },
    {
      title: "W3C Trace Context: 헤더 하나로 잇는 트레이스",
      scenario:
        "traceparent 헤더는 version, trace-id(16바이트), parent-id(8바이트), trace-flags를 담고, trace-flags의 가장 낮은 비트가 sampled입니다. 헤더를 받은 쪽은 다음 요청에 이 헤더를 보내야 하며, 보통 parent-id만 바꿉니다. 헤더를 해석할 수 없으면 새 트레이스를 시작합니다.",
      sourceLabel: "W3C Recommendation: Trace Context (Level 1, 2021)",
      sourceUrl: "https://www.w3.org/TR/trace-context/",
    },
  ],
  alternatives: [
    {
      name: "트레이스 샘플링",
      slug: "trace-sampling",
      reason:
        "트레이싱을 운영할 수 있게 하는 짝입니다. 모든 요청을 기록하고 저장하면 비용이 커서 일부 트레이스만 남기고, 남길지는 트레이스의 시작이나 끝에서 정합니다.",
    },
    {
      name: "백분위수와 평균",
      slug: "percentiles",
      reason:
        "서비스별 지연 지표를 읽는 방법입니다. p99는 어느 서비스가 느린지 알려 주고, 트레이스는 그 요청의 시간이 어느 스팬에 쓰였는지 알려 줍니다.",
    },
    {
      name: "구조화 로깅",
      slug: "structured-logging",
      reason:
        "로그에 trace ID를 넣으면 트레이스와 로그를 오가며 원인을 찾을 수 있습니다. OpenTelemetry는 로그 레코드에 TraceId와 SpanId 필드를 두고 활성 스팬과 로그를 자동으로 연결합니다.",
    },
    {
      name: "로그, 지표, 트레이스",
      slug: "three-pillars",
      reason:
        "트레이스는 지표, 로그와 함께 OpenTelemetry가 다루는 신호입니다. 같은 시스템을 다른 각도에서 보도록 신호를 함께 씁니다.",
    },
  ],
};
