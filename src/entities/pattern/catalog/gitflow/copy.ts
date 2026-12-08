import type { Locale } from "@/shared/i18n/locale";

/** Words on the gitflow scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "같은 작업을 git-flow와 트렁크로 1.0.0, 1.0.1, 1.1.0까지 내보낸 기록 (만든 예)",
    thumbTitle:
      "develop이 main에서 갈라지고 기능과 릴리스가 오간 뒤, 핫픽스가 main과 develop 두 곳에 합쳐지는 모습",
    lanes: {
      main: "main",
      hotfix: "hotfix",
      release: "release",
      develop: "develop",
      feature: "feature",
      short: "짧은 브랜치",
    } as Record<string, string>,
    trunkRelease: "release-1.0.0",
    shipping: (won: string) => `배송비 ${won}`,
    conflict: (lines: number) => `충돌 ${lines}줄`,
    modelSummary: (merges: number) => `기능 3개, develop에 --no-ff 병합 ${merges}번`,
    releaseSummary: (commands: number) => `릴리스 하나에 git 명령 ${commands}개`,
    hotfixSummary: "핫픽스가 main과 develop에 들어가 1.1.0도 배송비 0",
    forgotSummary: "develop 병합을 잊자 1.1.0에서 버그가 돌아옴",
    guardFail: "release-guard 실패",
    testFail: "go test 실패",
    trunkSummary: (gitflow: number, forgot: number, trunk: number) =>
      `git 명령: git-flow ${gitflow}, 잊은 경우 ${forgot}, 트렁크 ${trunk}`,
    cherryPick: "cherry-pick",
  },
  en: {
    title:
      "The same work released as 1.0.0, 1.0.1 and 1.1.0 with git-flow and from trunk (constructed example)",
    thumbTitle:
      "develop splits from main, features and a release move between them, then a hotfix merges into both main and develop",
    lanes: {
      main: "main",
      hotfix: "hotfix",
      release: "release",
      develop: "develop",
      feature: "feature",
      short: "short branch",
    } as Record<string, string>,
    trunkRelease: "release-1.0.0",
    shipping: (won: string) => `shipping ${won}`,
    conflict: (lines: number) => `${lines} lines in conflict`,
    modelSummary: (merges: number) => `3 features, ${merges} --no-ff merges into develop`,
    releaseSummary: (commands: number) => `${commands} git commands per release`,
    hotfixSummary: "The hotfix went into main and develop; 1.1.0 ships free",
    forgotSummary: "Without the develop merge the bug is back in 1.1.0",
    guardFail: "release-guard fails",
    testFail: "go test fails",
    trunkSummary: (gitflow: number, forgot: number, trunk: number) =>
      `git commands: git-flow ${gitflow}, forgotten ${forgot}, trunk ${trunk}`,
    cherryPick: "cherry-pick",
  },
} as const satisfies Record<Locale, unknown>;
