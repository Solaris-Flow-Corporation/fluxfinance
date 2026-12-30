# Flux Finance • centavos e saldos consolidados (P1)

## Validação local

Use Node 24, Java 21 e a CLI do Firebase. Na raiz do repositório, execute

```sh
npm ci
npm run typecheck
npm run lint
npm test
firebase emulators:exec --only firestore --project demo-flux-p0 'npm run test:rules'
npm run build
```

Os testes de integração usam o projeto descartável demo-flux-p0 em 127.0.0.1 na porta 8080. Limpam esse banco local e carregam firestore.rules. Não use uma instância compartilhada com outros testes.

## Compatibilidade

As novas metas usam targetAmountCents e initialAmountCents. Aportes usam amountCents. Os valores são inteiros seguros. Os leitores dão preferência ao campo em centavos e consultam o valor antigo em reais apenas quando o campo novo está ausente. Valores inválidos tornam o saldo indisponível para evitar exibir totais incorretos.

O cliente pode criar e ler metas e aportes próprios. Aportes são imutáveis. Apenas a gravação conjunta de um novo aporte permite atualizar o saldo da meta, seu último identificador de operação e a data da atualização. O cadastro cria o perfil no Firestore e a tela de preferências usa o Firebase Auth. Revise outros clientes ou integrações que dependam de edição direta antes da publicação.

## Procedimento para o responsável pelo deploy

1. Valide em homologação com uma cópia dos dados. Use credenciais administrativas via Application Default Credentials apenas para a migração. Confira o projeto e a variável FIRESTORE_EMULATOR_HOST. Faça backup e registre os totais antes de publicar.
2. Execute `npm run migrate -- ID_DO_PROJETO` para simular. A varredura lê os grupos goals e contributions e considera apenas documentos diretamente em users/{uid}/goals e users/{uid}/contributions. Revise os totais em centavos e corrija divergências, campos ausentes ou valores inválidos antes de continuar.
3. Agende uma janela sem gravações. Mantenha o tráfego pausado até validar os saldos consolidados. Coordene a atualização do aplicativo com a publicação das regras via `firebase deploy --only firestore:rules --project ID_DO_PROJETO`. Clientes antigos precisam recarregar a aplicação. Eles não interpretam os novos valores e as regras rejeitam gravações em reais.
4. Execute `npm run migrate -- ID_DO_PROJETO --apply`. O processo valida, adiciona os campos ausentes, recalcula contributedAmountCents por meta a partir de todo o histórico e compara os totais por campo em outra leitura. Preserva os campos antigos. Cada documento usa a versão lida como pré-condição. Não há transação global. Se houver interrupção, investigue, simule e repita. Aportes sem meta interrompem a validação. Há custo de leitura por varredura e de escrita por documento alterado.
5. Confirme pending igual a zero numa nova simulação. Compare os totais e valide o cadastro, a criação de metas e o histórico com uma conta de teste antes de reabrir as gravações.

Em caso de falha, mantenha as gravações pausadas. Prefira corrigir a versão com leitura dupla. Antes de voltar ao cliente antigo, reconcilie também os documentos novos que só têm centavos. Restaurar o backup sem reconciliar pode descartar movimentações posteriores.
