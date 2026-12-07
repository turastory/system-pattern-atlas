// Package abstractfactory shows Abstract Factory in Go. Factory creates one family's products:
// a BlobStore for uploads and a Queue of jobs that point at them. The app is built from one
// Factory, so it can't pair a local blob store with the shared queue, the mix that sends a job
// to a host that doesn't have its file.
package abstractfactory

import (
	"errors"
	"fmt"
	"sync"
)

// BlobStore keeps uploaded files by key.
type BlobStore interface {
	Put(key string, data []byte) error
	Get(key string) ([]byte, error)
}

// Queue carries the keys of files waiting to be processed.
type Queue interface {
	Send(key string) error
	Receive() (key string, ok bool)
}

// Factory is the abstract factory: one method per kind of product.
type Factory interface {
	BlobStore() BlobStore
	Queue() Queue
}

// ErrNotFound is returned for a key the blob store doesn't have.
var ErrNotFound = errors.New("not found")

// Endpoint stands in for the shared cloud services: every host that holds it sees the same
// objects and the same queue.
type Endpoint struct {
	mu       sync.Mutex
	objects  map[string][]byte
	messages []string
}

func NewEndpoint() *Endpoint { return &Endpoint{objects: map[string][]byte{}} }

// Cloud is the family backed by the shared services.
type Cloud struct{ Endpoint *Endpoint }

func (c Cloud) BlobStore() BlobStore { return cloudBlob{c.Endpoint} }
func (c Cloud) Queue() Queue         { return cloudQueue{c.Endpoint} }

type cloudBlob struct{ e *Endpoint }

func (b cloudBlob) Put(key string, data []byte) error {
	b.e.mu.Lock()
	defer b.e.mu.Unlock()
	b.e.objects[key] = append([]byte(nil), data...)
	return nil
}

func (b cloudBlob) Get(key string) ([]byte, error) {
	b.e.mu.Lock()
	defer b.e.mu.Unlock()
	data, ok := b.e.objects[key]
	if !ok {
		return nil, fmt.Errorf("cloud %s: %w", key, ErrNotFound)
	}
	return data, nil
}

type cloudQueue struct{ e *Endpoint }

func (q cloudQueue) Send(key string) error {
	q.e.mu.Lock()
	defer q.e.mu.Unlock()
	q.e.messages = append(q.e.messages, key)
	return nil
}

func (q cloudQueue) Receive() (string, bool) {
	q.e.mu.Lock()
	defer q.e.mu.Unlock()
	if len(q.e.messages) == 0 {
		return "", false
	}
	key := q.e.messages[0]
	q.e.messages = q.e.messages[1:]
	return key, true
}

// Local is the family that keeps everything on one host. Both products share the host's
// storage, which NewLocal creates.
type Local struct{ host *localHost }

type localHost struct {
	mu    sync.Mutex
	files map[string][]byte
	spool []string
}

func NewLocal() Local { return Local{&localHost{files: map[string][]byte{}}} }

func (l Local) BlobStore() BlobStore { return localBlob{l.host} }
func (l Local) Queue() Queue         { return localQueue{l.host} }

type localBlob struct{ h *localHost }

func (b localBlob) Put(key string, data []byte) error {
	b.h.mu.Lock()
	defer b.h.mu.Unlock()
	b.h.files[key] = append([]byte(nil), data...)
	return nil
}

func (b localBlob) Get(key string) ([]byte, error) {
	b.h.mu.Lock()
	defer b.h.mu.Unlock()
	data, ok := b.h.files[key]
	if !ok {
		return nil, fmt.Errorf("local %s: %w", key, ErrNotFound)
	}
	return data, nil
}

type localQueue struct{ h *localHost }

func (q localQueue) Send(key string) error {
	q.h.mu.Lock()
	defer q.h.mu.Unlock()
	q.h.spool = append(q.h.spool, key)
	return nil
}

func (q localQueue) Receive() (string, bool) {
	q.h.mu.Lock()
	defer q.h.mu.Unlock()
	if len(q.h.spool) == 0 {
		return "", false
	}
	key := q.h.spool[0]
	q.h.spool = q.h.spool[1:]
	return key, true
}

// App is the client: it uses only the product interfaces.
type App struct {
	Blob  BlobStore
	Queue Queue
}

// NewApp takes both products from one factory.
func NewApp(f Factory) App { return App{Blob: f.BlobStore(), Queue: f.Queue()} }

func (a App) Upload(key string, data []byte) error {
	if err := a.Blob.Put(key, data); err != nil {
		return err
	}
	return a.Queue.Send(key)
}

// Work takes one job and reads its file. ok is false when the queue is empty.
func (a App) Work() (ok bool, err error) {
	key, ok := a.Queue.Receive()
	if !ok {
		return false, nil
	}
	_, err = a.Blob.Get(key)
	return true, err
}
