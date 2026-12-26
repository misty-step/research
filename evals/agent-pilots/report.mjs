import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { renderInlineMarkSvg } from '../../src/brand.mjs'
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8')
const fonts = [
  ['Instrument Serif', 'instrument-serif', 400],
  ['IBM Plex Sans', 'ibm-plex-sans', 400],
  ['IBM Plex Sans', 'ibm-plex-sans', 600],
  ['IBM Plex Mono', 'ibm-plex-mono', 400],
]
function faces(offline) {
  return fonts
    .map(([family, name, weight]) => {
      const file = name + '-latin-' + weight + '-normal.woff2'
      const url = offline
        ? 'data:font/woff2;base64,' +
          readFileSync(
            new URL('../../node_modules/@misty-step/manaburn/src/fonts/' + file, import.meta.url),
          ).toString('base64')
        : '/assets/manaburn/fonts/' + file
      return `@font-face{font-family:"${family}";font-weight:${weight};src:url("${url}") format("woff2")}`
    })
    .join('\n')
}
export function report(offline = true) {
  const files = ['a', 'b', 'r', 'tasks', 'matrix', 'audit']
  const records = Object.fromEntries(files.map((f) => [f, JSON.parse(read(f + '.json'))]))
  records.controls = read('calibration.jsonl')
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s))
  records.plan = read('PLAN.md')
  records.probes = JSON.parse(read('probes.json'))
  const data = JSON.stringify(records).replaceAll('<', '\\u003c')
  const license = ['IBMPlex', 'InstrumentSerif']
    .map((f) => read('../../node_modules/@misty-step/manaburn/src/fonts/OFL-' + f + '.txt'))
    .join('\n')
  return read('page.html')
    .replace('<!--mark-->', renderInlineMarkSvg())
    .replace('<!--styles-->', () => '<style>' + faces(offline) + read('report.css') + '</style>')
    .replace('<!--data-->', () => '<script type="application/json" id="records">' + data + '</script>')
    .replace('<!--logic-->', () =>
      offline
        ? '<script>' + read('report.js') + '</script>'
        : '<script src="/artifacts/agent-pilots/report.js"></script>',
    )
    .replace('<!--licenses-->', () => '<!--\n' + license.replaceAll('--', '- -') + '\n-->')
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  writeFileSync(process.argv[2] || 'agent-pilots.html', report())
