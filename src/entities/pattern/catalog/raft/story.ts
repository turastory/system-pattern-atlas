import type { SceneId } from "@/entities/pattern/catalog/raft/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/raft.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/raft에서 기록한 실행입니다
// (etcd v3.6.6 멤버 3개, quay.io/coreos/etcd:v3.6.6, heartbeat 100ms, election 1000ms).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "복제 로그",
        gloss:
          "모든 멤버가 같은 순서로 쌓는 명령 목록입니다. 같은 로그를 같은 순서로 적용하면 상태 기계가 같은 상태가 됩니다.",
      },
      {
        term: "term",
        gloss:
          "Raft가 시간을 나누는 번호입니다. 선거마다 1씩 오르고, 한 term에는 리더가 많아야 하나입니다. 더 큰 term을 본 멤버는 그 term으로 따라갑니다.",
      },
      {
        term: "선거 타임아웃",
        gloss:
          "팔로워가 리더의 소식 없이 기다리는 시간입니다. 지나면 후보가 되어 선거를 시작합니다. etcd는 설정값과 그 2배 사이에서 무작위로 고릅니다.",
      },
      {
        term: "커밋 인덱스",
        gloss:
          "과반에 저장되어 상태 기계에 적용해도 되는 마지막 로그 위치입니다. 리더가 정하고 다음 메시지에 실어 팔로워에 알립니다.",
      },
      {
        term: "로그 일치 성질",
        gloss:
          "두 로그에 index와 term이 같은 항목이 있으면, 그 위치까지 두 로그가 모두 같다는 Raft의 성질입니다.",
      },
      {
        term: "선거 제한",
        gloss:
          "후보의 로그가 자기 로그보다 뒤처졌으면 표를 주지 않는 규칙입니다. 마지막 항목의 term을 먼저, 같으면 길이를 비교합니다.",
      },
      {
        term: "비투표 멤버",
        gloss:
          "로그는 복제받지만 과반 계산과 선거에 끼지 않는 멤버입니다. etcd는 learner라고 부르고, 따라잡은 뒤에만 투표 멤버로 승격합니다.",
      },
    ],
    chapters: [
      {
        keyword: "복제 로그",
        title: "리더 하나가 로그를 복제하기",
        scene: "replicate",
        body: [
          "여러 서버가 같은 상태를 가지려면, 같은 명령을 같은 순서로 적용하면 됩니다. Raft는 이 명령 목록을 **복제 로그**로 두고, 모든 쓰기를 리더 하나가 받아 자기 로그에 붙인 뒤 팔로워에 복제합니다. etcd 문서도 Raft를 리더 기반 합의라고 설명합니다.",
          "리더는 항목이 멤버 과반에 저장되면 커밋합니다. 그래서 다섯 멤버는 둘이 멈춰도 계속 씁니다. 과반이 왜 충분한지는 [쿼럼](quorum)에서 다룹니다. Raft 논문은 이 방식이 (multi-)[팍소스](paxos)와 같은 결과를 내면서 이해하기 쉽게 설계했다고 설명합니다.",
          "이 장면은 etcd 3.6.6 멤버 3개로 기록한 실행입니다. 리더 e2에 put x=1을 보내자 3.8ms 뒤 ok가 왔고, 세 멤버의 index가 모두 8에서 9로 올랐습니다.",
        ],
        note: {
          kind: "limit",
          text: "리더가 멈추면 쓰기를 받을 곳이 없습니다. 누가 언제 다음 리더가 될까요?",
        },
      },
      {
        keyword: "term",
        title: "하트비트가 끊기면 리더 새로 뽑기",
        scene: "election",
        body: [
          "리더는 [하트비트](heartbeat)를 주기적으로 보냅니다. 팔로워가 정해진 시간 동안 하트비트를 받지 못하면 리더가 없다고 보고, **term**을 1 올린 후보가 되어 다른 멤버에게 표를 요청합니다. 멤버는 한 term에 한 표만 주므로, 과반 표를 얻은 후보 하나만 그 term의 리더가 됩니다.",
          "term은 Raft의 논리 시계 역할도 합니다. 메시지에 실린 term이 자기 것보다 크면 멤버는 그 term으로 올리고 팔로워가 됩니다. 그래서 오래된 리더가 돌아와도 더 큰 term을 보는 순간 물러납니다.",
          "이 장면은 term 2의 리더 e2를 docker kill로 멈춘 실행입니다. e3이 term 3 후보가 되어 표를 얻었고, kill부터 1,009ms 뒤 리더가 됐습니다. etcd는 후보가 되기 전에 사전 투표(Pre-Vote)로 이길 수 있는지 먼저 묻습니다. 끊겼던 멤버가 term을 올려 리더를 흔드는 문제는 [네트워크 파티션](network-partition)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "두 팔로워가 거의 같은 순간에 후보가 되면 표가 나뉘어 아무도 과반을 얻지 못합니다. 같은 일이 되풀이되지 않게 하려면 어떻게 해야 할까요?",
        },
      },
      {
        keyword: "선거 타임아웃",
        title: "선거 타임아웃을 무작위로 고르기",
        scene: "timeouts",
        body: [
          "Raft는 **선거 타임아웃**을 멤버마다 무작위로 고릅니다. 논문은 150~300ms 사이에서 고르는 예를 들고, 보통 한 멤버만 먼저 타임아웃되어 다른 멤버가 타임아웃되기 전에 이긴다고 설명합니다. 표가 나뉘어도 각 후보가 다시 무작위 시간을 기다린 뒤 새 선거를 시작합니다.",
          "etcd는 설정값과 그 2배 사이에서 타임아웃을 고릅니다. 이 장면은 heartbeat/election을 50/500, 100/1000, 300/3000ms로 바꿔 가며 리더를 5번씩 kill한 실행입니다. kill부터 새 리더까지 500ms 설정은 583~865ms, 1000ms 설정은 1,009~1,812ms, 3000ms 설정은 3,928~5,620ms가 걸렸습니다. 15번 모두 설정값과 그 2배 사이였고, 모든 시도에서 후보가 된 멤버는 하나였습니다.",
          "etcd 문서는 heartbeat 기본값을 100ms, election 기본값을 1000ms로 두고, election을 멤버 사이 왕복 시간의 10배 이상으로 잡으라고 권합니다. 모든 멤버가 같은 값을 써야 한다고도 합니다.",
        ],
        note: {
          kind: "cost",
          text: "리더가 멈추면 선거가 끝날 때까지 쓰기가 멈춥니다. Raft 논문도 이 시간을 대략 선거 타임아웃만큼으로 봅니다. 타임아웃을 줄이면 공백은 짧아지지만 느린 네트워크에서 불필요한 선거가 늘어납니다.",
        },
      },
      {
        keyword: "커밋 인덱스",
        title: "과반에 저장되면 커밋하기",
        scene: "commit",
        body: [
          "리더는 자기 term에 만든 항목이 과반에 저장되면 그 위치까지를 커밋합니다. 리더가 기록하는 마지막 커밋 위치가 **커밋 인덱스**입니다. 리더는 다음 AppendEntries에 커밋 인덱스를 실어 보내고, 팔로워는 그 위치까지 상태 기계에 적용합니다.",
          "이 장면은 팔로워 e3을 iptables로 끊고 리더 e2에 put x=2를 보낸 실행입니다. e1과 e2만으로 과반이라 6.7ms 만에 ok가 왔고, e1과 e2는 index 10, e3은 9였습니다. 연결을 되살리자 e3은 25ms 뒤 index 10이 됐습니다.",
          "같은 방식으로 e2를 끊은 채 put 1,000개를 보낸 실행에서는, 연결을 되살리고 199.5ms 뒤 e2의 index가 13에서 1013이 됐습니다. 그 순간 e2가 상태 기계에 적용한 위치(applied)는 아직 499였습니다. 로그를 받는 일과 적용하는 일은 따로 진행됩니다.",
        ],
        note: {
          kind: "limit",
          text: "끊긴 쪽이 팔로워가 아니라 리더라면 어떻게 될까요? 끊긴 리더도 쓰기를 받아 자기 로그에 붙입니다.",
        },
      },
      {
        keyword: "로그 일치 성질",
        title: "새 리더의 로그로 팔로워 맞추기",
        scene: "conflict",
        body: [
          "리더는 AppendEntries에 새 항목 바로 앞 항목의 index와 term을 함께 보냅니다. 팔로워는 그 위치에 같은 term의 항목이 없으면 거절하고, 리더는 한 칸씩 앞으로 가며 다시 보냅니다. 맞는 위치를 찾으면 팔로워는 그 뒤의 다른 항목을 지우고 리더의 항목으로 채웁니다. 이 검사 덕분에 **로그 일치 성질**이 지켜집니다.",
          "이 장면은 리더 e2를 끊고 양쪽에 put을 보낸 실행입니다. 혼자 남은 e2는 x=minority를 index 11에 붙였지만 과반을 얻지 못해 4,001ms 뒤 client timeout이 났습니다. 그동안 e3이 term 3 리더가 되어 x=majority를 커밋했습니다. 끊긴 쪽은 쓰기를 커밋할 수 없으므로 [스플릿 브레인](split-brain)처럼 두 쪽이 모두 쓰기를 확정하지는 않습니다.",
          "연결을 되살리자 e2의 로그에 found conflict at index 11 [existing term: 2, conflicting term: 3]이 남았고, e2에서 읽은 x는 majority였습니다. 커밋되지 않았던 x=minority는 사라졌습니다.",
        ],
        note: {
          kind: "limit",
          text: "커밋되지 않은 항목은 덮어써도 됩니다. 그런데 커밋된 항목이 없는 멤버가 리더가 되면, 그 멤버가 커밋된 항목을 덮어쓰지 않을까요?",
        },
      },
      {
        keyword: "선거 제한",
        title: "뒤처진 로그에는 표 주지 않기",
        scene: "restriction",
        body: [
          "Raft는 투표에 **선거 제한**을 둡니다. 멤버는 후보의 마지막 항목 term과 index를 자기 것과 비교해, 후보 로그가 뒤처졌으면 표를 주지 않습니다. 커밋된 항목은 과반에 있고 이기려면 과반의 표가 필요하므로, 리더가 되는 멤버는 커밋된 항목을 모두 가집니다.",
          "이 장면은 e3을 끊은 채 put 200개를 보낸 뒤 리더 e2를 kill한 실행입니다. e1은 index 208, e3은 8이었습니다. e3이 먼저 타임아웃되어 사전 투표를 요청했지만, e1의 로그에 rejected MsgPreVote from rf-e3 [logterm: 2, index: 8]이 남았습니다. e1이 kill 뒤 1,302ms에 term 3 리더가 됐고, e3은 e1에게서 208까지 받았습니다.",
          "새 리더는 이전 term의 항목이 어디까지 커밋됐는지 바로 알지 못합니다. Raft 논문은 리더가 term을 시작할 때 빈 항목 하나를 커밋하게 합니다. 앞 장면에서 e3의 index 11이 이 빈 항목입니다. 읽기를 [선형화 가능](linearizability)하게 하려면 리더가 응답 전에 과반과 하트비트를 주고받아 자기가 아직 리더인지 확인해야 한다고도 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "멤버를 늘리거나 바꾸면 과반의 기준도 바뀝니다. 옛 구성의 과반과 새 구성의 과반이 따로 리더를 뽑지 않게 하려면 어떻게 해야 할까요?",
        },
      },
      {
        keyword: "비투표 멤버",
        title: "새 멤버는 따라잡은 뒤 투표하게 하기",
        scene: "learner",
        body: [
          "Raft 논문은 구성을 한 번에 바꾸면 같은 순간에 두 과반이 생길 수 있다고 설명하고, 옛 구성과 새 구성 양쪽의 과반을 함께 요구하는 joint consensus로 넘어가게 합니다. 새 서버는 로그가 비어 있으므로, 먼저 **비투표 멤버**로 붙여 따라잡게 합니다.",
          "etcd는 이 비투표 멤버를 learner라고 부릅니다. 이 장면은 e4를 member add --learner로 추가한 실행입니다. 바로 promote하자 can only promote a learner member which is in sync with leader로 거절됐습니다. e4를 시작하자 리더 e3이 index 1015의 스냅숏을 보냈습니다.",
          "e1과 e2를 docker pause로 멈추고 put y=1을 보내자 3초 뒤 client timeout이 났습니다. 살아 있는 멤버는 e3과 e4였지만 learner는 과반에 들지 않습니다. 리더 e3도 과반과 연락이 끊기자 물러났고, 멈춤을 풀자 e1이 term 4 리더가 됐습니다. 그 뒤 promote가 성공해 네 멤버가 모두 투표 멤버로 index 1019에 있었습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Replicated log",
        gloss:
          "The list of commands every member keeps in the same order. Applying the same log in the same order leaves every state machine in the same state.",
      },
      {
        term: "Term",
        gloss:
          "The number Raft divides time with. It rises by one with each election, and a term has at most one leader. A member that sees a higher term moves to it.",
      },
      {
        term: "Election timeout",
        gloss:
          "How long a follower waits without hearing from a leader. When it runs out the follower becomes a candidate and starts an election. etcd picks it at random between the setting and twice the setting.",
      },
      {
        term: "Commit index",
        gloss:
          "The last log position stored on a majority and safe to apply to the state machine. The leader sets it and tells followers in its next message.",
      },
      {
        term: "Log Matching Property",
        gloss:
          "Raft's property that if two logs hold an entry with the same index and term, the logs are identical up to that position.",
      },
      {
        term: "Election restriction",
        gloss:
          "The rule that a member refuses its vote to a candidate whose log is behind its own. It compares the term of the last entry first, then the length.",
      },
      {
        term: "Non-voting member",
        gloss:
          "A member that receives the log but takes no part in majorities or elections. etcd calls it a learner and promotes it to a voter only after it catches up.",
      },
    ],
    chapters: [
      {
        keyword: "Replicated log",
        title: "One leader replicates the log",
        scene: "replicate",
        body: [
          "Servers keep the same state when they apply the same commands in the same order. Raft keeps that list of commands as a **replicated log**: one leader takes every write, appends it to its own log and replicates it to the followers. The etcd docs also describe Raft as leader-based consensus.",
          "The leader commits an entry once a majority of members store it, so five members keep writing with two of them stopped. Why a majority is enough is covered in [Quorum](quorum). The Raft paper says it produces a result equivalent to (multi-)[Paxos](paxos) and was designed to be easier to understand.",
          "This scene is a run recorded on 3 etcd 3.6.6 members. A put x=1 to leader e2 returned ok in 3.8 ms, and all three members went from index 8 to 9.",
        ],
        note: {
          kind: "limit",
          text: "When the leader stops, nothing takes writes. Who becomes the next leader, and when?",
        },
      },
      {
        keyword: "Term",
        title: "Elect a new leader when heartbeats stop",
        scene: "election",
        body: [
          "The leader sends [heartbeats](heartbeat) at a regular interval. A follower that hears none for a set time assumes there is no leader, raises its **term** by one, becomes a candidate and asks the others for votes. A member gives one vote per term, so only one candidate with a majority leads that term.",
          "The term also acts as Raft's logical clock. A member that sees a higher term in a message moves to that term and becomes a follower, so an old leader that comes back steps down as soon as it sees the higher term.",
          "This scene kills leader e2 of term 2 with docker kill. e3 became a candidate for term 3, won the votes and led 1,009 ms after the kill. etcd first asks with a Pre-Vote whether a candidate could win. How a member that was cut off disrupts the leader by raising its term is covered in [Network Partition](network-partition).",
        ],
        note: {
          kind: "limit",
          text: "If two followers become candidates at almost the same moment, the votes split and neither gets a majority. How do you keep that from repeating?",
        },
      },
      {
        keyword: "Election timeout",
        title: "Pick the election timeout at random",
        scene: "timeouts",
        body: [
          "Raft picks each member's **election timeout** at random. The paper's example picks it between 150 and 300 ms, and says that usually one member times out first and wins before the others time out. When votes do split, each candidate waits another random time before a new election.",
          "etcd picks the timeout between the setting and twice the setting. This scene killed the leader 5 times each with heartbeat/election at 50/500, 100/1000 and 300/3000 ms. From kill to a new leader took 583 to 865 ms at 500 ms, 1,009 to 1,812 ms at 1000 ms and 3,928 to 5,620 ms at 3000 ms. All 15 fell between the setting and twice the setting, and in every trial one member became a candidate.",
          "The etcd docs set heartbeat to 100 ms and election to 1000 ms by default and advise an election timeout of at least 10 times the round trip between members. They also say every member should use the same values.",
        ],
        note: {
          kind: "cost",
          text: "When the leader stops, writes stop until the election ends. The Raft paper puts this at roughly the election timeout. A shorter timeout shortens the gap but adds needless elections on a slow network.",
        },
      },
      {
        keyword: "Commit index",
        title: "Commit once a majority stores it",
        scene: "commit",
        body: [
          "The leader commits up to an entry of its own term once a majority stores it. The last committed position the leader records is the **commit index**. The leader sends it in the next AppendEntries, and followers apply entries up to it to their state machines.",
          "This scene cut follower e3 off with iptables and sent put x=2 to leader e2. e1 and e2 make a majority, so ok came back in 6.7 ms; e1 and e2 were at index 10 and e3 at 9. After the heal e3 reached index 10 in 25 ms.",
          "In a run that sent 1,000 puts with e2 cut off, e2 went from index 13 to 1013 in 199.5 ms after the heal. At that moment the position e2 had applied to its state machine was still 499. Receiving the log and applying it run separately.",
        ],
        note: {
          kind: "limit",
          text: "What if the member cut off is the leader, not a follower? A cut-off leader still takes writes and appends them to its log.",
        },
      },
      {
        keyword: "Log Matching Property",
        title: "Bring followers in line with the new leader's log",
        scene: "conflict",
        body: [
          "With each AppendEntries the leader sends the index and term of the entry just before the new ones. A follower without an entry of that term at that index refuses, and the leader steps back one entry at a time and retries. Once they match, the follower deletes the differing entries after it and takes the leader's. This check keeps the **Log Matching Property**.",
          "This scene cut leader e2 off and sent a put to each side. Alone, e2 appended x=minority at index 11 but got no majority, and the put hit a client timeout after 4,001 ms. Meanwhile e3 became the term 3 leader and committed x=majority. The cut-off side can't commit, so unlike [Split-Brain](split-brain) the two sides never both confirm writes.",
          "After the heal e2's log showed found conflict at index 11 [existing term: 2, conflicting term: 3], and x read on e2 was majority. The uncommitted x=minority was gone.",
        ],
        note: {
          kind: "limit",
          text: "Overwriting uncommitted entries is safe. But if a member missing committed entries becomes leader, won't it overwrite them?",
        },
      },
      {
        keyword: "Election restriction",
        title: "Refuse votes to a stale log",
        scene: "restriction",
        body: [
          "Raft adds an **election restriction** to voting. A member compares the term and index of the candidate's last entry with its own and refuses its vote if the candidate's log is behind. Committed entries are on a majority and winning takes a majority of votes, so the member that becomes leader holds every committed entry.",
          "This scene sent 200 puts with e3 cut off, then killed leader e2. e1 was at index 208 and e3 at 8. e3 timed out first and asked for a pre-vote, but e1's log shows rejected MsgPreVote from rf-e3 [logterm: 2, index: 8]. e1 led term 3 1,302 ms after the kill, and e3 got entries up to 208 from e1.",
          "A new leader doesn't know at once how far entries from earlier terms are committed. The Raft paper has the leader commit one blank entry at the start of its term; in the previous scene e3's index 11 is that entry. It also says that for [linearizable](linearizability) reads the leader must exchange heartbeats with a majority before answering, to check it is still the leader.",
        ],
        note: {
          kind: "limit",
          text: "Adding or replacing members changes what a majority is. How do you keep a majority of the old configuration and one of the new from each electing a leader?",
        },
      },
      {
        keyword: "Non-voting member",
        title: "Let a new member vote only after it catches up",
        scene: "learner",
        body: [
          "The Raft paper explains that switching configurations at once can create two majorities at the same moment, and moves through joint consensus, which requires majorities of both the old and the new configuration. A new server starts with an empty log, so it first joins as a **non-voting member** and catches up.",
          "etcd calls this non-voting member a learner. This scene added e4 with member add --learner. Promoting it at once was refused with can only promote a learner member which is in sync with leader. When e4 started, leader e3 sent it a snapshot at index 1015.",
          "With e1 and e2 stopped by docker pause, put y=1 hit a client timeout after 3 seconds. e3 and e4 were running, but a learner counts toward no majority. Leader e3 stepped down too once it lost contact with a majority, and after the unpause e1 led term 4. Then the promotion succeeded and all four members were voters at index 1019.",
        ],
      },
    ],
  },
};
