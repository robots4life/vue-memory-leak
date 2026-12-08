import { createDemo, describe, loadI18n } from "./scenario.ts"
import { version } from "vue"
import { revealPageWhenFontsLoad } from "./fonts.ts"

const fixed = location.pathname === "/fixed/" || location.pathname === "/fixed"
if (fixed) {
  const title = "Why can the browser collect this table?"
  document.title = title
  document.querySelector("h1")!.textContent = title
}
const library = await loadI18n(fixed)
const demo = createDemo("#app", library)
const route = fixed ? "/fixed/" : "/"
document.querySelector(`nav a[href="${route}"]`)?.setAttribute("aria-current", "page")
document.querySelector<HTMLElement>("#version")!.textContent = library.VERSION
const open = document.querySelector<HTMLButtonElement>("#open")!
const early = document.querySelector<HTMLButtonElement>("#early")!
const late = document.querySelector<HTMLButtonElement>("#late")!
const check = document.querySelector<HTMLButtonElement>("#check")!
const status = document.querySelector<HTMLElement>("#status")!
const observations = document.querySelector<HTMLTableSectionElement>("#observations")!
let currentVisit = 0

// Expose only primitive measurements. Console handles to components would affect GC.
Object.assign(window, { leakDemo: { sample: demo.sample } })
function log(message: string) {
  const line = `[vue-i18n ${library.VERSION}] ${message}`
  console.info(line)
  void fetch("/observations", { method: "POST", body: line }).catch(() => {
    // The measurements also work when the static build is served without the terminal.
  })
}
function observe(label: string) {
  const sample = demo.sample()
  const row = observations.insertRow(0)
  for (const value of [
    label,
    sample.keys.join(", ") || "None",
    sample.detachedTables.join(", ") || "None",
    sample.detachedRows,
    sample.detachedNodes,
  ]) {
    row.insertCell().textContent = String(value)
  }
  log(`${label} | ${describe(sample)}`)
}

function action(handler: () => Promise<void>) {
  return async () => {
    open.disabled = early.disabled = late.disabled = check.disabled = true
    try {
      await handler()
    } catch (error) {
      status.textContent = `Demo failed: ${String(error)}`
      console.error(status.textContent)
    } finally {
      open.disabled = Boolean(currentVisit)
      early.disabled = late.disabled = !currentVisit
      check.disabled = false
    }
  }
}
open.onclick = action(async () => {
  const { number, rows, nodesPerRow, tableNodes } = await demo.open()
  currentVisit = number
  status.textContent = `Visit ${number} has ${rows} data rows, ${nodesPerRow} DOM nodes per data row and ${tableNodes} nodes in the table. The summary is still loading.`
  log(status.textContent)
})

async function leave(whileLoading: boolean) {
  const hooks = await demo.leave(whileLoading)
  const label = `Visit ${currentVisit}, left ${whileLoading ? "while loading" : "after loading"}`
  currentVisit = 0
  status.textContent = `${label}. onMounted: ${hooks.mounted}, onScopeDispose: ${hooks.disposed}, onUnmounted: ${hooks.unmounted}.`
  log(status.textContent)
  observe(label)
}
early.onclick = action(() => leave(true))
late.onclick = action(() => leave(false))
check.onclick = () => observe("Checked weak references")
log(`Vue ${version}. Run leakDemo.sample() to read visit IDs.`)
observe("Start")
open.disabled = check.disabled = false

await revealPageWhenFontsLoad()
