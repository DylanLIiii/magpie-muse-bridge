export const EFFORT_ORDER = ["minimal", "low", "medium", "high", "xhigh", "max"]
const DEFAULT_LIMITS = { context: 1007997, output: 128000, efforts: EFFORT_ORDER }
const REFRESH_MS = 10 * 60 * 1000
const RETRY_MS = 60 * 1000

// Used only until, or unless, Muse's own catalog can be read.
export const FALLBACK_MODELS = [
  { id: "muse-wonder-1.0", name: "Muse Wonder 1.0", ...DEFAULT_LIMITS },
  { id: "muse-ember-1.1", name: "Muse Ember 1.1", ...DEFAULT_LIMITS },
  { id: "muse-ember-1.0", name: "Muse Ember 1.0", ...DEFAULT_LIMITS },
  { id: "muse-spark-1.3", name: "Muse Spark 1.3", ...DEFAULT_LIMITS },
  { id: "muse-spark-1.2", name: "Muse Spark 1.2", ...DEFAULT_LIMITS, efforts: EFFORT_ORDER.slice(0, -1) },
]

const titleCase = (id) => id.split("-").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ")

// A row of MSP model/list, which carries visible models only.
function fromCatalogRow(row) {
  const known = FALLBACK_MODELS.find((model) => model.id === row.modelId) ?? DEFAULT_LIMITS
  const efforts = EFFORT_ORDER.filter((effort) => row.variants?.includes(effort))
  return {
    id: row.modelId,
    name: row.displayLabel && row.displayLabel !== row.modelId ? row.displayLabel : titleCase(row.modelId),
    context: row.contextLimit ?? known.context,
    output: row.outputLimit ?? known.output,
    efforts: efforts.length ? efforts : known.efforts,
  }
}

export function createModelCatalog(fetchRows) {
  let models = FALLBACK_MODELS
  let expires = 0
  let pending = null
  return {
    current: () => models,
    reset() {
      models = FALLBACK_MODELS
      expires = 0
      pending = null
    },
    load() {
      if (Date.now() < expires) return Promise.resolve(models)
      if (pending) return pending
      const request = fetchRows().then((rows) => {
        if (!rows.length) throw new Error("Muse returned no visible models")
        return { models: rows.map(fromCatalogRow), ttl: REFRESH_MS }
      }).catch((error) => {
        if (process.env.NODE_ENV !== "production") console.warn("[pdbg] models.mjs: model list failed", error.message)
        return { models, ttl: RETRY_MS }
      }).then((result) => {
        // A reset (account change) while this was in flight discards it.
        if (pending !== request) return models
        pending = null
        models = result.models
        expires = Date.now() + result.ttl
        return models
      })
      pending = request
      return request
    },
  }
}
