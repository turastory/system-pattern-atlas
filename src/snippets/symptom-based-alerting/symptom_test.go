package symptombasedalerting

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

type recorder struct{ codes []string }

func (r *recorder) Record(code string, _ float64) { r.codes = append(r.codes, code) }

type refuse struct{}

func (refuse) RoundTrip(*http.Request) (*http.Response, error) {
	return nil, errors.New("connection refused")
}

func TestTransportRecordsWhatTheClientGot(t *testing.T) {
	codes := []int{200, 503, 200}
	i := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(codes[i])
		i++
	}))
	defer srv.Close()
	rec := &recorder{}
	client := &http.Client{Transport: &Transport{Recorder: rec}}
	for range codes {
		res, err := client.Get(srv.URL)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
	}
	refused := &http.Client{Transport: &Transport{Base: refuse{}, Recorder: rec}}
	if _, err := refused.Get(srv.URL); err == nil {
		t.Fatal("want an error from the refusing transport")
	}
	want := []string{"200", "503", "200", NoResponse}
	for k, code := range want {
		if rec.codes[k] != code {
			t.Fatalf("codes = %v, want %v", rec.codes, want)
		}
	}
}

func TestTransportMeasuresDuration(t *testing.T) {
	var got float64
	clock := []time.Time{time.Unix(0, 0), time.Unix(0, 0).Add(250 * time.Millisecond)}
	k := 0
	tr := &Transport{
		Base:     refuse{},
		Recorder: recordFunc(func(_ string, s float64) { got = s }),
		Now:      func() time.Time { k++; return clock[k-1] },
	}
	req, _ := http.NewRequest(http.MethodGet, "http://example.invalid", nil)
	_, _ = tr.RoundTrip(req)
	if got != 0.25 {
		t.Fatalf("duration = %v, want 0.25", got)
	}
}

type recordFunc func(string, float64)

func (f recordFunc) Record(code string, s float64) { f(code, s) }

func TestIsBad(t *testing.T) {
	for code, want := range map[string]bool{"200": false, "404": false, "500": true, "503": true, NoResponse: true} {
		if IsBad(code) != want {
			t.Errorf("IsBad(%q) = %v, want %v", code, !want, want)
		}
	}
}
