import type { SceneId } from "@/entities/pattern/catalog/black-box-monitoring/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/black-box-monitoring.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/black-box-monitoring에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, Prometheus 3.8.0, blackbox_exporter 0.30.0, nginx 1.30.8).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The view of the recorded run the chapter's animation replays. */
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
        term: "화이트박스 모니터링",
        gloss: "시스템 안이 내보내는 지표와 로그로 보는 모니터링입니다.",
      },
      {
        term: "프로브",
        gloss:
          "사용자처럼 밖에서 대상에 요청을 보내 성공했는지 재는 검사입니다. blackbox_exporter는 그 결과를 probe_success로 냅니다.",
      },
      {
        term: "인증서 만료",
        gloss:
          "TLS 인증서의 유효 기간이 끝나는 일입니다. 프로브가 읽은 probe_ssl_earliest_cert_expiry로 남은 날을 봅니다.",
      },
      {
        term: "관측 위치",
        gloss:
          "프로브를 보내는 곳입니다. 한 곳에서 보낸 프로브는 그 경로로 닿는 부분만 시험합니다.",
      },
      {
        term: "프로브 간격",
        gloss: "프로브를 보내는 주기입니다. 장애를 감지하는 시간의 아래 한계가 됩니다.",
      },
      {
        term: "for 지속 시간",
        gloss:
          "Prometheus 알림 규칙에서 조건이 이만큼 이어져야 firing으로 넘어가는 시간입니다. 그전에는 pending입니다.",
      },
    ],
    chapters: [
      {
        keyword: "화이트박스 모니터링",
        title: "안에서 잰 지표로 보기",
        scene: "inside",
        body: [
          "Google SRE 책은 시스템 내부가 내보내는 지표와 로그로 보는 것을 **화이트박스 모니터링**이라고 부릅니다. 요청 수, 오류, 지연처럼 서버가 센 값입니다. 곧 일어날 문제나 재시도에 가려진 실패를 찾을 수 있고, 디버깅에는 꼭 필요합니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. 사용자가 초당 20건을 https://shop.atlas.test/로 보냅니다. 작은 DNS 서버가 이 이름을 nginx로 풀고, nginx는 TLS를 끝낸 뒤 백엔드 셋에 나눕니다. Prometheus 3.8.0이 백엔드를 5초마다 수집했습니다. 60초부터 1분 동안 DNS 서버가 NXDOMAIN을 답했고, 180초부터 1분 동안 nginx가 하루 전에 만료된 인증서를 냈습니다. 그동안 백엔드 셋의 up은 계속 1이었고, 서버가 센 오류는 0건이었습니다. 서버가 받은 요청은 0으로 떨어졌습니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 두 분 동안 사용자 요청 2,397건이 서버에 닿기 전에 실패했습니다. DNS에서 1,199건, TLS 검증에서 1,198건입니다. Google SRE 책은 DNS 오류로 도착하지 못한 질의는 보이지 않는다고 적습니다. 그렇다면 사용자처럼 밖에서 요청해 보면 어떨까요? 이것이 **프로브**입니다.",
        },
      },
      {
        keyword: "프로브",
        title: "밖에서 사용자처럼 요청하기",
        scene: "probe",
        body: [
          "Google SRE 책은 사용자가 보는 바깥 동작을 시험하는 것을 블랙박스 모니터링이라고 부르고, 증상 중심이며 예측이 아닌 지금 일어나는 문제를 나타낸다고 적습니다. Prometheus의 blackbox_exporter는 HTTP, HTTPS, DNS, TCP, ICMP, gRPC로 대상을 시험하는 **프로브**를 보냅니다. Prometheus가 /probe?module=...&target=...을 수집하면 그때 프로브를 하나 보내고 probe_success를 1이나 0으로 돌려줍니다.",
          "같은 실행에서 공개 주소를 15초와 60초마다, DNS 서버를 15초마다 프로브했고, 규칙은 5초마다 평가했습니다. DNS 장애가 시작되자 for 없는 경보가 DNS 프로브에서 6.5초, 15초 프로브에서 11.5초 만에 울렸습니다. 프로브의 디버그 출력은 실패한 단계를 그대로 보여 줬습니다. DNS 프로브는 rcode NXDOMAIN을, HTTPS 프로브는 no such host를 남겼고, 만료된 인증서에는 x509: certificate has expired를 남겼습니다.",
        ],
        note: {
          kind: "cost",
          text: "프로브는 실패한 단계를 알려 주지만 왜 실패했는지까지는 모릅니다. 그런데 인증서는 만료되기 전에 미리 알 수 있습니다. 프로브가 받은 인증서를 읽으면 어떨까요? 이것이 **인증서 만료** 감시입니다.",
        },
      },
      {
        keyword: "인증서 만료",
        title: "인증서 만료 일수 읽기",
        scene: "cert",
        body: [
          "HTTPS 프로브는 서버가 보낸 인증서 체인에서 가장 먼저 끝나는 날짜를 probe_ssl_earliest_cert_expiry로 냅니다. 현재 시각을 빼고 86,400으로 나누면 남은 날이 됩니다. 이 항목의 규칙은 14일보다 적게 남으면 10분 뒤 티켓을 겁니다.",
          "이 실행의 첫 인증서는 90.0일, 300초부터 쓴 인증서는 10.0일이 남아 있었습니다. 바꾼 뒤 12.8초 만에 **인증서 만료** 경보가 pending이 됐습니다. 만료된 인증서를 낸 동안에는 프로브가 TLS 검증에서 실패해 이 지표가 없었고, probe_success만 0이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "프로브는 자기가 지나간 경로만 시험합니다. 공개 주소 뒤에 백엔드가 여럿이면, 프로브가 닿지 않는 백엔드는 어떻게 될까요?",
        },
      },
      {
        keyword: "관측 위치",
        title: "한 곳에서 본 프로브가 놓치는 부분 실패",
        scene: "gray",
        body: [
          "nginx는 클라이언트 ID의 해시로 백엔드를 고릅니다. 15초와 60초 공개 프로브는 한 곳에서 같은 ID로 보냈으므로, 290초까지 백엔드에 닿은 15번이 모두 bb-app-1이었습니다. 300초부터 90초 동안 bb-app-3이 모든 요청에 500을 답했습니다. 사용자 요청 1,800건 가운데 690건(38.3%)이 실패했지만, 공개 프로브는 한 번도 실패하지 않았습니다. 이렇게 일부에서만 드러나는 장애가 [회색 장애](gray-failure)입니다.",
          "화이트박스 지표에는 보였습니다. bb-app-3의 사용자 요청 오류율은 100%였습니다. 백엔드마다 직접 보낸 프로브도 bb-app-3에서 실패해 11.8초 만에 경보가 울렸습니다. Google SRE 책의 Practical Alerting 장은 Prober를 프런트엔드 도메인에도, 로드 밸런서 뒤에도 겨눌 수 있다고 적습니다. Grafana Cloud Synthetic Monitoring도 세계 여러 **관측 위치**에서 검사를 보내고, 한 번의 실행은 한 위치의 사용자 하나를 흉내 낸다고 설명합니다.",
        ],
        note: {
          kind: "cost",
          text: "백엔드마다 프로브를 보내려면 내부 구성을 알아야 하고, 관측 위치를 늘리면 프로브도 그만큼 늘어납니다. 그런데 프로브를 자주 보낼수록 장애를 빨리 알까요? 1분마다 보내면 어떻게 될까요?",
        },
      },
      {
        keyword: "프로브 간격",
        title: "프로브 간격이 정하는 감지 시간",
        scene: "interval",
        body: [
          "프로브의 결과는 다음 프로브까지 그대로 남습니다. 그래서 **프로브 간격**이 감지 시간의 아래 한계가 됩니다. 540초부터 2분 동안 모든 백엔드가 503을 답하자, for 없는 경보는 15초 프로브에서 11.5초, 60초 프로브에서 61.8초 만에 울렸습니다. 끝날 때도 같아서 15초 프로브는 11.7초, 60초 프로브는 62.2초 뒤에 경보가 풀렸습니다.",
          "1분짜리 DNS 장애에서는 60초 프로브가 장애가 끝난 뒤에야 처음 실패했고, 경보는 고친 뒤 62.2초까지 이어졌습니다. Google SRE 책은 연간 99.9%를 목표로 하는 웹 서비스라면 200 응답을 1분에 한두 번보다 자주 확인하는 것은 아마 불필요하게 잦다고 적습니다. AWS CloudWatch Synthetics의 카나리아도 가장 짧게 1분 간격으로 돕니다. 간격은 목표 가용성에 맞춰 고릅니다.",
        ],
        note: {
          kind: "limit",
          text: "프로브는 한 번의 요청입니다. 네트워크가 잠깐 흔들려 프로브 하나가 실패해도 for 없는 경보는 바로 울립니다. 한 번의 실패는 어떻게 걸러 낼까요?",
        },
      },
      {
        keyword: "for 지속 시간",
        title: "한 번의 실패는 기다려 보기",
        scene: "blip",
        body: [
          "Prometheus 알림 규칙의 for는 조건이 그 시간 동안 이어져야 firing으로 넘깁니다. 그전에는 pending입니다. 420초에 각 프로브가 한 번만 500을 받게 했습니다. for 없는 경보는 15초 프로브에서 15.1초, 60초 프로브에서 59.4초 동안 울렸습니다. **for 지속 시간**을 30초로 둔 경보는 15초 프로브에서 pending에 그쳤지만, 60초 프로브에서는 울렸습니다. 실패한 표본이 1분 동안 남아 30초를 넘겼기 때문입니다. for는 프로브 간격보다 길어야 한 번의 실패를 거릅니다.",
          "for는 진짜 장애의 감지도 늦춥니다. 2분짜리 장애에서 for 30초 경보는 15초 프로브에서 42.6초, 60초 프로브에서 92.9초 만에 울렸습니다. Google SRE 책은 블랙박스 모니터링이 아직 일어나지 않았지만 곧 닥칠 문제에는 거의 쓸모가 없다고 적습니다. 그래서 사람을 부르는 증상은 밖에서 재고, 곧 닥칠 문제와 원인은 [네 가지 황금 신호](golden-signals) 같은 화이트박스 지표로 찾습니다. Prometheus 문서도 화이트박스 모니터링에 바깥 블랙박스 모니터링을 더하라고 권합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "White-box monitoring",
        gloss: "Monitoring based on metrics and logs exposed by the internals of the system.",
      },
      {
        term: "Probe",
        gloss:
          "A check that sends a request to a target from outside, as a user would, and records whether it worked. blackbox_exporter reports it as probe_success.",
      },
      {
        term: "Certificate expiry",
        gloss:
          "The end of a TLS certificate's validity, read in days from the probe's probe_ssl_earliest_cert_expiry.",
      },
      {
        term: "Vantage point",
        gloss:
          "Where a probe is sent from. A probe from one place tests only what that path reaches.",
      },
      {
        term: "Probe interval",
        gloss: "How often a probe is sent. It sets the lower bound on detection time.",
      },
      {
        term: "for duration",
        gloss:
          "How long a Prometheus alert's condition must hold before it moves from pending to firing.",
      },
    ],
    chapters: [
      {
        keyword: "White-box monitoring",
        title: "Watch metrics measured inside",
        scene: "inside",
        body: [
          "The Google SRE book calls monitoring based on metrics exposed by the internals of the system, including logs, **white-box monitoring**: requests, errors and latency as the server counts them. It allows detection of imminent problems and of failures masked by retries, and it is essential for debugging.",
          "This scene is a local run recorded on one machine. Users send 20 requests per second to https://shop.atlas.test/. A small DNS server resolves the name to nginx, which terminates TLS and spreads requests over three backends. Prometheus 3.8.0 scraped the backends every 5 s. From 60 s for a minute the DNS server answered NXDOMAIN, and from 180 s for a minute nginx served a certificate that had expired a day earlier. All the while the three backends' up stayed 1 and the server counted 0 errors. The requests the server received dropped to 0.",
        ],
        note: {
          kind: "limit",
          text: "In those two minutes 2,397 user requests failed before reaching the server: 1,199 at DNS and 1,198 at TLS verification. The Google SRE book notes that queries that never make it due to a DNS error are invisible. What if you sent requests from outside, as a user would? That is a **probe**.",
        },
      },
      {
        keyword: "Probe",
        title: "Request from outside, as a user would",
        scene: "probe",
        body: [
          "The Google SRE book calls testing externally visible behavior as a user would see it black-box monitoring, and says it is symptom-oriented and represents active, not predicted, problems. Prometheus's blackbox_exporter sends **probes** over HTTP, HTTPS, DNS, TCP, ICMP and gRPC. When Prometheus scrapes /probe?module=...&target=..., it sends one probe and returns probe_success as 1 or 0.",
          "In the same run the public URL was probed every 15 s and every 60 s and the DNS server every 15 s, with rules evaluated every 5 s. When the DNS incident began, an alert without for fired after 6.5 s on the DNS probe and after 11.5 s on the 15 s probe. The probes' debug output named the step that failed: rcode NXDOMAIN from the DNS probe, no such host from the HTTPS probe, and x509: certificate has expired for the expired certificate.",
        ],
        note: {
          kind: "cost",
          text: "A probe tells you which step failed, not why. A certificate's expiry, though, can be seen before it happens. What if the probe read the certificate it received? That is watching **certificate expiry**.",
        },
      },
      {
        keyword: "Certificate expiry",
        title: "Read the days left on the certificate",
        scene: "cert",
        body: [
          "An HTTPS probe reports the earliest expiry in the certificate chain the server sent as probe_ssl_earliest_cert_expiry. Subtract the current time and divide by 86,400 for the days left. This entry's rule opens a ticket after 10 minutes when fewer than 14 days are left.",
          "In this run the first certificate had 90.0 days left and the one served from 300 s had 10.0. The **certificate expiry** alert went pending 12.8 s after the switch. While the expired certificate was served, the probe failed TLS verification and this metric was absent; only probe_success read 0.",
        ],
        note: {
          kind: "limit",
          text: "A probe tests only the path it took. With several backends behind the public address, what about a backend the probe never reaches?",
        },
      },
      {
        keyword: "Vantage point",
        title: "A partial failure a probe from one place misses",
        scene: "gray",
        body: [
          "nginx picks a backend by a hash of the client id. The 15 s and 60 s public probes came from one place with one id, so all 15 that reached a backend up to 290 s landed on bb-app-1. From 300 s for 90 s, bb-app-3 answered every request with a 500. 690 of 1,800 user requests (38.3%) failed, yet the public probes never failed once. A failure that shows only in part of the system is a [gray failure](gray-failure).",
          "The white-box metrics showed it: bb-app-3's error ratio for user requests was 100%. Probes sent to each backend directly failed on bb-app-3 and alerted after 11.8 s. The Practical Alerting chapter of the Google SRE book says Prober can be pointed at either the frontend domain or behind the load balancer. Grafana Cloud Synthetic Monitoring runs checks from probe locations around the world, each execution simulating a single user from one **vantage point**.",
        ],
        note: {
          kind: "cost",
          text: "Probing every backend requires knowing the internal layout, and every added vantage point adds probes. Does probing more often detect failures sooner? What happens with one probe a minute?",
        },
      },
      {
        keyword: "Probe interval",
        title: "The probe interval sets the detection time",
        scene: "interval",
        body: [
          "A probe's result stays until the next probe, so the **probe interval** is the lower bound on detection time. From 540 s for two minutes every backend answered 503: an alert without for fired after 11.5 s on the 15 s probe and after 61.8 s on the 60 s probe. The end was the same: the alerts cleared 11.7 s and 62.2 s after recovery.",
          "In the one-minute DNS incident, the 60 s probe first failed only after the incident was over, and its alert lasted until 62.2 s after the fix. The Google SRE book says that for a web service targeting 99.9% annual uptime, probing for a 200 more than once or twice a minute is probably unnecessarily frequent. AWS CloudWatch Synthetics canaries can run as often as once per minute. Pick the interval to match the availability target.",
        ],
        note: {
          kind: "limit",
          text: "A probe is a single request. When the network blips and one probe fails, an alert without for fires at once. How do you filter out a single failure?",
        },
      },
      {
        keyword: "for duration",
        title: "Wait out a single failure",
        scene: "blip",
        body: [
          "The for clause of a Prometheus alerting rule moves the alert to firing only once its condition has held that long; until then it is pending. At 420 s each probe got exactly one 500. Alerts without for fired for 15.1 s on the 15 s probe and 59.4 s on the 60 s probe. With a **for duration** of 30 s the alert stayed pending on the 15 s probe but fired on the 60 s probe, because the failed sample stood for a minute and outlasted 30 s. for filters a single failure only when it is longer than the probe interval.",
          "for also delays real detection. In the two-minute outage the for: 30s alert fired after 42.6 s on the 15 s probe and 92.9 s on the 60 s probe. The Google SRE book says black-box monitoring is fairly useless for not-yet-occurring but imminent problems. So symptoms that page are measured from outside, while imminent problems and causes are found with white-box metrics such as the [four golden signals](golden-signals). The Prometheus docs likewise recommend supplementing white-box monitoring with external black-box monitoring.",
        ],
      },
    ],
  },
};
