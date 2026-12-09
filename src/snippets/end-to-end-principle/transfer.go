// Package endtoend is the "end-to-end check and retry" of Saltzer, Reed and Clark (1984) for a
// careful file transfer: the receiving application reads the stored copy back, hashes it and sends
// the hash to the sender, and only matching hashes commit the transfer. Checks inside the network
// (a CRC on every hop) still help, but only by making retries rarer: they cannot see a byte that a
// gateway or a host corrupts between two checks.
package endtoend

import (
	"crypto/sha256"
	"errors"
	"math"
)

// Digest is the end-to-end checksum: SHA-256 of the whole file.
func Digest(data []byte) [32]byte { return sha256.Sum256(data) }

// Send moves the file to the other end and returns the digest of the copy the receiver stored and
// read back. An error means no answer (a crash or a lost acknowledgement); the sender retries.
type Send func(file []byte) (stored [32]byte, err error)

// ErrGaveUp is returned when no attempt was confirmed.
var ErrGaveUp = errors.New("end-to-end check failed on every attempt")

// SendVerified repeats send until the receiver's digest matches the sender's, up to maxAttempts.
// It returns the number of attempts used.
func SendVerified(file []byte, send Send, maxAttempts int) (int, error) {
	want := Digest(file)
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		got, err := send(file)
		if err == nil && got == want {
			return attempt, nil
		}
	}
	return maxAttempts, ErrGaveUp
}

// ExpectedAttempts is the mean number of whole-file attempts when each of `units` independent
// steps (packet hops, buffer copies) breaks the file with probability p: attempts are geometric
// with success (1-p)^units. Retrying the whole file makes the cost grow exponentially with length.
func ExpectedAttempts(units int, p float64) float64 {
	return 1 / math.Pow(1-p, float64(units))
}
