# Flux Finance

Acompanhe metas de economia e registre aportes em reais. O aplicativo usa Next.js 15, React, TypeScript, Firebase Authentication e Cloud Firestore.

## Desenvolvimento

Use Node.js 24 e npm. Para os testes do Firestore, instale também o Java 21.

```sh
npm ci
npm run dev
```

Abra [localhost na porta 9002](http://localhost:9002). O cliente tenta usar a configuração do Firebase App Hosting e recorre a `src/firebase/config.ts`. **O servidor de desenvolvimento usa o projeto configurado por padrão.** Para testar sem gravar dados reais, use as suítes abaixo. Para desenvolvimento interativo, configure um projeto de homologação antes de cadastrar contas.

## Verificação antes de um PR

```sh
npm run typecheck
npm run lint
npm test
npx --yes firebase-tools@14.22.0 emulators:exec --only firestore --project demo-flux-p0 "npm run test:rules"
npm run build
npx playwright install --with-deps chromium
npm run test:pwa
```

O teste de integração limpa apenas o projeto de teste no emulador local na porta 8080. Se esse emulador já estiver ativo, basta executar `npm run test:rules`. O teste de PWA inicia o build de produção na porta 3917. Use `CHROMIUM_PATH` para apontar para um Chromium local.

## Arquitetura

| Caminho | Responsabilidade |
| --- | --- |
| `src/app/(dashboard)` | Layout autenticado, metas em / e histórico em /contributions |
| `src/lib/finance.ts` | Conversão para centavos, formatação, progresso e totalizadores |
| `src/lib/contributions.ts` | Aporte atômico com ID de operação e histórico paginado |
| `src/firebase` | Autenticação, cliente Firestore e listeners |
| `firestore.rules` | Permissões e integridade das gravações |
| `public/sw.js` | Página pública de reconexão nas navegações sem rede |

O dashboard acompanha os saldos consolidados das metas. O histórico consulta 20 documentos por página e mais um para decidir se há próxima página. O saldo de cada meta combina o valor inicial e os aportes. Não grave aportes diretamente pela interface administrativa sem reconciliar os saldos.

## Instalação e publicação

- [Relatórios, projeções e configuração opcional do Gemini](docs/relatorios.md)

- [Instalação da PWA, verificações e publicação pelo GitHub Actions](docs/operacao.md)
- [Migração em centavos, saldos consolidados e regras do Firestore](docs/finance-p0.md)
- [Modelo de dados](docs/backend.json)

[Operações financeiras e publicação do P4](docs/confiabilidade.md)
