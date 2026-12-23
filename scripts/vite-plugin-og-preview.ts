function ogRenderHtml(): string {
  return `<!doctype html>
<html lang="en" data-theme="light">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>gistats · OG card render</title>
    <style>
      html, body { margin: 0; padding: 0; background: #f4f2ec; }
      *, *::before, *::after { box-sizing: border-box; }
      #app { width: 1200px; height: 630px; overflow: hidden; }
    </style>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/og-render.ts"></script>
  </body>
</html>`
}

function ogPreviewHtml(): string {
  const stamp = Date.now()
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>gistats · OG image preview</title>
    <style>
      :root { color-scheme: dark; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 32px;
        background: #111113;
        color: #f2f0ea;
        font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
      }
      .wrap { width: min(100%, 960px); display: flex; flex-direction: column; gap: 16px; }
      .bar { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; color: #918f88; font-family: ui-monospace, monospace; font-size: 13px; }
      .bar strong { color: #f2f0ea; font-weight: 500; letter-spacing: 0.04em; }
      .card {
        overflow: hidden;
        border: 1px solid rgb(242 240 234 / 14%);
        border-radius: 12px;
        background: #f4f2ec;
        color: #1a1917;
      }
      .card img { display: block; width: 100%; height: auto; }
      .meta { padding: 16px 20px 18px; display: flex; flex-direction: column; gap: 6px; }
      .meta .domain { color: #6f6d66; font-family: ui-monospace, monospace; font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase; }
      .meta .title { font-family: Georgia, 'Times New Roman', serif; font-size: 22px; line-height: 1.25; }
      .meta .desc { color: #6f6d66; font-size: 14px; }
      .foot { display: flex; justify-content: space-between; gap: 12px; color: #918f88; font-family: ui-monospace, monospace; font-size: 12px; }
      a { color: #ff6242; text-decoration: none; }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="bar">
        <span><strong>OG IMAGE PREVIEW</strong> · 1200 × 630</span>
        <span><a href="/__og/render" target="_blank" rel="noreferrer">Live render</a> · <a href="/og.png?v=${stamp}" target="_blank" rel="noreferrer">Open /og.png</a></span>
      </div>
      <div class="card">
        <img src="/og.png?v=${stamp}" width="1200" height="630" alt="gistats OG image" />
        <div class="meta">
          <span class="domain">gistats.froq.me</span>
          <span class="title">gistats · issue and PR history</span>
          <span class="desc">Open issues and pull requests over time for any public repository.</span>
        </div>
      </div>
      <div class="foot">
        <span>meta tags live in index.html</span>
        <span>rebuild: pnpm og:build</span>
      </div>
    </div>
  </body>
</html>`
}

export default function ogPreviewPlugin() {
  return {
    name: 'gistats-og-preview',
    apply: 'serve' as const,
    transformIndexHtml() {
      return [
        {
          tag: 'script',
          attrs: { type: 'module', src: '/src/devtools-og.ts' },
          injectTo: 'body' as const,
        },
      ]
    },
    configureServer(server: {
      middlewares: {
        use(
          handler: (
            req: { url?: string },
            res: {
              statusCode: number
              setHeader(name: string, value: string): void
              end(body?: string): void
            },
            next: () => void,
          ) => void,
        ): void
      }
    }) {
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split('?')[0]
        if (pathname !== '/__og' && pathname !== '/__og/render') {
          next()
          return
        }
        res.statusCode = 200
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(pathname === '/__og/render' ? ogRenderHtml() : ogPreviewHtml())
      })
    },
  }
}
