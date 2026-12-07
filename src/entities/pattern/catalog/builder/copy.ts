import type { Locale } from "@/shared/i18n/locale";

/** Words on the builder scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "HTTP 클라이언트 하나를 만드는 호출부 12곳과 생성 방식",
    thumbTitle:
      "설정 하나를 더하자 생성자 인자로 만드는 호출부 12곳은 모두 깨지고, 빌더로 만드는 호출부는 그대로인 모습",
    positionalSig: "NewClient(baseURL, timeout, retries, userAgent, certFile, keyFile)",
    addedSig: "NewClient(..., keyFile, maxConns)",
    configSig: "Config{BaseURL, Timeout, Retries, ..., MaxConns}",
    wanted: "필요한 값",
    filled: "기본값을 다시 쓴 값",
    valuesSummary: (written: number, wanted: number) =>
      `쓴 값 ${written}개, 그중 필요한 값 ${wanted}개`,
    broken: "컴파일 오류",
    addSummary: (go: number, ts: number) => `깨진 호출부: Go ${go}곳, TypeScript ${ts}곳`,
    retriesGot: (n: number) => `retries ${n}`,
    configSummary: (broken: number, asked: number, got: number) =>
      `깨진 호출부 ${broken}곳, 0회를 원한 ${asked}곳이 ${got}회 재시도`,
    chainOk: "Build: 통과",
    chainFail: "Build: 거절",
    okResult: (n: number) => `retries ${n}`,
    failResult: "cert file and key file go together",
    builderSummary: (broken: number, before: number, after: number) =>
      `깨진 호출부 ${broken}곳, 라이브러리 ${before}줄에서 ${after}줄`,
    variants: {
      positional: "생성자 인자",
      config: "설정 구조체",
      builder: "빌더",
      funcopts: "함수형 옵션",
    },
    ns: (ns: number) => `${ns} ns`,
    allocs: (allocs: number, bytes: number) => `할당 ${allocs}회, ${bytes} B`,
    benchSummary: (allocs: number, extra: number) =>
      `모두 할당 ${allocs}회, 함수형 옵션은 +${extra} ns`,
    exactOff: "exactOptionalPropertyTypes 끔",
    exactOn: "exactOptionalPropertyTypes 켬",
    caller: "retries: undefined",
    tscOk: "tsc 오류 0개",
    tscError: (code: string) => `tsc ${code}`,
    runtime: (value: string) => `retries = ${value}`,
    stopped: "컴파일에서 멈춤",
    tsSummary: "끄면 실행 중에, 켜면 컴파일에서 드러남",
  },
  en: {
    title: "Twelve call sites building one HTTP client, and how they build it",
    thumbTitle:
      "Adding one setting breaks all twelve call sites that pass constructor arguments, and none of the ones that use a builder",
    positionalSig: "NewClient(baseURL, timeout, retries, userAgent, certFile, keyFile)",
    addedSig: "NewClient(..., keyFile, maxConns)",
    configSig: "Config{BaseURL, Timeout, Retries, ..., MaxConns}",
    wanted: "value needed",
    filled: "default written again",
    valuesSummary: (written: number, wanted: number) =>
      `${written} values written, ${wanted} of them needed`,
    broken: "compile error",
    addSummary: (go: number, ts: number) => `broken call sites: Go ${go}, TypeScript ${ts}`,
    retriesGot: (n: number) => `retries ${n}`,
    configSummary: (broken: number, asked: number, got: number) =>
      `${broken} call sites broken; ${asked} asked for 0 retries, got ${got}`,
    chainOk: "Build: ok",
    chainFail: "Build: rejected",
    okResult: (n: number) => `retries ${n}`,
    failResult: "cert file and key file go together",
    builderSummary: (broken: number, before: number, after: number) =>
      `${broken} call sites broken; library ${before} to ${after} lines`,
    variants: {
      positional: "constructor args",
      config: "config struct",
      builder: "builder",
      funcopts: "functional options",
    },
    ns: (ns: number) => `${ns} ns`,
    allocs: (allocs: number, bytes: number) => `${allocs} alloc, ${bytes} B`,
    benchSummary: (allocs: number, extra: number) =>
      `${allocs} alloc each; functional options +${extra} ns`,
    exactOff: "exactOptionalPropertyTypes off",
    exactOn: "exactOptionalPropertyTypes on",
    caller: "retries: undefined",
    tscOk: "tsc: 0 errors",
    tscError: (code: string) => `tsc ${code}`,
    runtime: (value: string) => `retries = ${value}`,
    stopped: "stopped at compile time",
    tsSummary: "off: shows up at run time; on: at compile time",
  },
} as const satisfies Record<Locale, unknown>;
