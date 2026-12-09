import type { SceneId } from "@/entities/pattern/catalog/semantic-versioning/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/semantic-versioning.tsv
// 기록한 실행: research/verify/semantic-versioning/run.sh (results.tsv, recordedRuns.ts). lab은 만든 예입니다.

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
        term: "유의적 버전",
        gloss:
          "버전을 MAJOR.MINOR.PATCH로 쓰고, 공개 API가 바뀐 방식에 따라 올릴 자리를 정하는 규칙입니다.",
      },
      {
        term: "캐럿 범위",
        gloss:
          "가장 왼쪽의 0이 아닌 자리를 바꾸지 않는 버전을 허용하는 npm 범위입니다. ^1.2.0은 2.0.0 미만입니다.",
      },
      {
        term: "깨지는 변경",
        gloss: "공개 API를 쓰던 코드가 고치지 않으면 동작하지 않게 되는, 호환되지 않는 변경입니다.",
      },
      {
        term: "주 버전",
        gloss: "MAJOR 자리입니다. 호환되지 않는 공개 API 변경이 생기면 반드시 올립니다.",
      },
      {
        term: "잠금 파일",
        gloss: "실제로 설치한 의존성 버전을 적어 두는 파일로, npm에서는 package-lock.json입니다.",
      },
      {
        term: "주 버전 접미사",
        gloss: "Go 모듈이 v2부터 모듈 경로 끝에 붙이는 /v2 같은 표시입니다.",
      },
      {
        term: "최소 버전 선택",
        gloss:
          "Go가 모듈마다 요구된 버전 가운데 가장 높은 것을 고르고, 그보다 새 버전으로는 저절로 올리지 않는 알고리즘입니다.",
      },
    ],
    chapters: [
      {
        keyword: "유의적 버전",
        title: "바뀐 내용을 버전 번호로 알리기",
        scene: "numbers",
        body: [
          "**유의적 버전**(Semantic Versioning)은 버전을 MAJOR.MINOR.PATCH 세 숫자로 쓰고, 공개 API가 바뀐 방식에 따라 올릴 자리를 정하는 규칙입니다. 호환되지 않는 API 변경은 MAJOR, 호환되는 기능 추가는 MINOR, 호환되는 버그 수정은 PATCH를 올립니다. 1.0.0이 공개 API를 정의하고, 그 뒤 번호는 그 API가 어떻게 바뀌는지에 따라 올라갑니다.",
          "이 항목의 실행은 설명을 위해 만든 예입니다. 센트 단위 가격을 문자열로 만드는 라이브러리 @lab/money는 1.2.0에서 parse를 더해 1.3.0을, 음수의 부호 위치를 고쳐 1.3.1을 냈습니다. format이 숫자 대신 { cents, currency }를 받도록 바꾼 변경은 2.0.0입니다. 이미 낸 버전의 내용은 바꾸지 않고, 고친 내용은 새 버전으로 냅니다.",
        ],
        note: {
          kind: "limit",
          text: "번호는 작성자가 붙인 표시입니다. 소비자는 이 표시를 믿고 어디까지 자동으로 받을까요? npm은 이를 **캐럿 범위**로 정합니다.",
        },
      },
      {
        keyword: "캐럿 범위",
        title: "호환되는 범위를 자동으로 받기",
        scene: "caret",
        body: [
          "npm은 의존성을 package.json에 저장할 때 기본으로 ^ 접두사를 붙입니다. **캐럿 범위**(caret range)는 [major, minor, patch]에서 가장 왼쪽의 0이 아닌 자리를 바꾸지 않는 버전을 허용합니다. ^1.2.3은 1.2.3 이상 2.0.0 미만이고, ^0.2.3은 0.2.3 이상 0.3.0 미만입니다.",
          "기록한 실행에서 1.2.0, 1.3.0, 1.3.1, 2.0.0이 게시된 로컬 레지스트리에 npm 11.19.0으로 ^1.2.0을 설치하자 1.3.1이 설치됐고, 소비자의 format(1999)는 $19.99를 돌려줬습니다. 다른 범위로는 ~1.2.0이 1.2.0을, 1.3.1 고정이 1.3.1을 설치했습니다. 0.2.0, 0.2.1, 0.3.0이 게시된 @lab/draft에서는 ^0.2.0이 0.2.1에 멈췄습니다.",
          "semver.org는 범위를 너무 좁게 잡으면 의존하는 패키지를 모두 새로 내야 업그레이드할 수 있는 버전 잠김(version lock)에, 너무 넓게 잡으면 미래 버전과의 호환을 지나치게 가정하는 버전 난잡(version promiscuity)에 빠진다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "캐럿 범위는 작성자가 번호를 맞게 붙였다고 믿습니다. **깨지는 변경**이 MINOR로 나오면 어떻게 될까요?",
        },
      },
      {
        keyword: "깨지는 변경",
        title: "깨지는 변경을 부 버전으로 내기",
        scene: "mislabel",
        body: [
          "같은 format 변경을 2.0.0 대신 1.4.0으로 게시하고 ^1.2.0을 다시 설치했습니다. npm은 범위 안에서 가장 높은 1.4.0을 설치했고, 소비자의 format(1999)는 TypeError: format expects { cents, currency }로 실패했습니다. Go 모듈로 같은 일을 하면 go get example.com/money@latest가 v1.4.0으로 올렸고, 소비자 테스트는 int64를 money.Amount로 쓸 수 없다는 컴파일 오류로 실패했습니다.",
          "**깨지는 변경**(backward incompatible change)에는 MAJOR를 올려야 합니다. semver.org FAQ는 실수로 MINOR에 냈다면 문제를 고쳐 호환을 되돌리는 새 MINOR 버전을 내라고 합니다. 이미 낸 버전은 고치지 않고, 문제가 된 버전을 문서로 알립니다.",
          "Software Engineering at Google 21장은 버전 번호를 이 변경이 얼마나 위험하다고 사람이 생각하는지에 대한 손실 압축 추정이라고 부릅니다. 사용자가 충분히 많으면 관찰 가능한 모든 동작에 누군가 의존한다는 [하이럼의 법칙](hyrums-law)을 들며, 이론상 안전하지만 실제로는 소비자 코드를 깨뜨리는 변경도 있다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "그렇다면 깨지는 변경에 **주 버전**을 올리면 범위가 이를 막아 줄까요?",
        },
      },
      {
        keyword: "주 버전",
        title: "깨지는 변경에 주 버전 올리기",
        scene: "major",
        body: [
          "같은 변경을 2.0.0으로 게시하면 ^1.2.0의 상한인 2.0.0 밖에 놓입니다. 기록한 실행에서 npm은 1.3.1을 설치했고 소비자는 통과했습니다. npm outdated는 현재 1.3.1, 범위 안 최신(wanted) 1.3.1, 최신(latest) 2.0.0을 보여 줬습니다.",
          "1.4.0을 낸 작성자가 format(cents)를 되살리고 새 형식은 formatAmount로 둔 1.5.0을 게시하자, ^1.2.0은 1.5.0을 설치했고 소비자는 통과했습니다. 옛 형식과 새 형식을 함께 두는 이 모양은 [확장 후 축소](expand-contract)의 확장 단계와 같습니다.",
        ],
        note: {
          kind: "cost",
          text: "2.0.0으로 옮기려면 소비자가 코드를 직접 고쳐야 합니다. semver.org는 업그레이드 비용이 클 수 있으니 깨지는 변경을 가볍게 내지 말라고 합니다. 그래도 범위 안에 번호를 잘못 붙인 버전이 하나 나오면 다음 설치에 바로 들어옵니다. 이미 받은 버전을 붙잡아 둘 수는 없을까요? 이것이 **잠금 파일**입니다.",
        },
      },
      {
        keyword: "잠금 파일",
        title: "잠금 파일로 받은 버전 고정하기",
        scene: "lock",
        body: [
          "**잠금 파일**(package-lock.json)은 npm install이 실제로 설치한 버전을 적어 둡니다. npm ci는 잠금 파일이 있어야 실행되고, package.json과 맞지 않으면 오류로 끝나며, package.json과 잠금 파일을 쓰지 않습니다.",
          "기록한 실행에서 1.3.1이 최신일 때 설치한 소비자는 잠금 파일에 1.3.1을 적었습니다. 그 뒤 1.4.0이 게시돼도 npm ci는 1.3.1을 설치했고 잠금 파일은 바뀌지 않았습니다. npm update를 실행하자 1.4.0으로 올라갔고 소비자는 실패했습니다.",
        ],
        note: {
          kind: "cost",
          text: "잠금 파일은 깨지는 버전과 함께 버그 수정도 붙잡아 둡니다. 언제 올릴지는 사람이 정합니다. Go 모듈은 버전을 고르는 방식부터 다릅니다. 어떻게 다를까요?",
        },
      },
      {
        keyword: "주 버전 접미사",
        title: "Go 모듈: 주 버전마다 다른 모듈 경로",
        scene: "go",
        body: [
          "Go 모듈은 v2부터 모듈 경로 끝에 /v2 같은 **주 버전 접미사**를 붙여야 합니다. 옛 패키지와 새 패키지의 가져오기 경로가 같다면 새 패키지가 옛 패키지와 호환되어야 한다는 가져오기 호환성 규칙 때문입니다. v0과 v1에는 접미사를 붙이지 않고, v0은 호환을 보장하지 않습니다.",
          "기록한 실행에서 go list -m -versions는 example.com/money에 v1.2.0, v1.3.0, v1.3.1을, example.com/money/v2에 v2.0.0을 따로 보여 줬고, go get example.com/money@latest는 v1.3.1로 올렸습니다. 모듈 경로를 바꾸지 않은 v2.0.0은 go get이 should be v0 or v1, not v2로 거부했습니다.",
          "Go는 **최소 버전 선택**(MVS)으로 모듈마다 요구된 버전 가운데 가장 높은 것을 고르고, 더 새 버전이 나와도 저절로 올리지 않습니다. 기록한 실행에서 v1.4.0이 게시돼 있어도 v1.2.0을 요구한 소비자는 v1.2.0으로 빌드했고, go list -m -u가 [v1.4.0]으로 업데이트를 알렸습니다. Software Engineering at Google은 이 방식이 함께 테스트됐을 것으로 짐작되는 버전에 가장 가까운 버전을 고르려 한다고 설명합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Semantic Versioning",
        gloss:
          "Versions written as MAJOR.MINOR.PATCH, where the way the public API changed decides which part goes up.",
      },
      {
        term: "Caret range",
        gloss:
          "An npm range that allows changes that do not modify the left-most non-zero part; ^1.2.0 stays below 2.0.0.",
      },
      {
        term: "Breaking change",
        gloss:
          "A backward incompatible change: code that used the public API stops working until it is changed.",
      },
      {
        term: "Major version",
        gloss:
          "The MAJOR part, which must go up when a backward incompatible change reaches the public API.",
      },
      {
        term: "Lockfile",
        gloss:
          "A file that records the dependency versions actually installed; package-lock.json in npm.",
      },
      {
        term: "Major version suffix",
        gloss: "The /v2-style ending a Go module path must carry from major version 2 on.",
      },
      {
        term: "Minimal version selection",
        gloss:
          "Go's algorithm: for each module it takes the highest version that something requires, and never moves to a newer one on its own.",
      },
    ],
    chapters: [
      {
        keyword: "Semantic Versioning",
        title: "Say what changed with the version number",
        scene: "numbers",
        body: [
          "**Semantic Versioning** writes a version as three numbers, MAJOR.MINOR.PATCH, and the way the public API changed decides which one goes up: MAJOR for incompatible API changes, MINOR for functionality added in a backward compatible manner, PATCH for backward compatible bug fixes. Version 1.0.0 defines the public API, and later numbers depend on how that API changes.",
          "This entry's runs use a constructed example. @lab/money, a library that formats a price given in cents, went from 1.2.0 to 1.3.0 by adding parse and to 1.3.1 by fixing where the minus sign goes. Changing format to take { cents, currency } instead of a number is 2.0.0. A released version's contents are never modified; a fix ships as a new version.",
        ],
        note: {
          kind: "limit",
          text: "The number is a label the author attaches. How far should a consumer trust it and take new versions automatically? npm answers with the **caret range**.",
        },
      },
      {
        keyword: "Caret range",
        title: "Take compatible versions automatically",
        scene: "caret",
        body: [
          "npm saves dependencies to package.json with the ^ prefix by default. A **caret range** allows changes that do not modify the left-most non-zero element of [major, minor, patch]: ^1.2.3 means at least 1.2.3 and below 2.0.0, and ^0.2.3 means at least 0.2.3 and below 0.3.0.",
          "In the recorded run, npm 11.19.0 installed ^1.2.0 from a local registry that published 1.2.0, 1.3.0, 1.3.1 and 2.0.0. It installed 1.3.1, and the consumer's format(1999) returned $19.99. Other ranges installed 1.2.0 for ~1.2.0 and 1.3.1 for a pinned 1.3.1. For @lab/draft, published as 0.2.0, 0.2.1 and 0.3.0, ^0.2.0 stopped at 0.2.1.",
          "semver.org describes the two ways ranges go wrong: specified too tightly, you get version lock, the inability to upgrade a package without releasing new versions of every dependent package; specified too loosely, you get version promiscuity, assuming compatibility with more future versions than is reasonable.",
        ],
        note: {
          kind: "limit",
          text: "A caret range trusts that the author numbered the release correctly. What happens when a **breaking change** ships as a MINOR release?",
        },
      },
      {
        keyword: "Breaking change",
        title: "Ship a breaking change as a minor release",
        scene: "mislabel",
        body: [
          "The same format change was published as 1.4.0 instead of 2.0.0, and ^1.2.0 was installed again. npm installed 1.4.0, the highest version in range, and the consumer's format(1999) failed with TypeError: format expects { cents, currency }. Done with Go modules, go get example.com/money@latest upgraded to v1.4.0 and the consumer's test failed to compile: an int64 cannot be used as a money.Amount.",
          "A **breaking change** (a backward incompatible change) must increment MAJOR. The semver.org FAQ says that if you release one as a minor version by accident, you fix the problem and release a new minor version that restores backward compatibility. You don't modify the released version; you document the offending version and inform your users.",
          "Chapter 21 of Software Engineering at Google calls a version number a lossy-compression shorthand estimate for how risky a human thinks the change is. Citing [Hyrum's Law](hyrums-law), that with a sufficient number of users every observable behavior of your system will be depended upon by someone, it notes that some changes are theoretically safe but break client code in practice.",
        ],
        note: {
          kind: "limit",
          text: "So does incrementing the **major version** for a breaking change keep it out of the range?",
        },
      },
      {
        keyword: "Major version",
        title: "Increment the major version for a breaking change",
        scene: "major",
        body: [
          "Published as 2.0.0, the same change sits outside ^1.2.0, whose upper bound is 2.0.0. In the recorded run npm installed 1.3.1 and the consumer passed. npm outdated showed current 1.3.1, wanted 1.3.1 and latest 2.0.0.",
          "When the author of 1.4.0 published 1.5.0, which brings back format(cents) and offers the new form as formatAmount, ^1.2.0 installed 1.5.0 and the consumer passed. Keeping the old and the new form side by side is the expand phase of [expand and contract](expand-contract).",
        ],
        note: {
          kind: "cost",
          text: "Moving to 2.0.0 means the consumer changes its own code. semver.org warns that the cost of upgrading can be significant, so incompatible changes should not be introduced lightly. And one mislabelled version inside the range still arrives with the next install. Can a consumer hold on to what it already has? That is the **lockfile**.",
        },
      },
      {
        keyword: "Lockfile",
        title: "Hold the installed version with a lockfile",
        scene: "lock",
        body: [
          "A **lockfile** (package-lock.json) records the versions npm install actually installed. npm ci requires one, exits with an error if it doesn't match package.json, and never writes to package.json or the lockfile.",
          "In the recorded run, a consumer installed while 1.3.1 was newest and its lockfile recorded 1.3.1. After 1.4.0 was published, npm ci still installed 1.3.1 and left the lockfile unchanged. Running npm update moved it to 1.4.0, and the consumer failed.",
        ],
        note: {
          kind: "cost",
          text: "A lockfile holds back bug fixes along with breaking versions; someone has to decide when to update. Go modules choose versions differently from the start. How?",
        },
      },
      {
        keyword: "Major version suffix",
        title: "Go modules: a module path per major version",
        scene: "go",
        body: [
          "From v2 on, a Go module path must end in a **major version suffix** such as /v2. This follows the import compatibility rule: if an old package and a new package have the same import path, the new package must be backwards compatible with the old one. v0 and v1 take no suffix, and v0 versions carry no compatibility guarantee.",
          "In the recorded run, go list -m -versions listed v1.2.0, v1.3.0 and v1.3.1 for example.com/money and v2.0.0 for example.com/money/v2 separately, and go get example.com/money@latest upgraded to v1.3.1. A v2.0.0 released without changing the module path was refused by go get with should be v0 or v1, not v2.",
          "Go uses **minimal version selection** (MVS): for each module it takes the highest version that something requires, and a newer release does not move it. In the recorded run, with v1.4.0 published, the consumer that required v1.2.0 still built with v1.2.0, and go list -m -u reported [v1.4.0] as an available update. Software Engineering at Google explains that it tries to select the versions closest to those that have presumably been tested together.",
        ],
      },
    ],
  },
};
