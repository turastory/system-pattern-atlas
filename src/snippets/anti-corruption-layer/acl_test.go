package anticorruptionlayer

import (
	"context"
	"encoding/json"
	"strconv"
	"testing"
)

type fakeLegacy map[string]LegacyOrder

func (f fakeLegacy) GetOrder(_ context.Context, no string) (LegacyOrder, error) {
	return f[no], nil
}

func TestTranslatesLegacyJSON(t *testing.T) {
	var l LegacyOrder
	raw := `{"ORD_NO":"A-1","ORD_ST":"02","AMT":19.99,"CUST_NM":"KIM, MINJI","ORD_DT":"20261207"}`
	if err := json.Unmarshal([]byte(raw), &l); err != nil {
		t.Fatal(err)
	}
	got, err := Orders{API: fakeLegacy{"A-1": l}}.Get(context.Background(), "A-1")
	want := Order{ID: "A-1", Status: Paid, TotalCents: 1999, GivenName: "MINJI", FamilyName: "KIM", PlacedOn: "2026-12-07"}
	if err != nil || got != want {
		t.Fatalf("got %+v %v", got, err)
	}
}

func TestExactCentsWhereTruncationLosesOne(t *testing.T) {
	truncatedWrong := 0
	for cents := int64(1); cents <= 10_000; cents++ {
		dollars, _ := strconv.ParseFloat(strconv.FormatFloat(float64(cents)/100, 'f', 2, 64), 64)
		got, err := CentsFromDollars(dollars)
		if err != nil || got != cents {
			t.Fatalf("%v dollars: got %d %v", dollars, got, err)
		}
		if int64(dollars*100) != cents {
			truncatedWrong++
		}
	}
	// float64 is the same IEEE 754 double as a JavaScript number: the same 573 amounts.
	if truncatedWrong != 573 {
		t.Fatalf("truncation wrong for %d amounts", truncatedWrong)
	}
}

func TestRejectsWhatItDoesNotKnow(t *testing.T) {
	ok := LegacyOrder{OrdNo: "A-1", OrdSt: "02", Amt: 5, CustNm: "KIM, MINJI", OrdDt: "20261207"}
	for name, l := range map[string]LegacyOrder{
		"status": {OrdNo: ok.OrdNo, OrdSt: "03", Amt: ok.Amt, CustNm: ok.CustNm, OrdDt: ok.OrdDt},
		"name":   {OrdNo: ok.OrdNo, OrdSt: ok.OrdSt, Amt: ok.Amt, CustNm: "MINJI KIM", OrdDt: ok.OrdDt},
		"date":   {OrdNo: ok.OrdNo, OrdSt: ok.OrdSt, Amt: ok.Amt, CustNm: ok.CustNm, OrdDt: "2026-12-07"},
		"amount": {OrdNo: ok.OrdNo, OrdSt: ok.OrdSt, Amt: -1, CustNm: ok.CustNm, OrdDt: ok.OrdDt},
	} {
		if _, err := ToOrder(l); err == nil {
			t.Errorf("%s: accepted %+v", name, l)
		}
	}
	if _, err := ToOrder(ok); err != nil {
		t.Fatal(err)
	}
}
