import type { SceneId } from "@/entities/pattern/catalog/continuous-delivery/simulation";
import type { Locale } from "@/shared/i18n/locale";
import type { StageName } from "@/snippets/continuous-delivery/delivery";

/** Words on the continuous-delivery scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "지속적 전달 로컬 실행 기록",
    header: {
      batch: "c1부터 c10까지 한 릴리스로, c7이 불량",
      pipeline: "변경 하나씩, 커밋에서 운영까지 다섯 번",
      small: "같은 변경 10개를 하나씩, 또는 묶어서",
      artifact: "같은 커밋으로 만든 바이너리의 sha256",
      flaky: "변경 20개, 통합 테스트가 서버를 기다리는 방식만 다름",
    } satisfies Record<SceneId, string>,
    stage: {
      build: "빌드",
      unit: "단위",
      integration: "통합",
      stage: "스테이지",
      smoke: "스모크",
      prod: "운영",
    } satisfies Record<StageName, string>,
    batch: {
      release: "릴리스 실패",
      bisect: (n: number) => `bisect ${n}번`,
      fix: "수정 릴리스",
      outcome: (steps: number, good: number, s: string) =>
        `c7 찾기 빌드 ${steps}번, 좋은 변경 ${good}개가 ${s}초 대기`,
    },
    leadTotal: (s: string) => `${s}초`,
    leadOutcome: (s: string) => `커밋에서 운영까지 중앙값 ${s}초`,
    small: {
      one: "변경 하나씩",
      ten: "10개 묶음",
      outcome: (s: string, held: number) => `변경당 ${s}초, 멈춘 변경 ${held}개`,
    },
    artifact: {
      columns: { build: "빌드", stage: "스테이지", prod: "운영" },
      rows: {
        "build-once": "한 번 빌드해 승격",
        "rebuild-same": "단계마다 재빌드",
        "rebuild-stamp": "재빌드, 빌드 시각 넣음",
        "rebuild-path": "재빌드, -trimpath 없음",
      },
      refused: "재빌드한 파일을 빌드 digest로 승격: 거부",
    },
    flaky: {
      sleep: "50ms만 기다리는 테스트",
      poll: "뜰 때까지 폴링하는 테스트",
      outcome: (runs: number, red: number, s: string) => `실행 ${runs}번, 실패 ${red}번, ${s}초`,
    },
    axis: (s: number) => `${s}초`,
    /** Stage names on the card, where each box is 25 units wide. */
    thumbStage: ["빌드", "단위", "통합", "스테이지", "스모크", "운영"],
    thumbDeployed: (n: number) => `운영에 ${n}개`,
  },
  en: {
    title: "Continuous delivery local runs",
    header: {
      batch: "c1 to c10 in one release, c7 is bad",
      pipeline: "One change at a time, commit to prod, five runs",
      small: "The same ten changes, one at a time or as a batch",
      artifact: "sha256 of binaries built from the same commit",
      flaky: "20 changes; only the integration test's wait differs",
    } satisfies Record<SceneId, string>,
    stage: {
      build: "build",
      unit: "unit",
      integration: "integration",
      stage: "stage",
      smoke: "smoke",
      prod: "prod",
    } satisfies Record<StageName, string>,
    batch: {
      release: "release fails",
      bisect: (n: number) => `bisect ${n} steps`,
      fix: "fixed release",
      outcome: (steps: number, good: number, s: string) =>
        `${steps} builds to find c7, ${good} good changes wait ${s} s`,
    },
    leadTotal: (s: string) => `${s} s`,
    leadOutcome: (s: string) => `Median commit to prod: ${s} s`,
    small: {
      one: "one at a time",
      ten: "batch of ten",
      outcome: (s: string, held: number) => `${s} s per change, ${held} held back`,
    },
    artifact: {
      columns: { build: "build", stage: "stage", prod: "prod" },
      rows: {
        "build-once": "build once, promote",
        "rebuild-same": "rebuild per stage",
        "rebuild-stamp": "rebuild with build time",
        "rebuild-path": "rebuild, no -trimpath",
      },
      refused: "Promote a rebuild with the build's digest: refused",
    },
    flaky: {
      sleep: "test sleeps 50 ms",
      poll: "test polls until ready",
      outcome: (runs: number, red: number, s: string) => `${runs} runs, ${red} red, ${s} s`,
    },
    axis: (s: number) => `${s} s`,
    thumbStage: ["build", "unit", "integ", "stage", "smoke", "prod"],
    thumbDeployed: (n: number) => `${n} in prod`,
  },
} as const satisfies Record<Locale, unknown>;
