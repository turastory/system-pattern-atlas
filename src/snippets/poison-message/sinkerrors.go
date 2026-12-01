// Package poisonmessage shows how a Kafka Connect sink task treats a record it can't convert,
// by its errors.* settings.
//
// Connect converts every record of a poll batch before put(). A failed record is first
// reported: errors.log.enable logs it and errors.deadletterqueue.topic.name gets a copy with
// __connect.errors.* headers. Then errors.tolerance decides. With none (the default) the task
// fails, none of the batch is written, and a restart reads the same offset, reports it again and
// fails again. With all the record is skipped and the batch goes on.
//
// Kafka 4.1 sink connector configs: https://kafka.apache.org/41/configuration/kafka-connect-configs/
package poisonmessage

import (
	"encoding/json"
	"fmt"
	"strconv"
)

// SinkErrorConfig holds the errors.* settings.
type SinkErrorConfig struct {
	ErrorsTolerance string // errors.tolerance: "none" (default) or "all"
	DeadLetterTopic string // errors.deadletterqueue.topic.name; "" means none (default)
	LogEnable       bool   // errors.log.enable (default false)
}

// SinkRecord is one consumed record with its raw value.
type SinkRecord struct {
	Topic     string
	Partition int
	Offset    int64
	Key       string
	Value     string
}

// DeadLetterRecord is what lands in the dead-letter topic.
type DeadLetterRecord struct {
	Topic   string
	Key     string
	Value   string
	Headers map[string]string
}

// BatchResult is what one batch produces when the task survives it.
type BatchResult struct {
	Converted    []SinkRecord // handed to put()
	Skipped      []SinkRecord
	DeadLettered []DeadLetterRecord
	LogLines     []string
}

// ToleranceExceededError fails the task: Connect reports "Tolerance exceeded in error handler".
type ToleranceExceededError struct {
	Record   SinkRecord
	Err      error
	Reported BatchResult // log lines and dead letters written before the task failed
}

func (e *ToleranceExceededError) Error() string { return "Tolerance exceeded in error handler" }
func (e *ToleranceExceededError) Unwrap() error { return e.Err }

// JSONConvert stands for JsonConverter with schemas.enable=false: the value must parse.
func JSONConvert(value string) error {
	var v any
	return json.Unmarshal([]byte(value), &v)
}

// ConvertBatch converts a poll batch the way a sink task does before put().
func ConvertBatch(records []SinkRecord, cfg SinkErrorConfig, convert func(string) error) (BatchResult, error) {
	var result BatchResult
	for _, r := range records {
		if err := convert(r.Value); err != nil {
			if cfg.LogEnable {
				result.LogLines = append(result.LogLines,
					fmt.Sprintf("VALUE_CONVERTER failed at %s-%d@%d", r.Topic, r.Partition, r.Offset))
			}
			if cfg.DeadLetterTopic != "" {
				result.DeadLettered = append(result.DeadLettered, DeadLetterRecord{
					Topic: cfg.DeadLetterTopic,
					Key:   r.Key,
					Value: r.Value,
					Headers: map[string]string{
						"__connect.errors.topic":                r.Topic,
						"__connect.errors.partition":            strconv.Itoa(r.Partition),
						"__connect.errors.offset":               strconv.FormatInt(r.Offset, 10),
						"__connect.errors.stage":                "VALUE_CONVERTER",
						"__connect.errors.exception.class.name": "org.apache.kafka.connect.errors.DataException",
					},
				})
			}
			if cfg.ErrorsTolerance != "all" {
				reported := BatchResult{DeadLettered: result.DeadLettered, LogLines: result.LogLines}
				return BatchResult{}, &ToleranceExceededError{Record: r, Err: err, Reported: reported}
			}
			result.Skipped = append(result.Skipped, r)
			continue
		}
		result.Converted = append(result.Converted, r)
	}
	return result, nil
}
