import type { Locale } from "@/shared/i18n/locale";

/** Words on the property-based-testing scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "버그가 있는 run-length 디코더와 금액 나누기를 예시와 무작위 입력으로 확인한 결과",
    thumbTitle:
      "무작위로 만든 입력이 decode(encode(x))를 지나 초록으로 나오다가 하나가 빨갛게 실패하고, 그 긴 문자열이 aaaaaaaaaa로 줄어드는 모습",
    examples: "예시 테스트",
    passed: (pass: number, total: number) => `${pass}/${total} 통과`,
    property: "decode(encode(x)) = x",
    generator: {
      plain: "fc.string(a, b, c)",
      medium: 'size "medium"',
      runs: "같은 글자 묶음",
    },
    seedsFailed: (failed: number, swept: number) => `반례를 찾은 시드 ${failed}/${swept}`,
    seedAxis: "시드 1~100, 시드마다 100개 입력",
    runsToFail: (median: number) => `첫 실패까지 중앙값 ${median}번째 입력`,
    quickLine: (plain: number, runs: number) =>
      `Go testing/quick: 균등 글자 ${plain}/100, 묶음 ${runs}/100`,
    raw: (length: number) => `처음 찾은 입력 ${length}자`,
    shrunk: (shrinks: number) => `축소 ${shrinks}번`,
    quickNoShrink: (length: number) => `testing/quick: 축소 없음, 중앙값 ${length}자`,
    rapidShrink: (failed: number, seeds: number) => `rapid: ${failed}/${seeds} 시드가 aaaaaaaaaa`,
    splitShrink: (hit: number, total: number) => `나누기: ${hit}/${total} 시드만 [1, 2]까지`,
    unpinned: "시드 미고정 5회",
    seedLabel: (n: number) => `시드 ${n}`,
    differentSeeds: (n: number) => `서로 다른 시드 ${n}개`,
    replay: "seed=1, path로 다시 실행",
    replayResult: (runs: number) => `${runs}번째 입력에서 같은 반례`,
    pin: "찾은 반례는 예시 테스트로 고정",
  },
  en: {
    title:
      "A buggy run-length decoder and cents split, checked with examples and with generated inputs",
    thumbTitle:
      "Generated inputs pass through decode(encode(x)) and come out green until one comes out red, and that long string shrinks to aaaaaaaaaa",
    examples: "example tests",
    passed: (pass: number, total: number) => `${pass}/${total} passed`,
    property: "decode(encode(x)) = x",
    generator: {
      plain: "fc.string(a, b, c)",
      medium: 'size "medium"',
      runs: "runs of one letter",
    },
    seedsFailed: (failed: number, swept: number) => `seeds that found it: ${failed}/${swept}`,
    seedAxis: "seeds 1 to 100, 100 inputs each",
    runsToFail: (median: number) => `median input to first failure: ${median}`,
    quickLine: (plain: number, runs: number) =>
      `Go testing/quick: uniform ${plain}/100, runs ${runs}/100`,
    raw: (length: number) => `first failing input: ${length} chars`,
    shrunk: (shrinks: number) => `shrunk ${shrinks} times`,
    quickNoShrink: (length: number) => `testing/quick: no shrinking, median ${length} chars`,
    rapidShrink: (failed: number, seeds: number) =>
      `rapid: ${failed}/${seeds} seeds give aaaaaaaaaa`,
    splitShrink: (hit: number, total: number) => `split: only ${hit}/${total} seeds reach [1, 2]`,
    unpinned: "5 runs, seed not pinned",
    seedLabel: (n: number) => `seed ${n}`,
    differentSeeds: (n: number) => `${n} different seeds`,
    replay: "rerun with seed=1 and its path",
    replayResult: (runs: number) => `same counterexample on input ${runs}`,
    pin: "the counterexample becomes an example test",
  },
} as const satisfies Record<Locale, unknown>;
