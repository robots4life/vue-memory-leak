# Why is this table still in memory?

I was working on a Vue app that got slower the longer I used it. Pages took longer to load, and eventually the browser tab would crash.

The first clue was a table I’d already closed. I forced garbage collection so the browser could free objects it no longer needed. A heap snapshot still showed rows from that table. They were _detached_: gone from the page, but still in memory. The timing mattered. When I waited for the page to finish loading before I left, the rows were collected. When I left early, they stayed.

Following the references led to vue-i18n. Its map still held a component from the old page, and that component pointed back to the table. I built this demo so anyone could reproduce that timing with a button.

## Reproduce it

From the repo directory, run these commands with Node 24.12 or newer and pnpm 11.9.0.

```sh
pnpm install --frozen-lockfile
pnpm start
```

1. Open [Leak](http://127.0.0.1:4174/). Click **Open Inventory**, then **Leave while loading**. The table has 100 rows. A summary in its caption is still waiting to finish loading when you leave.
2. In Chrome DevTools, open **Memory** and click **Collect garbage**. Back on the page, click **Check weak references**. Visit 1 still holds **914 DOM nodes**, including the rows, cells, and text.
3. Repeat on [Fix](http://127.0.0.1:4174/fixed/). The same visit leaves **zero** nodes after collection. For a control, try **Finish loading and leave**. That visit can be collected on either version.

Both routes run the same app code on Vue 3.5.45. These screenshots show five early departures followed by one visit that finished loading. After forced garbage collection, vue-i18n 11.4.18 retained **4,570 detached DOM nodes** and 11.4.26 retained **zero**.

| Leak · vue-i18n 11.4.18                                                                                                                                                      | Fix · vue-i18n 11.4.26                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![After collection, visits 1 through 5 still have map keys, 500 detached rows and 4,570 detached nodes.](./docs/images/leak-after-gc.png)](./docs/images/leak-after-gc.png) | [![After collection, the map is empty, with zero detached rows and zero detached nodes.](./docs/images/fix-after-gc.png)](./docs/images/fix-after-gc.png) |

## Why the fix works

During setup, vue-i18n adds the summary component to a map called `i18n.__instances`. As long as the map holds that key, the browser can still reach every row.

```text
i18n map → summary component → parent Inventory page → table → rows and cells
```

In 11.4.18, vue-i18n removes the key in `onUnmounted`. If you leave while the summary is loading, it never mounts, so that callback never runs. Vue still stops the component’s _scope_, which manages cleanup for that component.

**If you use vue-i18n, upgrading to 11.4.23 or newer fixes this leak without any changes to your components.** The library now removes its map entry when the scope stops. The browser can then reclaim the table during garbage collection. [Bug report](https://github.com/intlify/vue-i18n/issues/2795) · [Merged fix](https://github.com/intlify/vue-i18n/pull/2796) · [Release notes](https://github.com/intlify/vue-i18n/releases/tag/v11.4.23)

**Other Vue libraries and composables can make the same mistake.** For example, if a library subscribes to events during setup and only unsubscribes in `onUnmounted()`, leaving before mount can leave the subscription active. The library author can register the unsubscribe function with `onScopeDispose()` as soon as the subscription is created. [Vue docs for onScopeDispose()](https://vuejs.org/api/reactivity-advanced.html#onscopedispose)

The local [How page](http://127.0.0.1:4174/how/) shows the before-and-after code and a diagram. To find your own table in Chrome, take a **Heap snapshot**, select **Summary**, and enter `<table>` in the **Class filter**. Expand `Detached <table>` and select a visit to see which objects hold it in **Retainers**.

## Run the checks

`pnpm test` runs both versions in separate Node processes with forced garbage collection. It checks which hooks ran, which visits stayed in the map, and how many nodes survived. To see just one run, use `pnpm demo` or `pnpm demo:fixed`.

The demo also ran in Firefox 161 and WebKitGTK 2.50.4. Safari itself has not been tested here.

## License

The demo code and documentation are licensed under the [MIT License](./LICENSE). The bundled Allo fonts are licensed under the [SIL Open Font License 1.1](./public/fonts/Allo-LICENSE.txt).

## Author

Robert Einars

[Read the LinkedIn post about the vue-i18n memory leak](https://www.linkedin.com/posts/robert-einars_vue-devs-if-you-leave-before-a-component-share-7536085678280028160-nUC_/)
