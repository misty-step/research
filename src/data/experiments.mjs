import { readFileSync, readdirSync } from 'node:fs'
import Ajv from 'ajv'
import schema from './experiment.schema.json' with { type: 'json' }

const validate = new Ajv().compile(schema)

export function outcomes(experiment, row) {
  return experiment.trials.filter((t) => t.model === row.model).sort((a, b) => a.task.localeCompare(b.task))
}

export function checkExperiment(data) {
  if (!validate(data)) throw Error(JSON.stringify(validate.errors))
  for (const [key, metric] of Object.entries(data.metrics)) {
    let sum = 0
    for (const row of data.series) {
      const n = row[key]
      if (!Number.isFinite(n) || (metric.total && (!Number.isInteger(n) || n > metric.total)))
        throw Error(`Invalid ${key} for ${row.label}`)
      sum += n
      if (metric.style === 'ci') {
        const low = row[metric.ci_low_field]
        const high = row[metric.ci_high_field]
        if (!Number.isFinite(low) || !Number.isFinite(high) || low > n || n > high)
          throw Error(`Invalid CI bounds for ${key} on ${row.label}`)
      }
      if (metric.style === 'range') {
        const low = row[metric.low_field]
        if (!Number.isFinite(low) || low < 0 || low > n)
          throw Error(`Invalid range bounds for ${key} on ${row.label}`)
      }
      if (metric.style === 'taxonomy') {
        let catSum = 0
        for (const cat of metric.categories) {
          const count = row[cat.key]
          if (!Number.isInteger(count) || count < 0)
            throw Error(`Invalid taxonomy count ${cat.key} for ${row.label}`)
          catSum += count
        }
        if (catSum !== n) throw Error(`Inconsistent taxonomy total for ${row.label}: ${catSum} !== ${n}`)
      }
      if (metric.style === 'strip') {
        const points = outcomes(data, row)
        if (
          !row.model ||
          points.length !== metric.total ||
          points.some((t) => !t.task || typeof t.passed !== 'boolean') ||
          points.filter((t) => t.passed).length !== n
        )
          throw Error('Inconsistent trial strip')
      }
    }
    if (metric.style === 'units' && sum !== metric.total) throw Error('Inconsistent unit chart')
  }
}

/** Reports with their own layout also publish an everything-open /full page. */
export const hasFullPage = (e) => Boolean(e.cost_audit || e.effort_sweep)

const dir = new URL('./ledgers/', import.meta.url)
export const experiments = readdirSync(dir)
  .filter((file) => file.endsWith('.json'))
  .map((file) => {
    const data = JSON.parse(readFileSync(new URL(file, dir)))
    checkExperiment(data)
    if (file !== data.slug + '.json') throw Error('Ledger filename must match slug')
    return data
  })
  .sort((a, b) => b.date.localeCompare(a.date) || b.sample_size - a.sample_size)
