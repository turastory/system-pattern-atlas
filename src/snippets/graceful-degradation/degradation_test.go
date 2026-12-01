package degradation

import (
	"context"
	"errors"
	"testing"
	"time"
)

func answer(value any, after time.Duration) func(context.Context) (any, error) {
	return func(ctx context.Context) (any, error) {
		select {
		case <-time.After(after):
			return value, nil
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
}

func fail(context.Context) (any, error) { return nil, errors.New("503") }

func page(product, reviews, recommendations func(context.Context) (any, error)) []Part {
	return []Part{
		{Name: "product", Criticality: Essential, Timeout: 2 * time.Second, Fetch: product},
		{Name: "reviews", Criticality: Optional, Timeout: 50 * time.Millisecond, CacheValid: 20 * time.Millisecond, UseStale: true, Fetch: reviews},
		{Name: "recommendations", Criticality: Optional, Timeout: 50 * time.Millisecond, Static: []string{"bestsellers"}, Fetch: recommendations},
	}
}

func TestFullPageWhenHealthy(t *testing.T) {
	p, err := ComposePage(context.Background(), page(answer("Book", 0), answer("4.5", 0), answer("sequel", 0)), NewCache(), nil)
	if err != nil || p.Degraded {
		t.Fatalf("got %+v, %v; want a full page", p, err)
	}
}

func TestStaticFallbackWithinTheOptionalTimeout(t *testing.T) {
	start := time.Now()
	p, err := ComposePage(context.Background(), page(answer("Book", 0), answer("4.5", 0), answer("sequel", 5*time.Second)), NewCache(), nil)
	if err != nil {
		t.Fatal(err)
	}
	if elapsed := time.Since(start); elapsed > time.Second {
		t.Fatalf("page took %v; the optional timeout is 50ms", elapsed)
	}
	if got := p.Parts["recommendations"].Source; got != Static || !p.Degraded {
		t.Fatalf("recommendations from %s, degraded %v; want static, true", got, p.Degraded)
	}
}

func TestStaleCopyAfterExpiry(t *testing.T) {
	cache := NewCache()
	if _, err := ComposePage(context.Background(), page(answer("Book", 0), answer("4.5", 0), answer("sequel", 0)), cache, nil); err != nil {
		t.Fatal(err)
	}
	time.Sleep(30 * time.Millisecond) // past CacheValid
	p, err := ComposePage(context.Background(), page(answer("Book", 0), fail, answer("sequel", 0)), cache, nil)
	if err != nil {
		t.Fatal(err)
	}
	if got := p.Parts["reviews"]; got.Source != Stale || got.Value != "4.5" {
		t.Fatalf("reviews = %+v; want the stale copy", got)
	}
}

func TestKillSwitchSkipsTheCall(t *testing.T) {
	called := false
	recs := func(ctx context.Context) (any, error) { called = true; return "sequel", nil }
	p, err := ComposePage(context.Background(), page(answer("Book", 0), answer("4.5", 0), recs), NewCache(), map[string]bool{"recommendations": true})
	if err != nil || called || p.Parts["recommendations"].Source != Static {
		t.Fatalf("called %v, page %+v, err %v; want no call and the static default", called, p, err)
	}
}

func TestEssentialFailureFailsThePage(t *testing.T) {
	start := time.Now()
	_, err := ComposePage(context.Background(), page(fail, answer("4.5", 0), answer("sequel", 5*time.Second)), NewCache(), nil)
	if !errors.Is(err, ErrPageFailed) {
		t.Fatalf("err = %v; want ErrPageFailed", err)
	}
	if elapsed := time.Since(start); elapsed > time.Second {
		t.Fatalf("took %v; the page should fail as soon as product fails", elapsed)
	}
}
