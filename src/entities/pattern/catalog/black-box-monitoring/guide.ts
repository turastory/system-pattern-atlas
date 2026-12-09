import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/black-box-monitoring.tsv
// 수치는 research/verify/black-box-monitoring에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (colima VM 4 vCPU, Prometheus 3.8.0, blackbox_exporter 0.30.0, nginx 1.30.8, 다른 컨테이너와 VM을 함께 씀).
export const guide: PatternGuide = {
  origin:
    "Google SRE 책(2016)의 6장 Monitoring Distributed Systems가 사용자가 보는 바깥 동작을 시험하는 블랙박스 모니터링과, 시스템 내부 지표로 보는 화이트박스 모니터링을 나눠 정의했습니다.",
  whenToUse: [
    "서버에 닿기 전에 끝나는 실패를 잡아야 할 때. DNS, 인증서, 로드 밸런서에서 끊긴 요청은 서버 지표에 남지 않습니다. 기록한 로컬 실행에서 사용자 요청 2,397건이 DNS와 TLS에서 실패하는 동안 백엔드의 up은 1이었고, 15초 프로브의 경보는 장애마다 12초 안에 울렸습니다.",
    "사람을 부를 증상을 사용자 관점에서 정할 때. Google SRE 책은 블랙박스 모니터링이 증상 중심이며 지금 일어나는 문제를 나타낸다고 적습니다. Prometheus 문서도 화이트박스 모니터링에 바깥 블랙박스 모니터링을 더하라고 권합니다.",
    "인증서 만료를 미리 알고 싶을 때. HTTPS 프로브가 받은 인증서의 만료 시각을 지표로 냅니다. 기록한 로컬 실행에서 10일 남은 인증서로 바꾸자 14일 미만 경보가 12.8초 만에 pending이 됐습니다.",
  ],
  whenNotToUse: [
    "프로브 하나로 모든 백엔드를 덮으려 할 때. 프로브는 자기가 지나간 경로만 시험합니다. 기록한 로컬 실행에서 백엔드 하나가 90초 동안 모든 요청에 500을 답해 사용자 요청 38.3%가 실패했지만, 공개 주소의 프로브는 한 번도 실패하지 않았습니다.",
    "곧 닥칠 문제나 원인을 찾으려 할 때. Google SRE 책은 블랙박스 모니터링이 아직 일어나지 않았지만 곧 닥칠 문제에는 거의 쓸모가 없다고 적습니다. 포화도나 오류율 같은 내부 지표로 봅니다.",
    "프로브 간격보다 빨리 알아야 할 때. 프로브의 결과는 다음 프로브까지 남습니다. 기록한 로컬 실행에서 60초 프로브는 1분짜리 DNS 장애가 끝난 뒤에야 처음 실패했고, for 30초 경보는 1분 뒤 저절로 풀린 한 번의 실패에도 울렸습니다.",
  ],
  cases: [
    {
      title: "Google SRE: Prober",
      scenario:
        "Practical Alerting 장은 대상에 프로토콜 검사를 보내 성공과 실패를 보고하는 Prober를 설명합니다. DNS 오류로 도착하지 못한 질의는 서버에서 보이지 않는다고 적고, Prober를 프런트엔드 도메인에도, 로드 밸런서 뒤에도 겨눌 수 있다고 합니다.",
      sourceLabel: "Google SRE Book: Practical Alerting",
      sourceUrl: "https://sre.google/sre-book/practical-alerting/",
    },
    {
      title: "Prometheus: blackbox_exporter",
      scenario:
        "HTTP, HTTPS, DNS, TCP, ICMP, gRPC로 엔드포인트를 프로브합니다. Prometheus가 /probe에 모듈과 대상을 넘겨 수집하면 그때 프로브를 보내고 probe_success를 돌려줍니다. debug=true를 붙이면 그 프로브의 로그를 함께 보여 줍니다.",
      sourceLabel: "GitHub: prometheus/blackbox_exporter",
      sourceUrl: "https://github.com/prometheus/blackbox_exporter",
    },
    {
      title: "Prometheus: 화이트박스에 블랙박스 더하기",
      scenario:
        "알림은 원인보다 증상에 걸라고 하고, 화이트박스 모니터링에 바깥 블랙박스 모니터링을 더해 내부 시스템이 통째로 멈춘 경우까지 잡으라고 권합니다. 작은 흔들림에는 알림이 울리지 않도록 여유를 두라고 합니다.",
      sourceLabel: "Prometheus Docs: Alerting",
      sourceUrl: "https://prometheus.io/docs/practices/alerting/",
    },
    {
      title: "Grafana Cloud: Synthetic Monitoring",
      scenario:
        "세계 여러 프로브 위치에서 원격 대상에 검사를 계속 보내 사용자 동작을 흉내 냅니다. 검사 한 번은 한 위치의 사용자 하나를 흉내 낸다고 설명합니다.",
      sourceLabel: "Grafana Docs: Synthetic Monitoring",
      sourceUrl:
        "https://grafana.com/docs/grafana-cloud/observe-and-act/testing/synthetic-monitoring/",
    },
    {
      title: "AWS CloudWatch Synthetics: 카나리아",
      scenario:
        "고객과 같은 경로로 엔드포인트와 API를 확인하는 스크립트를 일정에 따라 돌립니다. 가장 짧게 1분 간격으로 돌며 가용성과 지연을 재서, 고객보다 먼저 문제를 알게 합니다. 고객 트래픽이 없을 때도 확인할 수 있습니다.",
      sourceLabel: "AWS Docs: CloudWatch Synthetics canaries",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Synthetics_Canaries.html",
    },
  ],
  alternatives: [
    {
      name: "회색 장애",
      slug: "gray-failure",
      reason:
        "일부에서만 드러나는 장애입니다. 프로브를 백엔드마다, 여러 관측 위치에서 보내야 잡힙니다.",
    },
    {
      name: "헬스 체크",
      slug: "health-check",
      reason:
        "로드 밸런서가 백엔드마다 보내는 검사입니다. 백엔드를 빼는 데 쓰고, 사용자가 지나는 DNS와 TLS는 시험하지 않습니다.",
    },
    {
      name: "네 가지 황금 신호",
      slug: "golden-signals",
      reason:
        "서버 안에서 지연, 트래픽, 오류, 포화도를 잽니다. 곧 닥칠 문제와 원인을 찾을 때 함께 봅니다.",
    },
  ],
};
