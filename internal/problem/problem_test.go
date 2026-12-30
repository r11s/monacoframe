package problem

import (
	"errors"
	"fmt"
	"testing"
)

func TestErrorIsFoundThroughWrapping(t *testing.T) {
	err := fmt.Errorf("while reading: %w", New(Changed, "a.txt"))
	var pe *Error
	if !errors.As(err, &pe) || pe.Code != "changed" || pe.Detail != "a.txt" {
		t.Fatalf("%+v", pe)
	}
	if got := New(IsDir, "").Error(); got != "isDir " {
		t.Errorf("%q", got)
	}
}
