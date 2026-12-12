// An empty "fs" and "path" for the bundle of the Vim coloring (tools/build-vim.mjs): the
// engine only needs them in loadData, which MonacoFrame does not use (it loads the data itself).
module.exports = {};
