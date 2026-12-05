import type {
  BandKind,
  MarkId,
  ResultId,
  SceneId,
} from "@/entities/pattern/catalog/network-partition/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the network-partition scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "네트워크 파티션 실행 기록",
    header: {
      full: "etcd 3.6.6, 리더를 나머지 둘에서 끊음",
      clientView: "etcd 3.6.6, 클라이언트 타임아웃 3000ms",
      partial: "etcd 3.6.6, 리더와 팔로워 하나 사이만 끊음",
      simplex: "etcd 3.6.6, 리더가 팔로워 하나의 패킷만 버림",
      sides: "etcd 3.6.6, 분할 중 양쪽에서 읽기",
      noPreVote: "etcd 3.6.6, --pre-vote=false, 리더와 팔로워 하나 사이만 끊음",
    } satisfies Record<SceneId, string>,
    lane: { cut: "분리됨", paused: "일시 정지", killed: "종료됨" } as Record<string, string>,
    band: {
      leader: "리더",
      noLeader: "리더 없음",
      cut: "분리됨",
      dropIn: "한 방향 차단",
      paused: "일시 정지",
      killed: "종료됨",
    } satisfies Record<BandKind, string>,
    result: {
      ok: "성공",
      serverTimeout: "request timed out",
      clientTimeout: "타임아웃",
      refused: "연결 거부",
      value: "",
    } satisfies Record<ResultId, string>,
    mark: {
      termRange: (value: string) => `term 2에서 ${value}로`,
      noLeaderFor: (value: string) => `리더 없음 ${value}s`,
    } satisfies Record<MarkId, (value: string) => string>,
    heal: "복구",
    term: (value: string) => `term ${value}`,
    span: (ms: string) => `${ms} ms`,
    outcome: {
      full: "다수 쪽만 다시 씀",
      clientView: "끊김과 멈춤은 같은 타임아웃",
      partial: "e3로는 성공, e2로는 타임아웃",
      simplex: "한 방향 차단에도 리더 잃음",
      sides: "소수 쪽은 옛 값 또는 거절",
      noPreVote: "복구 뒤 리더가 바뀜",
    } satisfies Record<SceneId, string>,
    thumb: { leader: "리더", timeout: "타임아웃" },
  },
  en: {
    title: "Network partition runs",
    header: {
      full: "etcd 3.6.6, leader cut off from the other two",
      clientView: "etcd 3.6.6, client timeout 3000 ms",
      partial: "etcd 3.6.6, only the leader-follower link cut",
      simplex: "etcd 3.6.6, leader drops one follower's packets",
      sides: "etcd 3.6.6, reads on both sides of the cut",
      noPreVote: "etcd 3.6.6, --pre-vote=false, one link cut",
    } satisfies Record<SceneId, string>,
    lane: { cut: "cut off", paused: "paused", killed: "killed" } as Record<string, string>,
    band: {
      leader: "leader",
      noLeader: "no leader",
      cut: "cut off",
      dropIn: "one-way drop",
      paused: "paused",
      killed: "killed",
    } satisfies Record<BandKind, string>,
    result: {
      ok: "ok",
      serverTimeout: "request timed out",
      clientTimeout: "timeout",
      refused: "refused",
      value: "",
    } satisfies Record<ResultId, string>,
    mark: {
      termRange: (value: string) => `term 2 to ${value}`,
      noLeaderFor: (value: string) => `no leader ${value} s`,
    } satisfies Record<MarkId, (value: string) => string>,
    heal: "healed",
    term: (value: string) => `term ${value}`,
    span: (ms: string) => `${ms} ms`,
    outcome: {
      full: "Only the majority writes again",
      clientView: "Cut off and paused: same timeout",
      partial: "Via e3 ok, via e2 timeout",
      simplex: "One-way drop still loses the leader",
      sides: "Minority: old value or refusal",
      noPreVote: "Leader changes after the heal",
    } satisfies Record<SceneId, string>,
    thumb: { leader: "leader", timeout: "timeout" },
  },
} as const satisfies Record<Locale, unknown>;
