import { defineConfig } from "vite"

export default defineConfig({
  // Keep the production code readable when following Vue references in DevTools.
  build: {
    minify: false,
    rolldownOptions: { input: ["index.html", "how/index.html"] },
  },
  define: { __VUE_PROD_DEVTOOLS__: false },
  plugins: [
    {
      name: "terminal-observations",
      configurePreviewServer(server) {
        server.middlewares.use("/observations", async (req, res) => {
          if (req.method !== "POST" || req.headers.origin !== `http://${req.headers.host}`) {
            res.writeHead(403).end()
            return
          }
          const chunks: Buffer[] = []
          let bytes = 0
          for await (const chunk of req) {
            bytes += chunk.length
            if (bytes > 32_768) {
              res.writeHead(413).end()
              return
            }
            chunks.push(chunk)
          }
          const message = Buffer.concat(chunks).toString()
          if (/[^ -~]/u.test(message)) {
            res.writeHead(400).end()
            return
          }
          console.info(`[browser] ${message}`)
          res.writeHead(204).end()
        })
      },
    },
  ],
})
