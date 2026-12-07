import type { SceneId } from "@/entities/pattern/catalog/graceful-shutdown/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/graceful-shutdown.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/graceful-shutdown에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU 안 k3s v1.34.2, Go 1.26 앱 파드 3개).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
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
        term: "SIGTERM",
        gloss:
          "프로세스에 종료를 요청하는 신호입니다. kubelet은 파드를 지울 때 먼저 이 신호를 보냅니다.",
      },
      {
        term: "드레인",
        gloss: "새 요청을 그만 받고, 받은 요청을 마친 뒤 내려가는 종료 방식입니다.",
      },
      {
        term: "preStop 훅",
        gloss:
          "kubelet이 컨테이너에 TERM 신호를 보내기 전에 실행하는 훅입니다. 끝나야 신호를 보냅니다.",
      },
      {
        term: "Connection: close",
        gloss: "이 응답 뒤에 연결을 닫는다고 알리는 HTTP/1.1 헤더입니다.",
      },
      {
        term: "terminationGracePeriodSeconds",
        gloss:
          "파드를 지울 때 KILL 신호까지 기다리는 시간입니다. preStop 훅과 종료 처리가 모두 이 안에 들어가야 합니다.",
      },
    ],
    chapters: [
      {
        keyword: "SIGTERM",
        title: "신호를 받자마자 종료하기",
        scene: "exit",
        body: [
          "파드를 지우면 kubelet은 컨테이너의 1번 프로세스에 **SIGTERM**을 보내고, 유예 시간이 지나도 남은 프로세스에는 KILL을 보냅니다. 유예 시간의 기본값은 30초입니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. k3s 안에서 파드 3개에 300ms 걸리는 POST를 초당 150건 보내고, 3초에 파드 하나를 지웠습니다. 신호에 바로 종료하는 앱은 신호를 받을 때 요청 15건을 처리 중이었고, 15건 모두 연결이 끊겼습니다.",
        ],
        note: {
          kind: "limit",
          text: "이미 받은 요청이 응답 없이 끊깁니다. 신호를 받으면 새 요청은 그만 받고, 받은 요청은 마친 뒤 내려가면 어떨까요? 이것이 **드레인**입니다.",
        },
      },
      {
        keyword: "드레인",
        title: "받은 요청을 마치고 내려가기",
        scene: "drain",
        body: [
          "Go에서는 __http.Server.Shutdown__이 **드레인**을 합니다. 리스너를 먼저 닫고, 유휴 연결을 닫고, 처리 중인 연결이 끝나기를 기다립니다. 같은 부하에서 신호를 받을 때 처리 중이던 19건은 모두 응답했고, 앱은 신호 뒤 0.3초 만에 종료했습니다.",
          "그런데 컨트롤 플레인은 kubelet이 종료를 시작할 때 함께 파드를 EndpointSlice에서 빼기 시작합니다. 두 일이 동시에 일어나므로 리스너를 닫은 뒤에도 잠시 새 연결이 올 수 있습니다. 같은 실행을 다섯 번 했고, 그중 한 번 삭제 뒤 0.1초에 연결 1건이 거부됐습니다. 초당 200건을 받는 파드 4개를 차례로 바꾼 [롤링 업데이트](rolling-update) 기록에서는 http.Server.Shutdown으로 종료하는 앱이 연결 85건을 거부했습니다.",
        ],
        note: {
          kind: "limit",
          text: "Service가 아직 이 파드로 보내는 연결이 닫힌 리스너에 닿습니다. 엔드포인트에서 빠질 때까지 기다렸다가 리스너를 닫으면 어떨까요?",
        },
      },
      {
        keyword: "preStop 훅",
        title: "엔드포인트에서 빠질 때까지 기다리기",
        scene: "prestop",
        body: [
          "**preStop 훅**은 TERM 신호보다 먼저 실행되고, 끝나야 신호가 갑니다. sleep 동작은 kubelet이 직접 실행합니다. 이 실행의 앱 이미지에는 셸이 없었지만 sleep은 그대로 동작했습니다.",
          "preStop에서 5초를 기다리게 하자, 지운 파드는 삭제 0.1초 뒤 EndpointSlice에서 준비되지 않음으로 바뀌었고 SIGTERM은 5.1초 뒤에 왔습니다. 신호를 받을 때 처리 중인 요청은 0건이었고 실패도 0건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "새 연결은 더 오지 않습니다. 그런데 클라이언트가 연결을 재사용하면, 이미 맺어 둔 연결로 오는 요청은 어떻게 될까요?",
        },
      },
      {
        keyword: "Connection: close",
        title: "유지 중인 연결에 닫으라고 알리기",
        scene: "keepalive",
        body: [
          "같은 부하를 [HTTP 연결 재사용](http-keep-alive)으로 보냈습니다. 지운 파드는 엔드포인트에서 빠진 뒤에도 이미 맺어 둔 연결로 온 요청을 계속 받았고, 삭제 뒤 5초 동안 200건에 답했습니다. preStop 뒤 바로 종료하자 신호 때 처리 중이던 12건을 포함해 그 연결로 보낸 13건이 끊겼습니다.",
          "Shutdown이 도는 동안 Go 서버는 연결 유지를 끄고 응답에 **Connection: close**를 붙인 뒤 연결을 닫습니다. 그렇게 종료한 실행에서는 지운 파드가 15건에 이 헤더로 답했고, 클라이언트는 새 연결로 다른 파드에 갔습니다. 실패는 SIGTERM과 거의 같은 때 보낸 1건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "짧은 요청은 몇백 ms 안에 끝납니다. 요청 하나가 몇 초씩 걸리면, 끝날 때까지 기다릴 시간은 누가 정할까요?",
        },
      },
      {
        keyword: "terminationGracePeriodSeconds",
        title: "유예 시간 안에 끝내기",
        scene: "grace",
        body: [
          "유예 시간은 preStop 훅이 시작될 때부터 셉니다. **terminationGracePeriodSeconds**가 지나면 남은 프로세스는 SIGKILL을 받으므로, preStop, 앱의 드레인 제한 시간, 가장 긴 요청이 모두 그 안에 들어가야 합니다.",
          "6초 걸리는 POST를 초당 20건 보내고 preStop을 2초로 두었습니다. 앱의 Shutdown 제한을 2초로 두자 처리 중이던 26건 중 15건이 끊겼고, 앱은 시간 초과를 기록하고 종료했습니다. 제한은 20초로 두고 유예 시간을 4초로 줄이자 삭제 4.2초 뒤 SIGKILL로 종료 코드 137이 났고, 종료 기록도 남기지 못한 채 12건이 끊겼습니다. 제한 20초에 유예 시간 30초에서는 실패가 0건이었고 파드는 삭제 6.5초 뒤 종료했습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "SIGTERM",
        gloss:
          "The signal that asks a process to stop. The kubelet sends it first when a Pod is deleted.",
      },
      {
        term: "Drain",
        gloss: "Stopping new requests, finishing the ones already taken, and then exiting.",
      },
      {
        term: "preStop hook",
        gloss:
          "A hook the kubelet runs before it sends TERM to the container. The signal waits until it finishes.",
      },
      {
        term: "Connection: close",
        gloss: "An HTTP/1.1 header saying the connection closes after this response.",
      },
      {
        term: "terminationGracePeriodSeconds",
        gloss:
          "How long a Pod deletion waits before KILL. The preStop hook and the shutdown must both fit in it.",
      },
    ],
    chapters: [
      {
        keyword: "SIGTERM",
        title: "Exit as soon as the signal comes",
        scene: "exit",
        body: [
          "When a Pod is deleted, the kubelet sends **SIGTERM** to process 1 of each container, and KILL to any process still running when the grace period ends. The grace period defaults to 30 s.",
          "This scene is a local run recorded on one machine. Inside k3s, 3 Pods took 150 POST requests per second of 300 ms each, and one Pod was deleted at 3 s. The app that exits at the signal had 15 requests in progress then, and all 15 connections were reset.",
        ],
        note: {
          kind: "limit",
          text: "Requests already taken end without an answer. What if, at the signal, the server stopped taking new requests and finished the ones it had? That is a **drain**.",
        },
      },
      {
        keyword: "Drain",
        title: "Finish the requests taken, then exit",
        scene: "drain",
        body: [
          "In Go, __http.Server.Shutdown__ does the **drain**: it closes the listeners, closes idle connections, and waits for active ones to finish. Under the same load, all 19 requests in progress at the signal got their answers, and the app exited 0.3 s after the signal.",
          "But the control plane starts removing the Pod from EndpointSlices at the same time as the kubelet starts the shutdown. Because both happen together, new connections can still arrive for a moment after the listener closes. The same run was repeated five times, and once a connection was refused 0.1 s after the delete. In the [rolling update](rolling-update) runs, which replaced 4 Pods one after another under 200 requests per second, an app that shuts down with http.Server.Shutdown refused 85 connections.",
        ],
        note: {
          kind: "limit",
          text: "Connections the Service still sends to this Pod reach a closed listener. What if the server waited until it left the endpoints, and closed the listener after that?",
        },
      },
      {
        keyword: "preStop hook",
        title: "Wait until the Pod leaves the endpoints",
        scene: "prestop",
        body: [
          "A **preStop hook** runs before the TERM signal, and the signal waits until it finishes. The sleep action is run by the kubelet itself. The app image in these runs had no shell, and the sleep still worked.",
          "With a 5 s sleep in preStop, the deleted Pod turned not ready in the EndpointSlice 0.1 s after the delete, and SIGTERM came 5.1 s after it. No request was in progress at the signal, and nothing failed.",
        ],
        note: {
          kind: "limit",
          text: "No new connections arrive any more. But if the client reuses connections, what happens to requests sent over connections it already has?",
        },
      },
      {
        keyword: "Connection: close",
        title: "Tell kept-alive connections to close",
        scene: "keepalive",
        body: [
          "The same load went over [HTTP keep-alive](http-keep-alive) connections. The deleted Pod kept taking requests over the connections it already had after it left the endpoints, and answered 200 of them in the 5 s after the delete. When it exited right after preStop, 13 requests on those connections were reset, 12 of them in progress at the signal.",
          "While Shutdown runs, a Go server turns keep-alives off, answers with **Connection: close**, and closes the connection. In the run that shut down that way, the deleted Pod answered 15 requests with that header, and the client moved to other Pods on new connections. One request failed, sent at almost the same moment as SIGTERM.",
        ],
        note: {
          kind: "limit",
          text: "Short requests finish within a few hundred ms. When one request takes several seconds, what decides how long the server may wait for it?",
        },
      },
      {
        keyword: "terminationGracePeriodSeconds",
        title: "Finish within the grace period",
        scene: "grace",
        body: [
          "The grace period counts from the start of the preStop hook. When **terminationGracePeriodSeconds** runs out, the processes left get SIGKILL, so preStop, the app's drain timeout and the longest request all have to fit in it.",
          "20 POST requests per second of 6 s each, with a 2 s preStop. With a Shutdown timeout of 2 s in the app, 15 of the 26 requests in progress were reset, and the app logged the timeout and exited. With a 20 s timeout but a 4 s grace period, SIGKILL came 4.2 s after the delete with exit code 137, and 12 requests were reset with no exit line logged. With a 20 s timeout and a 30 s grace period nothing failed, and the Pod stopped 6.5 s after the delete.",
        ],
      },
    ],
  },
};
