import type { SceneId } from "@/entities/pattern/catalog/snowflake-server/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/snowflake-server.tsv
// 수치는 research/verify/snowflake-server에서 go test로 돌린 시뮬레이션 기록입니다
// (만든 예시 서버 8대, 키 12개 중 레시피 키 8개, 변경 48번, mulberry32 시드 1).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The scene the chapter's animation plays. */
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
        term: "스노우플레이크 서버",
        gloss:
          "패치, 업그레이드, 설정 조정을 손으로 쌓아 다른 서버와 같지 않고 다시 만들기 어려운 서버입니다.",
      },
      {
        term: "구성 드리프트",
        gloss: "기록되지 않은 임시 변경이 쌓여 서버 구성이 기준에서 벗어나는 현상입니다.",
      },
      {
        term: "구성 동기화",
        gloss:
          "자동화 도구가 정해진 주기나 명세가 바뀔 때마다 명세를 서버에 다시 적용하는 방식입니다.",
      },
      {
        term: "피닉스 서버",
        gloss: "주기적으로 없애고 원본 구성에서 처음부터 다시 만드는 서버입니다.",
      },
      {
        term: "불변 서버",
        gloss: "배포한 뒤에는 고치지 않고 새로 만든 서버로 교체만 하는 서버입니다.",
      },
      {
        term: "지속적 전달",
        gloss:
          "언제든 운영에 배포할 수 있는 상태를 유지하고 배포를 자동화된 파이프라인으로 하는 방식입니다.",
        slug: "continuous-delivery",
      },
    ],
    chapters: [
      {
        keyword: "스노우플레이크 서버",
        title: "변경을 서버마다 손으로 적용하기",
        scene: "hand",
        body: [
          "운영 서버는 운영체제와 의존 소프트웨어 패치, 애플리케이션 업그레이드, 설정 조정이 계속 필요합니다. Martin Fowler는 이 일이 명령줄, GUI 화면, 텍스트 파일 편집을 섞어 이뤄지고, 그 결과 하나뿐인 서버가 된다고 씁니다. 그는 이런 서버를 **스노우플레이크 서버**라 부릅니다.",
          "이 항목의 장면과 수치는 go test 안에서 돌린 시뮬레이션이고, 한 머신에서 실행했습니다. 같은 정의로 만든 서버 8대에 변경 48번이 들어옵니다. 서버마다 키가 12개 있고, 8개는 레시피가 정하며 4개는 베이스 이미지에서 옵니다. 이 실행에서 계획된 변경은 20번으로 모두 기록되고, 핫픽스 28번은 한 서버에 손으로 넣고 기록하지 않습니다. 계획된 변경을 서버마다 손으로 적용하면 서버마다 10% 확률로 빠뜨립니다.",
          "이 시뮬레이션에서 13번째 변경 뒤 서버 8대의 구성이 모두 달라졌습니다. 48번 뒤에는 8대 모두 선언한 상태와 달랐고, 다른 키는 모두 22개였습니다. 계획된 변경이 서버에 닿지 않은 경우가 20번이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "구성이 서버마다 다르면 한 대가 죽었을 때 무엇을 다시 만들어야 할지 알기 어렵습니다. 변경 기록을 따라 다시 만들면 어떻게 될까요?",
        },
      },
      {
        keyword: "구성 드리프트",
        title: "죽은 서버를 기록대로 다시 만들기",
        scene: "rebuild",
        body: [
          "Fowler는 스노우플레이크 서버의 첫 문제로 재현하기 어렵다는 점을 듭니다. 하드웨어에 문제가 생기면 같은 일을 하는 서버를 새로 띄우기 어렵고, 클러스터의 인스턴스를 서로 맞추기 어렵고, 운영 환경을 테스트용으로 복제하기도 어렵습니다. 디스크 이미지를 떠 두면 조금 낫지만, 이미지에는 불필요한 설정과 실수까지 그대로 남습니다. 기록되지 않은 임시 변경으로 구성이 벗어나는 것을 Fowler는 **구성 드리프트**라 부릅니다.",
          "이 시뮬레이션은 계획된 변경의 기록이 정확하다고 가정하고, 죽은 서버를 그 기록을 처음부터 다시 적용해 만듭니다. 가장 많이 어긋난 서버 s8을 이렇게 다시 만들려면 수동 단계 20개가 필요했습니다. 새 서버는 죽은 서버와 키 5개가 달랐습니다. 2개는 아무도 기록하지 않은 핫픽스였고, 3개는 손으로 적용할 때 빠뜨린 변경이었습니다. 어느 서버가 죽느냐에 따라 1개에서 5개, 8대를 합치면 22개가 달랐습니다.",
          "Knight Capital은 2012년 새 코드를 __SMARS__ 서버 8대에 나눠 배포하면서 한 대에 복사하지 않았습니다. 이 배포를 검토한 두 번째 기술자도, 그런 검토를 요구하는 서면 절차도 없었습니다. 8월 1일 그 서버가 남아 있던 옛 코드를 실행해 약 45분 동안 400만 건 넘게 체결했고, Knight는 4억 6천만 달러가 넘는 손실을 냈습니다.",
        ],
        note: {
          kind: "limit",
          text: "손으로 쌓은 설정은 기록에도 없고 다른 서버와도 맞지 않습니다. 서버 설정 전체를 코드로 적고 도구가 계속 다시 적용하게 하면 어떨까요?",
        },
      },
      {
        keyword: "구성 동기화",
        title: "레시피를 계속 다시 적용하기",
        scene: "sync",
        body: [
          "Fowler는 서버의 운영 설정 전체를 Puppet이나 Chef 같은 도구의 자동화된 레시피로 적고 버전 관리에 두라고 씁니다. 서버의 셸 접속을 막고 모든 설정 변경을 버전 관리의 레시피로만 적용하면 모든 변경이 기록되는 감사 수단이 됩니다. Kief Morris는 이 명세를 정해진 주기나 명세가 바뀔 때마다 서버에 계속 적용하는 방식을 **구성 동기화**라 부르고, 도구 밖에서 바꾼 설정은 다음 동기화 때 되돌아간다고 씁니다.",
          "레시피를 4번째 변경마다 다시 적용하자 이 시뮬레이션에서 되돌린 값이 19개였고, 48번 뒤 선언과 다른 키는 22개에서 7개로 줄었습니다. 남은 7개는 모두 레시피 밖 키였고, 구성은 여전히 8종류였습니다.",
          "Fowler는 설정을 다시 적용하는 방식이 도구가 맡은 영역의 드리프트만 잡는다고 씁니다. Morris는 서버의 모든 요소를 도구로 관리하는 것은 현실적이지 않고, 서버가 오래 살수록 다른 서버와 더 달라질 수 있다고 씁니다. Kubernetes의 __kubectl apply__도 설정 파일이 다루는 필드만 맞춥니다. 파일에 없는 replicas를 __kubectl scale__로 바꾸면 그 값이 그대로 남습니다.",
        ],
        note: {
          kind: "limit",
          text: "레시피가 다루지 않는 곳의 드리프트는 남고 서버가 오래 살수록 쌓입니다. 서버를 주기적으로 처음부터 다시 만들면 어떨까요? 이 아이디어가 **피닉스 서버**입니다.",
        },
      },
      {
        keyword: "피닉스 서버",
        title: "서버를 주기적으로 처음부터 다시 만들기",
        scene: "phoenix",
        body: [
          "Fowler는 서버를 정기적으로 가상으로 불태우고 다시 만들라고 쓰고, 이런 서버를 **피닉스 서버**라 부릅니다. 피닉스 서버는 처음부터 시작하므로 원본 구성에서 벗어난 드리프트를 모두 잡습니다.",
          "동기화에 더해 서버마다 16번째 변경마다 베이스 이미지와 레시피로 다시 만들게 했습니다. 이 시뮬레이션에서 48번 동안 서버를 24번 다시 만들었고, 선언과 다른 키는 가장 많을 때 4개, 끝에는 2개였습니다. 구성은 끝에 3종류였습니다.",
          "Fowler는 설정을 다시 적용하는 쪽이 서버를 다시 만드는 쪽보다 보통 빠르고 덜 방해되므로 두 방법을 함께 쓰라고 씁니다. 같은 글은 서버를 무작위로 없애 시스템이 버티는지 시험하는 Netflix의 Chaos Monkey를 함께 소개합니다. 이런 시험은 [카오스 엔지니어링](chaos-engineering)에서 다룹니다.",
        ],
        note: {
          kind: "cost",
          text: "다시 만드는 사이에는 여전히 서버에 손을 댈 수 있어 드리프트가 다시 생깁니다. 이 시뮬레이션에서도 마지막으로 다시 만든 뒤 들어온 핫픽스 2개가 끝까지 남았습니다. 실행 중인 서버를 아예 고치지 않으면 어떨까요?",
        },
      },
      {
        keyword: "불변 서버",
        title: "실행 중인 서버는 고치지 않고 교체하기",
        scene: "immutable",
        body: [
          "Morris는 한 번 배포하면 다시 고치지 않고 새로 만든 인스턴스로 교체만 하는 서버를 **불변 서버**라 부릅니다. 변경은 베이스 이미지에 넣고 테스트한 뒤 내보내고, 변경이 없는 서버는 없애고 교체합니다. AWS Well-Architected도 운영 중인 자원에 업데이트, 보안 패치, 설정 변경을 그 자리에서 하지 않는 불변 인프라를 권하고, 그러면 SSH 같은 원격 접속을 끌 수 있다고 씁니다.",
          "핫픽스까지 모든 변경을 정의에 넣고 서버를 새로 만들어 교체하자 이 시뮬레이션에서 48번 내내 구성은 1종류, 선언과 다른 키는 0개였습니다. 서버가 죽으면 정의로 한 번 빌드하면 됩니다.",
          "Morris는 이 방식이 **지속적 전달**의 실천을 따른다고 씁니다. 교체는 [롤링 업데이트](rolling-update)처럼 서버를 몇 대씩 바꾸거나, [블루-그린 배포](blue-green)나 [카나리 배포](canary-release)처럼 새 환경으로 트래픽을 옮겨 진행합니다.",
        ],
        note: {
          kind: "cost",
          text: "모든 변경이 이미지 빌드와 교체를 거칩니다. 이 시뮬레이션에서 변경 48번에 서버 384대를 새로 만들었고, 급한 핫픽스도 같은 길로 나갑니다. 서버를 버려도 데이터는 남아야 하므로, Morris는 서버를 없애고 만들 때 어떤 데이터를 남기고 복제할지 먼저 정하라고 씁니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Snowflake server",
        gloss:
          "A server patched, upgraded and tweaked by hand until it matches no other server and is hard to rebuild.",
      },
      {
        term: "Configuration drift",
        gloss: "Ad hoc changes to a system's configuration that go unrecorded and pile up.",
      },
      {
        term: "Configuration synchronization",
        gloss:
          "An automated tool applying the specification to servers on a schedule or whenever it changes.",
      },
      {
        term: "Phoenix server",
        gloss:
          "A server burned down at regular intervals and rebuilt from the source configuration.",
      },
      {
        term: "Immutable server",
        gloss: "A server that, once deployed, is never modified, only replaced by a new instance.",
      },
      {
        term: "Continuous delivery",
        gloss:
          "Keeping software releasable to production at any time and deploying it through an automated pipeline.",
        slug: "continuous-delivery",
      },
    ],
    chapters: [
      {
        keyword: "Snowflake server",
        title: "Type every change into each server",
        scene: "hand",
        body: [
          "A production server needs its operating system and dependent software patched, its applications upgraded and its configuration tweaked, again and again. Martin Fowler writes that this takes a mix of command-line invocations, jumping between GUI screens and editing text files, and that the result is a unique server. He calls it a **snowflake server**.",
          "This entry's scenes and numbers are a simulation run inside go test on one machine. Eight servers built from the same definition receive 48 changes. Each server has 12 keys: 8 set by the recipe and 4 from the base image. In this run 20 changes are planned and recorded, and 28 are hotfixes typed into one server and never recorded. A planned change typed in by hand misses each server with a 10% chance.",
          "In this simulation all 8 servers had different configurations after change 13. After 48 changes all 8 differed from the declared state, on 22 keys in all, and planned changes had failed to reach a server 20 times.",
        ],
        note: {
          kind: "limit",
          text: "When every server is different, it is hard to know what to rebuild when one dies. What happens if you rebuild it from the change record?",
        },
      },
      {
        keyword: "Configuration drift",
        title: "Rebuild a dead server from the record",
        scene: "rebuild",
        body: [
          "Fowler names reproduction as the first problem with a snowflake server. When its hardware fails it is difficult to fire up another server for the same functions, a cluster's instances are hard to keep in sync, and production cannot easily be mirrored for testing. Disk images help to some extent, but they easily gather cruft as unnecessary elements and mistakes perpetuate. Fowler calls ad hoc changes to a system's configuration that go unrecorded **configuration drift**.",
          "This simulation assumes the record of planned changes is accurate and rebuilds a dead server by replaying that record from the start. Rebuilt this way, the most drifted server, s8, took 20 manual steps. The new server differed from the dead one on 5 keys: 2 were hotfixes nobody recorded and 3 were changes missed when typed in by hand. Depending on which server dies, 1 to 5 keys differ, 22 across all 8.",
          "In 2012 Knight Capital deployed new code to the 8 servers of __SMARS__ in stages and did not copy it to one of them. No second technician reviewed the deployment, and no written procedure required such a review. On August 1 that server ran the old code still on it, producing over 4 million executions in about 45 minutes, and Knight lost over $460 million.",
        ],
        note: {
          kind: "limit",
          text: "Settings built up by hand are neither recorded nor matched across servers. What if the whole configuration were written as code and a tool kept applying it?",
        },
      },
      {
        keyword: "Configuration synchronization",
        title: "Keep re-applying the recipe",
        scene: "sync",
        body: [
          "Fowler recommends holding the entire operating configuration of a server in an automated recipe, with tools such as Puppet or Chef, kept in version control. If direct shell access is disabled and every change is applied by running the recipe from version control, every change to the environment is logged for audit. Kief Morris calls continually applying that specification, on a schedule or when it changes, **configuration synchronization**; a change made outside the tool is reverted the next time the server is synchronized.",
          "With the recipe re-applied after every 4th change, in this simulation 19 values were put back, and after 48 changes the keys off the declared state fell from 22 to 7. All 7 were keys outside the recipe, and there were still 8 configurations.",
          "Fowler writes that re-applying configuration can only spot drift in the areas the tools control. Morris writes that managing every element of a server with these tools isn't reasonable, and that the longer a server stays up, the more it may deviate from the others. Kubernetes __kubectl apply__ likewise manages only the fields the configuration file covers: replicas changed with __kubectl scale__ while omitted from the file keep their value.",
        ],
        note: {
          kind: "limit",
          text: "Drift where the recipe doesn't reach stays, and grows the longer a server lives. What if servers were rebuilt from scratch at regular intervals? That is the **phoenix server**.",
        },
      },
      {
        keyword: "Phoenix server",
        title: "Rebuild servers from scratch at regular intervals",
        scene: "phoenix",
        body: [
          "Fowler writes that it is a good idea to virtually burn down your servers at regular intervals, and calls such a server a **phoenix server**. Since phoenixes start from scratch, they pick up any drift from the source configuration.",
          "On top of the sync, each server is now rebuilt from the base image and recipe every 16 changes. In this simulation servers were rebuilt 24 times over 48 changes, and the keys off the declared state peaked at 4 and ended at 2. The fleet ended with 3 configurations.",
          "Fowler writes that re-applying configuration is usually faster and less disruptive than burning down a server, so it is valuable to use both. The same article points to Netflix's Chaos Monkey, which randomly burns down servers to test that the system is resilient; such tests are covered in [chaos engineering](chaos-engineering).",
        ],
        note: {
          kind: "cost",
          text: "Between rebuilds someone can still change a server, so drift comes back. In this simulation 2 hotfixes made after the last rebuild stayed to the end. What if running servers were never changed at all?",
        },
      },
      {
        keyword: "Immutable server",
        title: "Replace running servers instead of changing them",
        scene: "immutable",
        body: [
          "Morris calls a server that, once deployed, is never modified, merely replaced with a new updated instance, an **immutable server**. Changes are made to the base image, tested and rolled out, and servers without the change are torn down and replaced. AWS Well-Architected likewise recommends immutable infrastructure, where no updates, security patches or configuration changes happen in place on production workloads, and notes that remote access such as SSH can then be disabled.",
          "With every change, hotfixes included, put into the definition and servers replaced with new ones, in this simulation the fleet kept 1 configuration and 0 keys off the declared state through all 48 changes. A dead server takes one build from the definition.",
          "Morris writes that this follows the practices of **continuous delivery**. Replacement runs as a [rolling update](rolling-update), a few servers at a time, or by moving traffic to a new environment as in [blue-green deployment](blue-green) or a [canary release](canary-release).",
        ],
        note: {
          kind: "cost",
          text: "Every change goes through an image build and a replacement. In this simulation 48 changes built 384 new servers, and an urgent hotfix takes the same path. Servers are disposable but their data often is not, so Morris says to decide what data must persist and be replicated as servers are destroyed and created.",
        },
      },
    ],
  },
};
