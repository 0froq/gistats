export function sampleChartColumn(points, column, columns, line = false) {
  if (!Array.isArray(points) || !points.length || !Number.isFinite(columns) || columns <= 0) {
    return null
  }
  const safeColumn = Math.min(columns - 1, Math.max(0, Math.floor(column)))
  const length = points.length
  let startIndex
  let endIndex
  if (length >= columns) {
    startIndex = Math.min(Math.floor((safeColumn / columns) * length), length - 1)
    endIndex = Math.max(
      startIndex,
      Math.min(Math.ceil(((safeColumn + 1) / columns) * length) - 1, length - 1),
    )
  } else {
    const index = Math.min(
      length - 1,
      Math.max(0, Math.round(((safeColumn + 0.5) / columns) * (length - 1))),
    )
    startIndex = index
    endIndex = index
  }

  let bestIndex = startIndex
  let bestValue = 0
  if (line) {
    let bestAbs = -1
    for (let index = startIndex; index <= endIndex; index += 1) {
      const point = points[index]
      if (!point) continue
      const magnitude = Math.abs(point.v)
      if (magnitude > bestAbs) {
        bestAbs = magnitude
        bestValue = point.v
        bestIndex = index
      }
    }
  } else {
    for (let index = startIndex; index <= endIndex; index += 1) {
      const point = points[index]
      if (!point) continue
      if (point.v > bestValue) {
        bestValue = point.v
        bestIndex = index
      }
    }
  }
  const point = points[bestIndex] ?? points[startIndex]
  if (!point) return null
  return { index: bestIndex, point, value: bestValue }
}
