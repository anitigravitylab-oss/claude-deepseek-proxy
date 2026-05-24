/**
 * Anthropic-compatible routing proxy
 * - deepseek-* models → https://api.deepseek.com/anthropic  (swap x-api-key to DEEPSEEK_API_KEY)
 * - others           → https://api.anthropic.com            (pass x-api-key through)
 */

const http = require('http')
const https = require('https')
const fs = require('fs')
const path = require('path')

const PORT = 18080

function loadEnv() {
  const envFile = path.join(process.env.HOME || '/root', '.claude-proxy.env')
  try {
    const lines = fs.readFileSync(envFile, 'utf8').split('\n')
    for (const line of lines) {
      const m = line.match(/^([^=]+)=(.*)$/)
      if (m) process.env[m[1]] = m[2]
    }
  } catch (_) {}
}
loadEnv()

const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY
if (!DEEPSEEK_API_KEY) {
  console.error('DEEPSEEK_API_KEY is not set')
  process.exit(1)
}

function getRouting(model) {
  if (model && model.startsWith('deepseek-')) {
    return { host: 'api.deepseek.com', basePath: '/anthropic', isDeepSeek: true }
  }
  return { host: 'api.anthropic.com', basePath: '', isDeepSeek: false }
}

const server = http.createServer((req, res) => {
  let body = Buffer.alloc(0)

  req.on('data', chunk => { body = Buffer.concat([body, chunk]) })

  req.on('end', () => {
    let model = null
    try {
      model = JSON.parse(body.toString()).model || null
    } catch (_) {}

    const routing = getRouting(model)
    const path = routing.basePath + req.url

    // Build forwarding headers
    const headers = {}
    for (const [k, v] of Object.entries(req.headers)) {
      // skip hop-by-hop headers
      if (['host', 'connection', 'transfer-encoding'].includes(k)) continue
      headers[k] = v
    }

    // Swap API key for DeepSeek (clear Authorization to avoid OAuth conflict),
    // pass through for Anthropic.
    if (routing.isDeepSeek) {
      headers['x-api-key'] = DEEPSEEK_API_KEY
      headers['authorization'] = `Bearer ${DEEPSEEK_API_KEY}`
    }

    if (body.length > 0) {
      headers['content-length'] = body.length
    } else {
      delete headers['content-length']
    }

    console.log(`[proxy] ${model || req.url} → ${routing.host}${path}`)

    const upstream = https.request(
      { host: routing.host, path, method: req.method, headers },
      (upRes) => {
        res.writeHead(upRes.statusCode, upRes.headers)
        upRes.pipe(res)
      }
    )

    upstream.on('error', (err) => {
      console.error('[proxy] upstream error:', err.message)
      if (!res.headersSent) {
        res.writeHead(502)
        res.end(JSON.stringify({ error: err.message }))
      }
    })

    if (body.length > 0) upstream.write(body)
    upstream.end()
  })
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[proxy] listening on http://127.0.0.1:${PORT}`)
  console.log(`[proxy] deepseek-* → api.deepseek.com/anthropic (DeepSeek key)`)
  console.log(`[proxy] others     → api.anthropic.com           (pass-through key)`)
})
