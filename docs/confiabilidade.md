# Operações financeiras e publicação do P4

1. Faça backup e confira se integrações usam nome e e-mail do Firestore. O Firebase Auth passa a ser a fonte desses campos. Ao sincronizar o perfil, o aplicativo remove as cópias antigas. A troca de e-mail exige confirmação.
2. Publique manualmente o arquivo firestore.rules deste PR antes de liberar o aplicativo. Dados já migrados para centavos no P1 dispensam nova migração.
3. Atualize também as instalações PWA e abas abertas. Confira uma retirada e um estorno em ambiente de teste. Depois da primeira saída, evite voltar a uma versão que soma todos os lançamentos como aportes. Em caso de falha, suspenda as gravações e publique uma correção compatível com o histórico.

## Saldo e histórico

O saldo soma o valor inicial ao total líquido de movimentações. Uma retirada pode consumir o valor inicial. O total líquido pode ficar negativo, mas o saldo deve permanecer maior ou igual a zero. Um estorno desfaz integralmente um aporte uma única vez, exige motivo e saldo suficiente e mantém o original no histórico.

Metas arquivadas preservam o saldo guardado e saem do planejamento ativo. Reative a meta antes de movimentá-la.

## Reenvio

Se a resposta se perder, confira o histórico ou a lista de metas. Repita a operação pendente com os mesmos dados, conta e navegador. O identificador fica no armazenamento local até a confirmação. Limpar esse armazenamento ou mudar de dispositivo impede recuperar a tentativa. Após o sucesso, um novo envio igual representa outra operação.

## Histórico mensal

Em Histórico, selecione um mês e use Filtrar. Limpar volta à primeira página com todos os meses. Os limites seguem o fuso do navegador, incluindo o primeiro dia até o início do mês seguinte, exclusivo.

A página exibe até 20 lançamentos. Uma consulta adicional em tempo real busca os estornos pelo campo originalId dos aportes visíveis, inclusive fora do período. Isso adiciona leituras no Firestore. A ação de estornar aguarda confirmação do servidor. O estorno é contabilizado no mês em que foi lançado, sem alterar o valor do mês original.
