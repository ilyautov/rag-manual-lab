import { execFileSync } from 'node:child_process'
import { splitPdfPages, pdfTextComparison }
  from './src/pdf-retrieval.ts'

const file = 'data/pdf/pickup-regulation.pdf'
const read = (...flags: string[]) => splitPdfPages(
  execFileSync('pdftotext', [...flags, file, '-'], { encoding: 'utf8' })
)
const plain = read()
const layout = read('-layout')
for (const keep of [true, false]) {
  const select = (pages: typeof plain) => pages.map(p => ({
    ...p, text: keep ? p.text : p.text.replace(/^\[1\] .+$/m, '')
  }))
  const r = pdfTextComparison(select(plain), select(layout))
  console.log(r.plain.map(p => p.item.number))
  console.log(r.structured[0].item)
}
