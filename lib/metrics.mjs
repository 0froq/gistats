function rollingSum(points, windowSize) {
  const result = []
  let running = 0
  for (let index = 0; index < points.length; index += 1) {
    running += points[index]?.v ?? 0
    if (index >= windowSize) running -= points[index - windowSize]?.v ?? 0
    result.push({ d: points[index]?.d ?? '', v: running })
  }
  return result
}

export function computeMetricSeries(flow = {}) {
  const openRaw = Array.isArray(flow.open) ? flow.open : []
  const createdRaw = Array.isArray(flow.created) ? flow.created : []
  const closedRaw = Array.isArray(flow.closed) ? flow.closed : []
  const base = openRaw.length ? openRaw : createdRaw.length ? createdRaw : closedRaw
  const open = base.map((point, index) => ({ d: point?.d ?? '', v: openRaw[index]?.v ?? 0 }))
  const opened = base.map((point, index) => ({ d: point?.d ?? '', v: createdRaw[index]?.v ?? 0 }))
  const closed = base.map((point, index) => ({ d: point?.d ?? '', v: closedRaw[index]?.v ?? 0 }))
  const net = base.map((point, index) => ({
    d: point?.d ?? '',
    v: (createdRaw[index]?.v ?? 0) - (closedRaw[index]?.v ?? 0),
  }))
  const activity = base.map((point, index) => ({
    d: point?.d ?? '',
    v: (createdRaw[index]?.v ?? 0) + (closedRaw[index]?.v ?? 0),
  }))
  return {
    open,
    net,
    opened,
    closed,
    activity,
    opened7: rollingSum(opened, 7),
    closed7: rollingSum(closed, 7),
    net7: rollingSum(net, 7),
  }
}
