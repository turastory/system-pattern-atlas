import type { Pattern } from "@/entities/pattern/model/pattern";

export const blackBoxMonitoringPattern: Pattern = {
  slug: "black-box-monitoring",
  name: "Black-Box Monitoring",
  nameKo: "블랙박스 모니터링",
  aliases: [
    "synthetic monitoring",
    "white-box monitoring",
    "probing",
    "합성 모니터링",
    "화이트박스 모니터링",
    "프로브",
    "blackbox_exporter",
    "인증서 만료",
  ],
  kind: "concept",
  category: "signals",
  summary: "내부 지표 대신 사용자가 보는 바깥 동작을 직접 시험해 지금 일어난 문제를 잡습니다",
  description:
    "서버 안에서 잰 지표 대신, 사용자처럼 밖에서 요청을 보내 성공했는지 재는 모니터링입니다. Google SRE 책은 이것을 블랙박스 모니터링이라 부르고, 증상 중심이며 예측이 아닌 지금 일어나는 문제를 나타낸다고 적습니다. DNS 오류나 만료된 인증서처럼 서버에 닿기 전에 끝난 실패도 잡습니다. 대신 프로브가 지나간 경로만 시험하고, 프로브 간격만큼 늦게 알며, 곧 닥칠 문제나 원인은 알려 주지 않습니다. 그래서 내부 지표로 보는 화이트박스 모니터링과 함께 씁니다.",
  tags: [
    "Google SRE",
    "Prometheus",
    "blackbox_exporter",
    "PromQL",
    "nginx",
    "TypeScript",
    "Go",
    "blackbox.yml",
  ],
  loadGuide: () =>
    import("@/entities/pattern/catalog/black-box-monitoring/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/black-box-monitoring/BlackBoxStory").then(
      (m) => m.BlackBoxStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/black-box-monitoring/BlackBoxThumbnail").then(
      (m) => m.BlackBoxThumbnail,
    ),
  sources: [
    {
      fileName: "probeAlert.ts",
      role: "TypeScript (what an alert on probe_success == 0 does with a probe interval and a for: duration, evaluated the way Prometheus does, and days left on a certificate)",
      language: "typescript",
      load: () => import("@/snippets/black-box-monitoring/probeAlert.ts?raw"),
    },
    {
      fileName: "probe.go",
      role: "Go (one HTTPS probe that reports which step failed, DNS, connect, TLS or status, and the certificate's earliest expiry)",
      language: "go",
      load: () => import("@/snippets/black-box-monitoring/probe.go?raw"),
    },
    {
      fileName: "blackbox.yml",
      role: "blackbox_exporter modules (HTTP, HTTPS with a trusted CA, TCP and a DNS A query), checked with blackbox_exporter --config.check; the recorded run probed with it and alerted with probe-rules.yml, checked with promtool test rules",
      language: "config",
      load: () => import("@/snippets/black-box-monitoring/blackbox.yml?raw"),
    },
  ],
};
