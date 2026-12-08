import {
  createApp,
  getCurrentInstance,
  h,
  nextTick,
  onMounted,
  onScopeDispose,
  onUnmounted,
  ref,
  Suspense,
  type ComponentInternalInstance,
  type Plugin,
} from "vue"

interface DemoI18n {
  VERSION: string
  createI18n(options: {
    legacy: false
    locale: string
    messages: { en: Record<string, string> }
  }): Plugin
  useI18n(options: { useScope: "local"; messages: { en: { ready: string } } }): {
    t(key: "ready"): string
  }
}

export function loadI18n(fixed: boolean): Promise<DemoI18n> {
  return fixed ? import("vue-i18n-fixed") : import("vue-i18n")
}

const rowCount = 100
const nextTurn = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

function countNodes(root: Node) {
  const walker = root.ownerDocument!.createTreeWalker(root)
  let total = 1
  while (walker.nextNode()) total++
  return total
}

function inventoryRow(index: number) {
  return h("tr", { key: index }, [
    h("th", { scope: "row" }, `Item ${index + 1}`),
    h("td", [h("span", { class: "badge" }, "Available")]),
    h("td", [h("span", { class: "location" }, "Warehouse")]),
  ])
}

export function createDemo(selector: string, { createI18n, useI18n }: DemoI18n) {
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en: {} } })
  // Observe the actual private registry in each installed version.
  const { __instances: registry } = i18n as typeof i18n & {
    __instances: ReadonlyMap<ComponentInternalInstance, unknown>
  }
  const visits: {
    instance: WeakRef<ComponentInternalInstance>
    table?: WeakRef<HTMLTableElement>
    mounted: boolean
    disposed: boolean
    unmounted: boolean
  }[] = []
  const activeVisit = ref(0)
  let finishSetup: (() => void) | undefined

  const TableSummary = {
    name: "InventorySummary",
    async setup() {
      const { t } = useI18n({ useScope: "local", messages: { en: { ready: "Summary ready" } } })
      const instance = getCurrentInstance()
      if (!instance) throw Error("Expected an active summary component")
      const visit = {
        instance: new WeakRef(instance),
        mounted: false,
        disposed: false,
        unmounted: false,
      }
      visits.push(visit)
      onMounted(() => {
        visit.mounted = true
      })
      onScopeDispose(() => {
        visit.disposed = true
      })
      onUnmounted(() => {
        visit.unmounted = true
      })
      await new Promise<void>((resolve) => {
        finishSetup = resolve
      })
      return () => h("span", t("ready"))
    },
  }

  const InventoryPage = {
    name: "InventoryPage",
    setup() {
      const number = activeVisit.value
      return () =>
        h("table", { "data-inventory-visit": number }, [
          h("caption", [
            `Inventory visit ${number} · `,
            h(Suspense, null, {
              default: () => h(TableSummary),
              fallback: () => h("span", "Summary loading…"),
            }),
          ]),
          h("thead", [
            h(
              "tr",
              ["Item", "Status", "Location"].map((title) => h("th", { scope: "col" }, title)),
            ),
          ]),
          h(
            "tbody",
            Array.from({ length: rowCount }, (_, i) => inventoryRow(i)),
          ),
        ])
    },
  }

  const app = createApp({
    render: () => (activeVisit.value ? h(InventoryPage) : h("p", "Inventory is closed.")),
  })
  app.use(i18n)
  app.mount(selector)

  async function open() {
    if (activeVisit.value) throw Error("Inventory is already open")
    activeVisit.value = visits.length + 1
    await nextTick()
    const visit = visits.at(-1)
    const instance = visit?.instance.deref()
    const table = instance?.parent?.subTree.el as HTMLTableElement | undefined
    if (!visit || !instance || !table?.isConnected || !registry.has(instance)) {
      throw Error("Expected a registered summary with a rendered parent table")
    }
    visit.table = new WeakRef(table)
    const rows = Array.from(table.querySelectorAll("tbody > tr"))
    const nodesPerRow = countNodes(rows[0])
    if (!rows.every((row) => countNodes(row) === nodesPerRow))
      throw Error("Unexpected row structure")
    return {
      number: activeVisit.value,
      rows: rows.length,
      nodesPerRow,
      tableNodes: countNodes(table),
    }
  }

  async function leave(whileLoading: boolean) {
    const visit = visits.at(-1)
    if (!visit || !finishSetup || !activeVisit.value) throw Error("Open Inventory first")
    if (whileLoading) {
      activeVisit.value = 0
      await nextTick()
    }
    finishSetup()
    finishSetup = undefined
    await nextTurn()
    if (!whileLoading) {
      activeVisit.value = 0
      await nextTick()
    }
    const { mounted, disposed, unmounted } = visit
    return { mounted, disposed, unmounted }
  }

  function sample() {
    const keys: number[] = [],
      summaries: number[] = [],
      detachedTables: number[] = []
    let detachedRows = 0,
      detachedNodes = 0
    for (const [index, visit] of visits.entries()) {
      const instance = visit.instance.deref()
      const table = visit.table?.deref()
      if (instance) summaries.push(index + 1)
      if (instance && registry.has(instance)) {
        if (!table || instance.parent?.subTree.el !== table) throw Error("Retainer path changed")
        keys.push(index + 1)
      }
      if (table && !table.isConnected) {
        detachedTables.push(index + 1)
        detachedRows += table.querySelectorAll("tbody > tr").length
        detachedNodes += countNodes(table)
      }
    }
    return { mapSize: registry.size, keys, summaries, detachedTables, detachedRows, detachedNodes }
  }
  return { open, leave, sample }
}

export function describe(sample: ReturnType<ReturnType<typeof createDemo>["sample"]>) {
  return `map keys [${sample.keys}] | live summaries [${sample.summaries}] | detached tables [${sample.detachedTables}] | ${sample.detachedRows} detached data rows | ${sample.detachedNodes} detached DOM nodes`
}
