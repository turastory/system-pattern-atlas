package clean

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type spy struct {
	out CreateTaskOutput
	err error
}

func (s *spy) Present(out CreateTaskOutput) { s.out = out }
func (s *spy) Fail(err error)               { s.err = err }

func TestUseCaseWithoutWebOrStorage(t *testing.T) {
	g, p := &RowGateway{}, &spy{}
	CreateTask{Gateway: g, Presenter: p}.Execute(CreateTaskInput{Title: " write "})
	if p.out != (CreateTaskOutput{ID: 1, Title: "write"}) {
		t.Fatalf("got %+v", p.out)
	}
	p = &spy{}
	CreateTask{Gateway: g, Presenter: p}.Execute(CreateTaskInput{Title: " "})
	if p.err != ErrEmptyTitle || len(g.Rows) != 1 {
		t.Fatalf("blank: %v %d", p.err, len(g.Rows))
	}
}

func TestRowStaysInTheGateway(t *testing.T) {
	g := &RowGateway{}
	task, _ := g.Save(Task{Title: "write"})
	if task != (Task{ID: 1, Title: "write"}) || g.Rows[0] != (TaskRow{ID: 1, Title: "write", IsDone: 0}) {
		t.Fatalf("task %+v rows %+v", task, g.Rows)
	}
}

func TestHandlerRunsEveryCircle(t *testing.T) {
	h := Handler(&RowGateway{})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/tasks", strings.NewReader(`{"title":"write"}`)))
	if rec.Code != http.StatusCreated || strings.TrimSpace(rec.Body.String()) != `{"id":1,"title":"write","done":false}` {
		t.Fatalf("%d %s", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/tasks", strings.NewReader(`{"title":" "}`)))
	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("blank: %d", rec.Code)
	}
}
