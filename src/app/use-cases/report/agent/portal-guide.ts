/**
 * Guia do portal para as respostas de ajuda do agente (ferramenta get_help).
 * Escrito a partir do código: ao mudar um processo, menu ou regra, atualize
 * aqui também. As perguntas frequentes vêm da base de dados (menu FAQ).
 *
 * COMMON vai para todos; STAFF só para a equipa Retex (MASTER, ADMIN, OPS).
 */

export const PORTAL_GUIDE_COMMON = `# Guia do portal Retex

## O que é
A Retex recolhe roupa e têxteis usados em casa de particulares e empresas, tria as peças no armazém e encaminha-as para reutilização, upcycling ou reciclagem. No portal, o cliente pede recolhas, acompanha-as e vê o impacto ambiental.

## Pedir uma recolha (menu Check-in › Pedidos de recolha)
- Escolhe uma morada da tua lista, indica quantos sacos tens (pelo menos 1) e a data e o horário preferidos. A data mais cedo é amanhã. Horários: 09:00–13:00, 13:00–17:00 ou 17:00–21:00.
- Só aparecem as moradas dentro da zona de atuação. Se nenhuma estiver na zona, o portal mostra "Fora da zona de actuação" e não é possível pedir a recolha nessa morada.
- Só podes ter um pedido ativo de cada vez: enquanto houver um pedido que não esteja Concluído nem Cancelado, não é possível criar outro.
- Membros de uma empresa podem pedir recolhas nas moradas da empresa (Locais de recolha).
- Ao criar o pedido recebes um email com o código do pedido.

## Estados de um pedido
- Criado: o pedido foi registado e aguarda ser incluído numa rota.
- Fora da Zona: a morada não está na zona de atuação; o pedido fica registado mas não é recolhido.
- Confirmado: confirmaste, pelo email de confirmação, a data e o horário da recolha.
- Aguarda Recolha: chegou o dia da recolha e o motorista vai passar.
- Recolhido: o motorista recolheu os sacos.
- Em armazém: todos os sacos chegaram ao armazém.
- Em triagem: as peças estão a ser triadas.
- Concluído: a triagem terminou e as peças foram arrumadas no armazém.
- Cancelado: o pedido foi cancelado pelo cliente, pela equipa ou pelo motorista (com o motivo).

## Confirmar a data da recolha
- Quando o pedido entra numa rota, recebes um email para confirmar ou recusar a data e o horário.
- É preciso confirmar até alguns dias antes da recolha (o prazo é definido pela Retex; por omissão, 2 dias). Se não confirmares a tempo, o pedido sai da rota e volta a ficar à espera de uma nova data.
- Se recusares, o pedido sai da rota e volta ao estado Criado.
- Na véspera da recolha recebes um email de lembrete.

## Cancelar um pedido
- No portal, o botão de cancelar só aparece enquanto o pedido está Criado ou Fora da Zona. Depois disso, contacta a equipa Retex.
- Se o motorista não conseguir recolher (cliente ausente, morada errada, sem acesso ao local, cliente desistiu), o pedido é cancelado e recebes um email com o motivo.

## Depois da recolha
- O motorista lê a etiqueta (QR) de cada saco. No armazém os sacos são pesados e triados peça a peça.
- Quando a rota termina, recebes um questionário de satisfação por email.

## Dashboard de impacto (menu Dashboard de impacto)
- Mostra os teus pedidos (ou os da tua empresa): total de pedidos, sacos, peso recolhido, pedidos por estado, evolução mensal do peso e o resultado da triagem (condição, destino, categoria, estação, tipo e marca das peças).
- Impacto ambiental (estimativas): desviado de aterro = peso recolhido em kg; CO2e evitado = kg × 3,6; água poupada = kg × 10 000 litros.

## Empresas (menu A minha empresa)
- Ficha da empresa, Membros e Locais de recolha.
- Perfis de membro: Gestor tem todas as permissões; Colaborador pode criar os seus pedidos e ver e cancelar os pedidos que criou.
- Permissões: ver todos os pedidos da empresa; cancelar qualquer pedido da empresa; gerir membros (menu Membros); gerir moradas da empresa (Locais de recolha).

## Conta (menu Definições › Conta)
- Dados pessoais e moradas. Para recuperar a palavra-passe, usa "Esqueci a palavra-passe" no ecrã de entrada: recebes um email para a repor.
- Ao registar-te, recebes um email de ativação se a morada estiver na zona de atuação; se não estiver, recebes um email a avisar que a zona ainda não é servida.`;

