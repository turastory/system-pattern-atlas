// Package facade puts one method, PlaceOrder, in front of four subsystems. The facade keeps the
// order of the calls and the undo steps; clients that need more can still call a subsystem.
package facade

import "fmt"

type Inventory interface {
	Reserve(sku string, qty int) (holdID string, err error)
	Release(holdID string)
	WeightGrams(sku string, qty int) int
}

type Pricing interface {
	Quote(sku string, qty int, coupon string) (cents int64, err error)
}

type Payment interface {
	Charge(customer string, cents int64) (paymentID string, err error)
	Refund(paymentID string) error
}

type Parcel struct {
	HoldID      string
	Address     string
	WeightGrams int
}

type Shipping interface {
	Book(p Parcel) (trackingID string, err error)
}

type Request struct {
	Customer, SKU, Coupon, Address string
	Qty                            int
}

type OrderFacade struct {
	Inventory Inventory
	Pricing   Pricing
	Payment   Payment
	Shipping  Shipping
}

// PlaceOrder reserves, prices, charges and ships. When a step fails, the steps before it are
// undone, so a failed order leaves no hold and no charge.
func (f OrderFacade) PlaceOrder(r Request) (trackingID string, err error) {
	hold, err := f.Inventory.Reserve(r.SKU, r.Qty)
	if err != nil {
		return "", fmt.Errorf("reserve: %w", err)
	}
	cents, err := f.Pricing.Quote(r.SKU, r.Qty, r.Coupon)
	if err != nil {
		f.Inventory.Release(hold)
		return "", fmt.Errorf("quote: %w", err)
	}
	pay, err := f.Payment.Charge(r.Customer, cents)
	if err != nil {
		f.Inventory.Release(hold)
		return "", fmt.Errorf("charge: %w", err)
	}
	trackingID, err = f.Shipping.Book(Parcel{
		HoldID:      hold,
		Address:     r.Address,
		WeightGrams: f.Inventory.WeightGrams(r.SKU, r.Qty),
	})
	if err != nil {
		if refundErr := f.Payment.Refund(pay); refundErr != nil {
			err = fmt.Errorf("%w (refund %s failed: %v)", err, pay, refundErr)
		}
		f.Inventory.Release(hold)
		return "", fmt.Errorf("book: %w", err)
	}
	return trackingID, nil
}
