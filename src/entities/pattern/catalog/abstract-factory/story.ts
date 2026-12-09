import type { SceneId } from "@/entities/pattern/catalog/abstract-factory/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/abstract-factory.tsv
// 기록한 실행: research/verify/abstract-factory/run.sh (results.tsv, recordedRuns.ts)
// 섞인 제품군 장의 호스트 b 작업 실패 이유는 results.tsv가 아니라 lab 코드에서 읽었습니다
// (lab/*/cmd/mixrun/main.go, infra/endpoint.go, infra/local/blob.go).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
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
        term: "추상 팩토리",
        gloss:
          "서로 관련되거나 의존하는 객체 묶음을 구체 클래스를 밝히지 않고 만드는 인터페이스를 주는 생성 패턴입니다. 다른 이름은 Kit입니다.",
      },
      {
        term: "제품군",
        gloss:
          "함께 쓰도록 만든 제품 묶음입니다. lab에서는 cloud, local, memory 백엔드의 블롭 저장소와 큐입니다.",
      },
      {
        term: "구체 팩토리",
        gloss:
          "추상 팩토리 인터페이스를 구현해 한 제품군의 제품을 만드는 객체입니다. lab에서는 cloud.Factory와 local.Factory입니다.",
      },
      {
        term: "팩토리 메서드",
        gloss:
          "객체를 만드는 인터페이스를 정의하되 어떤 클래스를 만들지는 하위 클래스가 정하게 하는 생성 패턴입니다.",
        slug: "factory-method",
      },
    ],
    chapters: [
      {
        keyword: "제품마다 설정",
        title: "블롭 저장소와 큐를 설정 하나씩으로 고르기",
        scene: "combos",
        body: [
          "사진 업로드 앱은 파일을 블롭 저장소에 넣고, 처리할 작업을 큐에 넣습니다. 여러 호스트가 함께 쓰는 cloud 백엔드와, 호스트 한 대의 디스크를 쓰는 local 백엔드가 있습니다. 가장 쉬운 길은 제품마다 설정(blob, queue)을 두고 각 값을 보고 구현을 고르는 것입니다.",
          "이 항목의 기록은 Go로 작은 lab을 만들고 setup.go를 go/parser로 읽었습니다. 설정 2개가 각각 값 2개를 받아, 고를 수 있는 조합은 4개였고 그중 2개가 서로 다른 백엔드를 섞었습니다.",
        ],
        note: {
          kind: "limit",
          text: "섞인 조합도 설정으로는 아무 문제 없이 고를 수 있습니다. 섞인 조합으로 배포하면 어떻게 될까요?",
        },
      },
      {
        keyword: "섞인 제품군",
        title: "로컬 블롭 저장소와 공유 큐를 섞어 작업 잃기",
        scene: "mixrun",
        body: [
          "기록한 실행은 호스트 두 대에 같은 설정을 넣고, 업로드 20개를 모두 호스트 a로 보낸 뒤 두 호스트의 워커가 번갈아 작업을 가져가게 했습니다. 공유 큐는 어느 호스트의 워커에게나 작업을 줍니다.",
          "blob local, queue cloud 설정에서 20개 중 10개가 실패했습니다. 호스트 b의 워커가 받은 작업의 파일은 호스트 a의 디스크에 있었습니다. 나머지 세 설정은 모두 20개를 처리했고, 반대로 섞은 blob cloud, queue local은 파일이 공유 저장소에 있어 실패하지 않았습니다.",
          "GoF는 같은 제약을 UI 툴킷 예로 설명합니다. Motif 스크롤바는 Motif 버튼, Motif 텍스트 편집기와 함께 써야 합니다.",
        ],
        note: {
          kind: "limit",
          text: "제품을 하나씩 고르면 함께 써야 하는 제품을 따로 고르게 되고, 그 제약을 지키는 코드가 어디에도 없습니다. 그렇다면 제품 묶음을 한 번에 만드는 객체를 두면 어떨까요?",
        },
      },
      {
        keyword: "추상 팩토리",
        title: "제품군 하나를 만드는 팩토리 두기",
        scene: "factory",
        body: [
          "**추상 팩토리**는 서로 관련되거나 의존하는 객체 묶음을 구체 클래스를 밝히지 않고 만드는 인터페이스를 줍니다. 함께 쓰도록 만든 제품 묶음이 **제품군**이고, 제품군마다 **구체 팩토리**가 그 제품군의 제품을 만듭니다. GoF는 Motif 위젯 팩토리를 쓰면 Motif 위젯끼리 쓰는 제약이 그 결과로 자동으로 지켜진다고 씁니다.",
          "lab의 infra.Factory는 BlobStore()와 Queue() 두 메서드를 가진 인터페이스이고, cloud.Factory와 local.Factory가 이를 구현합니다. 구체 팩토리가 제품마다 메서드를 하나씩 두는 이 형태는 제품마다 **팩토리 메서드**를 둔 것이고, GoF는 이를 가장 흔한 구현으로 듭니다.",
          "설정은 family 하나만 받습니다. 기록한 실행에서 family cloud와 family local 모두 작업 20개를 처리했고, 고를 수 있는 조합은 2개, 섞인 조합은 0개였습니다.",
        ],
        note: {
          kind: "cost",
          text: "섞인 조합을 고를 길은 사라졌지만, 이제 제품군과 제품 종류가 모두 팩토리 인터페이스에 묶였습니다. 제품군을 하나 더하면 어디가 바뀔까요?",
        },
      },
      {
        keyword: "제품군 추가",
        title: "테스트용 제품군 하나 더하기",
        scene: "family",
        body: [
          "테스트에서 쓸 memory 제품군을 더했습니다. 기록한 실행에서 추상 팩토리 쪽은 새 파일 3개(blob, queue, factory)를 만들고 setup.go에 3줄을 더했습니다. 제품마다 설정하는 쪽도 기존 파일은 setup.go 하나만 바뀌었습니다.",
          "차이는 조합 수에서 납니다. 제품마다 설정하는 쪽은 고를 수 있는 조합이 9개로 늘었고 그중 6개가 섞인 조합이었습니다. 추상 팩토리 쪽은 3개였습니다. GoF는 구체 팩토리의 클래스가 인스턴스를 만드는 한곳에만 나타나 제품군 전체를 한 번에 바꾸기 쉽다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "제품군을 더하는 일은 쉬웠습니다. 그런데 제품 종류를 하나 더하면 어떨까요?",
        },
      },
      {
        keyword: "제품 종류 추가",
        title: "작업 상태 캐시를 제품으로 더하기",
        scene: "kind",
        body: [
          "작업 결과를 남기는 StatusCache를 세 번째 제품으로 더했습니다. 기록한 실행에서 추상 팩토리 쪽은 infra.Factory에 메서드가 생겨 cloud, local, memory의 구체 팩토리 3개가 모두 바뀌었습니다. 제품마다 설정하는 쪽은 바뀐 구체 팩토리가 0개였지만, 설정 파일 4개에 cache 키가 생겼고 고를 수 있는 조합은 27개가 됐습니다.",
          "GoF는 이것을 추상 팩토리의 약점으로 듭니다. AbstractFactory 인터페이스가 만들 수 있는 제품 집합을 고정하므로, 새 종류의 제품을 지원하려면 인터페이스와 모든 하위 클래스를 바꿔야 합니다. Go에서는 컴파일러가 빠진 곳을 알려 줍니다. memory 팩토리에서 StatusCache 메서드를 지운 상태는 go build가 missing method StatusCache 오류로 실패했습니다.",
          "GoF는 만들 제품의 종류를 매개변수로 받는 Make 연산 하나로 이 문제를 피하는 길도 듭니다. 대신 모든 제품이 같은 추상 인터페이스로 돌아와, 클라이언트가 제품의 클래스를 구별하거나 안전하게 가정할 수 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "제품군 하나로 만드는 규칙은 코드 안에 있습니다. 배포 설정 파일에 제품마다 백엔드를 다시 적는 일은 무엇이 막을까요?",
        },
      },
      {
        keyword: "설정 스키마",
        title: "설정 파일에서도 제품군 하나만 고르게 하기",
        scene: "schema",
        body: [
          "이 항목의 설정 예시는 JSON Schema로 infra 아래에 family 하나만 허용하고, 다른 키는 additionalProperties false로 막습니다. 기록한 실행에서 check-jsonschema 0.40.0은 제품군 설정 2개를 통과시키고 제품마다 설정 4개를 모두 거부했습니다. 시험 설정 3개 중에서는 family memory만 통과했고, family에 blob을 더한 설정과 없는 제품군 aws는 거부했습니다.",
          "GoF는 애플리케이션에 구체 팩토리 인스턴스가 보통 제품군마다 하나면 되므로 흔히 [싱글턴](singleton)으로 구현한다고 씁니다. lab은 호스트마다 setup.NewApp에서 팩토리를 한 번 만들고, 두 제품을 모두 그 팩토리에서 꺼냅니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Abstract Factory",
        gloss:
          "A creational pattern that provides an interface for creating families of related or dependent objects without specifying their concrete classes. Also known as Kit.",
      },
      {
        term: "Product family",
        gloss:
          "Products designed to be used together. In the lab, the blob store and queue of the cloud, local or memory backend.",
      },
      {
        term: "Concrete factory",
        gloss:
          "An object that implements the abstract factory interface and creates one family's products. In the lab, cloud.Factory and local.Factory.",
      },
      {
        term: "Factory Method",
        gloss:
          "A creational pattern that defines an interface for creating an object but lets subclasses decide which class to instantiate.",
        slug: "factory-method",
      },
    ],
    chapters: [
      {
        keyword: "A setting per product",
        title: "Pick the blob store and the queue with one setting each",
        scene: "combos",
        body: [
          "A photo upload app puts files in a blob store and the jobs to process them in a queue. There is a cloud backend that many hosts share and a local backend on one host's disk. The easiest path is a setting per product (blob, queue) and picking each implementation from its value.",
          "The recorded runs for this entry built a small Go lab and read setup.go with go/parser. Two settings with two values each allow 4 combinations, and 2 of them mix backends.",
        ],
        note: {
          kind: "limit",
          text: "As far as the settings go, a mixed combination is as easy to pick as any other. What happens when one is deployed?",
        },
      },
      {
        keyword: "Mixed families",
        title: "Mix a local blob store with the shared queue and lose jobs",
        scene: "mixrun",
        body: [
          "The recorded run gave two hosts the same config, sent all 20 uploads to host a, and then let the two hosts' workers take jobs in turn. The shared queue hands a job to a worker on any host.",
          "With blob local and queue cloud, 10 of 20 jobs failed: the jobs host b's worker received pointed at files on host a's disk. The other three configs processed all 20, including the opposite mix, blob cloud with queue local, whose files sat in the shared store.",
          "GoF describe the same constraint with a UI toolkit: a Motif scroll bar should be used with a Motif button and a Motif text editor.",
        ],
        note: {
          kind: "limit",
          text: "Picking products one by one means picking products that must go together separately, and no code keeps that constraint. So what if one object created the whole set?",
        },
      },
      {
        keyword: "Abstract Factory",
        title: "Put one family behind a factory",
        scene: "factory",
        body: [
          "An **abstract factory** provides an interface for creating families of related or dependent objects without specifying their concrete classes. Products designed to be used together form a **product family**, and for each family a **concrete factory** creates its products. GoF write that with a Motif widget factory, the constraint that Motif widgets go together is enforced automatically as a consequence.",
          "In the lab infra.Factory is an interface with two methods, BlobStore() and Queue(), implemented by cloud.Factory and local.Factory. A concrete factory with one method per product is a **factory method** per product, which GoF give as the most common implementation.",
          "The config takes a single family. In the recorded run family cloud and family local both processed all 20 jobs, with 2 combinations to pick from and 0 mixed.",
        ],
        note: {
          kind: "cost",
          text: "There is no longer a way to pick a mix, but the families and the kinds of product are now both tied to the factory interface. What changes when a family is added?",
        },
      },
      {
        keyword: "Adding a family",
        title: "Add a family for tests",
        scene: "family",
        body: [
          "A memory family for tests was added. In the recorded run the abstract factory side created 3 new files (blob, queue, factory) and added 3 lines to setup.go. On the per-product side, too, setup.go was the only existing file that changed.",
          "The difference is in the combinations. The per-product side grew to 9, 6 of them mixed; the abstract factory side had 3. GoF write that the class of a concrete factory appears only once in an application, where it's instantiated, which makes exchanging product families easy.",
        ],
        note: {
          kind: "limit",
          text: "Adding a family was easy. What about adding a kind of product?",
        },
      },
      {
        keyword: "Adding a kind of product",
        title: "Add a job status cache as a product",
        scene: "kind",
        body: [
          "StatusCache, which records how each job ended, was added as a third product. In the recorded run infra.Factory gained a method, so all 3 concrete factories, cloud, local and memory, changed. The per-product side changed 0 concrete factories, but its 4 config files gained a cache key and the combinations reached 27.",
          "GoF give this as the pattern's liability: the AbstractFactory interface fixes the set of products that can be created, so supporting a new kind of product means changing the interface and all of its subclasses. In Go the compiler points at what was missed: with StatusCache removed from the memory factory, go build failed with missing method StatusCache.",
          "GoF also describe avoiding this with a single Make operation that takes the kind of product as a parameter. The cost is that every product comes back with the same abstract interface, so the client can't differentiate or make safe assumptions about the class of a product.",
        ],
        note: {
          kind: "limit",
          text: "The rule of one family lives in the code. What stops a deployment config from naming a backend per product again?",
        },
      },
      {
        keyword: "Config schema",
        title: "Let the config file pick only one family",
        scene: "schema",
        body: [
          "This entry's config example is a JSON Schema that allows only family under infra and rejects other keys with additionalProperties false. In the recorded run check-jsonschema 0.40.0 passed the 2 family configs and rejected all 4 per-product configs. Of 3 probe configs, only family memory passed; a family with an added blob key and an unknown family aws were rejected.",
          "GoF note that an application typically needs only one concrete factory instance per product family, so it's usually implemented as a [Singleton](singleton). The lab creates the factory once per host in setup.NewApp and takes both products from it.",
        ],
      },
    ],
  },
};
