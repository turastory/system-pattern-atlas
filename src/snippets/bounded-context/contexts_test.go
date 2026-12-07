package boundedcontext

import "testing"

var signedUp = CustomerRegistered{
	CustomerID: "c-42",
	FullName:   "Kim Minji",
	Email:      "minji@example.com",
	Phone:      "+82-10-0000-0000",
	Address:    PostalAddress{Line1: "1 Teheran-ro", City: "Seoul", PostalCode: "06236", Country: "KR"},
}

func TestTranslatesOneEventIntoEachModel(t *testing.T) {
	a := ToBillingAccount(signedUp)
	r := ToRecipient(signedUp)
	if a.AccountID != "c-42" || a.LegalName != "Kim Minji" || a.BillingAddress != signedUp.Address {
		t.Fatalf("billing account %+v", a)
	}
	if r.CustomerID != "c-42" || r.Name != "Kim Minji" || len(r.DeliveryAddresses) != 1 {
		t.Fatalf("recipient %+v", r)
	}
}

func TestShippingChangeStaysInShipping(t *testing.T) {
	a := ToBillingAccount(signedUp)
	r := ToRecipient(signedUp)
	r2 := AddShippingAddress(r, PostalAddress{Line1: "2 Pangyo-ro", City: "Seongnam", PostalCode: "13494", Country: "KR"})
	if len(r2.DeliveryAddresses) != 2 || len(r.DeliveryAddresses) != 1 {
		t.Fatalf("addresses %d then %d", len(r.DeliveryAddresses), len(r2.DeliveryAddresses))
	}
	if a.BillingAddress != signedUp.Address {
		t.Fatalf("billing address changed: %+v", a.BillingAddress)
	}
}

func TestBillingRuleUsesBillingModel(t *testing.T) {
	a := ToBillingAccount(signedUp)
	if CanInvoice(a, 0, 1000) {
		t.Fatal("prepaid account invoiced")
	}
	a.PaymentTerms, a.CreditLimit = "net30", 5000
	if !CanInvoice(a, 4500, 400) || CanInvoice(a, 4500, 600) {
		t.Fatal("credit limit not applied")
	}
}
