# Checklist de lançamento — toolcraftweb.com

Passos manuais para colocar o site no ar. Siga na ordem. Nada aqui é feito automaticamente pelo repositório.

## Antes do merge para `main` (Task 16)

Verifique à mão, numa *preview deployment* do Cloudflare Pages (cada push no branch gera uma):

- [ ] **Safari / iOS reais:** em um iPhone (Safari) e num Mac (Safari), converter um arquivo em cada ferramenta de imagem: SVG → PNG, SVG → ICO, PNG → ICO, PNG → WebP (deve aparecer o aviso do encoder embutido, libwebp), WebP → PNG e SVG → PDF. Baixar o resultado e abrir o arquivo.
- [ ] **Firefox:** smoke test — abrir a home, uma ferramenta de cada cluster, trocar o tema, converter um arquivo.
- [ ] **Favicon com o navegador em tema escuro:** conferir que o ícone continua legível numa aba escura (Chrome e Firefox).
- [ ] **Textos jurídicos:** revisar `/privacy/` e `/terms/` — lei aplicável / foro (hoje os Termos dizem apenas "the laws of the place where the site's operator is established", sem nomear o país) e a identidade do controlador dos dados para GDPR e LGPD (nome ou razão social e contato). Hoje nenhum dos dois textos nomeia o operador/controlador.
- [ ] **Analytics x configurações na URL:** ver a nota no passo 4 e decidir antes de publicar.

## 1. Projeto no Cloudflare Pages

1. Cloudflare → *Workers & Pages* → *Create* → *Pages* → *Connect to Git* → repositório `airodrigues/toolcraftweb`.
2. *Production branch:* `main`. *Framework preset:* Astro.
3. *Build command:* `npm run build`. *Build output directory:* `dist`.
4. *Environment variables:* `NODE_VERSION` = `22.23.4` (não use `22`: o Astro 7 exige Node ≥ 22.23.4, o mesmo valor do `.nvmrc`).
5. Salvar e fazer o primeiro deploy.

> **Se o build falhar no `@resvg/resvg-js`** (as imagens OG usam o binário nativo, que o CI do GitHub já testa em Linux, mas o ambiente de build do Pages pode diferir): trocar `src/lib/og/render.ts` para `@resvg/resvg-wasm` e fazer novo deploy.

Depois do deploy, conferir os headers (o `npm run build` gera `dist/_headers`):

```bash
curl -sI https://<projeto>.pages.dev/ | grep -iE "content-security-policy|x-content-type-options|referrer-policy|permissions-policy"
curl -sI https://<projeto>.pages.dev/_astro/<qualquer-arquivo>.js | grep -i cache-control   # public, max-age=31536000, immutable
```

Os arquivos `.wasm` (encoder WebP) são servidos como `application/wasm` pelo Pages sem regra extra.

## 2. Domínios

Em *Custom domains* do projeto, adicionar `toolcraftweb.com` e `www.toolcraftweb.com`.

## 3. Redirect `www` → domínio principal

*Rules* → *Redirect Rules* da zona `toolcraftweb.com`: quando o host for `www.toolcraftweb.com`, redirecionar para `https://toolcraftweb.com` com status **301**, **preservando o caminho e a query string**. (O `_redirects` do Pages não consegue filtrar por hostname, por isso é uma regra da zona.)

## 4. Web Analytics — **obrigatório**

No projeto do Pages: *Metrics* → *Web Analytics* → *Enable* (injeção automática do beacon).

**Este passo não é opcional:** a página `/privacy/` afirma que o site usa Cloudflare Web Analytics. O CSP já libera `static.cloudflareinsights.com` (script) e `cloudflareinsights.com` (envio dos dados). Depois de ativar, abra o site com o DevTools aberto e confirme que o `beacon.min.js` carrega e que o console não mostra erros de *Content Security Policy*.

> **Nota sobre query strings (`?s=`, `?base=`, `?w=&h=`):** a documentação do Cloudflare diz que o Web Analytics *não registra* query strings ("do not log query strings to avoid collecting potentially sensitive data", FAQ), mas não diz se o beacon as *transmite*. Pelo código do beacon, ele monta a URL com `location.search` e, em modo SPA (o padrão), trata mudanças de rota via History/Navigation API como uma nova página e envia uma medição. As calculadoras de px/rem, aspect ratio e box-shadow atualizam a URL com `history.replaceState` a cada ajuste. Ou seja: com o Analytics ligado, no Chrome, cada ajuste pode gerar um envio ao Cloudflare contendo o endereço da página (com os números da query string). A `/privacy/` diz hoje "The address changes in your browser only; nothing is sent when it does".
>
> **Decidir antes da Task 16** (verificar no DevTools → Network, filtrando `cdn-cgi/rum`, ao mudar o *Root font size* em `/px-to-rem-converter/`):
> - se houver envio a cada ajuste, ajustar o texto da `/privacy/` (dizer que a medição de visitas inclui o endereço da página, que pode conter esses números), **ou** instalar o beacon manualmente com `"spa": false` em vez da injeção automática;
> - se não houver, nada a fazer.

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
