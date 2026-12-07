// Package boundedcontext holds two bounded contexts that both deal with "the customer", each with
// its own model, and the translation at their boundary. In a real code base billing and shipping
// would be separate packages that import only the customers context's event.
package boundedcontext

// CustomerRegistered is published by the customers context when someone signs up.
type CustomerRegistered struct {
	CustomerID string
	FullName   string
	Email      string
	Phone      string
	Address    PostalAddress
}

type PostalAddress struct {
	Line1      string
	City       string
	PostalCode string
	Country    string
}

// BillingAccount is billing's model: who pays, under which terms, and where the invoice goes.
type BillingAccount struct {
	AccountID      string
	LegalName      string
	BillingAddress PostalAddress
	TaxID          string
	PaymentTerms   string // "net30" or "prepaid"
	CreditLimit    int
	InvoiceEmail   string
}

// Recipient is shipping's model: who receives the parcel, where, and how to reach them.
type Recipient struct {
	CustomerID        string
	Name              string
	Phone             string
	DeliveryAddresses []PostalAddress
	DeliveryNotes     string
}

// ToBillingAccount is billing's translation of the event: a new account starts prepaid.
func ToBillingAccount(e CustomerRegistered) BillingAccount {
	return BillingAccount{
		AccountID:      e.CustomerID,
		LegalName:      e.FullName,
		BillingAddress: e.Address,
		PaymentTerms:   "prepaid",
		InvoiceEmail:   e.Email,
	}
}

// ToRecipient is shipping's translation: the sign-up address is the first delivery address.
func ToRecipient(e CustomerRegistered) Recipient {
	return Recipient{
		CustomerID:        e.CustomerID,
		Name:              e.FullName,
		Phone:             e.Phone,
		DeliveryAddresses: []PostalAddress{e.Address},
	}
}

// CanInvoice is billing's rule: invoices go out only on credit terms and within the limit.
func CanInvoice(a BillingAccount, openBalance, amount int) bool {
	return a.PaymentTerms == "net30" && openBalance+amount <= a.CreditLimit
}

// AddShippingAddress is shipping's rule: a recipient can have several delivery addresses.
func AddShippingAddress(r Recipient, addr PostalAddress) Recipient {
	r.DeliveryAddresses = append(append([]PostalAddress{}, r.DeliveryAddresses...), addr)
	return r
}
