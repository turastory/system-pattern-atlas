package layeredarchitecture

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestRequestPassesThroughTheLayers(t *testing.T) {
	srv := httptest.NewServer(Handler(NewService(NewRepository())))
	defer srv.Close()
	post := func(path, body string) int {
		res, err := http.Post(srv.URL+path, "application/json", strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		return res.StatusCode
	}
	if got := post("/members", `{"name":" kim "}`); got != http.StatusCreated {
		t.Fatalf("create: %d", got)
	}
	if got := post("/members", `{"name":""}`); got != http.StatusBadRequest {
		t.Fatalf("empty name: %d", got)
	}
	if got := post("/members/1/points", `{"points":1500}`); got != http.StatusNoContent {
		t.Fatalf("points: %d", got)
	}
	res, err := http.Get(srv.URL + "/members/1")
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	want := `{"id":1,"name":"kim","points":1500,"grade":"gold"}`
	if strings.TrimSpace(string(body)) != want {
		t.Fatalf("got %s want %s", body, want)
	}
}

func TestGradeOf(t *testing.T) {
	for points, want := range map[int]string{0: "bronze", 300: "silver", 999: "silver", 1000: "gold"} {
		if got := GradeOf(points); got != want {
			t.Errorf("GradeOf(%d) = %s, want %s", points, got, want)
		}
	}
}
