import assert from "node:assert/strict"
import { setImmediate as nextTurn } from "node:timers/promises"
import { Window } from "happy-dom"

process.env.NODE_ENV = "production"
const win = new Window()
win.document.body.innerHTML = '<div id="app"></div>'
Object.assign(globalThis, {
  window: win,
  document: win.document,
  Element: win.Element,
  SVGElement: win.SVGElement,
})
// Set up the DOM and production environment before Vue imports them.
const { createDemo, describe, loadI18n } = await import("./scenario.ts")
const fixed = process.argv.includes("--fixed")
const library = await loadI18n(fixed)
const { version } = await import("vue")
const demo = createDemo("#app", library)
console.log(`Vue ${version}, vue-i18n ${library.VERSION}, production build with happy-dom`)

async function collect() {
  assert.ok(globalThis.gc, "Use pnpm demo to enable forced garbage collection")
  for (let pass = 0; pass < 3; pass++) {
    await nextTurn()
    globalThis.gc()
  }
  return demo.sample()
}

const start = await collect()
console.log("Start |", describe(start))
assert.deepEqual(start, {
  mapSize: 0,
  keys: [],
  summaries: [],
  detachedTables: [],
  detachedRows: 0,
  detachedNodes: 0,
})
const retained: number[] = []
let expectedNodes = 0,
  expectedRows = 0
for (let n = 1; n <= 6; n++) {
  const { rows, nodesPerRow, tableNodes } = await demo.open()
  assert.deepEqual(
    { rows, nodesPerRow, tableNodes },
    { rows: 100, nodesPerRow: 9, tableNodes: 914 },
  )
  if (n === 1)
    console.log(
      `Rendered one table: ${rows} data rows, ${nodesPerRow} DOM nodes per data row, ${tableNodes} total DOM nodes.`,
    )
  const early = n <= 5
  const hooks = await demo.leave(early)
  console.log(
    `Visit ${n}, left ${early ? "while loading" : "after loading"} | onMounted ${hooks.mounted} | onScopeDispose ${hooks.disposed} | onUnmounted ${hooks.unmounted}`,
  )
  assert.deepEqual(hooks, { mounted: !early, disposed: true, unmounted: !early })
  if (early && !fixed) {
    retained.push(n)
    expectedNodes += tableNodes
    expectedRows += rows
  }
  assert.deepEqual(demo.sample().keys, retained, "registry keys immediately after navigation")
  const sample = await collect()
  console.log("After forced GC |", describe(sample))
  assert.equal(sample.mapSize, retained.length)
  for (const observed of [sample.keys, sample.summaries, sample.detachedTables])
    assert.deepEqual(observed, retained)
  assert.equal(sample.detachedNodes, expectedNodes)
  assert.equal(sample.detachedRows, expectedRows)
}
