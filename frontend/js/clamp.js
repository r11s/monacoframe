// clamp.js: a number kept between two limits.

// `value`, but not below `low` and not above `high`. When `high` is smaller than `low`, the answer is `low`
// (a window that is smaller than its menu still starts at the edge). A `value` that is not a number stays as it is.
export function clamp(value, low, high) {
  const capped = value > high ? high : value;
  return capped < low ? low : capped;
}
