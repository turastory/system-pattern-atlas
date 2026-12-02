import type { Role } from "@/entities/pattern/catalog/duplicate-processing/simulation";
import type { StepId } from "@/entities/pattern/catalog/duplicate-processing/stage";
import type { Locale } from "@/shared/i18n/locale";

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const millis = (ms: number) => ms.toLocaleString("en-US");

/** Words on the duplicate processing stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "중복 처리 시뮬레이션",
    kafka: "Kafka",
    payment: "결제 API",
    seconds,
    millis,
    committed: (offset: number) => `커밋 offset ${offset}`,
    committedShort: (offset: number) => `커밋 ${offset}`,
    committedTip:
      "그룹 billing이 마지막으로 커밋한 위치입니다. 파티션을 넘겨받은 컨슈머는 여기부터 다시 읽습니다.",
    timesTip: (order: string, times: number) => `${order}: 돈이 ${times}번 나갔습니다`,
    roles: {
      owner: "파티션 소유",
      standby: "대기",
      left: "그룹에서 빠짐",
      crashed: "중단",
    } satisfies Record<Role, string>,
    steps: {
      poll: (records: number) => `poll() ${records}건`,
      charge: (calls: number) => (calls > 0 ? `결제 ${calls}회` : "결제"),
      leave: (n: number) => (n > 0 ? `그룹 이탈 ×${n}` : "그룹 이탈"),
      crash: () => "c1 중단",
      assign: (n: number) => (n > 0 ? `재배정 ×${n}` : "재배정"),
      commit: (n: number) => (n > 0 ? `commitSync() ×${n}` : "commitSync()"),
      commitFailed: (n: number) =>
        n > 0 ? `CommitFailedException ×${n}` : "CommitFailedException",
    } satisfies Record<StepId, (n: number) => string>,
    budget: (records: number, chargeMs: number, total: number, limit: number, fits: boolean) =>
      `${records} × ${seconds(chargeMs)} = ${seconds(total)} ${fits ? "<" : "≥"} ${seconds(limit)}`,
    budgetShort: (
      records: number,
      chargeMs: number,
      _total: number,
      limit: number,
      fits: boolean,
    ) => `${records}×${seconds(chargeMs)} ${fits ? "<" : "≥"} ${seconds(limit)}`,
    most: (order: string) => `${order} 결제 횟수`,
    duplicates: (n: number) => `중복 결제 ${n}`,
    replayed: (n: number) => `재요청 ${n}`,
    observedOn: "Kafka 4.1.1에서 관찰",
    observedOverrun: "o-1~o-3 ×7, 커밋 0",
    observedFits: "모두 ×1, 커밋 3",
    observedCrash: (ms: string) => `중단 ${ms}ms 뒤 재배정`,
    observedTip:
      "같은 설정으로 Kafka 4.1.1에서 돌린 결과입니다. 이 시뮬레이션은 재배정을 30ms 뒤로 고정해 같은 시간에 한 바퀴를 더 돌고, o-1을 8번 결제합니다. 실측 재배정은 29~64ms(한 번 464ms) 걸렸습니다.",
    observedCrashTip:
      "Kafka 4.1.1에서 c1이 두 건을 결제하고 커밋 전에 멈추자, session.timeout.ms 6,000(하트비트 1,000ms)에서 6,998ms 뒤 c2가 파티션을 받아 같은 두 건을 다시 결제했습니다. 이 시뮬레이션은 6,000ms에 1,000ms를 더해 7,000ms 뒤 넘깁니다.",
    takeover: "session.timeout.ms",
    status: {
      left: "c1 그룹 이탈, 결제는 계속",
      crashed: "c1 중단, 세션 만료 대기",
      once: "주문마다 한 번 결제",
      duplicated: (n: number) => `중복 결제 ${n}건`,
      stuck: "돈은 한 번, 커밋 0",
    },
    legendFirst: "첫 결제",
    legendAgain: "다시 나간 결제",
    legendReplay: "첫 결과 반환",
    legendLeft: "그룹 밖에서 처리",
    modelSpec: (orders: number, chargeMs: number) =>
      `orders ${orders}  ${seconds(chargeMs)}/건  enable.auto.commit=false`,
    modelTip:
      "이 시뮬레이션에서 컨슈머 c1, c2가 주문 6건이 든 파티션 하나를 나눠 씁니다. 배치를 한 건씩 결제한 뒤 commitSync()를 부르고, poll() 간격이 max.poll.interval.ms를 넘으면 그 순간 그룹에서 빠집니다. 다른 컨슈머는 30ms 뒤 파티션을 받아 마지막 커밋 위치부터 다시 읽습니다. 빠진 컨슈머는 배치를 끝까지 결제하고 커밋에서 CommitFailedException을 받습니다.",
    consumerTitle: "컨슈머",
    consumerTip:
      "CommitFailedException은 그 배치를 다른 컨슈머가 다시 처리한다는 신호입니다. 예외가 났다고 이미 두 번 결제됐다는 뜻은 아닙니다.",
    records: "배치 크기",
    recordsTip: "poll() 한 번에 받는 레코드 수입니다. Kafka 기본값은 500입니다.",
    interval: "poll 간격 한도",
    intervalTip:
      "poll()을 이 시간 안에 다시 부르지 않으면 컨슈머가 스스로 그룹을 떠납니다. Kafka 기본값은 300,000ms이고 이 시뮬레이션은 초 단위로 줄였습니다.",
    paymentTitle: "결제 API",
    chargeTime: "결제 1건",
    chargeTimeTip: "결제 API 호출 한 번에 걸리는 시간입니다.",
    key: "멱등 키",
    keyTip:
      "결제 요청마다 charge:<주문 id> 키를 붙입니다. 결제 대행사는 같은 키의 재요청에 첫 결과를 돌려주고 돈을 다시 옮기지 않습니다. 호출 시간은 그대로 듭니다.",
    faultTitle: "장애",
    crash: "c1이 커밋 전에 중단",
    crashTip:
      "c1이 두 건을 결제한 뒤 commitSync() 전에 멈춥니다. 하트비트가 끊기고 session.timeout.ms가 지나야 c2가 파티션을 받습니다. 이 값은 classic 그룹 프로토콜(4.1 기본값)의 설정이고, consumer 프로토콜에서는 브로커의 group.consumer.session.timeout.ms가 정합니다.",
    story: {
      clock: (ms: number) => `t ${seconds(ms)}`,
      times: "주문별 결제 횟수",
      poll: (consumer: string, records: number) => `${consumer} poll() ${records}건`,
      charged: (consumer: string, order: string, again: boolean) =>
        again ? `${consumer} ${order} 다시 결제` : `${consumer} ${order} 결제`,
      replayed: (order: string) => `${order} 재요청, 첫 결과 반환`,
      left: (consumer: string) => `${consumer} 그룹 이탈, 결제는 계속`,
      crash: "c1 커밋 전에 중단",
      assigned: (consumer: string, offset: number) => `${consumer} offset ${offset}부터 읽음`,
      commit: (consumer: string, offset: number) => `${consumer} commitSync() offset ${offset}`,
      commitFailed: (consumer: string) => `${consumer} CommitFailedException`,
      noCommit: (n: number) => `중복 결제 ${n}건, 커밋 0`,
      replayedEnd: (n: number) => `중복 결제 0, 재요청 ${n}`,
    },
    related: "관련 항목",
    links: {
      "idempotency-key": "멱등 키",
      "idempotent-consumer": "멱등 컨슈머",
      "delivery-semantics": "전달 보장 수준",
    },
  },
  en: {
    title: "Duplicate processing simulation",
    kafka: "Kafka",
    payment: "Payment API",
    seconds,
    millis,
    committed: (offset: number) => `committed ${offset}`,
    committedShort: (offset: number) => `commit ${offset}`,
    committedTip:
      "The last offset group billing committed. A consumer that takes over the partition reads again from here.",
    timesTip: (order: string, times: number) => `${order}: money moved ${times} times`,
    roles: {
      owner: "owns partition",
      standby: "standby",
      left: "left group",
      crashed: "crashed",
    } satisfies Record<Role, string>,
    steps: {
      poll: (records: number) => `poll() ${records}`,
      charge: (calls: number) => (calls > 0 ? `charges ${calls}` : "charge"),
      leave: (n: number) => (n > 0 ? `left group ×${n}` : "left group"),
      crash: () => "c1 crashed",
      assign: (n: number) => (n > 0 ? `reassigned ×${n}` : "reassigned"),
      commit: (n: number) => (n > 0 ? `commitSync() ×${n}` : "commitSync()"),
      commitFailed: (n: number) =>
        n > 0 ? `CommitFailedException ×${n}` : "CommitFailedException",
    } satisfies Record<StepId, (n: number) => string>,
    budget: (records: number, chargeMs: number, total: number, limit: number, fits: boolean) =>
      `${records} × ${seconds(chargeMs)} = ${seconds(total)} ${fits ? "<" : "≥"} ${seconds(limit)}`,
    budgetShort: (
      records: number,
      chargeMs: number,
      _total: number,
      limit: number,
      fits: boolean,
    ) => `${records}×${seconds(chargeMs)} ${fits ? "<" : "≥"} ${seconds(limit)}`,
    most: (order: string) => `${order} charged`,
    duplicates: (n: number) => `duplicates ${n}`,
    replayed: (n: number) => `replayed ${n}`,
    observedOn: "observed on Kafka 4.1.1",
    observedOverrun: "o-1 to o-3 ×7, 0 commits",
    observedFits: "each ×1, 3 commits",
    observedCrash: (ms: string) => `reassigned ${ms}ms after crash`,
    observedTip:
      "The same settings run on Kafka 4.1.1. This simulation hands the partition over after a fixed 30 ms, fits one more round into the same time and charges o-1 8 times. The real handovers took 29 to 64 ms (once 464 ms).",
    observedCrashTip:
      "On Kafka 4.1.1, c1 charged two orders and stopped before its commit. With session.timeout.ms 6,000 (heartbeats every 1,000 ms), c2 got the partition 6,998 ms later and charged the same two again. This simulation hands it over after 6,000 ms plus 1,000 ms, 7,000 ms.",
    takeover: "session.timeout.ms",
    status: {
      left: "c1 left, still charging",
      crashed: "c1 down, session expiring",
      once: "each order charged once",
      duplicated: (n: number) => `${n} duplicate charges`,
      stuck: "money once, 0 commits",
    },
    legendFirst: "First charge",
    legendAgain: "Charged again",
    legendReplay: "First result returned",
    legendLeft: "Charged outside the group",
    modelSpec: (orders: number, chargeMs: number) =>
      `orders ${orders}  ${seconds(chargeMs)} each  enable.auto.commit=false`,
    modelTip:
      "In this simulation consumers c1 and c2 share one partition holding six orders. A consumer charges its batch one record at a time, then calls commitSync(). When its poll() gap passes max.poll.interval.ms it leaves the group at that moment. The other consumer gets the partition 30 ms later and reads again from the last committed offset. The one that left charges the rest of its batch and gets CommitFailedException on commit.",
    consumerTitle: "Consumer",
    consumerTip:
      "CommitFailedException signals that another consumer will process the batch again. It does not prove that a duplicate charge already happened.",
    records: "Batch size",
    recordsTip: "Records one poll() returns. The Kafka default is 500.",
    interval: "Poll gap limit",
    intervalTip:
      "A consumer that doesn't call poll() again within this time leaves the group by itself. The Kafka default is 300,000 ms; this simulation shrinks it to seconds.",
    paymentTitle: "Payment API",
    chargeTime: "One charge",
    chargeTimeTip: "How long one call to the payment API takes.",
    key: "Idempotency key",
    keyTip:
      "Each charge carries the key charge:<order id>. The provider answers a repeat with the first result and moves no money. The call still takes its time.",
    faultTitle: "Fault",
    crash: "c1 crashes before commit",
    crashTip:
      "c1 stops after two charges, before commitSync(). Its heartbeats end, and c2 gets the partition once session.timeout.ms passes. That setting belongs to the classic group protocol (the 4.1 default); with the consumer protocol the broker's group.consumer.session.timeout.ms decides.",
    story: {
      clock: (ms: number) => `t ${seconds(ms)}`,
      times: "Charges per order",
      poll: (consumer: string, records: number) => `${consumer} poll() ${records}`,
      charged: (consumer: string, order: string, again: boolean) =>
        again ? `${consumer} charges ${order} again` : `${consumer} charges ${order}`,
      replayed: (order: string) => `${order} repeated, first result back`,
      left: (consumer: string) => `${consumer} left the group, still charging`,
      crash: "c1 stops before commit",
      assigned: (consumer: string, offset: number) => `${consumer} reads from offset ${offset}`,
      commit: (consumer: string, offset: number) => `${consumer} commitSync() offset ${offset}`,
      commitFailed: (consumer: string) => `${consumer} CommitFailedException`,
      noCommit: (n: number) => `${n} duplicate charges, 0 commits`,
      replayedEnd: (n: number) => `0 duplicate charges, ${n} replayed`,
    },
    related: "Related",
    links: {
      "idempotency-key": "Idempotency key",
      "idempotent-consumer": "Idempotent consumer",
      "delivery-semantics": "Delivery semantics",
    },
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
