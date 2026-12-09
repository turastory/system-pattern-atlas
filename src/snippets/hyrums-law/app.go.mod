module example.com/orders

go 1.26.0

// Go 1.21 made panic(nil) a run-time error (*runtime.PanicNilError), so recover() no longer
// returns nil after it. This service has code that treated a nil recover() value as "no panic";
// panicnil=1 keeps the Go 1.20 behaviour while that code is fixed. Only the main module's go.mod
// is read for godebug lines, and an unknown setting is an error.
godebug (
	panicnil=1
)
