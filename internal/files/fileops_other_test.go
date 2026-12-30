//go:build !windows && !darwin

package files

import (
	"path/filepath"
	"testing"
)

func TestMoveToTrashOfAnItemThatIsNotThere(t *testing.T) {
	root := tree(t)
	t.Setenv("XDG_DATA_HOME", filepath.Join(root, "a.txt", "no", "folder")) // below a file: cannot be made
	if err := MoveToTrash(filepath.Join(root, "gone")); err == nil {
		t.Error("an item that is not there")
	}
}
