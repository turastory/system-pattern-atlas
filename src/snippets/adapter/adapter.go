// Package adapter shows object adapters in Go. Checkout code is written against Gateway (the
// target); Acme and Zeta each wrap one payment SDK's client (the adaptee) to fit it. Go
// interfaces are satisfied implicitly, so the SDK types need no change.
package adapter

import (
	"context"
	"fmt"
)

// Gateway is the interface checkout expects.
type Gateway interface {
	Charge(ctx context.Context, reference string, cents int64) (chargeID string, err error)
	Refund(ctx context.Context, chargeID string, cents int64) error
}

// AcmeClient is the part of the SDK in use today that the adapter calls.
type AcmeClient interface {
	CreatePayment(amountCents int64, currency, reference string) (id, status string, err error)
	RefundPayment(paymentID string, amountCents int64) error
}

// ZetaAPI is the part of the SDK being moved to: authorize, then capture.
type ZetaAPI interface {
	Authorize(ctx context.Context, minor int64, currency, idempotencyKey string) (string, error)
	Capture(ctx context.Context, authorizationID string) (string, error)
	Reverse(ctx context.Context, chargeRef string, minor int64, currency string) error
}

// Acme adapts an AcmeClient to Gateway.
type Acme struct{ Client AcmeClient }

// Zeta adapts a ZetaAPI to Gateway.
type Zeta struct{ API ZetaAPI }

// Compile-time checks that both adapters satisfy Gateway.
var (
	_ Gateway = Acme{}
	_ Gateway = Zeta{}
)

// Charge creates a payment and fails unless it succeeded.
func (a Acme) Charge(_ context.Context, reference string, cents int64) (string, error) {
	id, status, err := a.Client.CreatePayment(cents, "USD", reference)
	if err != nil {
		return "", err
	}
	if status != "succeeded" {
		return "", fmt.Errorf("payment %s", status)
	}
	return id, nil
}

// Refund refunds part or all of a payment.
func (a Acme) Refund(_ context.Context, chargeID string, cents int64) error {
	return a.Client.RefundPayment(chargeID, cents)
}

// Charge authorizes under the reference as idempotency key, then captures.
func (z Zeta) Charge(ctx context.Context, reference string, cents int64) (string, error) {
	auth, err := z.API.Authorize(ctx, cents, "USD", reference)
	if err != nil {
		return "", err
	}
	return z.API.Capture(ctx, auth)
}

// Refund reverses part or all of a captured charge.
func (z Zeta) Refund(ctx context.Context, chargeID string, cents int64) error {
	return z.API.Reverse(ctx, chargeID, cents, "USD")
}

// PlaceOrder is checkout code: it knows the gateway, not the SDK behind it.
func PlaceOrder(ctx context.Context, g Gateway, orderID string, cents int64) (string, error) {
	return g.Charge(ctx, "order-"+orderID, cents)
}
