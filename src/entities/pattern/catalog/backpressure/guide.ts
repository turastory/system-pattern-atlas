import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/backpressure.tsv
// Envoy 설정은 research/verify/backpressure/run.sh가 envoy --mode validate(v1.36.4)로 확인했습니다.
// Node.js write() 동작은 research/verify/backpressure/node-write.mjs로 v26.12.0에서 기록했습니다.
export const guide: PatternGuide = {
  whenToUse: [
    "생산자가 소비자보다 오래 빠를 수 있을 때. 버퍼만 두면 남는 양이 모두 버퍼에 쌓여 메모리와 대기 시간이 함께 늘어납니다. Node.js 문서는 write()가 false를 돌려줘도 계속 쓰면 내부 버퍼가 끝없이 커져 사용 가능한 메모리를 다 쓸 수 있다고 말합니다. 이 시뮬레이션(생산 100/s, 소비 50/s)에서 상한 없는 버퍼는 6초 만에 300개가 됩니다.",
    "생산자와 소비자가 한 스트림 파이프라인으로 이어질 때. 스트림 라이브러리가 배압을 대신 처리합니다. Node.js pipe()는 쓰는 쪽 버퍼가 highWaterMark에 닿으면 읽는 쪽을 멈추고 'drain' 이벤트 뒤에 다시 읽습니다. Reactive Streams 구현은 구독자가 request(n)으로 요청한 개수까지만 보냅니다.",
    "네트워크 건너편 송신 속도를 받는 쪽이 정해야 할 때. 받는 쪽이 받을 수 있는 양을 신호로 알립니다. TCP 수신 측은 세그먼트마다 받을 준비가 된 범위(수신 윈도)를 보내고, gRPC는 전송 계층의 흐름 제어로 보낼 때를 정합니다. Envoy는 버퍼가 상한을 넘으면 소켓 읽기를 멈추거나 HTTP/2 윈도 갱신을 멈춥니다.",
  ],
  whenNotToUse: [
    "생산자를 늦출 수 없을 때. 사용자 요청처럼 기다릴 수 없는 원천에서는 한도가 결국 입구에 닿습니다. 입구에서는 부하 차단으로 일찍 거절하거나 레이트 리밋으로 호출자마다 한도를 둡니다. 이 시뮬레이션에서 멈추지 않는 원천 앞의 버퍼(highWaterMark 8)는 6초 동안 292개를 버립니다.",
    "소비자가 멈춰도 생산자는 계속 받아야 할 때. 배압은 소비자의 정지를 생산자까지 전합니다. 큐 기반 부하 평준화는 서비스가 멈춘 동안에도 작업을 큐에 넣게 해 생산자를 늦추지 않습니다. Azure Architecture Center는 서비스를 쓸 수 없을 때도 태스크가 메시지를 넣으며 지연되지 않는다고 설명합니다.",
    "양쪽이 수동 흐름 제어로 서로를 기다릴 수 있을 때. 둘 다 쓰기만 하고 읽지 않으면 교착에 빠집니다. gRPC 문서는 클라이언트와 서버가 모두 동기 읽기나 수동 흐름 제어를 쓰면서 많이 쓰면 교착 가능성이 있다고 경고합니다.",
  ],
  cases: [
    {
      title: "Node.js: pipe()의 자동 배압",
      scenario:
        "파일을 읽어 gzip으로 압축해 다시 쓰는 파이프라인을 pipe()로 잇습니다. gzip.write()가 false를 돌려주면 입력 스트림은 gzip이 버퍼를 비우고 'drain'을 낼 때까지 멈춥니다. Node.js 문서의 측정에서 배압이 있을 때 가상 메모리 최대치는 약 87.81MB였고, 배압이 없을 때는 약 1.52GB였습니다.",
      sourceLabel: "Node.js: Backpressuring in Streams",
      sourceUrl: "https://nodejs.org/en/learn/modules/backpressuring-in-streams",
    },
    {
      title: "Apache Kafka: 컨슈머의 pause와 resume",
      scenario:
        "두 토픽을 조인하는 처리기가 한쪽이 앞서 나가면 그 토픽의 파티션을 pause()로 멈추고 뒤처진 쪽을 따라잡게 합니다. 멈춘 파티션은 이후 poll()에서 가져오지 않고, resume()으로 다시 엽니다. 멈춘 동안에도 poll()은 max.poll.interval.ms 안에 계속 불러야 컨슈머가 그룹에 남습니다.",
      sourceLabel: "Apache Kafka KafkaConsumer Javadoc: Consumption Flow Control",
      sourceUrl:
        "https://kafka.apache.org/41/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html",
    },
    {
      title: "Envoy: 버퍼 워터마크로 보내는 쪽 멈추기",
      scenario:
        "프록시 버퍼가 설정한 상한을 넘으면 high watermark 콜백이 불리고, 데이터를 보내는 쪽에 멈추라고 알립니다. 소켓 읽기를 바로 멈추거나 HTTP/2 윈도 갱신을 멈춰 서서히 늦춥니다. 버퍼가 빠져 low watermark 아래로 내려가면 다시 보내게 합니다. 리스너 연결 버퍼의 기본 상한은 1MiB입니다.",
      sourceLabel: "Envoy source docs: Flow control",
      sourceUrl: "https://github.com/envoyproxy/envoy/blob/main/source/docs/flow_control.md",
    },
    {
      title: "TCP: 수신 윈도와 zero-window probing",
      scenario:
        "TCP 수신 측은 세그먼트마다 지금 받을 준비가 된 시퀀스 번호 범위를 보냅니다. 윈도가 0이어도 송신 측은 간격을 두고 새 데이터를 1옥텟 이상 보내거나 재전송해 윈도를 확인합니다. RFC 9293은 zero-window probing 지원을 MUST로 정합니다.",
      sourceLabel: "RFC 9293: Transmission Control Protocol, 3.8.6",
      sourceUrl: "https://www.rfc-editor.org/rfc/rfc9293.html#section-3.8.6",
    },
  ],
  alternatives: [
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "보내는 쪽을 늦출 수 없을 때. 받는 쪽이 처리 한도를 넘는 요청을 일찍 거절해 받은 요청의 응답 시간을 지킵니다.",
    },
    {
      name: "레이트 리밋",
      slug: "rate-limiting",
      reason:
        "호출자마다 약속한 한도를 지키게 할 때. 받는 쪽의 현재 상태와 상관없이 정한 속도를 넘는 요청을 거절합니다.",
    },
    {
      name: "큐 기반 부하 평준화",
      slug: "queue-based-load-leveling",
      reason:
        "넘치는 일을 늦게 처리해도 될 때. 큐에 받아 두고 소비자는 자기 속도로 꺼냅니다. 큐에 상한을 두고 가득 차면 생산자를 늦춰야 큐가 끝없이 커지지 않습니다.",
    },
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason:
        "느린 소비자 하나가 공유 자원을 다 쓰지 못하게 할 때. 의존성마다 자원을 나눠 넘치는 호출은 자기 몫 안에서 기다리거나 실패합니다.",
    },
  ],
};
