# Why is this table still in memory?

This demo reproduces a leak in vue-i18n 11.4.18 with Vue 3.5.45. Inventory renders a table with 100 rows. A child in the table caption calls `useI18n({ useScope: "local" })` during async setup, then waits. You control when setup finishes.

## Run it

Use Node 24.12 or newer and pnpm 11.9.0.

```sh
pnpm install --frozen-lockfile
pnpm demo
```

For the interactive page, run `pnpm start` and open <http://127.0.0.1:4174/>. Click **Open Inventory**, inspect the rendered table, then click **Leave while loading**. Repeat a few times. For a control, choose **Finish loading and leave** on the next visit.

The page, Chrome console and server terminal show the same observations. In DevTools **Memory**, click **Collect garbage**, then **Check weak references** on the page. Before collection a weak reference can still return an object that has already lost its last strong reference.

## What keeps the table alive?

```text
live app
  → i18n.__instances (Map)
    → async InventorySummary component (map key)
      → parent (InventoryPage component)
        → subTree.el (detached HTMLTableElement)
          → rows, cells, spans and text nodes
```

vue-i18n registers the summary in setup. In 11.4.18, its cleanup calls `__deleteInstance(target)` inside `onUnmounted`. When the pending summary is abandoned, Vue disposes its scope. The summary never mounted, so its unmounted hook does not run. Its parent had already rendered the table. The sampler checks the real map key and verifies that the parent’s VNode still points to the same table after navigation. It keeps only weak references to the observed components and tables.

One data row contains a row element, three cells, two spans and three text nodes. That gives 9 nodes per row and 900 nodes across 100 rows. The table, caption, header and section markup account for the other 14. These are counts of nodes reachable inside detached tables in this demo. The browser’s total node count also includes the visible page and the observations log.

The terminal runner uses production Vue, happy-dom and forced GC across separate event-loop turns. Output from a run:

```text
Rendered one table: 100 data rows, 9 DOM nodes per data row, 914 total DOM nodes.
Visit 1, left while loading | onMounted false | onScopeDispose true | onUnmounted false
After forced GC | map keys [1] | live summaries [1] | detached tables [1] | 100 detached data rows | 914 detached DOM nodes
```

| After forced GC                            | Map keys | Detached data rows | Detached table nodes |
| ------------------------------------------ | -------: | -----------------: | -------------------: |
| Start                                      |        0 |                  0 |                    0 |
| One abandoned visit                        |        1 |                100 |                  914 |
| Five abandoned visits                      |        5 |                500 |                4,570 |
| One additional visit that finished loading |        5 |                500 |                4,570 |

## Read the Chrome heap snapshot

Chrome reported the same 4,570 detached nodes after forced collection. A heap snapshot showed five table elements with `data-inventory-visit` values 1 through 5. Visit 6 was absent.

In **Memory**, click **Take snapshot**, open the completed snapshot in the sidebar, and select **Summary**. Enter `<table>` in the **Class filter** and expand the group labeled `Detached <table>`. The visit numbers appear on the individual rows. Click one to see its **Retainers**.

The selected table is at the top. Each indented row underneath shows an object that refers to the one above it. Reading the expanded branch from the bottom up gives the direction of the references. For example, Chrome showed this path for visit 3:

```text
window.leakDemo.sample
  → registry in the function’s closure (i18n.__instances)
  → InventorySummary component (map key)
  → suspense (the component’s Suspense boundary)
  → container (the detached caption)
  → the caption’s parent table, labeled data-inventory-visit="3"
```

Chrome labels the map’s internal storage `table in Map`. The HTML table is the DOM element labeled with the visit number. The demo exposes `sample` on `window` so the console can read the counts. That function has a strong reference to the live registry, and its visit records use weak references to individual components and tables. When a visit finishes loading before departure, vue-i18n removes its key and its table can be collected while the sampler is still available.

The caption path in this snapshot and the `parent.subTree.el` path checked in [scenario.ts](./scenario.ts) both start at the same retained summary and reach the same table.

## Project checks

- `pnpm lint` checks TypeScript and applies the recommended Vue 3 rules to Vue components. `pnpm lint:fix` applies available fixes.
- `pnpm format` formats the repo with Prettier. `pnpm format:check` checks formatting.
- `pnpm typecheck` checks the TypeScript source. `pnpm build` builds the production browser demo.
