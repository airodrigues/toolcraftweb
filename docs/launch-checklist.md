# Checklist de lançamento — toolcraftweb.com

Passos manuais para colocar o site no ar. Siga na ordem. Nada aqui é feito automaticamente pelo repositório.

## Antes do merge para `main` (Task 16)

Verifique à mão, numa *preview deployment* do Cloudflare Pages (cada push no branch gera uma):

- [ ] **Safari / iOS reais:** em um iPhone (Safari) e num Mac (Safari), converter um arquivo em cada ferramenta de imagem: SVG → PNG, SVG → ICO, PNG → ICO, PNG → WebP (deve aparecer o aviso do encoder embutido, libwebp), WebP → PNG e SVG → PDF. Baixar o resultado e abrir o arquivo.
- [ ] **Firefox:** smoke test — abrir a home, uma ferramenta de cada cluster, trocar o tema, converter um arquivo.
- [ ] **Favicon com o navegador em tema escuro:** conferir que o ícone continua legível numa aba escura (Chrome e Firefox).
- [ ] **CI verde em Linux (bloqueante):** fazer push do branch e abrir um PR (pode ser *draft*) para `main`. Isso dispara o CI do GitHub (jobs `test` e `lighthouse`, em Linux) e a *preview deployment* do Pages. Os dois jobs precisam estar verdes antes do merge: é a primeira vez que o build nativo das imagens OG (`@resvg/resvg-js`), o e2e de headers (wrangler) e o Lighthouse rodam em Linux.
- [ ] **Textos jurídicos (bloqueante, só o dono pode decidir):** revisar `/privacy/` e `/terms/` — lei aplicável / foro (hoje os Termos dizem apenas "the laws of the place where the site's operator is established", sem nomear o país) e a identidade do controlador dos dados para GDPR e LGPD (nome ou razão social e contato). Hoje nenhum dos dois textos nomeia o operador/controlador.
- [ ] **Reescrita de HTML do Cloudflare desligada:** na zona `toolcraftweb.com`, confirmar que **Rocket Loader** está *off* (*Speed* → *Optimization* → *Content Optimization*); ele reescreve as tags `<script>` e quebra os hashes do CSP. **Email Address Obfuscation** (*Scrape Shield*) vai reescrever todas as páginas, porque o rodapé tem um link `mailto:`; o script dele é do mesmo domínio, então o CSP aceita, mas confira. Na *preview* (ou em produção, se as opções da zona só valerem no domínio próprio), abrir a home, alternar o tema claro/escuro e confirmar no console do DevTools **zero erros de Content Security Policy**.

## 1. Projeto no Cloudflare Pages

1. Cloudflare → *Workers & Pages* → *Create* → *Pages* → *Connect to Git* → repositório `airodrigues/toolcraftweb`.
2. *Production branch:* `main`. *Framework preset:* Astro.
3. *Build command:* `npm run build`. *Build output directory:* `dist`.
4. *Environment variables:* `NODE_VERSION` = `22.23.4` (não use `22`: o Astro 7 exige Node ≥ 22.23.4, o mesmo valor do `.nvmrc`).
5. Salvar e fazer o primeiro deploy.

> **Se o build falhar no `@resvg/resvg-js`** (as imagens OG usam o binário nativo, que o CI do PR testa em Linux, mas o ambiente de build do Pages pode diferir): trocar `src/lib/og/render.ts` para `@resvg/resvg-wasm` e fazer novo deploy.

Depois do deploy, conferir os headers (o `npm run build` gera `dist/_headers`):

```bash
curl -sI https://<projeto>.pages.dev/ | grep -iE "content-security-policy|x-content-type-options|referrer-policy|permissions-policy"
curl -sI https://<projeto>.pages.dev/_astro/<qualquer-arquivo>.js | grep -i cache-control   # public, max-age=31536000, immutable
```

Os arquivos `.wasm` (encoder WebP) são servidos como `application/wasm` pelo Pages sem regra extra.

## 2. Domínios

Em *Custom domains* do projeto, adicionar `toolcraftweb.com` e `www.toolcraftweb.com`.

## 3. Redirect `www` → domínio principal

*Rules* → *Redirect Rules* da zona `toolcraftweb.com` (o `_redirects` do Pages não consegue filtrar por hostname, por isso é uma regra da zona). Use o modelo **"Redirect from WWW to root"** ou crie a regra à mão:

