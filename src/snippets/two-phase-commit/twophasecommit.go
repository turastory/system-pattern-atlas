// Package twophasecommit is a two-phase commit coordinator over PostgreSQL participants
// (two_phase_commit.sql).
//
// Phase 1: every participant runs PREPARE TRANSACTION and votes. A prepared participant keeps its
// locks and cannot decide alone. Phase 2 starts only after the decision is durable in the
// coordinator's log. If the coordinator dies in between, prepared participants stay in doubt
// until it runs Recover; a decision that never reached the log is treated as abort.
package twophasecommit

import (
	"context"
	"fmt"
	"strings"
	"sync"
)

type Decision string

const (
	Commit Decision = "commit"
	Abort  Decision = "abort"
)

type Participant interface {
	Name() string
	// Prepare runs PREPARE TRANSACTION in the session that did the work. An error is a "no"
	// vote: PostgreSQL has rolled the transaction back.
	Prepare(ctx context.Context, gid string) error
	CommitPrepared(ctx context.Context, gid string) error
	RollbackPrepared(ctx context.Context, gid string) error
	// InDoubt lists the gids in pg_prepared_xacts.
	InDoubt(ctx context.Context) ([]string, error)
}

type Log interface {
	// Write must be durable before it returns.
	Write(ctx context.Context, txID string, d Decision) error
	// Read returns "" when nothing was logged.
	Read(ctx context.Context, txID string) (Decision, error)
}

func GID(txID, participant string) string { return txID + ":" + participant }

func TxID(gid string) string { return gid[:strings.LastIndex(gid, ":")] }

// QuoteGID returns the gid as a SQL string literal; the PREPARED commands take no parameters.
func QuoteGID(gid string) (string, error) {
	if len(gid) >= 200 {
		return "", fmt.Errorf("gid must be shorter than 200 bytes")
	}
	return "'" + strings.ReplaceAll(gid, "'", "''") + "'", nil
}

// Decide commits only if every participant voted yes.
func Decide(yes []bool) Decision {
	if len(yes) == 0 {
		return Abort
	}
	for _, v := range yes {
		if !v {
			return Abort
		}
	}
	return Commit
}

// RecoveryDecision presumes abort when no decision was logged.
func RecoveryDecision(logged Decision) Decision {
	if logged == "" {
		return Abort
	}
	return logged
}

// CommitDistributed runs both phases. It returns the participants whose phase 2 call failed;
// Recover finishes them.
func CommitDistributed(ctx context.Context, txID string, participants []Participant, log Log) (Decision, []string, error) {
	yes := make([]bool, len(participants))
	var wg sync.WaitGroup
	for i, p := range participants {
		wg.Add(1)
		go func() {
			defer wg.Done()
			yes[i] = p.Prepare(ctx, GID(txID, p.Name())) == nil
		}()
	}
	wg.Wait()

	d := Decide(yes)
	// The point of no return: once this write is durable, the transaction is decided.
	if err := log.Write(ctx, txID, d); err != nil {
		return "", nil, err
	}

	var unresolved []string
	for i, p := range participants {
		if !yes[i] {
			continue // a "no" voter has already rolled back
		}
		gid := GID(txID, p.Name())
		var err error
		if d == Commit {
			err = p.CommitPrepared(ctx, gid)
		} else {
			err = p.RollbackPrepared(ctx, gid)
		}
		if err != nil {
			unresolved = append(unresolved, p.Name())
		}
	}
	return d, unresolved, nil
}

type Resolution struct {
	Participant string
	GID         string
	Decision    Decision
}

// Recover runs at coordinator start, before new transactions, and finishes every in-doubt
// transaction with the logged decision, or abort if none was logged.
func Recover(ctx context.Context, participants []Participant, log Log) ([]Resolution, error) {
	var resolved []Resolution
	for _, p := range participants {
		gids, err := p.InDoubt(ctx)
		if err != nil {
			return resolved, err
		}
		for _, gid := range gids {
			logged, err := log.Read(ctx, TxID(gid))
			if err != nil {
				return resolved, err
			}
			d := RecoveryDecision(logged)
			if d == Commit {
				err = p.CommitPrepared(ctx, gid)
			} else {
				err = p.RollbackPrepared(ctx, gid)
			}
			if err != nil {
				return resolved, err
			}
			resolved = append(resolved, Resolution{Participant: p.Name(), GID: gid, Decision: d})
		}
	}
	return resolved, nil
}
