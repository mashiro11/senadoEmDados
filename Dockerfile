# Senado em Dados — imagens para desenvolvimento, geração dos dados e produção.
# Uso: ver docker-compose.yml e a seção "Docker" do README.

# ---------- Dependências (compartilhadas por todas as etapas) ----------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---------- Gerador dos dados (baixa do Senado e grava em public/dados) ----------
# O gerador usa só módulos do Node; public/ e .brutos/ (cache dos downloads) são montados
# pelo docker-compose para os dados ficarem na sua máquina.
FROM node:22-alpine AS dados
WORKDIR /app
COPY scripts ./scripts
ENTRYPOINT ["node", "scripts/dados/gerar.mjs", "--saida", "public/dados", "--brutos", ".brutos"]
# Argumentos extras: docker compose run --rm dados --max 10 --anos 2025,2026
CMD []

# ---------- Desenvolvimento: servidor do Vite com hot reload ----------
# O código (src/, scripts/, public/, index.html, vite.config.js) é montado pelo docker-compose.
FROM deps AS dev
# Volumes montados do Windows/macOS não geram eventos de arquivo dentro do container:
# o vite.config.js liga a verificação por polling quando VITE_POLLING=true.
ENV VITE_POLLING=true
EXPOSE 5173
CMD ["npx", "vite", "--host", "0.0.0.0", "--port", "5173"]

# ---------- Build de produção ----------
FROM deps AS build
COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
# o site importa as funções do gerador (scripts/dados/lib) para o modo ao vivo
COPY scripts ./scripts
RUN npm run build

# ---------- Produção: nginx servindo os arquivos estáticos ----------
# Os dados NÃO entram na imagem: a pasta public/dados é montada em /usr/share/nginx/html/dados,
# então dá para atualizá-los (docker compose run --rm dados) sem refazer a imagem.
FROM nginx:1.27-alpine AS prod
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://localhost/ >/dev/null || exit 1
