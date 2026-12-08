import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/code-review.tsv
// 실행 기록: research/verify/code-review (만든 예, Go 1.26.0, git 2.54.0, hmarr/codeowners 1.2.1,
// Ajv 8.17.1, Apple M4 Pro 한 대; evidence/verify/code-review)
export const guide: PatternGuide = {
  origin:
    "Bacchelli와 Bird는 오늘날의 코드 리뷰가 1970, 80년대에 연구된 코드 인스펙션보다 덜 형식적이고 가벼우며 도구를 기반으로 한다고 설명합니다. Google은 사실상 모든 변경을 커밋 전에 리뷰하고, 그 기준을 공개한 코드 리뷰 가이드를 둡니다.",
  whenToUse: [
    "여러 사람이 같은 코드베이스를 오래 고칠 때. Google의 가이드는 리뷰의 주된 목적을 코드베이스 전체의 건강이 시간이 지나며 나아지게 하는 것으로 둡니다. 리뷰어는 변경이 완벽하지 않아도 전체 코드 건강을 확실히 낫게 하면 승인하는 쪽을 택하라고 합니다.",
    "지식과 맥락을 팀에 퍼뜨리고 싶을 때. Bacchelli와 Bird는 리뷰가 지식 전달, 팀 인식, 다른 해법 같은 이득을 준다고 보고합니다. Software Engineering at Google도 지식 공유와 코드베이스의 일관성을 리뷰의 이득으로 꼽습니다.",
    "디렉터리마다 책임지는 사람이나 팀이 따로 있을 때. GitHub는 CODEOWNERS의 코드 소유자를 그 경로를 바꾸는 PR에 리뷰어로 자동 요청합니다. 이 항목의 로컬 실행에서 환불 기능 PR은 소유 팀 다섯에게, 같은 변경을 나눈 PR 다섯은 각각 한 팀에게 리뷰를 요청했습니다.",
  ],
  whenNotToUse: [
    "결함을 찾는 주된 수단으로 기대할 때. Bacchelli와 Bird가 분류한 Microsoft의 리뷰 코멘트 570개 가운데 결함은 78개(14%)였고, 주로 작은 논리 문제였습니다. 리뷰의 핵심은 변경을 이해하는 일이었다고 보고합니다.",
    "변경이 너무 커서 한 번에 이해할 수 없을 때. Google의 가이드는 보통 1000줄은 너무 크다고 보고, 리뷰어가 서로 위에 쌓이는 작은 변경들로 나눠 달라고 요청하라고 합니다.",
    "기계가 확인할 수 있는 것을 사람이 볼 때. Software Engineering at Google은 린터, 포매터, 테스트가 그 확인을 자동으로 맡아 리뷰어가 서식보다 중요한 문제에 집중하게 한다고 씁니다.",
    "리뷰 응답이 하루를 넘겨 작업이 멈출 때. Google의 가이드는 리뷰 요청에 답하는 데 길어도 한 영업일을 넘기지 말라고 합니다. 리뷰가 느리면 팀 전체의 속도가 떨어지고, 개발자가 리뷰 과정에 반발하고, 코드 건강도 나빠질 수 있다고 씁니다.",
  ],
  cases: [
    {
      title: "Google: 모든 변경에 세 가지 승인",
      scenario:
        "Google에서는 사실상 모든 변경이 커밋 전에 리뷰를 받습니다. 다른 엔지니어의 정확성과 이해 가능성 확인(LGTM), 디렉터리 소유자의 승인, 언어 readability를 가진 사람의 승인이 필요합니다. 변경의 약 35%가 파일 하나를 고치고, 대부분의 변경은 하루 안에 리뷰되리라 기대한다고 적습니다.",
      sourceLabel: "Software Engineering at Google, Chapter 9: Code Review",
      sourceUrl: "https://abseil.io/resources/swe-book/html/ch09.html",
    },
    {
      title: "Microsoft: 리뷰 코멘트의 14%만 결함",
      scenario:
        "Bacchelli와 Bird는 Microsoft에서 개발자 17명을 관찰하고, 관리자 165명과 개발자 873명에게 설문하고, 리뷰 코멘트 570개를 분류했습니다. 결함 찾기가 가장 큰 동기였지만 가장 많은 코멘트는 코드 개선(165개, 29%)이었고 결함은 78개(14%)였습니다.",
      sourceLabel:
        "Bacchelli and Bird, Expectations, Outcomes, and Challenges of Modern Code Review (ICSE 2013)",
      sourceUrl:
        "https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ICSE202013-codereview.pdf",
    },
    {
      title: "Google 엔지니어링 가이드: 작은 변경",
      scenario:
        "Google이 공개한 코드 리뷰 가이드는 작은 변경을 한 가지만 다루는 스스로 완결된 변경으로 정의합니다. 보통 100줄은 적당하고 1000줄은 너무 크다고 보며, 서로 다른 리뷰어가 필요한 파일 묶음은 따로 보내 동시에 리뷰받을 수 있다고 씁니다.",
      sourceLabel: "Google Engineering Practices, Small CLs",
      sourceUrl: "https://google.github.io/eng-practices/review/developer/small-cls.html",
    },
  ],
  alternatives: [
    {
      name: "지속적 통합",
      slug: "continuous-integration",
      reason:
        "함께 씁니다. 자동 빌드와 테스트가 기계적인 확인을 맡으면 리뷰어는 설계와 의도에 집중합니다. GitHub 규칙 세트의 필수 상태 검사는 지정한 CI 검사가 통과해야 병합되게 합니다.",
    },
  ],
};
