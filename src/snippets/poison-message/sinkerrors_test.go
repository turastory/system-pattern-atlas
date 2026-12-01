package poisonmessage

import (
	"errors"
	"fmt"
	"testing"
)

// The six records research/verify/poison-message/run.sh produced; o-3 is truncated JSON.
func records() []SinkRecord {
	var rs []SinkRecord
	for i := 1; i <= 6; i++ {
		key := fmt.Sprintf("o-%d", i)
		value := fmt.Sprintf(`{"order":"%s","amount":100}`, key)
		if i == 3 {
			value = `{"order":"o-3","amount":`
		}
		rs = append(rs, SinkRecord{Topic: "orders", Offset: int64(i - 1), Key: key, Value: value})
	}
	return rs
}

func TestNoneFailsTheBatch(t *testing.T) {
	_, err := ConvertBatch(records(), SinkErrorConfig{ErrorsTolerance: "none"}, JSONConvert)
	var tolerance *ToleranceExceededError
	if !errors.As(err, &tolerance) || tolerance.Record.Offset != 2 {
		t.Fatalf("err = %v, want ToleranceExceededError at offset 2", err)
	}
	if _, err := ConvertBatch(records()[2:], SinkErrorConfig{}, JSONConvert); err == nil {
		t.Fatal("a re-read from offset 2 must fail again")
	}
}

func TestNoneReportsBeforeFailing(t *testing.T) {
	// Kafka Connect 4.1.1 wrote the record to the dead-letter topic, then failed the task.
	cfg := SinkErrorConfig{ErrorsTolerance: "none", DeadLetterTopic: "orders-dlq", LogEnable: true}
	_, err := ConvertBatch(records(), cfg, JSONConvert)
	var tolerance *ToleranceExceededError
	if !errors.As(err, &tolerance) {
		t.Fatalf("err = %v", err)
	}
	if len(tolerance.Reported.DeadLettered) != 1 || len(tolerance.Reported.LogLines) != 1 {
		t.Fatalf("reported = %+v", tolerance.Reported)
	}
}

func TestAllSkips(t *testing.T) {
	result, err := ConvertBatch(records(), SinkErrorConfig{ErrorsTolerance: "all"}, JSONConvert)
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Converted) != 5 || len(result.Skipped) != 1 || len(result.LogLines) != 0 || len(result.DeadLettered) != 0 {
		t.Fatalf("result = %+v", result)
	}
}

func TestAllWithDeadLetterTopic(t *testing.T) {
	cfg := SinkErrorConfig{ErrorsTolerance: "all", DeadLetterTopic: "orders-dlq", LogEnable: true}
	result, err := ConvertBatch(records(), cfg, JSONConvert)
	if err != nil {
		t.Fatal(err)
	}
	if len(result.DeadLettered) != 1 {
		t.Fatalf("dead-lettered %d", len(result.DeadLettered))
	}
	dl := result.DeadLettered[0]
	if dl.Key != "o-3" || dl.Headers["__connect.errors.offset"] != "2" || dl.Headers["__connect.errors.stage"] != "VALUE_CONVERTER" {
		t.Fatalf("dead letter = %+v", dl)
	}
	if len(result.LogLines) != 1 || result.LogLines[0] != "VALUE_CONVERTER failed at orders-0@2" {
		t.Fatalf("log = %v", result.LogLines)
	}
}
