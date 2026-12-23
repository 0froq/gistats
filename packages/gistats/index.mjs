export { dayKey, buildStockSeries, summarizeEvents, repoCacheKey } from './lib/series.mjs'

export {
  isValidDay,
  normalizeRange,
  buildDaily,
  sliceTimeline,
  summarizeDaily,
  toIndexEntry,
} from './lib/core.mjs'

export { fetchRepoEvents, fetchRepoDaily } from './lib/github.mjs'
