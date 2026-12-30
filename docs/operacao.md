# Operação do Flux Finance

## Instalar e testar a PWA

Acesse a aplicação por HTTPS ou em localhost. No Chrome ou Edge, use **Instalar Flux Finance** no login ou no menu da conta quando o navegador oferecer a instalação. No iPhone, abra no Safari, toque em Compartilhar e em Adicionar à Tela de Início. Abra pelo ícone para usar o modo independente. Uma aba comum mantém a barra de endereço.

O service worker é registrado no build de produção. O primeiro acesso requer rede. Após a ativação, uma navegação sem rede nas rotas principais mostra uma página de reconexão. Se o app já estiver aberto, um aviso informa a perda de rede detectada pelo dispositivo. O indicador de rede não garante disponibilidade do Firestore. Aguarde a confirmação de cada gravação antes de reenviar.

O cache do service worker contém apenas `/offline.html`. A página de reconexão não permite criar aportes nem consultar saldos. Ao alterar o HTML offline, incremente a versão do cache em `public/sw.js` e teste o novo worker depois de fechar as abas antigas.

## Integração contínua

O fluxo [Flux Finance](../.github/workflows/quality.yml) valida PRs para main, pushes em main e execuções manuais. O job verify instala pelo lockfile, verifica tipos e lint, testa os cálculos e o Firestore emulado, cria o build de produção e testa a PWA no Chromium. O job usa somente leitura do repositório. Para bloquear merges com falha, configure verify como verificação obrigatória na proteção da branch.

## Publicação opcional

O job deploy só roda após a validação de um push em main com a variável de repositório `ENABLE_APP_HOSTING` igual a `true`. PRs e execuções manuais nunca publicam. A configuração não altera publicações automáticas já existentes no Firebase.

1. Confira se o backend do Firebase App Hosting no projeto `studio-7823404666-80752` está vinculado ao repositório correto. Se optar pelo Actions, desligue a publicação automática da branch no App Hosting para evitar duas entregas.
2. Configure o ambiente GitHub `production`, restrinja-o à main e defina revisores conforme necessário. Configure o Workload Identity Federation para confiar apenas neste repositório e na referência da main. Autorize a identidade a usar uma conta de serviço com permissão para criar rollouts no backend.
3. Defina as variáveis `GCP_WORKLOAD_IDENTITY_PROVIDER` (nome completo do provedor), `GCP_DEPLOY_SERVICE_ACCOUNT` (e-mail da conta) e `FIREBASE_BACKEND_ID` (ID do backend). Não armazene chaves de conta de serviço no repositório.
4. Confira [as regras e a migração](finance-p0.md) antes de habilitar a variável de repositório. O deploy solicita o rollout do SHA validado. Não publica regras nem executa migrações.
5. Acompanhe o rollout no console do App Hosting e confira login, metas e histórico. Se falhar, desative a variável e restaure uma versão compatível com os dados atuais no console. Revise o erro antes de reativar a entrega.
