# ![Toolcraft](./.github/capa.jpg)

<p align="center">
  <a href="https://toolcraftweb.com/"><img src="./.github/botao.svg" alt="Usar ferramentas" width="168"></a>
</p>

Uma coleção de ferramentas que processam dados no próprio navegador. Converta uma tabela CSV em JSON, transforme um PNG em WebP ou ajuste uma sombra e copie o CSS gerado.

**Astro · TypeScript · Zod · Vitest · Playwright**

## Três ferramentas para conhecer

| Tarefa | Exemplo no código |
| --- | --- |
| Dados | [CSV para JSON](src/data/tools/csv-to-json.ts) |
| Imagens | [PNG para WebP](src/data/tools/png-to-webp.ts) |
| CSS | [Gerador de sombras](src/data/tools/box-shadow-generator.ts) |

Cada ferramenta tem uma [definição no catálogo](src/data/tools/). Os [módulos de processamento](src/engines/) fazem as conversões e os [componentes interativos](src/widgets/) recebem os dados e exibem o resultado.

## Executar localmente

Use a versão do Node.js indicada em [`.nvmrc`](.nvmrc) e o npm.

```sh
npm ci
npm run dev
```

Abra a URL que o Astro exibir no terminal. Para testar uma conversão, escolha CSV para JSON e cole esta tabela.

```csv
produto,quantidade
caderno,2
caneta,5
```

Confira se cada produto aparece em um registro separado. Use `npm test` para os testes de unidade e `npm run build` para validar e gerar o site estático.

---

[Mais projetos de Alexandre Iglesias Rodrigues](https://github.com/airodrigues)
