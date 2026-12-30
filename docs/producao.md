# Publicação segura do Flux Finance

## Antes do merge

Configure a hospedagem antes de liberar a nova versão. Use dois projetos Firebase independentes, duas identidades de execução e dois conjuntos de credenciais. Nunca copie a base real para homologação. Só habilite a publicação automática após a validação. Preview sem configuração mostra acesso desativado.

| Configuração | Valor |
|---|---|
| NEXT_PUBLIC_FLUX_ENV | staging na homologação e production em produção |
| NEXT_PUBLIC_FIREBASE_PROJECT_ID | ID do projeto correspondente. Produção usa studio-7823404666-80752 |
| NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN | ID do projeto seguido de .firebaseapp.com |
| NEXT_PUBLIC_FIREBASE_APP_ID e NEXT_PUBLIC_FIREBASE_API_KEY | Valores do app Web do mesmo projeto. Restrinja a chave às APIs necessárias |
| NEXT_PUBLIC_APP_CHECK_SITE_KEY | Chave pública do reCAPTCHA Enterprise registrada no App Check para os domínios daquele ambiente |
| NEXT_PUBLIC_CONTROLLER e NEXT_PUBLIC_PRIVACY_EMAIL | Nome do controlador e canal de atendimento monitorado |
| FLUX_PROJECT_ID | Mesmo projeto no runtime do servidor |
| GEMINI_API_KEY e GEMINI_MODEL | Opcionais, separados por ambiente e exclusivos do servidor |

As variáveis públicas são incorporadas ao build. Recompile ao trocar valores. No App Hosting configure os ambientes por backend. Na Vercel separe Preview e Production. Use Application Default Credentials no servidor com identidade vinculada ao ambiente, preferencialmente via federação. Restrinja as permissões à leitura e exclusão de usuários Auth e às operações de dados necessárias no Firestore. Nunca exponha credenciais Admin no cliente. Nenhum host de emulador é permitido em ambiente real.

1. Habilite login por e-mail e senha, proteção contra enumeração, domínios de ação e modelos de verificação e recuperação em português. Contas antigas sem confirmação precisam usar Reenviar e-mail.
2. Registre os apps no App Check. Teste no domínio de homologação com token válido, ausente e inválido. As rotas exigem token do app correspondente desde a primeira chamada. Observe as métricas antes de exigir App Check no console para Firestore e Auth quando disponível. Bloqueie clientes antigos após a atualização.
3. Publique manualmente firestore.rules junto da versão compatível. Há leitura adicional do bloqueio de exclusão nas regras. Ative TTL em expiresAt nos grupos _limits e _deletions. A expiração é definida para 24 horas e a remoção pelo serviço é assíncrona. Registros pending sem expiração precisam de acompanhamento.
4. Teste cadastro, confirmação, recuperação, reautenticação e exclusão com uma conta descartável em homologação. A exclusão exige senha e sessão autenticada há até cinco minutos. Falhas parciais mantêm o bloqueio. Confira o estado do Auth e das subcoleções antes de concluir a limpeza. Se ainda houver conta, repita pelo app após um minuto. Se Auth já foi removido, valide a remoção dos dados e mantenha o bloqueio por pelo menos 24 horas. Nunca recupere o acesso removendo uma trava pendente.
5. Teste também a API de análise. Cada rota aceita uma chamada por UID por minuto, compartilhada entre instâncias. Configure cotas do provedor, limites de borda e alertas de custo. As operações diretas dos SDKs Firebase usam as proteções do próprio serviço.

## Monitoramento

O servidor emite JSON em stderr com severity, service, stage e code. No Cloud Logging filtre por jsonPayload.service="flux" e severity>=ERROR. Na Vercel encaminhe os logs para o destino operacional. Crie alerta para account_failed e para aumento de model_failed, events_failed, insights_failed, client_error, async_error e dashboard_error. Teste a entrega com dados sintéticos. O monitor de navegador é autenticado, limitado e não captura mensagens, pilhas, URL nem dados do formulário. Falhas anteriores ao login exigem métricas do provedor. Restrinja o acesso aos logs e defina prazo de retenção.

## Backup e restauração

Use Google Cloud CLI atualizado, cobrança habilitada e uma identidade de operação separada. Os comandos abaixo simulam a operação. Para executar, defina FLUX_RECOVERY_PROJECT com o mesmo ID do projeto informado. Liste as agendas existentes antes de criar outra. A proposta é backup diário do banco padrão com retenção de 14 dias.

```sh
npm run recovery -- schedule PROJECT_ID
npm run recovery -- list PROJECT_ID
npm run recovery -- restore PROJECT_ID projects/PROJECT_ID/locations/REGION/backups/BACKUP_ID restore-ensaio
```

Use os IDs reais. Confira estado READY, horário, região e projeto. A restauração cria um banco novo no mesmo projeto. Mantenha o banco isolado, restrito à equipe de recuperação, sem acesso de clientes. Compare contagens por coleção e saldos em centavos, confira índices, TTL e regras. Exclua do conjunto recuperável as contas ausentes no Auth, bloqueadas ou com pedidos posteriores à cópia. Reconcilie movimentações posteriores ao backup antes de autorizar qualquer corte. Registre duração e perda observada no ensaio trimestral. Remova o banco temporário após a validação.

A cópia gerenciada cobre Firestore. Para recuperação de identidade mantenha procedimento separado de exportação protegida do Firebase Auth, com acesso mínimo, criptografia e retenção aprovada. Não armazene credenciais ou exportações no Git. O script não exporta senhas nem substitui a base ativa.

## Privacidade e dependências

A página /privacidade descreve dados, fornecedores, armazenamento e direitos. Antes da liberação, valide com o controlador as bases legais por finalidade, transferências internacionais, contratos de Google e hospedagem, retenção dos backups e logs, canal de atendimento e procedimento de incidente. Registre pedidos de titulares e valide identidade antes de entregar uma cópia integral. O CSV de relatórios cobre apenas o período escolhido. A revisão técnica não certifica conformidade jurídica.

O CI bloqueia alertas altos ou críticos em npm audit --omit=dev. Revise também npm audit completo e as dependências de desenvolvimento antes de atualizar o build. A revisão deste PR deixou 11 alertas moderados na árvore de produção. Acompanhe as correções dos fornecedores, especialmente as dependências transitivas do Google Cloud. Evite atualizações forçadas sem reexecutar os testes. O override de PostCSS pode sair quando Next incluir uma versão corrigida.
