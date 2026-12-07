// Package microservices is an order service that calls inventory and payment over HTTP.
//
// Two things change when a function call becomes a network call, and this file handles both:
// the other side can be down or slow (every call has a timeout and says which kind of failure it
// was), and there is no transaction across services (when the charge fails after stock was
// reserved, the order releases the reservation itself, a saga's compensating step).
package microservices

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
)

type FailureKind string

const (
	Unavailable FailureKind = "unavailable"
	Timeout     FailureKind = "timeout"
	Rejected    FailureKind = "rejected"
	Failed      FailureKind = "failed"
)

type ServiceError struct {
	Service string
	Kind    FailureKind
	Status  int
}

func (e *ServiceError) Error() string {
	return fmt.Sprintf("%s: %s (status %d)", e.Service, e.Kind, e.Status)
}

// Remote is one service reached over HTTP. Client.Timeout bounds every call.
type Remote struct {
	Name    string
	BaseURL string
	Client  *http.Client
}

// Post sends body as JSON; 4xx is a rejection, 5xx a failure.
func (r Remote) Post(ctx context.Context, path string, body any) error {
	buf, err := json.Marshal(body)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, r.BaseURL+path, bytes.NewReader(buf))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := r.Client.Do(req)
	if err != nil {
		var nerr net.Error
		if errors.As(err, &nerr) && nerr.Timeout() {
			return &ServiceError{Service: r.Name, Kind: Timeout}
		}
		return &ServiceError{Service: r.Name, Kind: Unavailable}
	}
	defer res.Body.Close()
	switch {
	case res.StatusCode >= 500:
		return &ServiceError{Service: r.Name, Kind: Failed, Status: res.StatusCode}
	case res.StatusCode >= 400:
		return &ServiceError{Service: r.Name, Kind: Rejected, Status: res.StatusCode}
	}
	return nil
}

// Orders places orders through the inventory and payment services.
type Orders struct {
	Inventory Remote
	Payment   Remote
}

// Result says whether the order went through, and if not, why and whether stock went back.
type Result struct {
	Placed   bool
	Failure  FailureKind
	Released bool
}

// Place reserves, then charges; when the charge fails, it releases the reservation.
func (o Orders) Place(ctx context.Context, orderID, amount int) (Result, error) {
	if err := o.Inventory.Post(ctx, "/reserve", map[string]int{"order_id": orderID}); err != nil {
		return Result{Failure: kindOf(err)}, err
	}
	if err := o.Payment.Post(ctx, "/charge", map[string]int{"order_id": orderID, "amount": amount}); err != nil {
		// After a timeout the charge may still go through on the payment side; the payment
		// service needs an idempotency key or a status query to settle it.
		// The release runs even if the caller's context was cancelled.
		if rerr := o.Inventory.Post(context.WithoutCancel(ctx), "/release", map[string]int{"order_id": orderID}); rerr != nil {
			return Result{Failure: kindOf(err)}, errors.Join(err, rerr)
		}
		return Result{Failure: kindOf(err), Released: true}, err
	}
	return Result{Placed: true}, nil
}

func kindOf(err error) FailureKind {
	var serr *ServiceError
	if errors.As(err, &serr) {
		return serr.Kind
	}
	return Failed
}