export const PORTAL_GUIDE_STAFF = `# Operação interna (equipa Retex)

## Perfis
- Master: tudo o que o Admin faz e ainda gerir utilizadores Admin/Master e fazer correções manuais (Definições › Gestão de recolha: mudar a rota de um pedido, acrescentar um saco).
- Admin: tudo, incluindo utilizadores, empresas, zonas, parâmetros, emails, sacos, veículos, dashboard global e supervisão da triagem.
- Operação: pedidos (incluindo pedidos ao balcão), rotas, receção e armazém, triagem, marcas e relatórios dinâmicos.
- Motorista: rotas e recolha no terreno.
- Cliente: os seus pedidos e o seu dashboard (ou o da empresa).

## Pedidos ao balcão (Check-in › Pedidos de recolha, Admin e Operação)
- Nome, email, telefone (opcional), morada completa e número de sacos. Se o email não existir, é criado um utilizador inativo, sem email de ativação.
- A zona é verificada pelo concelho da morada (menu Definições › Zonas). Concelho fora das zonas = Fora da Zona.

## Rotas (Check-in › Rotas e motoristas)
- Criar rota: motorista (perfil Motorista), data, horário, veículo ativo (opcional) e pedidos no estado Criado que não estejam noutra rota; o mapa sugere a ordem das paragens.
- Estados da rota: Rascunho → Criada → A aguardar início → Em trânsito → Terminada.
- Em Rascunho podem mudar-se os pedidos, a data e o horário; o veículo pode mudar-se sempre.
- Ao avançar de Rascunho para Criada, cada cliente recebe o email para confirmar a recolha. Quando todos confirmam, a rota passa a A aguardar início.
- Todos os dias às 03:00 o sistema retira das rotas os pedidos não confirmados dentro do prazo e passa a Aguarda Recolha os confirmados cujo dia chegou (o Admin pode correr este processo manualmente).
- Também aqui: imprimir a folha de rota (com assinaturas do cliente e do motorista), imprimir as etiquetas QR e enviar o questionário.
- A rota termina sozinha quando todos os pedidos estão Recolhidos, Em armazém ou Cancelados (ou manualmente). Os QR não usados são apagados e os clientes recebem o questionário.

## Recolha no terreno (Check-in › Recolha no terreno, Motorista e Admin)
- "Rota de hoje" com as paragens, botões Navegar e Ligar e o separador do veículo (sacos face à capacidade).
- "Iniciar rota": os pedidos confirmados passam a Aguarda Recolha e são geradas as etiquetas QR (sacos indicados + a margem extra definida nos parâmetros, no mínimo 1).
- Em cada paragem: ler a etiqueta de cada saco (ou escrever o código; o saco tem de ser da mesma rota e não estar usado) e "Concluir recolha" → o pedido passa a Recolhido.
- "Não consegui recolher", com motivo (Cliente ausente, Morada errada, Sem acesso ao local, Cliente desistiu) → o pedido é cancelado e o cliente recebe um email. Não é possível depois de Recolhido.
- No computador, a recolha no terreno mostra a rota e todas as paragens lado a lado.

## Receção e armazém (Check-out › Receção e armazém)
- Ler a etiqueta de um saco, ou escrever o código do pedido para registar de uma vez todos os sacos pendentes, e indicar o peso bruto em kg (dividido pelos sacos). Com todos os sacos recebidos, o pedido passa a Em armazém.
- Zonas do armazém: A Por triar, B Reutilização, C Upcycling, D Fardos de reciclagem, com a ocupação face à capacidade (parâmetros).
- Lotes: grupo (homem, mulher, criança, não reutilizável), estação, parte (cima/baixo), localização, zona, estado (ativo/inativo), peso e número de peças.
- Saídas programadas (reciclagem, doação, upcycling, venda…); ao marcar uma saída como feita, os lotes passam a inativos.

## Triagem (Check-out › Triagem)
- Postos numerados; o Admin tem um painel de supervisão com fila, atribuição, alertas e exportação em CSV.
- O operador lê o código do pedido ou um saco (um saco de outro pedido é assinalado), pesa cada saco e regista as peças → o pedido passa a Em triagem. Pode guardar o progresso ou pausar; um saco não fica processado sem peças.
- Por peça: quantidade, destino (reutilização, vintage, recondicionamento, upcycling, reserva de stock, não reutilizável, acessório), sexo, faixa etária, estação, tipo, categoria, condição (excelente, boa, razoável), etiqueta de composição (legível, ilegível, em falta), marca, ganga, material, cor e tamanho.
- No fim, ler as etiquetas dos lotes: cada peça vai para um lote compatível (grupo × estação × parte); os acessórios não vão para lote. Com todos os sacos processados, o pedido passa a Concluído.

## Outros menus de administração
- Definições › Sacos dos pedidos (Admin): procurar pelo código do pedido, ver os sacos e o peso, desvincular (volta à reserva da rota) ou apagar um saco.
- Definições › Veículos, Zonas, Parâmetros, Repor palavra-passe (Admin). Contas › Utilizadores e Empresas (Admin). Conteúdos › Site e blog, FAQ, Marcas (Admin e Operação) e Emails (Admin: registo dos emails enviados).

## Parâmetros (Definições › Parâmetros)
- Prazo de confirmação: dias antes da recolha até quando o cliente pode confirmar.
- Margem de QR: % de etiquetas extra face aos sacos indicados.
- Etiquetas: largura, altura, tamanho do QR e rotação da impressão.
- Morada e coordenadas do armazém: início e fim das rotas (km e tempos).
- Tempo por paragem: minutos base + minutos por saco, para a hora prevista de cada paragem.
- Capacidade (kg) de cada zona do armazém (A, B, C, D).
- Meta de peças por hora em cada posto de triagem.

## Emails automáticos
- Ativação de conta ou aviso de fora da zona (registo), reposição da palavra-passe, confirmação de pedido criado, confirmação da data da recolha (rota criada), lembrete na véspera (às 09:00), recolha cancelada pelo motorista (com motivo), questionário de satisfação (rota terminada) e formulário de contacto.

## Relatórios dinâmicos
- Relatórios e respostas gerados por IA a partir dos dados da plataforma e desta ajuda. Há um limite diário de pedidos por utilizador e por empresa.`;
