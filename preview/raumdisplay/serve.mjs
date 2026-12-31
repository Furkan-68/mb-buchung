import { createServer } from 'node:http'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { build } from 'vite'

const host = '127.0.0.1'
const port = 4174
const authority = `${host}:${port}`
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
}
const policy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self'",
  "font-src 'self'", "connect-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ')

// No project Vite config, dotenv files, dev middleware, or filesystem routes.
const bundle = await build({
  root: fileURLToPath(new URL('.', import.meta.url)),
  configFile: false,
  envDir: false,
  envPrefix: [],
  publicDir: false,
  plugins: [react()],
  build: { write: false, assetsInlineLimit: 0, modulePreload: false, reportCompressedSize: false },
})
const files = new Map(bundle.output.map((output) => [
  `/${output.fileName}`,
  [mimeTypes[extname(output.fileName)] ?? 'application/octet-stream', output.type === 'asset' ? output.source : output.code],
]))

createServer((request, response) => {
  response.setHeader('Content-Security-Policy', policy)
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Cache-Control', 'no-store')

  if (request.headers.host !== authority) {
    response.writeHead(403).end()
    return
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }

  const path = request.url.split('?', 1)[0]
  const file = files.get(path === '/' ? '/index.html' : path)
  if (!file) {
    response.writeHead(404).end()
    return
  }

  response.writeHead(200, { 'Content-Type': file[0] }).end(request.method === 'HEAD' ? undefined : file[1])
}).listen(port, host, () => console.log(`Seminarraumdisplay: http://${authority}/`))
