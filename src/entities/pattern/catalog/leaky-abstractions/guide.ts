import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/leaky-abstractions.tsv
// 실행 기록: research/verify/leaky-abstractions (Go 1.26.0 go test -bench, SQLite 3.53.4 in Node.js
// 24.21.0, Apple M4 Pro 한 대, 다른 작업과 함께 쓴 머신; evidence/verify/leaky-abstractions)
// 스트림 수치는 snippets/leaky-abstractions/reliableStream.ts 모델의 시뮬레이션입니다.
export const guide: PatternGuide = {
  origin:
    "Joel Spolsky가 2002년 11월 11일 Joel on Software에 쓴 The Law of Leaky Abstractions에서 나왔습니다. 그는 신뢰할 수 없는 IP 위에서 데이터를 믿을 수 있게 보내는 TCP를 시작으로 2차원 배열 순회, SQL, NFS와 SMB, C++ 문자열을 예로 들었습니다.",
  whenToUse: [
    "추상화 위의 코드가 설명되지 않게 느릴 때. Spolsky는 SQL 추상화가 새면 쿼리 계획 분석기를 열어 무엇이 잘못됐는지 살펴야 한다고 씁니다. 다른 작업과 함께 쓴 머신 한 대의 로컬 실행(SQLite)에서 같은 행을 돌려주는 두 질의가 0.0514ms와 2.5318ms로 49배 차이였습니다.",
    "원격 자원을 로컬 자원처럼 감쌀 때. Spolsky는 원격 파일을 로컬 파일처럼 다루는 NFS와 SMB가 새고, 케이블이 끊기면 TCP도 메시지를 전하지 못한다고 씁니다. 이 시뮬레이션에서 손실 10% 링크는 모든 메시지를 순서대로 전했지만 p99가 40ms에서 640ms로 늘었습니다.",
    "도구나 프레임워크를 들일 때 배울 범위를 정해야 할 때. Spolsky는 추상화가 일하는 시간은 줄여 주지만 배우는 시간은 줄여 주지 않고, 새는 곳을 제대로 다루는 유일한 방법은 추상화가 어떻게 동작하는지 배우는 것이라고 씁니다.",
  ],
  whenNotToUse: [
    "추상화를 쓰지 말자는 근거로 쓸 때. Spolsky는 같은 글에서 추상화 덕분에 GUI와 네트워크 프로그래밍 같은 새로운 수준의 복잡성을 다룰 수 있게 됐다고 씁니다. 법칙이 말하는 것은 새는 곳이 생긴다는 사실이지 추상화를 버리라는 처방이 아닙니다.",
    "새는 정도를 재지 않고 짐작할 때. 법칙은 어느 정도 샌다고만 말합니다. 다른 작업과 함께 쓴 머신 한 대의 로컬 실행에서 열 방향 합은 0.5MiB 행렬에서 2.02배, 128MiB 행렬에서 10.92배 느려, 같은 코드도 데이터 크기에 따라 차이가 달랐습니다.",
    "사소한 추상화나 모든 결함에 갖다 붙일 때. Spolsky의 문장은 사소하지 않은 추상화에 대한 것이고, 그의 예는 모두 추상화가 감추려던 아래층(가상 메모리, 질의 절차, 네트워크, C++의 char*)이 느려짐, 실패, 이상한 동작으로 드러나는 경우입니다. 아래층과 상관없이 코드가 틀린 경우는 그의 예에 없습니다.",
  ],
  cases: [
    {
      title: "SQLite: 단항 +로 인덱스를 쓰지 않게 하기",
      scenario:
        "SQLite 문서는 열 이름 앞에 붙인 단항 +가 바이트코드를 만들지 않는 무연산이지만, 그 조건이 인덱스를 제약하지 못하게 막는다고 설명합니다. 이 방법으로 다른 인덱스를 쓰게 할 수 있지만 문서는 원하는 성능을 얻기 위한 최후의 수단으로만 쓰라고 하고, +가 타입 친화도를 없애 비교의 뜻이 바뀔 수 있다고 경고합니다.",
      sourceLabel: "SQLite, The SQLite Query Optimizer Overview, 8.1",
      sourceUrl: "https://www.sqlite.org/optoverview.html",
    },
    {
      title: "Drepper: 행렬을 전치해 곱셈을 76.6% 빠르게 하기",
      scenario:
        "Ulrich Drepper는 1000 x 1000 double 행렬 곱에서 안쪽 루프가 두 번째 행렬을 열 방향으로 읽어, 메모리를 순서대로 읽지 못하고 열마다 1000번 건너뛰며 읽는다고 설명합니다. 두 번째 행렬을 전치한 사본을 순서대로 읽게 바꾸자 Intel Core 2에서 사이클 수가 원래의 23.4%가 되어 76.6% 빨라졌고, 사본에 드는 비용을 넘는 이득이었다고 보고합니다.",
      sourceLabel: "Ulrich Drepper, Memory part 5: What programmers can do, LWN (2007)",
      sourceUrl: "https://lwn.net/Articles/255364/",
    },
    {
      title: "Rails: ORM이 감춘 N+1 질의",
      scenario:
        "Rails 가이드는 Book.limit(10)으로 책 10권을 읽고 각 책의 저자 성을 출력하는 코드가 책 목록 1번과 저자 10번, 모두 11번 질의한다고 설명합니다. Book.includes(:author).limit(10)으로 저자를 미리 읽으면 2번 질의합니다.",
      sourceLabel: "Rails Guides, Active Record Query Interface, N + 1 Queries Problem",
      sourceUrl: "https://guides.rubyonrails.org/active_record_querying.html",
    },
  ],
  alternatives: [
    {
      name: "분산 컴퓨팅의 오류",
      slug: "fallacies-distributed",
      reason:
        "함께 읽습니다. 원격 호출을 로컬 호출처럼 감싸도 네트워크의 지연과 실패는 감춰지지 않고, 여덟 가지 오류는 그 가정들을 정리한 목록입니다.",
    },
    {
      name: "N+1 쿼리",
      slug: "n-plus-one",
      reason:
        "새는 추상화의 대표적인 예입니다. ORM이 질의를 감춰도 항목마다 질의가 하나씩 더 나가는 비용이 드러납니다.",
    },
    {
      name: "실행 계획",
      slug: "query-execution-plan",
      reason:
        "SQL 추상화가 새는 곳을 보는 도구입니다. 로컬 실행에서 SQLite의 EXPLAIN QUERY PLAN은 같은 결과의 두 질의를 SEARCH와 SCAN으로 보여 줬습니다.",
    },
  ],
};