- *When incoming requests match:* `(http.host eq "www.toolcraftweb.com")`
- *Then:* tipo **Dynamic**, expressão `concat("https://toolcraftweb.com", http.request.uri.path)`, status **301**, **Preserve query string** ligado.

Não use uma URL estática (`https://toolcraftweb.com`): com ela, todo link profundo em `www` cai na home. Conferir:

```bash
curl -sI "https://www.toolcraftweb.com/px-to-rem-converter/?base=10" | grep -iE "^HTTP|^location"
# esperado: 301 e  location: https://toolcraftweb.com/px-to-rem-converter/?base=10
```

## 4. Web Analytics — **obrigatório**

O beacon do Cloudflare Web Analytics já está no código (`src/layouts/Base.astro`), com `"spa": false`: ele só informa o endereço com que a página foi aberta, e não as mudanças de URL que as calculadoras fazem com `history.replaceState` ao ajustar um valor. A página `/privacy/` depende disso. O beacon só aparece se a variável de build `PUBLIC_CF_BEACON_TOKEN` estiver definida; sem ela (builds locais, CI, testes), nenhum beacon é gerado.

1. **Não** ative a injeção automática: no projeto do Pages, *Metrics* → *Web Analytics* deve ficar **desligado** (a injeção automática usa o modo SPA e duplicaria o beacon).
2. Cloudflare → *Analytics & Logs* → *Web Analytics* → *Add a site* → hostname `toolcraftweb.com`. Se o painel oferecer configuração automática, recuse/desligue (*Automatic setup* off) e escolha o snippet JS manual. Copie só o valor de `"token"` do snippet.
3. No projeto do Pages: *Settings* → *Variables and Secrets* → ambiente **Production** → adicionar `PUBLIC_CF_BEACON_TOKEN` = o token (texto simples; o token é público, aparece no HTML). Não defina em *Preview*, a menos que queira medir as previews.
4. Fazer um novo deploy de produção (*Deployments* → *Retry deployment*, ou um novo push em `main`): a variável só vale para builds feitos depois dela.
5. Conferir em produção com o DevTools aberto:
   - o HTML tem **um** `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"…","spa":false}'>` (se houver dois, a injeção automática está ligada: desligue);
   - em *Network*, filtrando `cdn-cgi/rum`, há um envio ao carregar `/px-to-rem-converter/`, e **nenhum** novo envio ao mudar o *Root font size* (a URL ganha `?base=`, mas nada é enviado);
   - o beacon pode mandar um segundo envio (métricas de desempenho) ao trocar de aba ou sair da página: depois de mudar o *Root font size*, troque de aba, volte, e abra o *Payload* de cada envio `cdn-cgi/rum`. A URL dentro dele **não** pode conter o `?base=` alterado. Se contiver, a frase "Settings you change after the page has loaded are not sent" da `/privacy/` deixa de ser verdade: avise antes de publicar (o texto precisa mudar);
   - o console não mostra erros de *Content Security Policy* (o CSP já libera `static.cloudflareinsights.com` para o script e `cloudflareinsights.com` para o envio).

> Se um token inválido for colado (com aspas, espaços no meio etc.), o build falha com uma mensagem que cita `PUBLIC_CF_BEACON_TOKEN`.

## 5. E-mail

*Email* → *Email Routing* na zona: criar `hello@toolcraftweb.com` → encaminhar para o seu e-mail pessoal (confirmar o e-mail de destino). Testar enviando uma mensagem.

## 6. Buscadores

1. **Google Search Console:** adicionar a propriedade de domínio `toolcraftweb.com`, verificação por registro **DNS TXT** (criar o TXT no DNS do Cloudflare). Enviar `https://toolcraftweb.com/sitemap-index.xml` em *Sitemaps*.
2. **Bing Webmaster Tools:** *Import from Google Search Console*. Confirmar que o sitemap foi importado.

O `robots.txt` já libera tudo e aponta para o sitemap.

## 7. Depois do lançamento

- [ ] **Rich Results Test** (search.google.com/test/rich-results) em 2 páginas de ferramenta, por exemplo `/svg-to-png/` e `/px-to-rem-converter/`: sem erros.
- [ ] **PageSpeed Insights** na home e em 2 ferramentas (mobile): Performance, Accessibility e SEO ≥ 95.
- [ ] Após ~1 semana: buscar `site:toolcraftweb.com` no Google e ver quantas páginas estão indexadas; conferir *Pages* no Search Console.
