// Package continuousdelivery holds the deploy step of a deployment pipeline: promote the artifact
// the pipeline built and tested to an environment, refuse anything else, then smoke test it.
//
// The pipeline builds the artifact once and records its sha256. Every later stage receives that
// digest with the file. Promote copies the file only when its digest matches, so stage and
// production run the bytes the tests ran. Rebuilding per stage would hand each stage a new
// binary, and a build stamp or another build path already changes its digest.
//
// The recorded continuous-delivery runs on this page deployed through this code.
package continuousdelivery

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Digest is the hex sha256 of the file at path.
func Digest(path string) (string, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return "", err
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

// Promote copies artifact to dir/name when its digest equals want, the digest the build stage
// recorded. The copy is written next to the target and renamed, so a running process never sees
// half a file.
func Promote(artifact, want, dir, name string) error {
	got, err := Digest(artifact)
	if err != nil {
		return err
	}
	if got != want {
		return fmt.Errorf("artifact %s has digest %s, the pipeline built %s", artifact, got, want)
	}
	src, err := os.Open(artifact)
	if err != nil {
		return err
	}
	defer src.Close()
	tmp, err := os.CreateTemp(dir, name+".*")
	if err != nil {
		return err
	}
	if _, err := io.Copy(tmp, src); err != nil {
		tmp.Close()
		os.Remove(tmp.Name())
		return err
	}
	if err := tmp.Chmod(0o755); err != nil {
		tmp.Close()
		os.Remove(tmp.Name())
		return err
	}
	if err := tmp.Close(); err != nil {
		os.Remove(tmp.Name())
		return err
	}
	return os.Rename(tmp.Name(), filepath.Join(dir, name))
}

// Check is one smoke request: GET path must answer 200 with a body containing Contains.
type Check struct {
	Path     string
	Contains string
}

// Smoke waits until base answers /healthz (up to ready), then runs every check once.
// It polls for readiness instead of sleeping a fixed time, which is what made the recorded
// pipeline's integration test flaky.
func Smoke(client *http.Client, base string, ready time.Duration, checks []Check) error {
	if err := WaitReady(client, base+"/healthz", ready); err != nil {
		return err
	}
	for _, c := range checks {
		res, err := client.Get(base + c.Path)
		if err != nil {
			return fmt.Errorf("smoke %s: %w", c.Path, err)
		}
		body, err := io.ReadAll(res.Body)
		res.Body.Close()
		if err != nil {
			return fmt.Errorf("smoke %s: %w", c.Path, err)
		}
		if res.StatusCode != http.StatusOK {
			return fmt.Errorf("smoke %s: status %d", c.Path, res.StatusCode)
		}
		if !strings.Contains(string(body), c.Contains) {
			return fmt.Errorf("smoke %s: body %q lacks %q", c.Path, body, c.Contains)
		}
	}
	return nil
}

// WaitReady polls url every 20 ms until it answers 200 or timeout passes.
func WaitReady(client *http.Client, url string, timeout time.Duration) error {
	deadline := time.Now().Add(timeout)
	for {
		res, err := client.Get(url)
		if err == nil {
			res.Body.Close()
			if res.StatusCode == http.StatusOK {
				return nil
			}
		}
		if time.Now().After(deadline) {
			if err != nil {
				return fmt.Errorf("not ready after %v: %w", timeout, err)
			}
			return fmt.Errorf("not ready after %v: status %d", timeout, res.StatusCode)
		}
		time.Sleep(20 * time.Millisecond)
	}
}
