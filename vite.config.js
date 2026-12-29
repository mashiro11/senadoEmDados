import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Os CSVs da cota (CEAPS) ficam num servidor do Senado que não aceita chamadas feitas por
// outros sites (CORS). No modo ao vivo (sem dados gerados), o navegador os pede a
// /senado-transparencia/... e o servidor do Vite repassa ao Senado. O nginx do Docker faz o
// mesmo (docker/nginx.conf). A API legislativa não precisa de proxy.
const proxySenado = {
  '/senado-transparencia': {
    target: 'https://www.senado.leg.br',
    changeOrigin: true,
    rewrite: (p) => p.replace(/^\/senado-transparencia/, '/transparencia'),
    // O navegador aceita o certificado do Senado mesmo quando o servidor não envia a cadeia
    // completa (busca o intermediário sozinho); o Node não, e a conexão falharia. Como o proxy
    // só lê dados públicos e só roda no desenvolvimento, a verificação é desligada aqui.
    secure: false,
    timeout: 120000,
    proxyTimeout: 120000,
    configure: (proxy) => {
      proxy.on('error', (err, req) => {
        console.error(`[senado-transparencia] falha ao buscar ${req && req.url}: ${err.code || ''} ${err.message}`)
      })
      proxy.on('proxyRes', (res, req) => {
        if (res.statusCode >= 300) {
          console.warn(`[senado-transparencia] o Senado respondeu ${res.statusCode} para ${req.url}${res.headers.location ? ` -> ${res.headers.location}` : ''}`)
        }
      })
    },
  },
}

// API administrativa do Senado (servidores e remuneração): também sem CORS
// Planilhas de preços de combustíveis da ANP (gov.br não libera CORS)
const proxyAnp = {
  '/anp': {
    target: 'https://www.gov.br',
    changeOrigin: true,
    rewrite: (p) => p.replace(/^\/anp/, '/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis/shlp'),
    secure: false,
    timeout: 120000,
    proxyTimeout: 120000,
    configure: (proxy) => {
      proxy.on('error', (err, req) => console.error(`[anp] falha ao buscar ${req && req.url}: ${err.code || ''} ${err.message}`))
    },
  },
}

const proxyAdm = {
  '/senado-adm': {
    target: 'https://adm.senado.gov.br/adm-dadosabertos',
    changeOrigin: true,
    rewrite: (p) => p.replace(/^\/senado-adm/, ''),
    secure: false,
    timeout: 120000,
    proxyTimeout: 120000,
    configure: (proxy) => {
      proxy.on('error', (err, req) => console.error(`[senado-adm] falha ao buscar ${req && req.url}: ${err.code || ''} ${err.message}`))
    },
  },
}

// base relativa: o mesmo build funciona em https://<usuario>.github.io/senadoEmDados/,
// em outro nome de repositório, num domínio próprio ou no nginx do Docker.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { sourcemap: false },
  server: {
    proxy: { ...proxySenado, ...proxyAdm, ...proxyAnp },
    // No Docker, volumes montados do Windows/macOS não avisam quando um arquivo muda
    watch: process.env.VITE_POLLING === 'true' ? { usePolling: true, interval: 1000 } : undefined,
  },
  preview: { proxy: { ...proxySenado, ...proxyAdm, ...proxyAnp } },
})
