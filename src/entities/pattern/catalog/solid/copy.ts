import { RECORDED } from "@/entities/pattern/catalog/solid/recordedRuns";
import type {
  Outcome,
  RowId,
  RowValue,
  SceneId,
} from "@/entities/pattern/catalog/solid/simulation";
import type { Locale } from "@/shared/i18n/locale";

const { srp, ocp, lsp, isp, dip } = RECORDED;
const perCell = Math.round(dip.directDeps / 20);

/** Words on the SOLID scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "SOLID 원칙 시뮬레이션",
    setup: {
      srp: "급여 계산과 CSV 보고서, 테스트 4개",
      ocp: "보고서 내보내기에 TSV 형식을 더하기",
      lsp: "Store 인터페이스, 구현 2개, 공유 계약 검사 4개",
      isp: "클라이언트 3개의 테스트 가짜",
      dip: "go list -deps: billing이 끌어오는 패키지",
    } satisfies Record<SceneId, string>,
    captions: {
      srp: [
        "CSV 구분자를 세미콜론으로, 합친 패키지",
        "같은 변경, 나눈 패키지(pay는 캐시)",
        "원천징수율 3%를 3.3%로, 합친 패키지",
        "같은 변경, 나눈 패키지(csvreport도 다시)",
      ],
      ocp: [
        "TSV 형식 추가 요청",
        "switch: export.go의 switch 2곳을 고침",
        "등록: tsv.go를 새로 더함",
      ],
      lsp: [
        "검사 1: 넣은 값을 돌려줌",
        "검사 2: 같은 키는 덮어씀",
        "검사 3: 없는 키는 없음",
        "검사 4: 넣은 키 5개를 모두 유지",
        "Sessions: 5명 로그인 뒤 다시 확인",
      ],
      isp: [
        "Storage의 메서드 8개를 다 채운 가짜",
        "쓰는 메서드만 채운 가짜",
        "Storage에 Compact()를 더함",
      ],
      dip: ["billing이 smtp 패키지를 import", "billing이 Notifier를 선언, smtp가 구현"],
    } satisfies Record<SceneId, readonly string[]>,
    row: {
      mixedFormat: "합침: 형식 변경",
      splitFormat: "나눔: 형식 변경",
      mixedTax: "합침: 세율 변경",
      splitTax: "나눔: 세율 변경",
      switch: "switch 분기",
      registry: "Exporter 등록",
      mapContract: "MapStore 계약",
      boundedContract: "BoundedStore 계약",
      mapSessions: "MapStore 세션",
      boundedSessions: "BoundedStore 세션",
      "fat-reportFake": "Storage: Report",
      "fat-uploadFake": "Storage: Upload",
      "fat-sweepFake": "Storage: Sweep",
      "split-reportFake": "나눔: Report",
      "split-uploadFake": "나눔: Upload",
      "split-sweepFake": "나눔: Sweep",
      direct: "직접 import",
      inverted: "Notifier 소유",
    } satisfies Record<RowId, string>,
    legend: {
      srp: "주황: go test가 다시 돈 테스트, 빈칸: 캐시된 결과",
      ocp: "회색: 그대로, 주황: 고친 기존 파일, 파랑: 새 파일",
      lsp: "빨강: 실패한 검사, 세션이 사라진 사용자",
      isp: "회색: 클라이언트가 부르는 메서드, 주황: 빈 메서드",
      dip: `칸 하나가 패키지 약 ${perCell}개`,
    } satisfies Record<SceneId, string>,
    value: (v: RowValue): string =>
      v.kind === "ratio"
        ? `${v.n}/${v.total}`
        : v.kind === "edited"
          ? `수정 ${v.n}`
          : v.kind === "methods"
            ? `메서드 ${v.n}`
            : v.kind === "build"
              ? v.ok
                ? "통과"
                : "빌드 실패"
              : `${v.n}개`,
    outcome: {
      "fewer-reruns": `형식 변경: 다시 돈 테스트 ${srp.format.mixedRerun}개 대 ${srp.format.splitRerun}개`,
      "no-edit": `고친 기존 파일 ${ocp.switch.edited.length}개 대 ${ocp.registry.edited.length}개`,
      "contract-caught": `컴파일은 통과, 계약 검사 ${lsp.checks - lsp.boundedPassed}개 실패`,
      "no-stubs": `빈 메서드 ${isp.fat.unusedStubs}개 대 ${isp.split.unusedStubs}개`,
      "fewer-deps": `의존 패키지 ${dip.directDeps}개 대 ${dip.invertedDeps}개`,
    } satisfies Record<Outcome, string>,
  },
  en: {
    title: "SOLID principles simulation",
    setup: {
      srp: "Pay rule and CSV report, 4 tests",
      ocp: "Add a TSV format to the report export",
      lsp: "One Store interface, two stores, a 4-check contract",
      isp: "Test fakes for three clients",
      dip: "go list -deps: what billing pulls in",
    } satisfies Record<SceneId, string>,
    captions: {
      srp: [
        "CSV delimiter to semicolon, one package",
        "Same change, split packages (pay cached)",
        "Withholding 3% to 3.3%, one package",
        "Same change, split (csvreport reruns too)",
      ],
      ocp: [
        "A TSV format is requested",
        "switch: two switches in export.go edited",
        "registry: tsv.go added",
      ],
      lsp: [
        "Check 1: get returns what was put",
        "Check 2: put overwrites",
        "Check 3: a missing key is absent",
        "Check 4: keeps every one of 5 keys",
        "Sessions: 5 users log in, then checked",
      ],
      isp: [
        "Fakes that fill in all 8 Storage methods",
        "Fakes with only the methods called",
        "Storage gains Compact()",
      ],
      dip: ["billing imports the smtp package", "billing declares Notifier, smtp implements it"],
    } satisfies Record<SceneId, readonly string[]>,
    row: {
      mixedFormat: "together: format",
      splitFormat: "split: format",
      mixedTax: "together: tax",
      splitTax: "split: tax",
      switch: "switch",
      registry: "Exporter registry",
      mapContract: "MapStore contract",
      boundedContract: "BoundedStore contract",
      mapSessions: "MapStore sessions",
      boundedSessions: "BoundedStore sessions",
      "fat-reportFake": "Storage: Report",
      "fat-uploadFake": "Storage: Upload",
      "fat-sweepFake": "Storage: Sweep",
      "split-reportFake": "small: Report",
      "split-uploadFake": "small: Upload",
      "split-sweepFake": "small: Sweep",
      direct: "direct import",
      inverted: "owns Notifier",
    } satisfies Record<RowId, string>,
    legend: {
      srp: "Orange: tests go test ran again, empty: cached",
      ocp: "Grey: untouched, orange: edited, blue: new file",
      lsp: "Red: a failed check, a user whose session is gone",
      isp: "Grey: methods the client calls, orange: empty stubs",
      dip: `One cell is about ${perCell} packages`,
    } satisfies Record<SceneId, string>,
    value: (v: RowValue): string =>
      v.kind === "ratio"
        ? `${v.n}/${v.total}`
        : v.kind === "edited"
          ? `${v.n} edited`
          : v.kind === "methods"
            ? `${v.n} methods`
            : v.kind === "build"
              ? v.ok
                ? "builds"
                : "fails"
              : `${v.n} pkgs`,
    outcome: {
      "fewer-reruns": `Format change: ${srp.format.mixedRerun} tests rerun against ${srp.format.splitRerun}`,
      "no-edit": `${ocp.switch.edited.length} existing file edited against ${ocp.registry.edited.length}`,
      "contract-caught": `Compiles, fails ${lsp.checks - lsp.boundedPassed} contract check`,
      "no-stubs": `${isp.fat.unusedStubs} empty stubs against ${isp.split.unusedStubs}`,
      "fewer-deps": `${dip.directDeps} packages pulled in against ${dip.invertedDeps}`,
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;
