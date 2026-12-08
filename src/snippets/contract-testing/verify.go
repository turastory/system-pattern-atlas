// Package contracttesting is the provider side of a consumer-driven contract: order-api's handler
// and a check that replays a Pact file's interactions against it before a release ships.
//
// ReplayPact is a small stand-in for Pact's verifier, enough to show the idea: it sends each
// recorded request with httptest, then compares the status and the body. Fields under a "type" or
// "integer" matching rule need the same JSON type, other fields the same value, and fields the
// consumer did not ask for are ignored. The recorded runs used Pact's own verifier
// (@pact-foundation/pact 17.1.4), which also handles provider states, headers and many more rules.
package contracttesting

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
)

// Order is order-api's answer to GET /orders/{id} in release v1.
type Order struct {
	ID         int    `json:"id"`
	TotalCents int64  `json:"totalCents"`
	Currency   string `json:"currency"`
	Status     string `json:"status"`
	CreatedAt  string `json:"createdAt"`
}

// OrderHandler serves GET /orders/{id} from orders, keyed by id, as JSON.
func OrderHandler(orders map[string]any) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /orders/{id}", func(w http.ResponseWriter, r *http.Request) {
		order, ok := orders[r.PathValue("id")]
		if !ok {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(order) // the client went away; nothing to do
	})
	return mux
}

type pactFile struct {
	Interactions []struct {
		Description string `json:"description"`
		Request     struct {
			Method string `json:"method"`
			Path   string `json:"path"`
		} `json:"request"`
		Response struct {
			Status int `json:"status"`
			Body   struct {
				Content map[string]any `json:"content"`
			} `json:"body"`
			MatchingRules struct {
				Body map[string]struct {
					Matchers []struct {
						Match string `json:"match"`
					} `json:"matchers"`
				} `json:"body"`
			} `json:"matchingRules"`
		} `json:"response"`
	} `json:"interactions"`
}

// ReplayPact returns one line per mismatch; none means the handler honours the contract.
func ReplayPact(h http.Handler, pactJSON []byte) ([]string, error) {
	var pact pactFile
	if err := json.Unmarshal(pactJSON, &pact); err != nil {
		return nil, fmt.Errorf("pact file: %w", err)
	}
	var mismatches []string
	for _, in := range pact.Interactions {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(in.Request.Method, in.Request.Path, nil))
		if rec.Code != in.Response.Status {
			mismatches = append(mismatches, fmt.Sprintf("%s: status %d, want %d", in.Description, rec.Code, in.Response.Status))
			continue
		}
		var actual map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &actual); err != nil {
			mismatches = append(mismatches, fmt.Sprintf("%s: body is not a JSON object", in.Description))
			continue
		}
		var missing []string
		for key, want := range in.Response.Body.Content {
			got, ok := actual[key]
			if !ok {
				missing = append(missing, key)
				continue
			}
			rule := ""
			if r, ok := in.Response.MatchingRules.Body["$."+key]; ok && len(r.Matchers) > 0 {
				rule = r.Matchers[0].Match
			}
			if !matches(rule, want, got) {
				mismatches = append(mismatches, fmt.Sprintf("%s: $.%s is %v, want %s like %v", in.Description, key, got, orValue(rule), want))
			}
		}
		if len(missing) > 0 {
			sort.Strings(missing)
			mismatches = append(mismatches, fmt.Sprintf("%s: missing keys %s", in.Description, strings.Join(missing, ", ")))
		}
	}
	return mismatches, nil
}

func matches(rule string, want, got any) bool {
	switch rule {
	case "type":
		return fmt.Sprintf("%T", want) == fmt.Sprintf("%T", got)
	case "integer":
		n, ok := got.(float64)
		return ok && n == math.Trunc(n)
	default:
		return fmt.Sprint(want) == fmt.Sprint(got)
	}
}

func orValue(rule string) string {
	if rule == "" {
		return "value"
	}
	return rule
}
