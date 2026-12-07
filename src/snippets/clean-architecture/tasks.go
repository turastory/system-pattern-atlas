// Package clean is one create-task flow laid out in the four circles of the clean architecture.
// In a real module each section below is its own package (entity, usecase, adapter/...,
// framework/web), and golangci.yml's depguard rules fail the build of any import that points
// outward. Control flows controller, use case, presenter; source dependencies point inward because
// the use case declares the ports (TaskGateway, CreateTaskOutputPort) that the adapters implement.
package clean

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync"
)

// ---- entity -------------------------------------------------------------------------------

// ErrEmptyTitle is returned for a blank title.
var ErrEmptyTitle = errors.New("title is required")

// Task is a to-do item.
type Task struct {
	ID    int
	Title string
	Done  bool
}

// NewTask checks the title and returns a task that is not done.
func NewTask(title string) (Task, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		return Task{}, ErrEmptyTitle
	}
	return Task{Title: title}, nil
}

// ---- usecase ------------------------------------------------------------------------------

// CreateTaskInput is the request model that crosses into the use case.
type CreateTaskInput struct{ Title string }

// CreateTaskOutput is the response model that crosses out: plain data, not the entity.
type CreateTaskOutput struct {
	ID    int
	Title string
	Done  bool
}

// CreateTaskOutputPort is what a presenter implements.
type CreateTaskOutputPort interface {
	Present(out CreateTaskOutput)
	Fail(err error)
}

// TaskGateway is what a storage adapter implements.
type TaskGateway interface {
	Save(task Task) (Task, error)
}

// CreateTask is the interactor.
type CreateTask struct {
	Gateway   TaskGateway
	Presenter CreateTaskOutputPort
}

// Execute runs the use case and hands the result to the presenter.
func (uc CreateTask) Execute(in CreateTaskInput) {
	task, err := NewTask(in.Title)
	if err == nil {
		task, err = uc.Gateway.Save(task)
	}
	if err != nil {
		uc.Presenter.Fail(err)
		return
	}
	uc.Presenter.Present(CreateTaskOutput{ID: task.ID, Title: task.Title, Done: task.Done})
}

// ---- adapters -----------------------------------------------------------------------------

// TaskRow is the storage format. It stays in the gateway and never crosses inward.
type TaskRow struct {
	ID     int    `json:"id"`
	Title  string `json:"title"`
	IsDone int    `json:"is_done"`
}

// RowGateway keeps rows in memory; a SQL or file gateway has the same shape.
type RowGateway struct {
	mu   sync.Mutex
	Rows []TaskRow
}

// Save stores the task as a row and gives it the next id.
func (g *RowGateway) Save(task Task) (Task, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	task.ID = len(g.Rows) + 1
	row := toRow(task)
	g.Rows = append(g.Rows, row)
	return fromRow(row), nil
}

func toRow(t Task) TaskRow {
	done := 0
	if t.Done {
		done = 1
	}
	return TaskRow{ID: t.ID, Title: t.Title, IsDone: done}
}

func fromRow(r TaskRow) Task { return Task{ID: r.ID, Title: r.Title, Done: r.IsDone == 1} }

// CreateTaskRequest is the body of POST /tasks.
type CreateTaskRequest struct {
	Title string `json:"title"`
}

// TaskView is the JSON body sent back.
type TaskView struct {
	ID    int    `json:"id"`
	Title string `json:"title"`
	Done  bool   `json:"done"`
}

// Presenter turns the use case's output into a status code and a body.
type Presenter struct {
	Status int
	Body   any
}

// Present maps a created task to 201 and its view.
func (p *Presenter) Present(out CreateTaskOutput) {
	p.Status, p.Body = http.StatusCreated, TaskView{ID: out.ID, Title: out.Title, Done: out.Done}
}

// Fail maps a rule violation to 422 and anything else to 500.
func (p *Presenter) Fail(err error) {
	p.Status, p.Body = http.StatusInternalServerError, err.Error()
	if errors.Is(err, ErrEmptyTitle) {
		p.Status = http.StatusUnprocessableEntity
	}
}

// ---- framework ----------------------------------------------------------------------------

// Handler decodes POST /tasks, runs one request through the circles and writes the view.
func Handler(gateway TaskGateway) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req CreateTaskRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		p := &Presenter{}
		CreateTask{Gateway: gateway, Presenter: p}.Execute(CreateTaskInput{Title: req.Title})
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(p.Status)
		_ = json.NewEncoder(w).Encode(p.Body)
	})
}
