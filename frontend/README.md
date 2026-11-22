# Frontend Minha Obra

Base Angular 22.2.5, standalone, com TypeScript estrito e um shell responsivo em português. O nome Minha Obra é provisório. Não há autenticação, cadastro, planilhas, integração com API, notificações ou persistência implementados nesta etapa.

## Desenvolvimento e validação

Requer Node.js 24.15 ou posterior da linha 24 e npm 11. A versão usada na validação local foi Node 24.22.2; `.node-version` registra essa versão sem alterar o Node global da máquina.

```bash
cd frontend
npm ci
npm run typecheck
npm run build
npm start
```

`typecheck` executa o compilador Angular com `--noEmit`, incluindo verificação estrita de templates. `build` gera a aplicação otimizada em `dist/minha-obra/browser`. Ainda não existe uma suíte de testes funcional do produto; esses comandos não devem ser apresentados como cobertura de testes.

## Publicação e Android

O mesmo artefato estático usa `baseHref: "./"`, servindo tanto no site quanto em `https://appassets.androidplatform.net/assets/index.html` dentro do APK. A navegação usa rotas por hash (`#/inicio`, `#/obra`, `#/obra/lancamento/AAAA-MM`, `#/obra/projecao`, `#/conta` etc.), definidas em `src/app/app-route.ts`, sem o roteador do Angular. Assim os caminhos dos assets locais continuam válidos no APK, recarregar a página mantém a tela aberta e o botão voltar do navegador e do Android percorre as telas.

## Organização de `src/app`

As pastas seguem as áreas do app, como recomenda o guia de estilo do Angular. Cada componente fica junto do seu template e estilo.

| Pasta | Conteúdo |
| --- | --- |
| raiz | Shell (`app.*`), configuração (`app.config.ts`) e rotas por hash (`app-route.ts`) |
| `core/` | Sessão, CSRF e chamadas autenticadas (`accounts-api.ts`), modelos de conta e regras de usuário e senha |
| `access/` | Telas sem login: ilustração da entrada e simulador público (`public-projection/`) |
| `finance/` | Minha obra: tela principal, API, regras de entrada e resumo; `overview/` (resumo do Início), `builder-projection/`, `charts/` e `pdf/` |
| `account/` | Conta da pessoa: lembretes, exclusão e o estilo de painel compartilhado (`account-panel.css`) |
| `admin/` | Pessoas e acessos, pedidos de exclusão |
| `notifications/` | Vínculo do aparelho Android e controles de aviso |

Arquivos usados por mais de uma área ficam na área dona da regra e são importados pelas outras, como `account/deletion-api.ts` em `admin/`. Testes em `tests/` importam as funções puras diretamente dessas pastas.

As fontes Poppins Regular, Medium, SemiBold e Bold são locais e idênticas às do site anterior. O Angular as inclui em `media/` com nomes de arquivo calculados pelo build; a licença OFL acompanha o artefato em `assets/fonts/OFL.txt`. O frontend não depende de CDN para fontes, scripts ou estilos. A otimização de CSS crítico inline está desabilitada para evitar o script inline de carregamento incompatível com a CSP do Android; a minificação de CSS e JavaScript continua habilitada.

O projeto Android exige este build antes de `lintDebug` e `assembleDebug`. Os assets gerados, `node_modules` e caches não são versionados.

## Limites desta entrega

A base compilável não substitui QA de navegação e acessibilidade em navegadores reais, nem QA do WebView em aparelho Android. Conferir layout em telas pequenas, fontes, barras do sistema e abertura offline antes de uma release funcional. O APK mantém bloqueio de rede externa; login e FCM exigirão uma etapa explícita de integração.
