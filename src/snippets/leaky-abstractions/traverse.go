// Package leaky sums an n by n matrix stored row after row in one slice, once along the rows and
// once down the columns. Both orders read every element once and return the same sum; only the
// order of memory accesses differs, which the slice abstraction does not show.
//
// Joel Spolsky, "The Law of Leaky Abstractions" (2002):
// https://www.joelonsoftware.com/2002/11/11/the-law-of-leaky-abstractions/
package leaky

// Matrix is n by n int64 values; element (row, col) is at Cells[row*N+col].
type Matrix struct {
	N     int
	Cells []int64
}

// NewMatrix fills an n by n matrix with row*n+col.
func NewMatrix(n int) Matrix {
	cells := make([]int64, n*n)
	for i := range cells {
		cells[i] = int64(i)
	}
	return Matrix{N: n, Cells: cells}
}

// SumRows reads the matrix row by row: consecutive addresses.
func SumRows(m Matrix) int64 {
	var sum int64
	for row := 0; row < m.N; row++ {
		for col := 0; col < m.N; col++ {
			sum += m.Cells[row*m.N+col]
		}
	}
	return sum
}

// SumColumns reads the matrix column by column: each read is N*8 bytes after the last.
func SumColumns(m Matrix) int64 {
	var sum int64
	for col := 0; col < m.N; col++ {
		for row := 0; row < m.N; row++ {
			sum += m.Cells[row*m.N+col]
		}
	}
	return sum
}
