// Package lawofdemeter shows the Law of Demeter on an order. A client calls methods of the order
// it was given and nothing past it: o.ShipCity(), not o.Customer().Address().City(). The order
// asks its customer, and the customer reads its own addresses. Method names say what the caller
// uses the value for (Ship* or Bill*), so splitting one address into shipping and billing
// changes Customer only. The cost is the forwarding methods on Order and Customer.
package lawofdemeter

import "strings"

// Address is a postal address (a value with no behaviour).
type Address struct {
	Street, City, Zip, Country string
}

// Customer places orders. Parcels go to the shipping address and bills to the billing address.
type Customer struct {
	name              string
	shipping, billing Address
}

// NewCustomer returns a customer.
func NewCustomer(name string, shipping, billing Address) *Customer {
	return &Customer{name: name, shipping: shipping, billing: billing}
}

// Name returns the customer's name.
func (c *Customer) Name() string { return c.name }

// ShipStreet returns the street the parcel goes to.
func (c *Customer) ShipStreet() string { return c.shipping.Street }

// ShipCity returns the city the parcel goes to.
func (c *Customer) ShipCity() string { return c.shipping.City }

// ShipZip returns the postal code the parcel goes to.
func (c *Customer) ShipZip() string { return c.shipping.Zip }

// BillStreet returns the street the bill goes to.
func (c *Customer) BillStreet() string { return c.billing.Street }

// BillCity returns the city the bill goes to.
func (c *Customer) BillCity() string { return c.billing.City }

// BillCountry returns the country the bill goes to.
func (c *Customer) BillCountry() string { return c.billing.Country }

// Order is one order. Clients call the order only; it asks its customer.
type Order struct {
	ID       string
	customer *Customer
}

// NewOrder returns an order.
func NewOrder(id string, customer *Customer) *Order {
	return &Order{ID: id, customer: customer}
}

// CustomerName returns the name of the customer who placed the order.
func (o *Order) CustomerName() string { return o.customer.Name() }

// ShipStreet returns the street the parcel goes to.
func (o *Order) ShipStreet() string { return o.customer.ShipStreet() }

// ShipCity returns the city the parcel goes to.
func (o *Order) ShipCity() string { return o.customer.ShipCity() }

// ShipZip returns the postal code the parcel goes to.
func (o *Order) ShipZip() string { return o.customer.ShipZip() }

// BillStreet returns the street the bill goes to.
func (o *Order) BillStreet() string { return o.customer.BillStreet() }

// BillCity returns the city the bill goes to.
func (o *Order) BillCity() string { return o.customer.BillCity() }

// BillCountry returns the country the bill goes to.
func (o *Order) BillCountry() string { return o.customer.BillCountry() }

// LabelLines returns the lines printed on the parcel. It talks to the order only.
func LabelLines(o *Order) []string {
	return []string{o.CustomerName(), o.ShipStreet(), o.ShipZip() + " " + o.ShipCity()}
}

// InvoiceHeader returns the bill-to line of an invoice. It talks to the order only.
func InvoiceHeader(o *Order) string {
	return strings.Join([]string{o.CustomerName(), o.BillStreet(), o.BillCity(), o.BillCountry()}, ", ")
}
