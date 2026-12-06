import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/coordinated-omission.tsv
// 수치는 research/verify/coordinated-omission에서 한 머신의 Docker(colima VM 4 vCPU)로 기록한
// 로컬 실행입니다(golang:1.26 컨테이너의 Go HTTP 서버와 부하 생성기, grafana/k6:latest 이미지로
// 돌린 k6. 버전 v2.4.0은 실행 출력 기준).
export const guide: PatternGuide = {
  origin:
    "Azul Systems의 Gil Tene가 붙인 이름입니다. 그는 wrk를 고쳐 일정한 처리량으로 부하를 주고 지연을 요청을 보냈어야 할 시각부터 재는 wrk2를 만들었고, 그 README에서 이 문제를 자세히 설명합니다. wrk2가 쓰는 HdrHistogram도 그가 만들었습니다. QCon San Francisco 2015 발표 『How NOT to Measure Latency』에서도 지연 측정의 함정을 다뤘습니다.",
  whenToUse: [
    "부하 테스트로 높은 백분위 지연을 잴 때. 응답을 기다린 뒤 보내는 도구는 느린 구간에 요청을 덜 보내 그 구간의 지연을 빠뜨립니다. 기록한 로컬 실행에서 1초 멈춤 두 번을 닫힌 루프로 재자 p99가 9.88ms였고, 열린 루프로 재자 812.44ms였습니다.",
    "정해진 수의 스레드가 동기 요청을 반복하는 벤치마크를 쓸 때. ScyllaDB 블로그는 목표 처리량 없이 돌린 YCSB 결과를 닫힌 모델의 결과로 보고, 목표 처리량과 지연 보정 옵션을 함께 켜라고 권합니다. YCSB의 measurement.interval은 기본값이 op이고, intended를 주면 의도한 시작 시각부터 잽니다.",
    "GC 멈춤이나 잠금처럼 서비스 전체가 잠시 멈출 수 있을 때. 멈춤은 짧고 드물어서 닫힌 루프의 기록에는 루프마다 한 건씩만 남습니다. wrk2 README의 예에서 1.4초 멈춤 하나로 보정한 99번째 백분위가 1.27초, 보정하지 않은 값이 6.04ms로 200배 차이가 났습니다.",
  ],
  whenNotToUse: [
    "요청 간격이 일정하지 않은 부하에 사후 보정을 할 때. HdrHistogram의 보정은 기대 간격을 받아, 그 간격마다 요청을 보냈으리라고 보고 값을 채웁니다. 실제 간격이 들쭉날쭉하면 채운 값도 그 가정만큼만 맞습니다.",
    "기록할 때 이미 보정한 데이터일 때. HdrHistogram 문서는 기록할 때 보정하는 recordValueWithExpectedInterval과 기록한 뒤 보정하는 copyCorrectedForCoordinatedOmission이 서로 배타적이라 한 데이터에는 하나만 쓰라고 합니다.",
    "부하 도구가 일정을 지킬 수 없을 때. 열린 루프는 멈춘 동안 쌓인 요청을 모두 들고 있어야 하고, k6의 constant-arrival-rate는 VU가 남아 있는 동안만 정해진 속도로 반복을 시작합니다. 기록한 k6 실행에서 테스트 전체의 VU 수는 최대 447개였고, 닫힌 시나리오는 VU 4개로 돌았습니다.",
  ],
  cases: [
    {
      title: "wrk2: 1.4초 멈춤과 200배 차이",
      scenario:
        "Apache 프로세스를 ^Z로 1.4초 멈추게 하고 같은 부하를 쟀습니다. 요청을 보냈어야 할 시각부터 잰 99번째 백분위는 1.27초, 보정하지 않은 방식의 값은 6.04ms였습니다. 멈춤이 없는 실행에서도 99번째 백분위가 약 2배 차이 났다고 적습니다.",
      sourceLabel: "giltene/wrk2 README",
      sourceUrl: "https://github.com/giltene/wrk2",
    },
    {
      title: "YCSB: 의도한 시작 시각부터 재는 옵션",
      scenario:
        "원래 YCSB가 응답 시간으로 부하를 조절하고, 빠진 시간을 재지 않으며, 요청을 의도한 시작이 아니라 시작한 때부터 쟀다고 적습니다. 수정으로 HdrHistogram을 들이고, -target으로 일정이 있을 때 의도한 시작 시각부터 재는 measurement.interval=intended와 둘 다 기록하는 both를 더했습니다. 기본값은 op입니다.",
      sourceLabel: "YCSB core/CHANGES.md",
      sourceUrl: "https://github.com/brianfrankcooper/YCSB/blob/master/core/CHANGES.md",
    },
    {
      title: "k6: 닫힌 모델과 열린 모델",
      scenario:
        "닫힌 모델에서는 반복 하나의 실행 시간이 실행되는 반복 수를 정하고, 대상이 느려지면 새 반복이 들어오는 속도가 줄어듭니다. k6 문서는 이를 일부 테스트 문헌에서 조정된 누락이라 부른다고 적습니다. constant-arrival-rate와 ramping-arrival-rate 실행기는 응답과 관계없이 반복을 시작하는 열린 모델입니다.",
      sourceLabel: "Grafana k6 docs: Open and closed models",
      sourceUrl: "https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/",
    },
    {
      title: "HdrHistogram: 기대 간격으로 기록하기",
      scenario:
        "10ms마다 응답 시간을 뜨는 시스템이 100초 동안 1ms로 답하다 100초 멈추고, 그동안 100초짜리 표본 하나만 남긴 예를 듭니다. 그대로 기록하면 결과의 약 99.99%가 1ms 이하로 나옵니다. recordValueWithExpectedInterval로 기록하면 약 50%만 1ms 이하로 나옵니다.",
      sourceLabel: "HdrHistogram README",
      sourceUrl: "https://github.com/HdrHistogram/HdrHistogram",
    },
    {
      title: "ScyllaDB: 벤치마크 설정에서 조정된 누락 피하기",
      scenario:
        "측정 시스템이 측정 대상과 보조를 맞춰 이상치를 재지 않는 현상으로 설명하고, 요청 보내기도 빠뜨린다고 덧붙입니다. 지연은 의도한 시각과 실제로 보낸 시각의 차이에 서비스 시간을 더해 보정합니다. YCSB는 목표 처리량과 measurement.interval=both로, cassandra-stress는 고정 속도로 돌리는 설정을 예로 듭니다.",
      sourceLabel: "ScyllaDB blog: On Coordinated Omission (2021)",
      sourceUrl: "https://www.scylladb.com/2021/04/22/on-coordinated-omission/",
    },
  ],
  alternatives: [
    {
      name: "백분위수와 평균",
      slug: "percentiles",
      reason:
        "조정된 누락이 왜곡하는 지표입니다. 부하 도구가 느린 구간 요청을 빠뜨리면 측정한 높은 백분위수가 실제보다 낮게 나옵니다.",
    },
    {
      name: "꼬리 지연 증폭",
      slug: "tail-latency-amplification",
      reason:
        "높은 백분위가 드러내는 장애입니다. 백엔드 하나의 드문 느린 응답이 팬아웃 요청에서는 흔한 지연이 되므로, 백엔드의 높은 백분위를 바르게 재야 이 증폭을 가늠할 수 있습니다.",
    },
  ],
};
