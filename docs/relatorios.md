# Relatórios e análise de metas

Abra **Minhas metas → Relatórios**. Selecione uma meta ou acompanhe todas juntas. A página consulta somente as movimentações do usuário autenticado entre o início do período e o início do próximo mês. O filtro por meta é local e reutiliza as leituras do período. Períodos longos com muitos aportes aumentam o volume de leituras do Firestore.

## Como interpretar

- O período inclui 3, 6 ou 12 meses completos mais o mês atual, no fuso horário do navegador.
- O total líquido desconta retiradas e estornos no mês do lançamento e inclui o mês parcial. A média e a frequência consideram todos os meses completos do período, inclusive meses zerados anteriores à criação da meta. Um intervalo menor pode ser mais representativo para metas recentes.
- O saldo restante usa o saldo consolidado histórico de cada meta. Um excedente em uma meta não quita outra. O plano divide o saldo restante pelo prazo escolhido e arredonda para cima em centavos. O último pagamento pode ser menor.
- A projeção usa suavização exponencial simples ajustada no dispositivo. O modelo escolhe entre pesos de 0,2, 0,4, 0,6 e 0,8 pelo menor erro absoluto acumulado ao prever cada mês a partir dos anteriores. Exige aportes em pelo menos dois meses encerrados e previsão positiva. O mês atual fica fora do ajuste. Meses encerrados com resultado negativo impedem a projeção.
- A simulação parte do próximo mês e supõe aportes futuros constantes, sem saques, juros ou inflação. Para todas as metas, supõe que a quantia futura vai para metas pendentes. Não há garantia de conclusão na data indicada.
- O CSV contém mês, quantidade e total em reais do filtro escolhido. A opção **Imprimir / PDF** usa a impressão do navegador. Os arquivos exportados podem conter dados privados.

## Análise opcional pelo Gemini

Cálculos, projeções, textos locais e exportações funcionam sem chave. Para habilitar a análise extra, configure no servidor uma chave restrita à API Gemini em `GEMINI_API_KEY` e um identificador de modelo disponível em `GEMINI_MODEL` (sem o prefixo models/). Use o gerenciador de segredos da hospedagem e reinicie a aplicação. Não use o prefixo NEXT_PUBLIC. A configuração é lida no servidor por requisição.

O usuário solicita a análise explicitamente. O servidor valida o token pelo Firebase Authentication do projeto e aceita apenas três categorias fechadas. O Gemini recebe frequência, tendência entre os últimos dois meses completos e estado de conclusão. O modelo não recebe nome, UID, token, títulos, datas ou quantias. A resposta é informativa e não participa de cálculos ou gravações. A API não armazena as respostas no banco. A consulta ao provedor pode ter custo e está sujeita à política de dados do serviço.

O limite de uma chamada por usuário por minuto é compartilhado entre instâncias por transação no Firestore. Configure também quotas no provedor antes de habilitar em produção. Se o serviço falhar, a orientação local permanece visível. Para desativar a integração, remova as variáveis e reinicie a aplicação.

## Verificação

`npm test` cobre os cálculos, a autenticação da rota e o contrato do Gemini com respostas simuladas. Depois do build e da instalação do Chromium, execute

```sh
npx --yes firebase-tools@14.22.0 emulators:exec --only auth,firestore --project demo-flux-p0 "npm run test:reports"
```

O teste inicia o Next.js na porta 3918 e usa contas e dados descartáveis nos emuladores locais. Não requer credenciais de produção.
