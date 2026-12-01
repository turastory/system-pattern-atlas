import type { ClientName } from "@/entities/pattern/catalog/eventual-consistency/simulation";
import type { ReadKind } from "@/entities/pattern/catalog/eventual-consistency/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the eventual consistency stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "최종 일관성 시뮬레이션",
    clients: { writer: "작성자", A: "리더 A", B: "리더 B" } satisfies Record<ClientName, string>,
    /** Step names. */
    write: "쓰기",
    read: "읽기",
    repair: "읽기 복구",
    acked: "확인된 쓰기",
    applied: (applied: number, needed: number) => `적용 ${applied}/${needed}`,
    readValue: (value: string) => `읽음 ${value}`,
    overlap: "R + W > N",
    overlapTip:
      "읽기가 묻는 복제본 수 R과 쓰기가 기다리는 복제본 수 W의 합이 N보다 크면, 모든 읽기가 확인된 쓰기를 받은 복제본을 적어도 하나 묻습니다.",
    stale: "옛 값 읽기",
    back: (count: number) => `뒤로 감 ${count}`,
    staleTip:
      "옛 값은 확인된 마지막 쓰기보다 오래된 읽기입니다. 뒤로 감은 같은 클라이언트가 이미 본 값보다 오래된 읽기, 또는 작성자가 자기 쓰기를 못 본 읽기입니다.",
    converged: "수렴",
    phases: { replicating: "복제 중", converged: "수렴" },
    kinds: {
      fresh: "최신 읽기",
      stale: "옛 값",
      back: "뒤로 감",
    } satisfies Record<ReadKind, string>,
    ackedLine: "확인된 쓰기",
    writerTitle: "작성자",
    writerTip:
      "드라이버는 쓰기를 세 복제본에 모두 보내고, 일관성 수준만큼 복제본이 적용하면 확인을 돌려줍니다. 작성자는 확인 0.1초 뒤 같은 키를 읽습니다.",
    writeLevel: "쓰기 수준",
    readersTitle: "리더",
    readersTip:
      "리더는 0.3초마다 키를 읽고, 읽을 때마다 다른 복제본부터 묻습니다. 일관성 수준만큼 복제본에 묻고 타임스탬프가 가장 새 값을 고릅니다. 설정은 실행 프로필 profiles.feed-read에 둡니다.",
    readLevel: "읽기 수준",
    replicasTitle: "복제본",
    replicasTip:
      "r2는 복제 지연만큼, r3는 두 배만큼 늦게 쓰기를 적용합니다. 지연 값은 이 시뮬레이션용입니다.",
    delay: "복제 지연",
    tableTitle: "테이블",
    readRepair: "읽기 복구",
    readRepairTip:
      "BLOCKING은 둘 이상 묻는 읽기가 옛 복제본에 새 값을 써 준 뒤 답합니다. NONE은 고치지 않습니다. ONE 읽기는 한 복제본만 물어 고치지 않습니다.",
  },
  en: {
    title: "Eventual consistency simulation",
    clients: { writer: "Writer", A: "Reader A", B: "Reader B" } satisfies Record<
      ClientName,
      string
    >,
    write: "write",
    read: "read",
    repair: "read repair",
    acked: "Acknowledged",
    applied: (applied: number, needed: number) => `applied ${applied}/${needed}`,
    readValue: (value: string) => `read ${value}`,
    overlap: "R + W > N",
    overlapTip:
      "When the replicas a read asks (R) plus the replicas a write waits for (W) exceed N, every read asks at least one replica that has the acknowledged write.",
    stale: "Stale reads",
    back: (count: number) => `went back ${count}`,
    staleTip:
      "Stale: older than the last acknowledged write. Went back: older than a value the same client already saw, or the writer missing its own write.",
    converged: "converged",
    phases: { replicating: "Replicating", converged: "Converged" },
    kinds: {
      fresh: "Latest",
      stale: "Stale",
      back: "Went back",
    } satisfies Record<ReadKind, string>,
    ackedLine: "Acknowledged write",
    writerTitle: "Writer",
    writerTip:
      "The driver sends every write to all three replicas and acknowledges it once as many replicas as the level asks have applied it. The writer reads the key 0.1 s after each acknowledgement.",
    writeLevel: "Write level",
    readersTitle: "Readers",
    readersTip:
      "Each reader reads the key every 0.3 s and starts at a different replica each time. It asks as many replicas as the level says and keeps the newest timestamp. The setting lives in the profiles.feed-read execution profile.",
    readLevel: "Read level",
    replicasTitle: "Replicas",
    replicasTip:
      "r2 applies a write one replication delay late, r3 two. The delays are for the simulation.",
    delay: "Replication delay",
    tableTitle: "Table",
    readRepair: "Read repair",
    readRepairTip:
      "BLOCKING: a read that asks two or more replicas writes the newest value to stale ones before it answers. NONE leaves them. A read at ONE asks one replica and never repairs.",
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
