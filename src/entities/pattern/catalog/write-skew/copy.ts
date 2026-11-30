import type { Locale } from "@/shared/i18n/locale";

/** Words on the write skew stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "쓰기 스큐 시뮬레이션",
    playback: { play: "재생", pause: "일시 정지", step: "다음 단계", speed: "속도" },
    back: "이전 단계",
    restart: "처음으로",
    stepOf: (step: number, total: number) => `단계 ${step}/${total}`,
    database: "데이터베이스",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 (InnoDB)" },
    isolation: "격리 수준",
    scenario: "예시",
    scenarios: {
      doctors: "당직 의사",
      booking: "회의실 예약",
      "booking-empty": "회의실 예약 (빈 테이블)",
    },
    scenarioRule: {
      doctors:
        "규칙: 교대마다 당직 의사가 한 명 이상 있어야 합니다. 각자 당직이 2명 이상일 때만 빠집니다.",
      booking:
        "규칙: 같은 방, 같은 시간대 예약은 하나뿐이어야 합니다. 겹치는 예약이 없을 때만 넣습니다. 다른 시간대(10:00~11:00) 예약이 하나 있습니다.",
      "booking-empty":
        "규칙은 같고, 테이블이 비어 있습니다. FOR UPDATE로 잠글 행이 하나도 없습니다.",
    },
    lockingRead: "읽기를 SELECT ... FOR UPDATE로",
    lanesTitle: "두 트랜잭션의 실행 순서",
    rows: (count: number) => `${count}행`,
    waiting: "대기 중",
    waitedUntil: (step: number) => `${step}단계까지 대기`,
    skippedCondition: (rows: number | null) => `건너뜀: ${rows ?? 0}행을 읽어 조건 불충족`,
    skippedFailed: "건너뜀: 이미 실패",
    currentStep: "방금 실행한 문장",
    noStep: "다음 단계를 누르면 T1부터 시작합니다.",
    result: "결과",
    ok: "성공",
    sessions: {
      idle: "시작 전",
      active: "진행 중",
      waiting: "잠금 대기",
      committed: "커밋",
      aborted: "롤백됨",
    },
    outcomeTitle: "결과",
    outcomePending: "8단계가 끝나면 결과가 나옵니다.",
    outcomes: {
      anomaly: "둘 다 커밋했고 규칙이 깨졌습니다 (쓰기 스큐)",
      aborted: "데이터베이스가 한쪽을 오류로 되돌렸습니다",
      waited: "한쪽이 잠금을 기다린 뒤 바뀐 값을 읽고 물러났습니다",
      "waited-aborted": "한쪽이 잠금을 기다린 뒤 오류로 되돌려졌습니다",
    },
    finalState: {
      doctors: (count: number) => `당직 의사 ${count}명`,
      booking: (count: number) => `겹치는 예약 ${count}건`,
      "booking-empty": (count: number) => `겹치는 예약 ${count}건`,
    },
    retryNote:
      "실제 애플리케이션은 오류를 받은 트랜잭션을 처음부터 다시 실행합니다. 다시 읽으면 상대의 커밋이 보여 규칙을 지킵니다.",
    recorded: (date: string, pg: string, mysql: string) =>
      `모든 단계는 ${date}에 Docker ${pg}, ${mysql}에서 실제로 실행해 기록한 결과입니다.`,
    thumb: {
      onCall: (count: number) => `당직 ${count}명`,
      broken: "규칙 깨짐",
      rows: (count: number) => `${count}명 확인`,
    },
  },
  en: {
    title: "Write skew simulation",
    playback: { play: "Play", pause: "Pause", step: "Next step", speed: "Speed" },
    back: "Previous step",
    restart: "Restart",
    stepOf: (step: number, total: number) => `Step ${step}/${total}`,
    database: "Database",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 (InnoDB)" },
    isolation: "Isolation level",
    scenario: "Example",
    scenarios: {
      doctors: "On-call doctors",
      booking: "Room booking",
      "booking-empty": "Room booking (empty table)",
    },
    scenarioRule: {
      doctors:
        "Rule: at least one doctor on call per shift. Each doctor leaves only if the read shows two or more on call.",
      booking:
        "Rule: one booking per room and time slot. Each inserts only if no overlapping booking exists. One booking for another slot (10:00 to 11:00) is already there.",
      "booking-empty": "Same rule, but the table is empty. FOR UPDATE has no row to lock.",
    },
    lockingRead: "Read with SELECT ... FOR UPDATE",
    lanesTitle: "Interleaving of the two transactions",
    rows: (count: number) => `${count} ${count === 1 ? "row" : "rows"}`,
    waiting: "waiting",
    waitedUntil: (step: number) => `waited until step ${step}`,
    skippedCondition: (rows: number | null) => `skipped: read ${rows ?? 0}, condition false`,
    skippedFailed: "skipped: already failed",
    currentStep: "Statement just issued",
    noStep: "Press Next step to start with T1.",
    result: "Result",
    ok: "OK",
    sessions: {
      idle: "not started",
      active: "running",
      waiting: "waiting for a lock",
      committed: "committed",
      aborted: "rolled back",
    },
    outcomeTitle: "Outcome",
    outcomePending: "The outcome shows after step 8.",
    outcomes: {
      anomaly: "Both committed and the rule broke (write skew)",
      aborted: "The database rolled one side back with an error",
      waited: "One side waited for the lock, read the new value and backed off",
      "waited-aborted": "One side waited for the lock, then got an error",
    },
    finalState: {
      doctors: (count: number) => `${count} doctor${count === 1 ? "" : "s"} on call`,
      booking: (count: number) => `${count} overlapping booking${count === 1 ? "" : "s"}`,
      "booking-empty": (count: number) => `${count} overlapping booking${count === 1 ? "" : "s"}`,
    },
    retryNote:
      "A real application runs the failed transaction again from the start. The new read sees the other commit, so the rule holds.",
    recorded: (date: string, pg: string, mysql: string) =>
      `Every step was run and recorded on ${date} on Docker ${pg} and ${mysql}.`,
    thumb: {
      onCall: (count: number) => `${count} on call`,
      broken: "rule broken",
      rows: (count: number) => `sees ${count}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
