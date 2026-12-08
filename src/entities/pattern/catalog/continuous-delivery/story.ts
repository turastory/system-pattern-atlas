import type { SceneId } from "@/entities/pattern/catalog/continuous-delivery/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/continuous-delivery.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/continuous-delivery에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, golang:1.26 컨테이너가 돌린 파이프라인, nginx 1.30.8 뒤 Go 서비스).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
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
        term: "큰 배치 릴리스",
        gloss: "여러 변경을 모아 두었다가 한 번에 내보내는 릴리스입니다.",
      },
      {
        term: "배포 파이프라인",
        gloss:
          "빌드부터 운영 배포까지를 단계로 나눠, 모든 변경이 같은 순서로 자동 검증을 거치게 하는 장치입니다.",
      },
      {
        term: "변경 리드 타임",
        gloss: "변경이 버전 관리에 커밋된 때부터 운영에 배포될 때까지 걸린 시간입니다.",
      },
      {
        term: "작은 배치",
        gloss: "작업을 몇 시간에서 이틀 안에 끝낼 크기로 나눠 하나씩 내보내는 방식입니다.",
      },
      {
        term: "지속적 배포",
        gloss: "파이프라인을 통과한 변경이 사람의 결정 없이 모두 운영에 나가는 방식입니다.",
      },
      {
        term: "한 번 빌드",
        gloss:
          "결과물을 파이프라인 첫 단계에서 한 번만 만들고, 이후 단계에는 그 파일을 그대로 옮기는 원칙입니다.",
      },
      {
        term: "불안정한 테스트",
        gloss: "같은 코드에서 통과하기도 하고 실패하기도 하는 테스트입니다.",
        slug: "flaky-test",
      },
    ],
    chapters: [
      {
        keyword: "큰 배치 릴리스",
        title: "변경을 모아 한 번에 내보내기",
        scene: "batch",
        body: [
          "가장 단순한 방법은 변경을 모아 두었다가 한 번에 내보내는 **큰 배치 릴리스**입니다. Facebook은 웹 프런트엔드를 주마다 새로 자르는 릴리스 브랜치에서 하루 세 번 내보냈고, 2016년에는 한 주의 푸시에 diff가 10,000개까지 들어가기도 했습니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. 작은 Go 서비스에 변경 c1부터 c10까지를 한 릴리스로 묶었습니다. c7은 이미 있는 /healthz 경로를 다시 등록해, Go의 __http.ServeMux__가 서버를 띄울 때 panic합니다. 단위 테스트는 서버를 띄우지 않아 통과했고, 빌드한 바이너리를 띄우는 통합 테스트에서 릴리스가 실패했습니다. 실패한 릴리스에는 변경이 10개 있어서, 원인을 찾으려고 git bisect run으로 커밋을 반씩 나눠 빌드하고 테스트했습니다. c5, c7, c6을 시험한 3번 만에 c7을 찾았고 4.7초가 걸렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "c7을 되돌린 릴리스가 운영에 닿기까지 좋은 변경 9개는 커밋에서 10.2초를 기다렸습니다. 이 릴리스를 운영에서 [롤백](rollback)했다면 c1부터 c10까지가 함께 빠졌을 것입니다. 변경을 하나씩 내보내려면 릴리스 한 번이 싸고 매번 같아야 합니다. 그 장치가 **배포 파이프라인**입니다.",
        },
      },
      {
        keyword: "배포 파이프라인",
        title: "모든 변경을 같은 단계로 검증하고 배포하기",
        scene: "pipeline",
        body: [
          "**배포 파이프라인**은 빌드를 단계로 나눕니다. Martin Fowler는 첫 단계가 컴파일해 이후 단계에 바이너리를 넘기고, 앞 단계가 대부분의 문제를 빨리 찾고, 운영 배포가 보통 마지막 단계라고 설명합니다. 이 로컬 파이프라인은 빌드, 단위 테스트, 통합 테스트, 스테이지 배포, nginx를 거친 스모크 테스트, 운영 배포와 스모크 테스트의 여섯 단계입니다.",
          "변경 하나씩 다섯 번 돌렸고, 커밋에서 운영 스모크 테스트 통과까지 1.6초에서 1.8초, 중앙값 1.7초가 걸렸습니다. DORA는 이 시간을 **변경 리드 타임**이라 부르고, 커밋에서 운영 배포까지 걸린 시간으로 정의합니다. 이 서비스는 작아서 빨랐습니다. Amazon의 파이프라인은 운영을 리전 묶음으로 나눠 단계마다 기다리며, 기본 설정에서 모든 리전에 배포하기까지 영업일로 4일에서 5일이 걸린다고 적습니다.",
        ],
        note: {
          kind: "cost",
          text: "모든 변경이 이 단계를 다 거치므로 파이프라인이 느리면 모든 변경이 느려집니다. continuousdelivery.com은 커밋 단계가 실패하면 바로 고쳐야 하고, 그동안 아무도 새 작업을 올리지 말라고 합니다. 파이프라인이 있으면 변경을 하나씩 내보낼 수 있습니다. 그러면 무엇이 달라질까요?",
        },
      },
      {
        keyword: "작은 배치",
        title: "변경을 하나씩 내보내기",
        scene: "small",
        body: [
          "같은 변경 10개를 한 릴리스에 하나씩 내보냈습니다. c7의 릴리스는 통합 테스트에서 혼자 멈췄고, 릴리스에 변경이 하나뿐이라 찾을 필요 없이 원인이 c7이었습니다. c7을 되돌리는 커밋도 파이프라인을 지났고, c8부터는 다시 하나씩 나갔습니다. 운영에 나간 변경은 커밋에서 중앙값 1.6초 만에 닿았고, 실패 때문에 멈춘 변경은 c7 하나였습니다.",
          "DORA는 **작은 배치**가 변경의 피드백을 빨리 받게 해 문제를 가려내고 고치기 쉽게 한다고 설명하고, 일주일 넘게 걸리는 묶음은 너무 크다고 합니다. Martin Fowler는 작은 변경을 배포하면 잘못될 것이 적고 문제가 생겨도 고치기 쉽다고 적습니다. 대신 이 실행에서 10개를 모두 내보내는 데는 하나씩 내보낸 쪽이 20.8초, 묶은 쪽이 11.2초 걸렸습니다. 파이프라인을 열한 번 돌렸기 때문입니다. 통과한 변경이 사람의 결정 없이 모두 운영에 나가면 **지속적 배포**이고, 언제든 내보낼 수 있지만 언제 내보낼지 사람이 정하면 지속적 전달입니다.",
        ],
        note: {
          kind: "limit",
          text: "파이프라인은 시험한 것을 배포한다고 믿을 수 있어야 합니다. 스테이지와 운영이 각자 다시 빌드하면, 운영에서 도는 파일이 테스트한 그 파일일까요? 그래서 결과물은 **한 번 빌드**합니다.",
        },
      },
      {
        keyword: "한 번 빌드",
        title: "한 번 빌드한 결과물을 단계마다 옮기기",
        scene: "artifact",
        body: [
          "continuousdelivery.com은 패키지를 한 번만 빌드하라고 합니다. 배포하는 것이 파이프라인 내내 테스트한 것과 같아야, 배포가 실패했을 때 패키지를 원인에서 뺄 수 있기 때문입니다. 이 실행은 빌드 단계에서 바이너리의 sha256을 기록하고, __promote.go__가 digest가 같은 파일만 스테이지와 운영에 복사합니다. 실행 중인 두 컨테이너의 바이너리는 빌드와 같은 64ea8e89였습니다.",
          "같은 커밋을 단계마다 다시 빌드해 보았습니다. 같은 golang:1.26 이미지에서 -trimpath로 빌드하자 두 번 모두 64ea8e89가 나왔습니다. Russ Cox는 Go 1.21부터 툴체인 빌드가 완전히 재현 가능하고, cgo를 쓰지 않는 프로그램은 CGO_ENABLED=0 go build -trimpath로 재현 가능하게 빌드된다고 설명합니다. 빌드 시각을 -ldflags -X로 넣자 스테이지와 운영의 digest가 달라졌고, -trimpath 없이 다른 경로에 클론해 빌드해도 달라졌습니다. 다시 빌드한 파일을 빌드 단계의 digest로 승격하려 하자 promote.go가 거부했습니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 파일이 운영까지 가도, 그 파일을 통과시킨 테스트가 믿을 만해야 합니다. 같은 코드에서 테스트가 가끔 실패하면 파이프라인은 어떻게 될까요?",
        },
      },
      {
        keyword: "불안정한 테스트",
        title: "가끔 실패하는 테스트가 막는 흐름",
        scene: "flaky",
        body: [
          "Google은 같은 코드에서 통과도 실패도 하는 결과를 flaky라고 정의하고, 2016년 테스트 실행의 약 1.5%가 이런 결과였다고 적습니다. 테스트의 약 16%는 어느 정도 결과가 흔들리는 **불안정한 테스트**였고, CI에서 본 통과에서 실패로의 전환 중 약 84%가 이런 테스트였습니다. 이 실행은 경쟁 상태를 일부러 만들었습니다. 서비스는 0에서 60ms 사이의 임의 지연 뒤에 뜨고, 통합 테스트는 바이너리를 띄운 뒤 50ms만 기다리고 요청했습니다. 변경 20개에 실행 23번이 필요했고, 빨간 실행 3번은 모두 통합 테스트에서 연결이 거부된 것이었으며 다시 돌리자 통과했습니다. 서버가 뜰 때까지 /healthz를 폴링하게 바꾸자 20번 모두 한 번에 통과했고, 전체 시간은 36.2초에서 33.4초로 줄었습니다.",
          "이 실행에서 실패한 실행 하나는 약 1초였지만, 실제 손실은 신호입니다. Google은 거짓 실패가 많아 진짜 실패를 무시하는 일이 흔하다고 하고, 세 번 연속 실패해야 실패로 보는 표시는 15분짜리 통합 테스트라면 깨진 것을 45분 뒤에 알게 한다고 적습니다. Martin Fowler는 비결정적 테스트를 격리 구역으로 옮기되 빨리 고치라고 권합니다. DORA는 좋은 테스트가 진짜 실패를 찾고 내보낼 수 있는 코드만 통과시킨다고 설명합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Big-batch release",
        gloss: "A release that collects many changes and ships them together.",
      },
      {
        term: "Deployment pipeline",
        gloss:
          "The build broken into stages from compile to production deploy, so every change goes through the same automated checks in the same order.",
      },
      {
        term: "Change lead time",
        gloss:
          "The time it takes for a change to go from committed to version control to deployed in production.",
      },
      {
        term: "Small batches",
        gloss:
          "Splitting work into pieces that take hours to a couple of days, and shipping them one at a time.",
      },
      {
        term: "Continuous deployment",
        gloss: "Every change that passes the pipeline goes to production with no person deciding.",
      },
      {
        term: "Build once",
        gloss:
          "Building the artifact once, in the pipeline's first stage, and moving that same file to every later stage.",
      },
      {
        term: "Flaky test",
        gloss: "A test that both passes and fails with the same code.",
        slug: "flaky-test",
      },
    ],
    chapters: [
      {
        keyword: "Big-batch release",
        title: "Collect changes and ship them together",
        scene: "batch",
        body: [
          "The simplest way is to collect changes and ship them together, a **big-batch release**. Facebook pushed its web front end three times a day from a release branch cut once a week, and by 2016 the weekly push was sometimes as many as 10,000 diffs.",
          "This scene is a local run recorded on one machine. Changes c1 to c10 to a small Go service went into one release. c7 registers the existing /healthz route a second time, so Go's __http.ServeMux__ panics when the server starts. The unit tests never start the server and passed; the release failed at the integration test, which starts the built binary. The failed release held ten changes, so git bisect run built and tested commits, halving the range each time. It found c7 after three tests, of c5, c7 and c6, in 4.7 s.",
        ],
        note: {
          kind: "limit",
          text: "Until the release without c7 reached production, the nine good changes waited 10.2 s from their commit. Had this release been [rolled back](rollback) in production, c1 to c10 would all have gone with it. Shipping one change at a time needs a release that is cheap and the same every time. That is a **deployment pipeline**.",
        },
      },
      {
        keyword: "Deployment pipeline",
        title: "Check and deploy every change through the same stages",
        scene: "pipeline",
        body: [
          "A **deployment pipeline** breaks the build into stages. Martin Fowler explains that the first stage compiles and provides binaries for later stages, early stages find most problems and give faster feedback, and deploying into production is usually the final stage. This local pipeline has six: build, unit tests, integration test, deploy to stage, smoke test through nginx, and deploy to production with a smoke test.",
          "Five runs of one change each took 1.6 to 1.8 s from commit to the passing production smoke test, 1.7 s at the median. DORA calls this the **change lead time** and defines it as the time from committed to version control to deployed in production. This service is tiny, so it was fast. Amazon's pipeline splits production into waves of Regions with waits between stages, and with the default settings deploys a change to all Regions in about four or five business days.",
        ],
        note: {
          kind: "cost",
          text: "Every change goes through every stage, so a slow pipeline slows every change. continuousdelivery.com says that when the commit stage fails it must be fixed immediately, and nobody should check in more work meanwhile. With a pipeline, changes can ship one at a time. What changes when they do?",
        },
      },
      {
        keyword: "Small batches",
        title: "Ship one change at a time",
        scene: "small",
        body: [
          "The same ten changes shipped one per release. c7's release stopped alone at the integration test, and as it held one change, the cause was c7 without a search. A commit reverting c7 went through the pipeline, and from c8 on the changes again shipped one by one. Each shipped change reached production 1.6 s after its commit at the median, and the failure held back only c7.",
          "DORA explains that **small batches** shorten the time to get feedback on changes, making problems easier to triage and remediate, and that any batch taking longer than a week is too big. Martin Fowler writes that deploying smaller changes leaves less to go wrong and makes a problem easier to fix. In this run, though, shipping all ten took 20.8 s one at a time and 11.2 s as a batch, because the pipeline ran eleven times. When every change that passes goes to production with no person deciding, that is **continuous deployment**; when you can release at any time but a person chooses when, that is continuous delivery.",
        ],
        note: {
          kind: "limit",
          text: "A pipeline has to deploy what it tested. If stage and production each build again, is the file running in production the one the tests ran? That is why the artifact is built only once: **build once**.",
        },
      },
      {
        keyword: "Build once",
        title: "Move the artifact built once through every stage",
        scene: "artifact",
        body: [
          "continuousdelivery.com says to only build packages once: what you deploy should be the same thing you tested throughout the pipeline, so if a deployment fails you can eliminate the packages as the source. This run records the binary's sha256 at the build stage, and __promote.go__ copies a file to stage and production only when its digest matches. The binaries in both running containers were the build's 64ea8e89.",
          "The same commit was then rebuilt per stage. Built with -trimpath in the same golang:1.26 image, both gave 64ea8e89. Russ Cox explains that Go 1.21 is the first Go toolchain with perfectly reproducible builds, and that a program without cgo builds reproducibly with CGO_ENABLED=0 go build -trimpath. With the build time added through -ldflags -X, stage and production got different digests, and so did a build without -trimpath in clones at different paths. Promoting a rebuilt file with the build stage's digest was refused by promote.go.",
        ],
        note: {
          kind: "limit",
          text: "Even when the same file reaches production, the tests that passed it have to be trustworthy. What happens to the pipeline when a test sometimes fails on the same code?",
        },
      },
      {
        keyword: "Flaky test",
        title: "Tests that sometimes fail block the flow",
        scene: "flaky",
        body: [
          "Google defines a flaky result as a test that exhibits both a passing and a failing result with the same code, and wrote in 2016 that about 1.5% of all its test runs reported one. Almost 16% of its tests had some level of flakiness, a **flaky test**, and about 84% of the pass-to-fail transitions its CI observed involved one. This run sets up the race on purpose: the service starts after a random delay of 0 to 60 ms, and the integration test starts the binary, waits a fixed 50 ms and then sends requests. Twenty changes needed 23 runs; the three red runs all failed at the integration test with connection refused, and passed when rerun. With the test polling /healthz until the server was up, all twenty passed first time, and the whole series took 33.4 s instead of 36.2 s.",
          "A failed run here cost about a second; the real loss is the signal. Google says ignoring legitimate failures in flaky tests is common because of the many false positives, and that marking a test flaky so it fails only after three failures in a row means a broken 15-minute integration test is found 45 minutes later. Martin Fowler advises moving non-deterministic tests to a quarantine, and fixing them quickly. DORA describes effective test suites as reliable: they find real failures and only pass releasable code.",
        ],
      },
    ],
  },
};
