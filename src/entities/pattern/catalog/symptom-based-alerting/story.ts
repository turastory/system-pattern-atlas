import type { SceneId } from "@/entities/pattern/catalog/symptom-based-alerting/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/symptom-based-alerting.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/symptom-based-alerting에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, Prometheus 3.8.0, client_golang v1.25.0, nginx 1.30.8).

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
        term: "원인 기반 알림",
        gloss:
          "CPU, 인스턴스 다운처럼 고장의 원인이 될 만한 것마다 거는 알림입니다. 사용자가 실제로 겪는지와 상관없이 울립니다.",
      },
      {
        term: "알림 피로",
        gloss:
          "페이지가 너무 잦아 받는 사람이 알림을 의심하고 훑어보거나 무시하게 되는 상태입니다.",
      },
      {
        term: "증상",
        gloss:
          "무엇이 고장 났는지, 사용자가 받은 결과입니다. 오류 응답과 느린 응답이 대표적입니다. 원인은 왜 고장 났는지입니다.",
      },
      {
        term: "블랙박스 모니터링",
        gloss: "서버 밖에서 사용자처럼 요청해 보이는 동작을 재는 모니터링입니다.",
        slug: "black-box-monitoring",
      },
      {
        term: "임박한 원인",
        gloss:
          "증상이 나타나기 전에 손써야 하는 원인입니다. 여유가 없는 N+0 상태나 몇 시간 안에 찰 디스크가 그 예입니다.",
      },
    ],
    chapters: [
      {
        keyword: "원인 기반 알림",
        title: "아는 원인마다 알리기",
        scene: "cpu",
        body: [
          "고장의 원인이 될 만한 것마다 알림을 거는 방식이 **원인 기반 알림**입니다. CPU 사용률, 인스턴스 다운, 처리 중인 요청 수처럼 서버 안에서 잴 수 있는 것에 겁니다. Rob Ewaschuk은 이를 증상 기반 모니터링과 대비해 원인 기반 모니터링이라고 부릅니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Go 서비스 복제본 셋(각 CPU 1개)이 의존 서비스 하나를 부르고, nginx가 그 앞에서 요청을 나눕니다. 부하 생성기가 nginx로 초당 100건을 보내며 받은 응답을 직접 쟀고, Prometheus 3.8.0이 1초마다 수집하고 규칙을 평가했습니다. 시간을 줄이려고 실행의 규칙은 20초 창과 for 10초(대상 다운은 5초)를 썼고, 원인 규칙도 모두 페이지로 걸었습니다. 40초부터 60초 동안 복제본 1이 요청과 상관없는 CPU 루프를 돌리자 CPU 사용률은 최대 88.9%까지 올랐고, CPU 알림이 시작 29초 뒤에 페이지를 보냈습니다. 장애 구간과 그 뒤 10초 동안 사용자가 받은 오류는 7,000건 가운데 0건, p99는 평소 57.0ms에서 최대 63.2ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "사람을 불렀지만 사용자는 아무 일도 겪지 않았습니다. Ewaschuk은 사용자는 MySQL 서버가 내려갔는지가 아니라 질의가 실패하는지를 신경 쓴다고 적습니다. 그렇다면 복제본이 아예 죽으면 어떨까요?",
        },
      },
      {
        keyword: "알림 피로",
        title: "복제본이 죽어도 사용자는 모르는 경우",
        scene: "replica",
        body: [
          "240초부터 60초 동안 복제본 2의 프로세스를 죽인 채로 두었습니다. 대상 다운 알림이 7초 뒤에 페이지를 보냈습니다. nginx는 연결 오류가 나면 요청을 다음 복제본으로 넘기고(proxy_next_upstream의 기본값 error timeout), 사용자가 받은 오류는 7,001건 가운데 0건이었습니다. 남은 두 복제본이 각각 초당 33.3건 대신 50건을 처리했습니다.",
          "Google SRE 책은 서버 안을 보는 화이트박스 모니터링이 재시도에 가려진 실패도 잡는다고 적습니다. 서버 안에서는 보이지만 사용자는 겪지 않은 실패입니다. Ewaschuk은 빠른 장애 조치 기능이 생기면 서버 하나의 가용성은 더 이상 신경 쓸 일이 아니게 된다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "원인 알림은 사용자 영향이 없는 두 장애에 두 번 페이지를 보냈습니다. Google SRE 책은 페이지가 너무 잦으면 사람들이 알림을 의심하고 훑어보거나 무시하게 된다고 적습니다. 이것이 **알림 피로**입니다. 반대로 원인 목록에 없는 고장은 어떻게 될까요?",
        },
      },
      {
        keyword: "증상",
        title: "사용자가 받은 응답에 알리기",
        scene: "dep",
        body: [
          "140초부터 60초 동안 의존 서비스가 조회의 30%에 503을 돌려주었습니다. 의존 서비스는 살아 있었고, 복제본 1의 CPU 사용률은 최대 3.4%였습니다. 원인 알림은 하나도 울리지 않았습니다. 사용자는 7,002건 가운데 1,800건의 오류를 받았고, 사용자 오류율은 최대 30.9%였습니다.",
          "Google SRE 책은 모니터링이 무엇이 고장 났는지(**증상**)와 왜 고장 났는지(원인)에 답해야 한다고 합니다. 증상 기반 알림은 사용자가 받은 결과에 알립니다. 이 실행의 증상 알림은 부하 생성기가 잰 오류율 1% 초과와 p99 250ms 초과이고, 오류율 알림이 시작 13초 뒤에 페이지를 보냈습니다. Ewaschuk은 증상은 어차피 잡아야 하고, 원인은 네트워크 단절, CPU 경합, 아직 생각하지 못한 무수한 문제일 수 있다고 적습니다.",
        ],
        note: {
          kind: "cost",
          text: "증상은 왜 고장 났는지 말하지 않습니다. 사용자가 받은 결과는 스택의 가능한 높은 곳에서 재야 합니다. Prometheus 문서도 지연과 오류율을 스택의 가능한 높은 곳에서 알리라고 합니다. 서버에 닿지 않은 실패까지 보려면 바깥에서 사용자처럼 요청하는 **블랙박스 모니터링**이 필요합니다. 그렇다면 원인 지표는 버려야 할까요?",
        },
      },
      {
        keyword: "임박한 원인",
        title: "원인은 티켓으로, 임박한 원인만 페이지로 보내기",
        scene: "matrix",
        body: [
          "Ewaschuk은 원인 정보를 증상 페이지나 대시보드에 담고, 원인에 직접 알리지 말라고 합니다. 울리고 있는 원인 규칙의 목록을 페이지마다 짧게 붙이는 방법도 듭니다. 예외는 증상이 나타나기 전에 손써야 하는 **임박한 원인**입니다. 할당량, 메모리, 디스크 I/O가 거의 바닥나는 데는 증상이 없는 경우가 많고, 여유가 없는 N+0 상태와 거의 찬 저장소도 임박한 것으로 봅니다. Google SRE 책도 원인은 아주 확실하고 임박한 것만 신경 쓰라고 하고, 포화도를 설명하며 4시간 안에 DB 디스크가 찰 것 같다는 예측을 예로 듭니다.",
          "이 실행에서 원인 알림은 사용자 오류가 0건이던 두 장애에 페이지를 두 번 보냈고, 사용자 요청의 25.7%가 실패한 장애에는 보내지 않았습니다. 증상 알림은 그 반대였습니다. 장애 밖에서는 둘 다 울리지 않았습니다. 실행과 달리 이 항목의 규칙 파일은 5분 창을 쓰고, CPU 높음을 티켓으로 돌리고, 복제본이 하나만 남은 상태와 4시간 안에 찰 디스크에만 원인으로 페이지를 겁니다. 오류율 알림을 SLO 기준으로 다듬은 것이 [소진율 알림](burn-rate-alert)이고, 무엇을 증상으로 잴지는 [네 가지 황금 신호](golden-signals)가 다룹니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Cause-based alerting",
        gloss:
          "Alerts on whatever could cause a failure, such as CPU or an instance down, whether or not users feel anything.",
      },
      {
        term: "Alert fatigue",
        gloss:
          "When pages come too often, the people who get them second-guess, skim or even ignore them.",
      },
      {
        term: "Symptom",
        gloss:
          "What is broken, as users get it: errors and slow responses. The cause is why it is broken.",
      },
      {
        term: "Black-box monitoring",
        gloss: "Measures externally visible behavior by sending requests as a user would.",
        slug: "black-box-monitoring",
      },
      {
        term: "Imminent cause",
        gloss:
          "A cause that needs action before any symptom shows, such as N+0 redundancy or a disk that will fill within hours.",
      },
    ],
    chapters: [
      {
        keyword: "Cause-based alerting",
        title: "Alert on every cause you know",
        scene: "cpu",
        body: [
          "Putting an alert on everything that could cause a failure is **cause-based alerting**: CPU utilization, an instance down, requests in flight, anything measurable inside the server. Rob Ewaschuk calls it cause-based monitoring, in contrast to symptom-based monitoring.",
          "This scene is a local run recorded on one machine. Three replicas of a Go service (one CPU each) call one dependency, with nginx spreading requests in front. A load generator sent 100 requests a second through nginx and measured the responses it got; Prometheus 3.8.0 scraped and evaluated rules every second. To compress time, the run's rules used 20 s windows and for: 10s (5 s for a target down), and every cause rule paged. From 40 s for 60 s replica 1 ran a CPU loop unrelated to requests: its CPU utilization peaked at 88.9%, and the CPU alert paged 29 s in. Over the incident and the 10 s after it, users got 0 errors out of 7,000 requests, and the p99 went from 57.0 ms at rest to at most 63.2 ms.",
        ],
        note: {
          kind: "limit",
          text: "A person was paged and users felt nothing. Ewaschuk writes that users don't care whether your MySQL servers are down; they care whether their queries are failing. What if a replica dies outright?",
        },
      },
      {
        keyword: "Alert fatigue",
        title: "A replica dies and users never know",
        scene: "replica",
        body: [
          "From 240 s for 60 s, replica 2's process was killed and kept down. The target-down alert paged 7 s in. On a connection error nginx passes the request to the next replica (proxy_next_upstream defaults to error timeout), and users got 0 errors out of 7,001 requests. The two remaining replicas each served 50 requests a second instead of 33.3.",
          "The Google SRE book notes that white-box monitoring, which looks inside the server, detects failures masked by retries: failures visible inside that users never felt. Ewaschuk notes that once a feature does fast failover of requests, you no longer care about a single server's availability.",
        ],
        note: {
          kind: "limit",
          text: "The cause alerts paged twice, for two incidents with no user impact. The Google SRE book warns that when pages occur too frequently, employees second-guess, skim, or even ignore incoming alerts. That is **alert fatigue**. And what about a failure no cause on the list describes?",
        },
      },
      {
        keyword: "Symptom",
        title: "Alert on what users get",
        scene: "dep",
        body: [
          "From 140 s for 60 s the dependency answered 503 to 30% of lookups. The dependency was up, and replica 1's CPU utilization peaked at 3.4%. No cause alert fired. Users got 1,800 errors out of 7,002 requests, and their error ratio peaked at 30.9%.",
          "The Google SRE book says monitoring should answer what is broken (the **symptom**) and why (the cause). Symptom-based alerting alerts on what users get. In this run the symptom alerts are the error ratio over 1% and the p99 over 250 ms, as the load generator measured them; the error ratio alert paged 13 s in. Ewaschuk notes that you have to catch the symptom anyway, since the cause may be a network disconnection, CPU contention, or myriad other problems you haven't thought of yet.",
        ],
        note: {
          kind: "cost",
          text: "A symptom does not say why. What users get has to be measured as high up in the stack as possible; the Prometheus docs likewise say to alert on high latency and error rates as high up in the stack as possible. To see failures that never reach the server, you need **black-box monitoring**, which sends requests from outside as a user would. Should the cause metrics go, then?",
        },
      },
      {
        keyword: "Imminent cause",
        title: "Causes become tickets; only imminent ones page",
        scene: "matrix",
        body: [
          "Ewaschuk says to include cause-based information in symptom-based pages or on dashboards, but to avoid alerting directly on causes. He also suggests printing a terse summary of the firing cause-based rules in every page. The exception is an **imminent cause** that needs action before any symptom shows. There is often no symptom to almost running out of quota, memory or disk I/O, and N+0 zero-redundancy situations and nearly full parts of the service count as imminent. The Google SRE book likewise says to worry only about very definite, very imminent causes, and its section on saturation gives the prediction that a database will fill its hard drive in 4 hours.",
          "In this run the cause alerts paged twice for the two incidents where users got 0 errors, and not at all for the one where 25.7% of user requests failed. The symptom alerts did the opposite. Neither fired outside the incidents. Unlike the run, this entry's rule file uses 5-minute windows, turns high CPU into a ticket and pages on causes only when one replica is left or a disk will fill within 4 hours. The [burn rate alert](burn-rate-alert) refines the error ratio alert against an SLO, and the [four golden signals](golden-signals) cover what to measure as symptoms.",
        ],
      },
    ],
  },
};
