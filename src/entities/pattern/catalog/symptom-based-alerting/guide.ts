import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/symptom-based-alerting.tsv
// 수치는 research/verify/symptom-based-alerting에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (colima VM 4 vCPU, Prometheus 3.8.0, client_golang v1.25.0, nginx 1.30.8, 시간을 줄인 20초 창).
export const guide: PatternGuide = {
  origin:
    "Rob Ewaschuk이 Google에서의 경험으로 쓴 My Philosophy on Alerting이 원인이 아니라 증상에 페이지를 걸라는 원칙을 세웠습니다. 이 글을 바탕으로 한 Google SRE 책 6장 Monitoring Distributed Systems가 모니터링의 두 질문을 증상(무엇이 고장 났는지)과 원인(왜 고장 났는지)으로 나눠 정리했고, Prometheus 문서도 이 글을 먼저 읽으라고 권합니다.",
  whenToUse: [
    "사람을 부르는 알림을 처음 정할 때. Prometheus 문서는 고통이 생길 수 있는 모든 원인을 잡으려 하지 말고 최종 사용자의 고통과 관련된 증상에 알리라고 합니다. 기록한 로컬 실행에서 증상 알림은 사용자 요청 7,002건 가운데 1,800건이 실패한 장애에만 페이지를 보냈습니다.",
    "복제와 재시도가 고장을 흡수하는 시스템일 때. 서버 하나의 고장이 사용자 오류로 이어지지 않습니다. 기록한 로컬 실행에서 복제본 하나가 죽자 nginx가 다른 복제본으로 다시 보내 사용자 오류는 0건이었지만, 대상 다운 알림은 페이지를 보냈습니다.",
    "페이지가 너무 많아 당번이 지칠 때. Google SRE 책은 페이지가 너무 잦으면 사람들이 알림을 의심하고 훑어보거나 무시하게 되고, 모든 페이지는 행동할 수 있어야 한다고 적습니다. 기록한 로컬 실행에서 원인 알림의 페이지 두 번은 모두 사용자 오류가 0건인 장애에서 나왔습니다.",
  ],
  whenNotToUse: [
    "증상이 나타나기 전에 막아야 하는 원인일 때. Ewaschuk은 할당량, 메모리, 디스크 I/O가 거의 바닥나는 데는 증상이 없는 경우가 많다고 적습니다. 4시간 안에 바닥날 사용량처럼 임박한 원인에는 페이지를 걸고, 덜 급한 같은 원인은 티켓으로 돌립니다.",
    "증상이 잡음에 묻힐 만큼 드문 실패를 잡을 때. Ewaschuk은 가용성이 99.99%인 서비스에서 요청 0.001%를 실패시키는 흔한 사건은 증상으로 알릴 수 없고, 그 원인을 잡는 편이 가장 단순할 수 있다고 적습니다.",
    "가장 높은 곳에서 요청 종류를 구별할 수 없을 때. Ewaschuk은 원래 느린 엔드포인트와 빠른 엔드포인트가 로드 밸런서에서 섞이면 그 구분이 사라진다고 적습니다. 구분이 남아 있는 가장 높은 곳까지 스택을 내려가 그곳에서 알립니다.",
  ],
  cases: [
    {
      title: "Google SRE: 증상과 원인, Bigtable의 과한 알림",
      scenario:
        "HTTP 500을 내보내는 것은 증상, DB 서버가 연결을 거부하는 것은 원인이라는 식으로 둘을 나눕니다. Bigtable SRE는 SLO에 가까워지면 이메일, 넘으면 페이지를 보냈는데, 실제로 사용자에게 영향을 준 문제를 자주 놓쳤고 이메일 알림은 진단할 수 없을 만큼 많아 껐다고 적습니다.",
      sourceLabel: "Google SRE Book: Monitoring Distributed Systems",
      sourceUrl: "https://sre.google/sre-book/monitoring-distributed-systems/",
    },
    {
      title: "Prometheus: 사용자 고통에 알리기",
      scenario:
        "온라인 서비스는 지연과 오류율을 스택의 가능한 높은 곳에서 알립니다. 아래 구성 요소가 느려도 사용자 지연이 괜찮으면 페이지를 보내지 않고, 오류는 사용자에게 보이는 오류에 페이지를 보냅니다. 사용자에게 보이지 않아도 돈을 크게 잃는 실패처럼 사람이 나서야 하는 경우는 따로 페이지를 둡니다.",
      sourceLabel: "Prometheus Docs: Alerting",
      sourceUrl: "https://prometheus.io/docs/practices/alerting/",
    },
    {
      title: "Rob Ewaschuk: 원인 규칙을 페이지에 덧붙이기",
      scenario:
        "원인 규칙을 쓸 때는 그 증상도 잡히는지 먼저 확인합니다. 페이지를 보낼 때 울리고 있는 원인 규칙의 짧은 목록을 함께 실어, 받는 사람이 이미 알려진 원인인지 바로 보게 합니다. 잡음이 많거나 계속 울리는 원인 규칙은 지우거나 다시 맞춥니다.",
      sourceLabel: "Rob Ewaschuk: My Philosophy on Alerting",
      sourceUrl:
        "https://docs.google.com/document/d/199PqyG3UsyXlwieHaqbGiWVa8eMWi8zzAn0YfcApr8Q/edit",
    },
  ],
  alternatives: [
    {
      name: "네 가지 황금 신호",
      slug: "golden-signals",
      reason:
        "지연, 트래픽, 오류, 포화도를 봅니다. 그 가운데 지연과 오류가 사람을 부를 증상입니다.",
    },
    {
      name: "블랙박스 모니터링",
      slug: "black-box-monitoring",
      reason:
        "바깥에서 사용자처럼 요청해 증상을 직접 잽니다. 서버에 닿지 않은 실패까지 증상으로 잡습니다.",
    },
    {
      name: "소진율 알림",
      slug: "burn-rate-alert",
      reason:
        "사용자가 겪는 오류율에 거는 증상 알림을 SLO 기준으로 구체화합니다. 오류 예산을 쓰는 속도로 페이지를 정합니다.",
    },
  ],
};
