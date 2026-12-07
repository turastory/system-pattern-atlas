import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/command.tsv
// 실행 기록: research/verify/command (Go 1.26.0, check-jsonschema 0.33.0, Apple M4 Pro 한 대;
// evidence/verify/command)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns가 행위 패턴의 하나로 정리했습니다. 의도는 요청을 객체로 감싸 클라이언트를 여러 요청으로 매개변수화하고, 요청을 큐에 넣거나 기록하고, 되돌릴 수 있는 연산을 지원하는 것입니다. Action, Transaction이라고도 부릅니다.",
  whenToUse: [
    "같은 동작을 메뉴, 버튼, 스크립트처럼 여러 곳에서 실행할 때. GoF는 메뉴와 버튼이 같은 구체 커맨드 인스턴스를 공유하면 한 기능에 두 입구를 줄 수 있다고 설명합니다. 이 항목의 기록에서 할인 동작을 더하자 직접 부르는 쪽은 툴바, 명령줄, 작업 실행기의 파일 6개가 바뀌었고, 커맨드를 쓰는 쪽은 그 파일이 0개였습니다.",
    "여러 단계의 되돌리기와 다시 하기가 필요할 때. GoF는 실행한 커맨드를 기록 목록에 두고, 목록을 뒤로 따라가며 Unexecute를, 앞으로 따라가며 Execute를 부르면 단계 제한 없는 되돌리기와 다시 하기가 된다고 씁니다. 이 항목의 기록에서 커맨드 979개를 모두 되돌리자 시작 상태와 같았고, 모두 다시 하자 끝 상태와 같았습니다.",
    "요청을 나중에, 다른 프로세스에서 실행해야 할 때. GoF는 커맨드가 원래 요청과 독립된 수명을 가질 수 있고, 리시버를 주소 공간과 무관하게 나타낼 수 있으면 다른 프로세스로 보내 실행할 수 있다고 씁니다. 이 항목의 기록에서 커맨드 4종은 타입, id, 인자만 담은 66바이트에서 72바이트의 JSON 메시지가 됐습니다.",
    "변경을 기록해 두었다가 장애 뒤 다시 적용해야 할 때. GoF는 커맨드 인터페이스에 load와 store 연산을 더해 변경 로그를 남기고, 장애에서 복구할 때 기록한 커맨드를 다시 읽어 Execute로 다시 실행한다고 설명합니다.",
  ],
  whenNotToUse: [
    "되돌리기도 인자도 없는 단순한 동작일 때. GoF는 이런 커맨드에는 동작마다 Command 하위 클래스를 만들지 않도록 리시버와 동작만 묶는 템플릿을 보여 주고, 커맨드를 콜백의 객체 지향 대체물이라고 설명합니다. 이 항목의 기록에서 할인 동작 하나를 커맨드로 더하는 데 파일 3개와 32줄이 들었습니다.",
    "되돌릴 상태를 정확히 남길 수 없을 때. GoF는 실행과 되돌리기를 반복하면 오차가 쌓여 상태가 원래 값에서 벗어날 수 있다고 경고하고, 커맨드에 더 많은 정보를 저장하거나 메멘토를 쓰라고 합니다. 이 항목의 기록에서 15% 할인을 역산으로 되돌린 커맨드는 1999센트에서 1000번 반복 뒤 1980센트가 됐습니다.",
    "함수나 연결을 담은 커맨드를 큐로 보내려 할 때. Go의 encoding/json은 함수 값을 인코딩하지 못하고 UnsupportedTypeError를 돌려주며, Celery 문서는 JSON이 문자열, 부동소수점 수, 불리언, 딕셔너리, 리스트만 다룬다고 설명합니다. 메시지에는 인자만 담고 리시버는 실행하는 쪽이 넘겨야 합니다.",
    "실행 순서가 결과를 바꾸는 커맨드를 데드 레터 큐로 뺄 때. Amazon SQS 문서는 메시지나 작업의 정확한 순서를 지켜야 하면 FIFO 큐에 데드 레터 큐를 쓰지 말라고 하고, 순서가 바뀌면 뒤 편집의 맥락이 바뀌는 영상 편집 지시 목록을 예로 듭니다.",
  ],
  cases: [
    {
      title: "Visual Studio Code: 명령 ID와 핸들러",
      scenario:
        "명령 ID 하나에 핸들러 하나를 묶습니다. VS Code에서 명령은 동작을 일으키고, registerCommand가 명령 ID를 확장의 핸들러 함수에 묶습니다. 그 명령이 executeCommand로 불리든, 화면이나 키 바인딩에서 실행되든 같은 핸들러가 불립니다.",
      sourceLabel: "Visual Studio Code Extension API: Commands",
      sourceUrl: "https://code.visualstudio.com/api/extension-guides/command",
    },
    {
      title: "Java Swing UndoManager: 편집 목록으로 되돌리기",
      scenario:
        "UndoManager는 UndoableEdit 목록을 관리하며 알맞은 편집을 되돌리거나 다시 합니다. 새 편집을 더하면 다음 편집 위치부터 끝까지의 편집을 지우고, getLimit는 담을 수 있는 편집 수를 돌려줍니다.",
      sourceLabel: "Java Platform SE 8 API: javax.swing.undo.UndoManager",
      sourceUrl: "https://docs.oracle.com/javase/8/docs/api/javax/swing/undo/UndoManager.html",
    },
    {
      title: "Celery: 태스크를 메시지로 보내고 다시 시도하기",
      scenario:
        "Celery는 태스크 호출을 메시지로 worker에 보냅니다. 클라이언트와 worker 사이의 데이터는 직렬화해 보내며 기본 형식은 JSON입니다. retry는 같은 태스크 id로 새 메시지를 보내고, 문서는 태스크 함수가 같은 인자로 여러 번 불려도 의도하지 않은 결과가 없는 멱등 함수인 것이 좋다고 설명합니다.",
      sourceLabel: "Celery user guide: Calling Tasks, Tasks",
      sourceUrl: "https://docs.celeryq.dev/en/stable/userguide/tasks.html",
    },
  ],
  alternatives: [
    {
      name: "CQRS",
      slug: "cqrs",
      reason:
        "비교됩니다. CQRS의 커맨드는 쓰기 모델로 보내는 요청입니다. Microsoft의 예에서 RateProduct 커맨드는 필드만 담고 별도 핸들러가 도메인 메서드를 부르는 반면, GoF의 구체 커맨드는 리시버를 담고 Execute로 요청을 수행합니다.",
    },
    {
      name: "멱등 키",
      slug: "idempotency-key",
      reason:
        "함께 씁니다. 큐에 넣은 커맨드는 확인을 잃으면 다시 전달됩니다. 이 항목의 기록에서 메시지 id를 기록한 worker는 전달 111번 가운데 100번만 실행했습니다.",
    },
    {
      name: "데드 레터 큐",
      slug: "dead-letter-queue",
      reason:
        "함께 씁니다. 계속 실패하는 커맨드 메시지를 따로 빼 두면 Amazon SQS 문서 설명대로 처리되지 않은 이유를 따로 살필 수 있습니다.",
    },
    {
      name: "이벤트 소싱",
      slug: "event-sourcing",
      reason:
        "비교됩니다. GoF는 커맨드를 저장해 두었다가 장애 뒤 다시 실행하는 쓰임을 들고, 이벤트 소싱은 상태의 모든 변경을 이벤트의 순서로 저장합니다. Fowler는 차이로 표현된 이벤트가 되돌리기 쉽다고 씁니다.",
    },
    {
      name: "컴포지트",
      slug: "composite",
      reason:
        "함께 씁니다. GoF는 여러 커맨드를 차례로 실행하는 MacroCommand를 컴포지트로 만들 수 있다고 씁니다.",
    },
  ],
};
