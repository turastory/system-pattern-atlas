import type { Locale } from "@/shared/i18n/locale";

/** Words on the yagni scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "월별 주문 내보내기를 함수 하나로 만들 때와 플러그인 구조로 만들 때 (만든 예)",
    thumbTitle:
      "코드를 세 배 들고 있는 플러그인 구조도 실제로 온 변경에는 단순한 쪽과 비슷한 줄을 고치는 모습",
    simple: "simple",
    plugin: "plugin",
    rows: { codeLines: "코드 줄", testLines: "테스트 줄", tests: "테스트", exported: "공개 이름" },
    buildSummary: (code: number, test: number) => `plugin이 더 든 코드 ${code}줄, 테스트 ${test}줄`,
    ideas: "아이디어 9개로 그린 예시",
    idea: { improve: "개선", flat: "변화 없음", hurt: "악화" },
    ideasCount: (improve: number, flat: number, hurt: number) =>
      `개선 ${improve}, 변화 없음 ${flat}, 악화 ${hurt}`,
    ideasSummary: "Microsoft 실험에서 개선은 약 1/3",
    changes: { stream: "실제로 온 변경: 한 줄씩 쓰기", json: "예상한 변경: JSON 형식" },
    created: "새 파일",
    untouched: (n: number) => `안 바뀐 파일 ${n}개`,
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    streamSummary: (simple: number, plugin: number) =>
      `고친 코드 파일의 기존 줄: ${simple}줄과 ${plugin}줄`,
    jsonSummary: (simple: number, plugin: number) => `JSON 뒤 코드 줄: ${simple}줄과 ${plugin}줄`,
    deadcode: "deadcode가 본 함수",
    kept: "도달",
    dead: "도달 못 함",
    typesNote: "Exporter, Options 같은 타입은 함수가 아니라 대상 밖",
    deadSummary: (simple: number, plugin: number) =>
      `도달 못 한 함수: simple ${simple}개, plugin ${plugin}개`,
  },
  en: {
    title: "A monthly order export as one function and as a plugin design (constructed example)",
    thumbTitle:
      "The plugin design carries three times the code yet changes about as many lines as the simple one for the change that came",
    simple: "simple",
    plugin: "plugin",
    rows: {
      codeLines: "code lines",
      testLines: "test lines",
      tests: "tests",
      exported: "exported",
    },
    buildSummary: (code: number, test: number) =>
      `plugin carries ${code} more code and ${test} more test lines`,
    ideas: "an illustration of 9 ideas",
    idea: { improve: "improve", flat: "flat", hurt: "hurt" },
    ideasCount: (improve: number, flat: number, hurt: number) =>
      `improve ${improve}, flat ${flat}, hurt ${hurt}`,
    ideasSummary: "About 1/3 improved at Microsoft",
    changes: { stream: "change that came: write row by row", json: "change presumed: JSON" },
    created: "new file",
    untouched: (n: number) => `${n} files unchanged`,
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    streamSummary: (simple: number, plugin: number) =>
      `lines in the code files touched: ${simple} and ${plugin}`,
    jsonSummary: (simple: number, plugin: number) =>
      `code lines after JSON: ${simple} and ${plugin}`,
    deadcode: "functions deadcode looked at",
    kept: "reached",
    dead: "unreachable",
    typesNote: "Types such as Exporter and Options are not functions",
    deadSummary: (simple: number, plugin: number) =>
      `unreachable: simple ${simple}, plugin ${plugin}`,
  },
} as const satisfies Record<Locale, unknown>;
