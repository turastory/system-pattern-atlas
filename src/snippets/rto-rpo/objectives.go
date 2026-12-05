// Package rtorpo measures one recovery against its objectives.
//
// RTO (recovery time objective): the maximum acceptable delay between the interruption of
// service and its restoration. RPO (recovery point objective): the maximum acceptable amount of
// time since the last data recovery point.
// https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html
package rtorpo

import (
	"sort"
	"time"
)

// Objectives are the targets the business set for one workload.
type Objectives struct {
	RTO time.Duration
	RPO time.Duration
}

// AckedWrite is a write the database acknowledged to a client.
type AckedWrite struct {
	ID      int64
	AckedAt time.Time
}

// Recovery is what clients saw around one failure.
type Recovery struct {
	FailedAt time.Time
	// ServingAgainAt is when a write first succeeded after the failure; zero if it never did.
	ServingAgainAt time.Time
	Acked          []AckedWrite
	// Recovered holds the ids the recovered database has.
	Recovered map[int64]bool
}

// Measured is the recovery as it happened.
type Measured struct {
	// RTO is the downtime clients saw; -1 if writes never succeeded again.
	RTO time.Duration
	// LostWrites counts acknowledged writes the recovered database does not have.
	LostWrites int
	// RPO is the time from the last acknowledged write before the first lost one to the failure.
	RPO time.Duration
}

// Measure computes downtime and data loss for one recovery.
func Measure(r Recovery) Measured {
	var before []AckedWrite
	for _, w := range r.Acked {
		if !w.AckedAt.After(r.FailedAt) {
			before = append(before, w)
		}
	}
	sort.Slice(before, func(i, j int) bool { return before[i].AckedAt.Before(before[j].AckedAt) })

	m := Measured{RTO: -1}
	if !r.ServingAgainAt.IsZero() {
		m.RTO = r.ServingAgainAt.Sub(r.FailedAt)
	}
	recoveryPoint := time.Time{}
	for _, w := range before {
		if r.Recovered[w.ID] {
			if m.LostWrites == 0 {
				recoveryPoint = w.AckedAt
			}
			continue
		}
		if m.LostWrites == 0 && recoveryPoint.IsZero() {
			recoveryPoint = w.AckedAt
		}
		m.LostWrites++
	}
	if m.LostWrites > 0 {
		m.RPO = r.FailedAt.Sub(recoveryPoint)
	}
	return m
}

// Meets reports whether the recovery stayed within each objective.
func (o Objectives) Meets(m Measured) (rto, rpo bool) {
	return m.RTO >= 0 && m.RTO <= o.RTO, m.RPO <= o.RPO
}

// WorstCaseRPOForBackups is the data loss a schedule of full backups allows: the interval.
func WorstCaseRPOForBackups(interval time.Duration) time.Duration { return interval }

// WorstCaseRPOForArchive is the data loss WAL archiving allows: PostgreSQL archives completed
// segments only, and archive_timeout forces a switch after that much time with activity.
// https://www.postgresql.org/docs/17/runtime-config-wal.html#GUC-ARCHIVE-TIMEOUT
func WorstCaseRPOForArchive(archiveTimeout time.Duration) time.Duration { return archiveTimeout }
