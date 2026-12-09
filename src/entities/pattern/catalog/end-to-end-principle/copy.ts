import type { Locale } from "@/shared/i18n/locale";

import type {
  SceneId,
  StrategyId,
} from "@/entities/pattern/catalog/end-to-end-principle/simulation";

const ko = (n: number) => n.toLocaleString("ko-KR");
const en = (n: number) => n.toLocaleString("en-US");

/** Words on the end-to-end-principle scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "종단 간 원칙 모델 실행 기록",
    header: {
      hop: "홉마다 CRC-32 검사, 64패킷 파일 200개",
      e2e: "끝에서 SHA-256 검사만, 파일 200개",
      length: "파일 하나에 든 전송 횟수",
      both: "세 방식 비교, 파일 200개",
      ack: "확인 응답 방식, 16패킷 파일 200개",
    } satisfies Record<SceneId, string>,
    nodes: ["A", "G1", "G2", "G3", "B"],
    hopOk: "CRC 통과",
    swapped: "바이트 쌍 교환",
    endFail: "SHA-256 불일치",
    endOk: "SHA-256 일치",
    resent: (n: number) => `홉 재전송 ${ko(n)}번`,
    corrupt: (n: number, total: number, predicted: string) =>
      `손상된 채 저장된 파일 ${n}/${total} (예측 ${predicted})`,
    attempts: (n: number, total: number, mean: string) =>
      `파일 ${total}개에 전송 ${ko(n)}번, 파일당 ${mean}번`,
    linkSends: (n: number, ratio: string) => `링크 전송 ${ko(n)}번, 최소의 ${ratio}배`,
    noneCorrupt: "손상된 채 저장된 파일 0",
    axis: "파일의 패킷 수",
    lengthLegend: {
      e2e: (m: string, p: string) => `끝에서만 검사: 측정 ${m}, 예측 ${p}`,
      both: (m: string, p: string) => `둘 다: 측정 ${m}, 예측 ${p}`,
    },
    strategy: {
      hop: "홉 검사만",
      e2e: "끝 검사만",
      both: "둘 다",
    } satisfies Record<StrategyId, string>,
    corruptCount: (n: number) => `손상 ${n}`,
    cost: (ratio: string) => `전송 ${ratio}배`,
    ackRow: {
      deliveryAck: "배달 확인",
      e2eAck: "처리 확인",
      e2eAckDedup: "처리 확인과 ID",
    },
    lost: (n: number) => `잃음 ${n}`,
    duplicates: (n: number) => `중복 ${n}`,
    sends: (n: number) => `전송 ${n}`,
  },
  en: {
    title: "End-to-end principle model runs",
    header: {
      hop: "CRC-32 on every hop, 200 files of 64 packets",
      e2e: "SHA-256 at the end only, 200 files",
      length: "Attempts per file",
      both: "Three placements, 200 files",
      ack: "Acknowledgements, 200 files of 16 packets",
    } satisfies Record<SceneId, string>,
    nodes: ["A", "G1", "G2", "G3", "B"],
    hopOk: "CRC ok",
    swapped: "byte pair swapped",
    endFail: "SHA-256 mismatch",
    endOk: "SHA-256 match",
    resent: (n: number) => `hop resends ${en(n)}`,
    corrupt: (n: number, total: number, predicted: string) =>
      `files stored corrupt ${n}/${total} (predicted ${predicted})`,
    attempts: (n: number, total: number, mean: string) =>
      `${en(n)} sends for ${total} files, ${mean} per file`,
    linkSends: (n: number, ratio: string) => `link sends ${en(n)}, ${ratio}x the minimum`,
    noneCorrupt: "files stored corrupt 0",
    axis: "packets per file",
    lengthLegend: {
      e2e: (m: string, p: string) => `end check only: measured ${m}, predicted ${p}`,
      both: (m: string, p: string) => `both: measured ${m}, predicted ${p}`,
    },
    strategy: {
      hop: "hop checks",
      e2e: "end check",
      both: "both",
    } satisfies Record<StrategyId, string>,
    corruptCount: (n: number) => `corrupt ${n}`,
    cost: (ratio: string) => `sends ${ratio}x`,
    ackRow: {
      deliveryAck: "delivery ack",
      e2eAck: "end-to-end ack",
      e2eAckDedup: "end ack and file id",
    },
    lost: (n: number) => `lost ${n}`,
    duplicates: (n: number) => `duplicates ${n}`,
    sends: (n: number) => `sends ${n}`,
  },
} as const satisfies Record<Locale, unknown>;
