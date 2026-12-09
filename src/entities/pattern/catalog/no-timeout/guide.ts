import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/no-timeout.tsv
// 실행 기록: research/verify/no-timeout (go test 안의 net/http 클라이언트와 httptest 서버,
// grpc-go v1.85.0; evidence/verify/no-timeout). 한 머신에서 돌린 로컬 실행입니다.
export const guide: PatternGuide = {
  whenToUse: [
    "기본값 그대로의 클라이언트로 원격 호출을 보낼 때. Go의 http.DefaultClient는 &Client{}로 선언돼 Timeout이 0이고, 0은 타임아웃이 없다는 뜻입니다. Python Requests는 타임아웃 값을 명시하지 않으면 요청이 끝나지 않고, gRPC는 기본으로 기한을 두지 않습니다. 이 로컬 실행에서 응답하지 않는 서버를 부른 호출자 100개가 모두 진행 중으로 남았습니다.",
    "진행 중 요청, 열린 연결, 고루틴 수가 줄지 않고 늘 때. Little의 법칙에 따르면 시스템 안의 평균 항목 수는 도착률과 평균 체류 시간의 곱이라, 체류 시간에 상한이 없으면 진행 중인 수도 상한이 없습니다. 이 로컬 실행에서 호출자 100개는 서버 연결 100개를 붙잡았고, 클라이언트와 서버가 함께 도는 프로세스의 고루틴은 500개 늘었습니다(go1.26.0).",
    "의존성 하나가 느려졌는데 상관없는 요청까지 처리되지 않을 때. 이 로컬 실행에서 작업자 10개가 모두 응답 없는 호출에 묶이자, 바로 응답할 수 있었던 요청 120개를 포함해 150개가 시작도 못 했습니다. Hystrix 문서는 하위 의존성 하나가 느려지면 모든 서버의 자원이 몇 초 만에 포화될 수 있다고 씁니다.",
  ],
  whenNotToUse: [
    "스트리밍이나 큰 다운로드처럼 오래 걸리는 것이 정상일 때. Go의 Client.Timeout은 연결 시간, 리다이렉트, 응답 본문 읽기까지 포함하고, Do가 돌아온 뒤에도 본문 읽기를 끊습니다. 이런 호출에는 전체 상한 대신 응답 헤더만 기다리는 Transport.ResponseHeaderTimeout 같은 단계별 상한을 씁니다.",
    "타임아웃이 하위 작업까지 멈춘다고 볼 때. Hystrix 문서는 감싼 작업이 InterruptedException을 따르지 않으면 명령이 타임아웃된 뒤에도 스레드 풀의 스레드가 하던 일을 계속한다고 씁니다. 이 로컬 실행의 서버는 요청 컨텍스트가 끝나면 돌아가도록 짰기 때문에 핸들러와 연결이 정리됐습니다.",
    "타임아웃만 두면 끝났다고 볼 때. 값이 짧으면 결국 응답했을 호출까지 끊고, 끊은 호출을 다시 보내면 부하가 늘어납니다. AWS는 다섯 층이 각자 세 번씩 재시도하면 DB 부하가 243배가 된다고 씁니다.",
  ],
  cases: [
    {
      title: "Python Requests: 명시하지 않으면 끝나지 않는 요청",
      scenario:
        "Requests는 타임아웃을 명시하지 않으면 요청이 끝나지 않습니다. 문서는 외부 서버로 가는 요청 대부분에 타임아웃을 붙여야 하고, 타임아웃이 없으면 코드가 몇 분 넘게 멈출 수 있다고 씁니다. 연결 타임아웃과 읽기 타임아웃을 따로 줄 수 있고, 읽기 타임아웃은 서버가 보내는 바이트 사이의 시간입니다.",
      sourceLabel: "Requests docs: Advanced Usage, Timeouts",
      sourceUrl: "https://requests.readthedocs.io/en/latest/user/advanced/#timeouts",
    },
    {
      title: "gRPC: 기본으로 기한이 없는 RPC",
      scenario:
        "gRPC는 기본으로 기한을 두지 않습니다. 기한이 없으면 클라이언트가 사실상 영원히 응답을 기다릴 수 있습니다. 문서는 클라이언트에 현실적인 기한을 언제나 명시하라고 권하고, Java와 Go 구현은 들어온 RPC의 기한을 나가는 RPC로 기본으로 넘깁니다.",
      sourceLabel: "gRPC docs: Deadlines",
      sourceUrl: "https://grpc.io/docs/guides/deadlines/",
    },
    {
      title: "Google SRE: 기한 없는 요청이 남기는 자원",
      scenario:
        "Google SRE 책은 기한을 두는 것이 대개 현명하다고 씁니다. 기한이 없거나 너무 길면 이미 지나간 짧은 문제가 서버가 재시작할 때까지 서버 자원을 계속 쓸 수 있습니다. 요청 처리가 오래 걸리면 동시에 처리하는 요청이 늘고, 메모리와 활성 스레드 수를 비롯한 거의 모든 자원이 영향을 받는다고도 씁니다.",
      sourceLabel: "Google SRE Book: Addressing Cascading Failures",
      sourceUrl: "https://sre.google/sre-book/addressing-cascading-failures/",
    },
    {
      title: "Netflix Hystrix: 의존성마다 따로 둔 스레드 풀",
      scenario:
        "Hystrix는 의존성마다 스레드 풀을 따로 둡니다. 트래픽이 많을 때 느려진 의존성 하나가 몇 초 만에 모든 서버의 자원을 포화시킬 수 있다고 보기 때문입니다. 풀을 나누면 느린 의존성은 자기 풀의 스레드만 채웁니다. 명령마다 타임아웃도 둡니다.",
      sourceLabel: "Netflix/Hystrix wiki: How it Works",
      sourceUrl: "https://github.com/Netflix/Hystrix/wiki/How-it-Works",
    },
  ],
  alternatives: [
    {
      name: "타임아웃",
      slug: "timeout",
      reason:
        "기다림에 상한을 둡니다. 이 로컬 실행에서 Client.Timeout 100ms를 두자 작업자 풀의 요청 200개가 모두 시작했고, 160개는 응답을, 40개는 타임아웃을 받았습니다.",
    },
    {
      name: "데드라인 전파",
      slug: "deadline-propagation",
      reason:
        "여러 층을 거치는 호출에 같은 기한을 씁니다. Google SRE 책은 처음 요청에서 뻗어 나간 RPC 트리 전체가 같은 절대 기한을 갖게 하라고 씁니다.",
    },
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason:
        "느린 의존성이 묶을 수 있는 자원의 몫을 나눕니다. Hystrix는 의존성마다 스레드 풀을 두어 지연이 그 풀의 스레드만 채우게 합니다.",
    },
    {
      name: "커넥션 풀 고갈",
      slug: "connection-pool-exhaustion",
      reason:
        "응답 없는 호출이 커넥션을 무기한 쥐고 있으면 풀이 바닥납니다. 이 로컬 실행의 작업자 풀도 같은 방식으로 멈췄습니다.",
    },
    {
      name: "연쇄 장애",
      slug: "cascading-failure",
      reason:
        "기다리던 쪽까지 멈추는 장애입니다. 느린 의존성을 기다리느라 호출하는 쪽의 스레드가 모두 묶이면 호출하는 쪽도 멈춥니다.",
    },
    {
      name: "리틀의 법칙",
      slug: "littles-law",
      reason:
        "진행 중인 요청 수는 도착률과 체류 시간의 곱입니다. 타임아웃은 체류 시간에 상한을 둬 진행 중인 수에도 상한을 둡니다.",
    },
  ],
};
