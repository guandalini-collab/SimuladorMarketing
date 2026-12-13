# Manual do Professor — Simula+

## Sobre este manual

Este manual foi escrito para que um professor que **nunca usou o Simula+** consiga, sozinho, ler este documento do início ao fim e sair sabendo configurar uma turma inteira, orientar a entrada dos alunos, conduzir todas as rodadas da simulação e interpretar os resultados — sem depender de treinamento presencial ou de qualquer outra pessoa. Ele está organizado na ordem em que as tarefas realmente acontecem: acesso ao sistema, criação da turma, entrada dos alunos na turma, formação das equipes, condução das rodadas (abertura, acompanhamento, encerramento), análise dos resultados e, por fim, as configurações e ferramentas administrativas que você usa com menor frequência.

A fundamentação teórica e acadêmica que embasa cada ferramenta do simulador — os autores de marketing e estratégia por trás de cada tela — está reunida no **Apêndice A**, ao final do documento, junto com a lista de referências bibliográficas no padrão ABNT (Apêndice C). Ela não é necessária para operar o sistema, mas é útil caso você queira conectar explicitamente, em sala de aula, o que o aluno faz na tela com a teoria que ele estuda.

Todas as afirmações deste manual foram verificadas diretamente no código-fonte do sistema em setembro de 2026. Onde alguma informação não pôde ser confirmada com segurança, isso é sinalizado explicitamente no texto, em vez de apresentada como certeza.

Este manual também está disponível dentro do próprio sistema: no Painel do Professor, o botão **Manual** (no canto superior direito) abre a versão em PDF deste mesmo documento a qualquer momento.

## 1. Visão Geral do Sistema

O Simula+ é uma plataforma educacional que simula um ambiente de negócios: equipes de estudantes competem em um mercado virtual, tomando decisões estratégicas de marketing ao longo de rodadas sucessivas. Ao final de cada rodada, o sistema calcula resultados financeiros e de mercado para cada equipe, com base nas decisões tomadas e nas condições de mercado configuradas.

Os papéis do sistema são dois: **professor** (que configura a turma, conduz as rodadas e avalia os resultados) e **aluno/equipe** (que toma as decisões de marketing dentro de uma equipe). Um professor pode conduzir múltiplas turmas simultaneamente, cada uma de forma independente.

### Objetivos pedagógicos

1. **Aplicação prática**: transformar teoria de marketing em decisões concretas, com consequências financeiras simuladas.
2. **Pensamento estratégico**: desenvolver a capacidade de diagnóstico, planejamento e execução coerente entre eles.
3. **Trabalho em equipe**: promover colaboração e negociação dentro de cada equipe.
4. **Análise de dados**: interpretar KPIs e métricas de desempenho ao longo de várias rodadas.

## 2. Antes de Começar: Acesso ao Sistema

O acesso de professor **não é autoautorizável** — diferentemente dos alunos, um professor não consegue simplesmente se cadastrar pela tela de login. Contas de professor são liberadas previamente por quem administra o sistema, por meio de uma lista de emails autorizados. Se você é um novo professor e ainda não tem acesso, entre em contato com o administrador do sistema na sua instituição para que seu email seja incluído nessa lista e sua conta seja criada; você receberá as instruções de primeiro acesso diretamente dele.

Depois de autorizado, o login do professor é feito na mesma tela de login do sistema (`www.simulamarketing.com.br`), com email e senha. Ao entrar, você cai diretamente no **Painel do Professor**.

Uma observação importante sobre os alunos, que evita um mal-entendido comum: **os alunos se cadastram sozinhos**, mas apenas com email institucional — o sistema aceita apenas emails terminados em `@aluno.iffarroupilha.edu.br` ou `@aluno.iffar.edu.br` (à data deste manual; se a sua instituição for diferente, confirme o domínio aceito com o administrador do sistema, pois ele é configurado no código do servidor). Qualquer outro email é recusado automaticamente no cadastro e também no login, com uma mensagem de erro — não fica pendente de aprovação, simplesmente não é aceito. Isso é relevante porque o menu **Aprovações**, que você verá no topo da tela, é um resquício de uma versão anterior do sistema: hoje, um cadastro de aluno com email aceito é **aprovado automaticamente**, na hora, sem qualquer ação sua. Na prática, você não precisa (e normalmente não vai encontrar nada para fazer) nessa tela. O texto de ajuda que aparece nela também está desatualizado — não leve em conta as instruções escritas lá.

![Tela de Aprovações: o texto "Como funciona?" cita o domínio @iffarroupilha.edu.br, diferente do domínio realmente aceito pelo sistema — outro sinal de que esse texto ficou desatualizado.](12-aprovacoes.jpg)

## 3. Passo a Passo: Criar uma Turma

1. No Painel do Professor, clique no botão **Nova Turma** (canto superior direito).
2. Preencha o formulário "Criar Nova Turma". A imagem abaixo numera cada campo do diálogo; a lista logo depois explica cada número:

![Diálogo "Criar Nova Turma" com cada campo numerado.](14-criar-turma-campos.jpg)

   1. **Nome da Turma** (obrigatório) — é o identificador que você e os alunos verão em toda a interface (ex.: "Marketing 2026-2"). É o único campo que precisa ser preenchido nesta tela. O sistema **não permite que você tenha duas turmas suas com o mesmo nome** (a comparação ignora maiúsculas/minúsculas e espaços nas pontas); se tentar, aparece um aviso pedindo para escolher outro nome. Essa restrição vale só entre turmas do mesmo professor — professores diferentes podem, sim, ter turmas com nomes iguais (por exemplo, duas turmas "Marketing 2026-1" de professores diferentes).
   2. **Número de Rodadas** — quantas rodadas a simulação terá ao todo. Valor padrão: 10 (pode variar de 1 a 52). Você pode alterar esse número depois, a qualquer momento, na aba "Aula" da turma.
   3. **Setor de Mercado** — o setor econômico simulado (ver lista completa no Apêndice B). Pode ser deixado em branco e definido depois.
   4. **Tipo de Comércio** — B2C, B2B ou Híbrido. Pode ser deixado em branco e definido depois.
   5. **Orçamento Padrão (R$)** — orçamento inicial de cada equipe. Valor padrão: R$ 100.000,00. Vale para a rodada de teste e para turmas que já estavam em andamento no motor anterior; a partir da Rodada 1, o motor de mercado competitivo calcula a verba pelo setor (Seção 10.2).
   6. **Nível de Concorrência** — Baixa, Média ou Alta. Pode ser deixado em branco e definido depois.
   7. **Criar Turma** — botão que confirma a criação. Fica habilitado quando o Nome da Turma e o Curso da turma estão preenchidos; os demais campos podem ficar em branco.

   **Curso da turma** (obrigatório) — **Administração** ou **Técnico em Administração**. O curso aparece no termo de ciência que o aluno assina no primeiro acesso ("devidamente matriculado(a) na disciplina acima identificada do curso de Administração" ou "do curso Técnico em Administração").
3. Clique em **Criar Turma** (campo 7 na imagem acima).

:::alerta Ponto de atenção
Como só o Nome da Turma e o Curso são obrigatórios, é possível criar uma turma preenchendo apenas esses dois campos e clicando em Criar. O sistema permite — mas ao tentar iniciar a primeira rodada, ele vai avisar (sem bloquear) que a configuração de mercado (setor, nível de concorrência, estrutura de mercado) e o orçamento ainda não foram preenchidos.

O recomendado é, logo depois de criar a turma, preencher a configuração completa de mercado antes de iniciar a Rodada 1 (ver Seção 4).
:::

### 3.1 Completar a configuração de mercado

Depois de criar a turma, selecione-a no seletor de turma (barra logo abaixo do topo da tela) e vá até a aba **Configurar** → seção **Configuração de Mercado** → botão **Abrir Configurações de Mercado**. Esse painel reúne todos os parâmetros de mercado da turma, incluindo alguns que não aparecem na tela de criação:

- **Curso da turma** — pode ser corrigido a qualquer momento; vale para os termos assinados depois da mudança (os já assinados guardam o texto que o aluno aceitou). Turmas criadas antes deste campo usam Administração.
- **Setor** e **Tipo de Comércio** (os mesmos da criação, editáveis a qualquer momento)
- **Orçamento Padrão (R$)**
- **Nível de Concorrência**
- **Número de Concorrentes** — quantas empresas concorrentes o mercado simulado tem
- **Estrutura de Mercado** — Monopólio, Oligopólio, Concorrência Monopolística, Concorrência Perfeita ou Fragmentado (esse campo já se chamou "Concentração de Mercado" na interface; o nome foi corrigido, mas o valor salvo internamente continua com o nome antigo — isso não afeta seu uso)
- **Força dos Concorrentes** — Fraca, Média, Forte ou Muito Forte
- **Tamanho do Mercado (R$)**, **Crescimento (% ao ano)** e **Consumidores Potenciais** — no quadro **Dados reais do setor**, que mostra os números de referência do setor escolhido com a fonte e o ano (por exemplo, Abinee para Eletrônicos ou Abit para Moda). O botão **Preencher com dados reais do setor** copia esses números para os três campos; você pode ajustá-los depois. Quando o número é uma estimativa (por exemplo, a graduação privada em Educação), isso aparece escrito ao lado.

Uma turma nova já nasce com esses três campos preenchidos pelos dados do setor escolhido na criação. Em turmas antigas, use o botão para preenchê-los. Os alunos veem os mesmos números, com as fontes, na tela Análise de Mercado.

![Diálogo Configurações de Mercado (imagem anterior à inclusão do quadro Dados reais do setor).](02-config-mercado.jpg)

Clique em **Salvar** ao terminar. Essas configurações valem para toda a turma (não são por rodada) e podem ser revisadas a qualquer momento, inclusive com a simulação já em andamento.

## 4. Passo a Passo: Entrada dos Alunos na Turma

**O próprio aluno escolhe a turma.** Você só precisa dizer aos alunos qual é o nome da turma que eles devem escolher. Não há matrícula nem aprovação a fazer.

O caminho do aluno é este:

1. Ele acessa `www.simulamarketing.com.br` e se cadastra com o email institucional. O cadastro é aceito na hora.
2. No primeiro acesso, passa pela Rodada 0 (Seção 6).
3. No Dashboard, vê a lista de turmas, com o nome do professor de cada uma, seleciona a que você indicou e clica em **Entrar na turma**.
4. Em seguida, entra em uma equipe da turma ou cria a sua (Seção 5).

Se o aluno escolher a turma errada, ele mesmo pode trocar (**Trocar de turma**), enquanto ainda não estiver em uma equipe. Depois de entrar em uma equipe, a turma fica fixa para ele; se for preciso corrigir, use a aba **Alunos** (remover da turma) e peça que ele escolha de novo.

Dica: dê à turma um nome fácil de reconhecer na lista (por exemplo, curso, ano e turma), porque o aluno vê todas as turmas cadastradas no sistema.

### Opcional — você cadastra ou inclui o aluno

Os caminhos antigos continuam disponíveis, para casos especiais (por exemplo, um aluno com dificuldade de acesso):

- **Cadastrar Aluno** (aba **Alunos** ou **Equipes**): preencha **Nome Completo**, **Email** e **Senha Inicial** (aqui vale qualquer email, inclusive um não institucional, pois a restrição de domínio vale só para o autocadastro). Em **Matricular na Turma**, escolha a turma ou deixe "Não matricular ainda". O aluno já pode entrar com o email e a senha que você definiu.
![Diálogo Cadastrar Novo Aluno.](03-cadastrar-aluno.jpg)
- **Adicionar** (aba **Alunos**, card **Alunos Matriculados**): inclui na turma um aluno que já tem conta e ainda não escolheu turma.

**Observação sobre a tela de Aprovações**: como explicado na Seção 2, você não precisa aprovar nada — qualquer aluno cadastrado já está com status aprovado.

## 5. As Equipes São Formadas Pelos Alunos, Não Por Você

![Aba Equipes, com uma equipe já formada pelos alunos (imagem anterior à criação da aba Alunos).](04-equipes-tab.jpg)

![Antes de qualquer equipe existir, a aba Aula mostra "Turma sem equipes" e um atalho para os alunos criarem a primeira.](05-aula-sem-equipes.jpg)

Depois de escolher a turma, o aluno passa a ver, na primeira tela do seu painel, a opção de **criar uma nova equipe** ou **entrar em uma equipe já existente** daquela turma. A formação de equipes é feita pelos próprios alunos — não existe, na interface do professor, nenhum botão para criar uma equipe em nome deles. **Criar a equipe não torna o aluno líder**: a equipe nasce sem líder e os membros o escolhem em consenso, pelo botão **Definir como Líder**, no Dashboard deles (qualquer membro pode usá-lo, também para trocar o líder depois). Só o líder grava: a Identidade da Empresa (nome, slogan, logomarca e público-alvo dos produtos), a Segmentação de Mercado e as demais ferramentas, e as decisões do Mix de Marketing; os outros membros veem essas telas em modo de visualização. Enquanto a equipe não tiver líder, ninguém consegue gravar nem enviar, e o card da equipe no seu painel mostra **Sem líder escolhido**. Se você remover o líder da equipe, ela volta a ficar sem líder.

**O aluno não sai da equipe.** Depois de entrar em uma equipe, o aluno permanece nela até o fim do jogo: não há botão para sair nem para trocar de equipe, e a tela de escolha avisa isso em destaque. Só você pode remover um aluno (aba **Alunos**).

**Tamanho das equipes: 3 alunos (turmas criadas a partir de 13/12/2026).** Equipe de 4 alunos ou de 1 aluno sozinho só com a sua autorização, dada equipe por equipe. Nas turmas criadas antes, continuam valendo de 3 a 5 alunos, sem autorização.

- **Autorizar outro tamanho:** na aba **Equipes**, cartão **Tamanho das equipes**, clique em **Autorizar 4 alunos** ou **Autorizar 1 aluno** ao lado da equipe. Pode haver mais de uma equipe de 4. Com a autorização de 4, a equipe pode ter 3 ou 4 alunos; com a de 1, pode ter 1 ou 3. Equipe de 2 alunos não é aceita. **Retirar autorização** devolve a equipe ao padrão.
- **Equipe completa:** a equipe que chegou ao máximo aparece para os alunos como **Equipe completa**, e o sistema recusa a entrada de mais um (também quando é você quem adiciona).
- **Quando a turma não é múltipla de 3:** se sobra 1 aluno, uma equipe de 4 resolve; se sobram 2, duas equipes de 4 resolvem.
- **Trava da abertura:** enquanto **alguma** equipe da turma estiver fora do tamanho, **nenhuma rodada abre** — nem pelo botão **Iniciar Rodada**, nem pelo agendamento. O jogo fica parado para todas as equipes. Ao tentar abrir, o sistema mostra quais equipes estão fora do tamanho; a equipe vê o aviso **Equipe fora do tamanho** no Dashboard.
- **Rodada agendada:** se o horário de abertura chegar com alguma equipe fora do tamanho, a rodada espera e abre sozinha no primeiro minuto em que todas estiverem no tamanho, desde que antes do horário de fechamento. Depois do fechamento, ela não abre mais e precisa ser reagendada.
- **Rodada já aberta:** segue normalmente até o fim, mesmo que uma equipe saia do tamanho (por exemplo, se você remover um aluno). A trava vale para a abertura da rodada seguinte.
- **Rodada de teste:** a mesma regra vale para ela.

O que você, professor, pode fazer sobre as equipes, na aba **Equipes** de cada turma:

![Aba Equipes completa (imagem anterior à criação da aba Alunos; a lista de matriculados agora fica nessa aba).](16-equipes-completo.jpg)

1. **Cadastrar Aluno** — cria a conta do aluno diretamente (opcional, Seção 4), já com senha definida por você.
2. **Card da equipe** — clique para expandir e ver detalhes; o ícone de adicionar membro (ao lado do card) matricula um aluno já cadastrado na turma dentro dessa equipe.
3. **Adicionar** (na aba **Alunos**, card "Alunos Matriculados") — inclui na turma um aluno que já tem conta no sistema e ainda não escolheu turma (opcional; normalmente o próprio aluno escolhe).
4. **Orçamento (R$) da equipe** — campo editável, na tabela "Orçamentos das Equipes": permite ajustar manualmente o orçamento de uma equipe específica, sem alterar o Orçamento Padrão da turma (útil para corrigir um caso pontual, por exemplo).
5. **Ícone de lixeira** — exclui a equipe (ação irreversível; os alunos que eram membros dela ficam sem equipe, mas continuam matriculados na turma).

O que você, professor, pode fazer sobre as equipes, na aba **Equipes** de cada turma:

- **Adicionar um membro** a uma equipe já formada (ícone de adicionar membro no card da equipe, informando o email do aluno já matriculado na turma).
- **Remover um membro** de uma equipe.
- **Ajustar o orçamento** de uma equipe específica, na tabela "Orçamentos das Equipes" (marcador 4 acima).
- **Ver as decisões** já tomadas por uma equipe (produtos, mix de marketing, análises estratégicas).
- **Corrigir a identidade da empresa** (ícone de prédio no card da equipe): para os alunos, nome e slogan ficam definitivos depois de salvos, e a logomarca depois do primeiro envio; só você pode alterá-los ou remover a logomarca.
- Acompanhar quantos alunos estão matriculados e quantos ainda estão sem equipe: a aba Equipes mostra um resumo, e a aba **Alunos** traz a lista completa.

### 5.0 Funções da rodada (turmas criadas a partir de 13/12/2026)

Em cada rodada, o líder distribui as cinco partes da análise entre os membros da equipe: **Análise SWOT, 5 Forças de Porter, Análise PESTEL, Segmentação de mercado e Posicionamento dos produtos**. A distribuição fica no topo da tela **Ferramentas Estratégicas**.

- **Cada membro recebe pelo menos uma parte**; o líder também recebe. O sistema não aceita a distribuição enquanto houver parte sem responsável ou membro sem parte.
- **Só o responsável grava a sua parte.** Os demais membros veem a parte, mas não a alteram. Enquanto o líder não distribui as funções, ninguém grava as partes.
- **As funções ficam fixas até o fim da rodada.** Na rodada seguinte, o líder distribui de novo e pode trocar as funções. A única exceção: se o responsável sair da equipe, o líder redistribui a parte dele.
- **A equipe só envia a decisão da rodada depois que todas as partes forem entregues nesta rodada**, cada uma gravada pelo seu responsável. Uma análise que veio da rodada anterior não conta como entregue: o responsável precisa gravá-la de novo. Se um membro não entregar a parte dele, a equipe não envia a decisão.
- **O que fica registrado:** quem é o responsável por cada parte e a data e a hora da entrega. A tela Ferramentas Estratégicas mostra a situação de cada parte (Entregue ou Pendente) a todos os membros; você a vê pelo **Ver como equipe**.
- **Equipe de um aluno só:** ele recebe todas as partes, sem precisar distribuir.
- Nas turmas criadas antes de 13/12/2026, continua valendo a regra anterior: só o líder grava as análises.

### 5.1 A aba Alunos

A aba **Alunos** (entre Equipes e Analisar) reúne os alunos da turma (os que a escolheram e os incluídos por você), **agrupados por equipe**, numa tabela com as colunas **Equipe** (nome e número de alunos, destacado em vermelho quando fora do tamanho), **Alunos na equipe** (com a marca "líder"), **Nome de login** (o e-mail com que o aluno entra) e **Ações** (redefinir senha e remover da turma). Os alunos ainda sem equipe aparecem no fim, no grupo **Sem equipe**. A tabela se atualiza sozinha a cada 30 segundos. Quando há alunos sem equipe, a aba mostra um número ao lado do nome. É também nela que ficam o botão **Cadastrar Aluno** e o campo para matricular um aluno já cadastrado.

Se, ao iniciar uma rodada, existir alguma equipe fora do tamanho (inclusive uma equipe vazia), o sistema **não abre** a rodada — confira a aba Alunos antes de abrir cada rodada, especialmente a primeira.

## 6. Entendendo a "Rodada 0": o tutorial do aluno

Antes de participar da Rodada 1, cada aluno passa por um tutorial interno de boas-vindas, dividido em 6 seções (boas-vindas, como funcionam as rodadas, mix de marketing, ferramentas estratégicas, eventos e resultados, e regras de equipe). O sistema exige um tempo mínimo de leitura de 50 segundos por seção antes de liberar a seção seguinte — é uma trava de tempo, não de conteúdo, pensada para evitar que o aluno pule direto para o final sem ler.

Isso costuma aparecer, informalmente, como "Rodada 0" — mas é importante que fique claro: **não é uma rodada de verdade**. Ela não existe como registro no banco de dados da turma, não conta para o número de rodadas configurado, não aparece no seu painel de professor em nenhum momento, e não afeta a numeração das rodadas reais (a Rodada 1 é sempre a primeira rodada de fato). É inteiramente uma etapa do lado do aluno, e você não precisa fazer nada em relação a ela — apenas saber que, quando um aluno recém-cadastrado entra pela primeira vez, é por esse tutorial que ele vai passar antes de ver a tela normal de decisões.

## 7. Passo a Passo: Iniciar a Rodada 1

Com a turma criada, o mercado configurado (Seção 3.1) e **todas as equipes no tamanho certo** (Seção 5), você está pronto para abrir a primeira rodada. Isso é feito na aba **Aula** da turma.

1. Selecione a turma no seletor do topo.
2. Na aba **Aula**, confira o painel **Gerenciamento de Rodadas**. Antes de haver qualquer rodada ativa, ele mostra um seletor de **"Produtos por equipe na próxima rodada"** — defina quantos produtos cada equipe vai poder cadastrar e decidir nesta rodada.
3. Clique em **Iniciar Rodada**.
4. A rodada abre na hora e o sistema pede o **fechamento** (horário de Brasília). Em todas as rodadas que valem nota, inclusive a **Rodada 1**, você informa só o horário de fechamento de hoje; a sugestão é 2 horas a partir de agora. Se marcar **Rodada de teste**, escolhe também o dia de fechamento (sugestão: próximo domingo às 23h59). Confirme em **Iniciar rodada**.
5. Se alguma equipe estiver fora do tamanho (inclusive uma equipe vazia), o sistema **recusa** a abertura e diz quais equipes estão fora do tamanho. Se houver algum outro ponto de atenção — configuração de mercado incompleta (setor, tipo de comércio, nível de concorrência, estrutura de mercado, tamanho do mercado, consumidores potenciais, crescimento ou número de concorrentes) ou orçamento padrão em R$ 0 — o sistema mostra um aviso listando exatamente o que falta, mas **não bloqueia o início da rodada**: você pode prosseguir mesmo assim, se for uma decisão intencional (por exemplo, uma turma de teste). Se não houver nenhum ponto de atenção, o aviso não aparece e você vai direto ao calendário do passo 4.

![Painel Gerenciamento de Rodadas, pronto para iniciar a primeira rodada.](06-iniciar-rodada.jpg)

A partir daqui, a Rodada 1 fica ativa e as equipes já podem tomar decisões.

### 7.1 Um detalhe importante sobre rodadas futuras pré-adicionadas

No mesmo painel de **Gerenciamento de Rodadas**, existe um botão **Adicionar** que cria uma rodada extra já travada ("bloqueada"), ao final da lista — útil quando você quer garantir o número total de rodadas com antecedência.

![Painel Gerenciamento de Rodadas: seletor de produtos, total de rodadas e os botões Adicionar/Remover Última.](15-adicionar-rodadas.jpg)

1. **Produtos por equipe na próxima rodada** — vale apenas para o botão **Iniciar Rodada** (canto 3 do passo a passo da Seção 7).
2. **Total de Rodadas** — quantas rodadas a turma terá ao todo (de 1 a 52, o equivalente a um ano de rodadas semanais); editável a qualquer momento.
3. **Adicionar** — cria uma rodada extra já travada, ao final da lista.
4. **Remover Última** — exclui a última rodada da lista (só funciona se ela ainda não tiver sido iniciada).

:::alerta Atenção — quantidade de produtos fica travada
Uma rodada criada pelo botão **Adicionar** (marcador 3) sempre nasce configurada para **1 produto por equipe**, independentemente do que estiver selecionado no seletor "Produtos por equipe na próxima rodada" (marcador 1) — esse seletor só vale para o botão **Iniciar Rodada**, não para o **Adicionar**.

Se você usa rodadas agendadas (Seção 10) e a rodada foi criada pelo botão "Adicionar", ela vai abrir automaticamente com 1 produto por equipe. Se, em vez de esperar o agendamento, você abrir essa mesma rodada pelo botão **Iniciar Rodada**, vale o seletor de produtos.

Uma vez que a rodada é criada/iniciada, a quantidade de produtos por equipe fica travada: não existe nenhuma forma de alterá-la depois — só é possível definir a configuração para a próxima rodada. Escolher esse número corretamente, no momento certo, é uma decisão do professor: na dúvida, prefira sempre iniciar as rodadas manualmente pelo botão **Iniciar Rodada**, que respeita o seletor de quantidade de produtos, e confira o valor antes de clicar.
:::

## 8. Durante uma Rodada Ativa

Cada rodada corresponde a **uma semana** real do calendário. Enquanto a rodada está ativa, cada equipe segue um **percurso obrigatório**, na ordem do menu do aluno; cada etapa só abre depois que a anterior foi concluída:

1. **Relatório gerencial e resultados da rodada anterior** — leitura; a equipe confirma com o botão **Li e entendi**.
2. **Simula+ News e Análise de Mercado** — leitura dos eventos da semana, do Boletim da semana e da Conjuntura Brasil; confirmação com **Li e entendi**.
3. **Ferramentas Estratégicas** — SWOT, 5 Forças de Porter, Matriz BCG e PESTEL são obrigatórias. A **Segmentação de Mercado** não bloqueia o avanço, mas conta na pontuação de Alinhamento Estratégico (Seção 11.2); vale reforçar isso em sala.
4. **Identidade da Empresa** — nome, slogan e logomarca, definitivos para os alunos depois de salvos (só o professor corrige; Seção 5).
5. **Mix de Marketing** — as decisões da rodada; o envio final é recusado enquanto houver etapa pendente.

Os itens do grupo **Consulta** (Fechamento anual, Insights de Mercado, Orçamento, Manual do Aluno, Guia de Mídias e Meu Perfil) ficam sempre livres.

**O que o sistema faz sozinho.** Na **preparação** (180 minutos antes da abertura) e na **abertura** de cada rodada: entrega as **análises estratégicas prontas** da rodada (Seção 10.3); gera de 2 a 4 eventos de mercado com IA, se a geração automática estiver ligada e a rodada ainda não tiver eventos; e publica o **Boletim da semana** (demanda e sensibilidade a preço). No motor competitivo, ele vale para todas as empresas do mercado (demanda × 0,9/1,0/1,1 e elasticidade × 1,2/1,0/0,85); na rodada de teste, que usa o motor anterior, aplica o ajuste individual de até 12% na receita. No **encerramento**, o sistema deixou de gerar o Feedback Inteligente (desde 17/11/2026): em seu lugar, cada aluno baixa o relatório gerencial da rodada (Seção 11.8).

**Conjuntura real.** A IA usa, na PESTEL, nos eventos e no boletim, os **indicadores oficiais** (IPCA, PIB e desemprego direto do IBGE — o desemprego é a taxa de desocupação da PNAD Contínua, em trimestre móvel; Selic, dólar e confiança do consumidor do Banco Central; todos atualizados automaticamente) e o texto **Conjuntura Brasil** (fatos econômicos e políticos atuais, com data e fonte; Seção 12). Os alunos veem o mesmo conteúdo na aba Economia e Política da Análise de Mercado. A IA é instruída a não escrever números que não estejam nesses indicadores ou no texto da Conjuntura, e o boletim e os eventos são apresentados como cenário simulado da semana, não como dado oficial (o boletim deixou de mostrar "confiança do consumidor" e "preços do setor", que eram números sem fonte). Nomes e slogans das equipes entram nas instruções da IA apenas como dados, com tamanho limitado, para que um texto digitado por uma equipe não altere as análises da turma.

**Tela de decisões dos alunos.** O preço de cada produto **começa em branco** em toda rodada e é obrigatório: sem ele, o envio é recusado. O envio só é aceito com preço entre **0,2 e 5 vezes** o preço médio de referência da categoria, para barrar erros de digitação (por exemplo, "2.557" no lugar de "25,57"), que no mercado compartilhado afetariam a turma inteira; entre 0,5 e 2 vezes não há aviso, e fora dessa faixa a janela de confirmação pede ao aluno que confira o valor. Depois de enviada, a decisão de um produto não pode mais ser alterada naquela rodada, nem por rascunho. Os valores investidos em cada mídia precisam ser números maiores ou iguais a zero. A tela não traz mais os cartões de “Orientações Estratégicas” gerados pela IA nem textos de recomendação; mostra apenas dados de mercado com fonte (preço médio de referência da categoria, margens do setor e investimento típico em marketing). A equipe decide e descobre as consequências nos resultados.

**Sem dicas aos alunos.** O sistema não diz aos alunos o que fazer. O relatório gerencial da rodada (Seção 11.8) mostra só fatos e contas, sem sugestões de ação; os cartões "Feedback da Rodada" e "Feedback da IA" saíram da tela Análises do aluno; o cartão de Recomendações Estratégicas saiu da tela Insights de Mercado; e a linha "Análise de Tendência" dos eventos descreve os efeitos sobre o mercado, sem recomendar decisões. As recomendações por P do feedback determinístico continuam visíveis só para você, na aba Analisar. Na tela Análise de Mercado também saíram os blocos "Implicações Estratégicas" e "Impactos nas Decisões de Marketing"; na tela Insights de Mercado saíram as "metas de referência" fixas (a única comparação que ficou é com a margem média real do setor).

**Telas do aluno sempre atualizadas.** As telas do aluno se atualizam sozinhas a cada minuto e quando ele volta para a aba do navegador: quando você abre ou encerra uma rodada, os alunos veem a mudança sem recarregar a página. Ao clicar em Sair, o navegador apaga os dados da equipe, para o próximo aluno do laboratório não vê-los. Se uma tela falhar ao carregar, aparece uma mensagem com o botão "Recarregar a página", em vez de uma tela em branco.

Durante a rodada, você tem três ferramentas à disposição na aba **Aula**, seção **Eventos de Mercado**:

1. **Criar Manual** — você mesmo escreve um evento (tipo, severidade, título, descrição e impacto esperado) e aplica a uma rodada específica.
2. **Gerar com IA** — você escolhe uma quantidade e a IA gera eventos contextualizados para a turma, com base no setor configurado, nos indicadores oficiais (IBGE e Banco Central) e na Conjuntura Brasil.
3. **Geração automática** — um interruptor liga/desliga a criação automática de 2 a 4 eventos com IA na abertura de cada rodada (quando a rodada ainda não tem eventos), além dos que você cria manualmente ou por IA.

Os dois primeiros botões (Criar Manual e Gerar com IA) só ficam habilitados quando já existe ao menos uma rodada ativa ou concluída na turma — ou seja, **você não consegue criar eventos de mercado antes de iniciar a primeira rodada**.

![Painel de acompanhamento da rodada, com os dados econômicos do momento e o aviso de que nenhuma decisão foi enviada ainda.](07-durante-rodada.jpg)

Ao longo da rodada, acompanhe na aba **Aula** quantas equipes já enviaram suas decisões — o número aparece diretamente ali, e a própria aba mostra um indicador (um número em destaque) quando há equipes com decisões pendentes. Isso é só um indicador visual: nada no sistema te impede de encerrar a rodada mesmo com equipes pendentes, o que nos leva ao ponto mais importante desta seção.

![Cabeçalho e painel "Situação da Aula" com a Rodada 1 ativa: contador de submissões, botão Acompanhar Submissões e os dois pontos onde se encerra a rodada.](18-rodada-ativa.jpg)

1. **Encerrar** (canto superior direito, ao lado do nome da turma) — atalho rápido para encerrar a rodada ativa a partir de qualquer aba.
2. **"0 de 1 equipes enviaram"** — contador de quantas equipes já enviaram as decisões desta rodada, atualizado em tempo real.
3. **Acompanhar Submissões** — abre o detalhamento de quais equipes específicas já enviaram e quais ainda faltam.
4. **Encerrar Rodada** — o mesmo botão do marcador 1, disponível também dentro do card "Rodadas da Turma".

## 9. Passo a Passo: Encerrar uma Rodada

Na aba **Aula**, com a rodada ativa, clique em **Encerrar Rodada** (marcadores 1 ou 4 na imagem acima). O sistema pede confirmação e mostra quantas equipes, e quais, ainda não enviaram a decisão (essas ficam com nota 0 na rodada). Ao confirmar, ele calcula todos os resultados e KPIs daquela rodada para todas as equipes, com base nas decisões enviadas, e atualiza a tela inteira (notas, resultados e relatórios). Se o encerramento falhar, aparece uma mensagem de erro.

:::alerta Atenção — este é o ponto mais importante deste manual
Se uma equipe **não enviou nenhuma decisão** na rodada, o sistema **não cria nenhum registro de resultado para ela** ao encerrar — ela fica de fora do processamento daquela rodada e recebe nota 0 nela. A janela de confirmação do encerramento lista essas equipes, mas não impede o encerramento.

Antes de clicar em Encerrar Rodada, confira manualmente na aba Aula se todas as equipes que deveriam participar já enviaram suas decisões — essa conferência é uma decisão e responsabilidade do professor, feita no momento do encerramento. Se uma equipe ficou de fora por engano, a forma de corrigir depois é reabrir a rodada e reprocessá-la — mais trabalhoso do que simplesmente conferir antes.
:::

**Se o encerramento falhar no meio** (por exemplo, por uma queda de conexão com o banco de dados), a rodada volta a ficar aberta e pode ser encerrada de novo. Na nova tentativa, o sistema desfaz o que a tentativa anterior chegou a gravar e recalcula o mercado com todas as equipes; nenhuma equipe é tratada como "não enviou" por causa da falha.

**Turma sem setor:** o sistema não abre nem agenda rodada de uma turma sem setor definido, porque sem setor não há produtos nem mercado. A mensagem pede para definir o setor em Configurar → Configuração de Mercado.

Depois de encerrada, uma rodada não pode ser reaberta pela mesma tela com um clique simples de "desfazer" — trate o encerramento como uma ação que vale a pena confirmar visualmente antes de executar.

## 10. Rodadas Seguintes e Agendamento

Repita o ciclo: abra a próxima rodada (Seção 7), acompanhe eventos e submissões (Seção 8), encerre conferindo as equipes pendentes (Seção 9). Uma diferença em relação à Rodada 1 vale menção:

- A partir da Rodada 2, a **Segmentação de Mercado** de cada equipe é copiada automaticamente da rodada anterior e pode ser editada. SWOT, 5 Forças, BCG e PESTEL são refeitas pelo sistema a cada rodada, com os resultados da rodada anterior (Seção 10.3). Em turmas que já estavam em andamento no motor anterior, as cinco análises continuam como antes: copiadas da rodada anterior e editáveis pela equipe.

Você pode ajustar o número total de rodadas da turma a qualquer momento na aba **Aula**, no campo **Total de Rodadas** (de 1 a 52; não pode ser menor que a rodada atual). Também é possível remover a última rodada da lista, mas só se ela ainda estiver bloqueada (não iniciada) e sem nenhum dado associado — o botão **Remover Última** fica desabilitado automaticamente quando isso não é possível, e explica o motivo ao passar o mouse.

### Rodadas semanais: datas de abertura e fechamento

Cada rodada corresponde a **uma semana real do calendário**: uma aula em 21/12 simula a semana do Natal, por exemplo.

Para definir as datas, crie as rodadas com o botão **Adicionar** (Seção 7.1) e, no card de cada rodada, clique em **Definir datas**. Abre um calendário e dois campos de horário, sempre no **horário oficial de Brasília** (UTC-3), qualquer que seja o fuso do dispositivo de cada aluno:

| Rodada | No calendário você escolhe | Horário de abertura | Horário de fechamento |
|---|---|---|---|
| **Rodada de teste** | o dia de abertura e o dia de fechamento (pode durar vários dias) | você informa | sugerido 23h59 do dia de fechamento |
| **Todas as rodadas que valem nota, inclusive a Rodada 1** | só o dia da aula | o da aula (você informa) | sugerido **2 horas depois da abertura**, editável |

- **Horário da aula variável:** o horário de abertura vem preenchido com o da rodada anterior (ou 20h50, se for a primeira) e pode ser mudado a cada rodada. Exemplo: abertura às 19h → fechamento sugerido às 21h.
- **Fechamento editável:** se a aula tiver outra duração, mude o horário de fechamento. Exemplo: abertura às 20h50, fechamento às 22h30. Depois que você altera o fechamento, ele não acompanha mais a abertura.
- **Regra única (out/2026):** desde a Rodada 1, a decisão é tomada durante a aula. A semana para conhecer o sistema, ler os manuais e treinar é a **rodada de teste**, que não vale nota.

A **semana simulada** é a semana de segunda a domingo que contém o dia de abertura: uma aula em 26/10/2026 simula a semana de 26/10 a 01/11/2026. O card da rodada mostra essa semana com o rótulo **Semana simulada no jogo** (por exemplo, "Semana simulada no jogo: 09 a 15/11/2026"); ele indica o período que a rodada representa no mercado, e não o período em que a rodada fica aberta, que é o dia e os horários escolhidos no calendário.

**Produtos nesta rodada:** o diálogo de datas tem o campo **Produtos nesta rodada** (de 1 até o número de produtos do setor). A rodada abre com essa quantidade de produtos, inclusive quando é aberta pelo agendamento. Uma rodada nova criada com **Adicionar** já vem com a quantidade da rodada anterior.

**Preparação 180 minutos antes:** a IA gera os eventos de mercado, o boletim e as análises da rodada sempre 180 minutos antes do horário de abertura — às 17h50 para uma abertura às 20h50, ou às 16h para uma abertura às 19h. O diálogo mostra esse horário. A antecedência serve para o professor conferir o conteúdo gerado e, se houver erro, corrigi-lo antes da abertura. Até a abertura, os alunos não veem nada do que foi gerado: o jornal, o Boletim da semana e as análises prontas só aparecem para eles quando a rodada abre. Para conferir antes da abertura: o Boletim da semana e as análises prontas, pelo botão **Ver como equipe** (Seção 11.7); os eventos, na seção **Eventos de Mercado** da aba **Aula**.

Com as datas salvas, o sistema abre e encerra a rodada sozinho, sem que você precise clicar em Iniciar Rodada ou Encerrar Rodada. O alerta da Seção 9 continua valendo: o encerramento automático não verifica se todas as equipes enviaram algo.

- **Férias, recessos e feriados:** não há geração automática de semanas. Você escolhe as datas rodada a rodada e pode pular as semanas sem aula ou adiantar uma rodada. Semana sem rodada não entra na nota. Para um **sábado letivo de reposição**, basta marcar a rodada no sábado, com o horário da aula.
- **Feriados nacionais no calendário:** aparecem sublinhados em laranja. Se você escolher um deles, o diálogo avisa (por exemplo, "02/11/2026 é feriado nacional (Finados)"), mas não bloqueia. Entram os feriados nacionais fixos, a Sexta-feira Santa e os pontos facultativos nacionais de Carnaval e Corpus Christi. Feriados estaduais, municipais e recessos da instituição o sistema não conhece: nesses dias, simplesmente não marque rodada.
- **Semanas ocupadas:** no calendário, os dias que já pertencem a outra rodada da turma aparecem desabilitados, e o sistema recusa datas que se sobreponham.
- **Rodada em andamento:** o botão passa a se chamar **Alterar fechamento** e permite mudar o dia e o **horário** do fechamento, por exemplo para 22h45 se a aula atrasar. O horário precisa ser futuro.
- **Remover datas:** numa rodada que ainda não abriu, o botão **Remover datas** apaga o agendamento.
- **Fechamento no passado:** numa rodada que ainda não abriu, o sistema recusa datas cujo fechamento já passou.
- **Site fora do ar no horário da rodada:** se o site voltar depois do horário de **fechamento** de uma rodada que ainda não tinha aberto, ela **não é aberta**: fica parada, e o card mostra em vermelho "O horário de fechamento passou e a rodada não foi aberta. Reagende as datas." Antes, a rodada abria e fechava no mesmo minuto, sem decisões. Se o site voltar entre a abertura e o fechamento, a rodada abre normalmente, só que mais tarde.
- **Clique em Iniciar Rodada no horário do agendamento:** se você clicar em **Iniciar Rodada** no mesmo instante em que o agendamento abre a rodada, ela é aberta uma única vez; o segundo pedido recebe o aviso "Esta rodada acabou de ser aberta pelo agendamento". O mesmo vale durante uma atualização do site: só um processo executa o agendamento por vez.
- **Tempo limite da IA:** cada chamada à IA tem um tempo limite de 2 minutos (com uma nova tentativa). Se a IA demorar ou cair, a abertura e o fechamento das rodadas seguem no horário; as análises podem ser refeitas pelo botão **Gerar Análises** (Seção 10.3), e os eventos de mercado podem ser gerados na aba **Aula**.

Tanto no card da rodada (aba Aula) quanto no painel do aluno aparece um contador de tempo restante até o fechamento, atualizado automaticamente.

### Rodada de teste e o botão "Iniciar o jogo"

Antes da Rodada 1, você pode abrir uma **rodada de teste** para a turma conhecer o simulador, por exemplo na primeira semana de aula.

1. Crie a rodada com **Adicionar**, clique em **Definir datas** e marque a opção **Rodada de teste**. A mesma opção existe no diálogo de **Iniciar Rodada**. O card mostra o selo **Rodada de teste**, e os alunos veem o aviso de que ela não vale nota nem resultado.
2. A rodada de teste funciona como uma rodada normal (decisões, resultados, eventos), mas **nunca entra no Sistema de Notas**.
3. Quando a turma estiver pronta, encerre a rodada de teste e clique em **Iniciar o jogo**, no painel que aparece na aba **Aula**. O sistema pede confirmação e então **apaga definitivamente** tudo o que as rodadas de teste geraram (decisões, resultados, eventos, boletins, análises, feedbacks e as próprias rodadas), **devolve a verba inicial** a cada equipe e renumera as rodadas futuras já criadas a partir da Rodada 1. Alunos, equipes, produtos e configuração de mercado ficam intactos.
4. O botão só aparece enquanto nenhuma rodada que não seja de teste tiver sido aberta. As condições são conferidas de novo no momento da confirmação: se nesse meio-tempo alguma rodada tiver sido aberta (por exemplo, pelo agendamento), o sistema recusa e nada é apagado. Só são apagadas rodadas marcadas como de teste da própria turma.

### Última rodada do ano letivo

No card de cada rodada há o botão **Marcar como última rodada**. Só uma rodada por turma pode ter essa marca; ao marcar outra, a anterior é desmarcada. A rodada marcada exibe o selo **Última rodada**.

Quando a rodada marcada é encerrada, o **ano letivo da turma termina**: nenhuma rodada nova é aberta, nem manualmente nem por agendamento, e o painel mostra **Ano letivo encerrado**. Se precisar continuar, clique em **Desmarcar última rodada**.

**Acesso dos alunos depois da última rodada (turmas criadas a partir de 13/12/2026).** Encerrada a última rodada, os alunos têm **15 dias só para consulta**: entram no simulador, baixam os relatórios gerenciais, veem resultados, rodadas anteriores e respondem ao Fechamento anual, mas não alteram análises nem decisões. Um aviso no topo das telas mostra a data e a hora do fim do prazo. Depois disso, o login do aluno é recusado, com a mensagem de que o acesso foi encerrado. O seu acesso e os dados da turma não mudam. Se desmarcar a última rodada, os alunos voltam a entrar.

### 10.1 Fechamento anual

A cada 12 rodadas (um ano de jogo) e ao fim do jogo, o sistema monta o **Fechamento anual** de cada equipe: receita e lucro acumulados, margem média, participação no fim do ano, comparação com a média da turma e com o ano anterior, gráficos e a tabela mês a mês. Em seguida vêm **perguntas reflexivas** montadas a partir dos números da própria equipe. Elas não dizem o que a equipe deveria ter feito; pedem que ela explique, com as próprias palavras, o que aconteceu e o que aprendeu.

- A equipe pode salvar rascunho; depois de **enviada**, a reflexão não pode mais ser alterada.
- Na primeira rodada de um ano novo (Rodada 13, 25…), a etapa 1 do percurso só é concluída depois que a equipe envia a reflexão do ano que terminou.
- Você acompanha tudo pelo botão **Fechamento anual**, ao lado de Analytics no topo do painel: uma tabela da turma por ano (receita, lucro, margem, participação e se a reflexão foi enviada) e, ao clicar numa equipe, os indicadores e as respostas dela.

### 10.2 Motor de mercado competitivo (a partir da Rodada 1)

A partir da Rodada 1, as equipes da turma disputam **o mesmo mercado**, ao mesmo tempo, com concorrentes simulados já estabelecidos. A receita de cada equipe nasce das vendas que ela conquista, e não mais do orçamento investido. As fórmulas completas, com a distinção entre dados reais e parâmetros do modelo, estão no **Apêndice “Como o mercado é calculado”** do Manual do Aluno; aqui ficam os pontos que dizem respeito à condução da turma.

- **Praça:** Rio Grande do Sul. O mercado semanal de cada categoria é o tamanho anual do setor (campo **Tamanho do Mercado** da turma ou, se vazio, o dado real do setor) × 5,26% (participação do RS na população, IBGE 2025) ÷ 52 ÷ número de categorias do setor.
- **Participação de mercado:** modelo de atratividade (Cooper e Nakanishi, 1988). Pesam o preço em relação ao valor percebido do produto, a lembrança de marca construída pela comunicação, a distribuição, a fidelidade e o alinhamento estratégico. As fatias de equipes e concorrentes somam 100%.
- **Concorrentes simulados:** empresas fictícias. Nas turmas criadas até 10/12/2026, os mesmos quatro perfis em todos os setores (Alfa, líder premium; Beta, popular de volume; Gama, intermediário; Delta, regional). Nas turmas criadas a partir de 11/12/2026, os perfis seguem a estrutura do mercado real de cada setor:
  - **Eletrônicos e Tecnologia** (mercado concentrado): Alfa, líder de linha ampla; Beta, vice-líder de custo-benefício; Gama, importada de preço baixo vendida on-line; Delta, premium global.
  - **Saúde e Bem-estar** (mercado fragmentado): Alfa, líder nacional de linha ampla; Beta, grupo nacional com marcas importadas premium; Gama, marca nativa digital; Delta, popular de farmácia e atacado.
  - **Pet Care:** Alfa, multinacional de supermercado e pet shop; Beta, nacional super premium de pet shop; Gama, popular de volume (supermercado e atacado); Delta, regional forte no RS.
  
  Os concorrentes reagem a cortes de preço e a aumentos de comunicação das equipes e, desde novembro de 2026, também à equipe que lidera a categoria (Seção 10.4). O campo **Número de Concorrentes** da turma define quantos entram (de 1 a 12; acima de 4, os perfis se repetem com numeração).
- **Distribuição:** custo semanal = receita de referência × (custo da cobertura + soma do custo de cada canal ativo). Cobertura: local 0,5%, regional 1%, nacional 1,5%, internacional 2%. Canais (desde novembro de 2026): atacado 0,3%, e-commerce próprio 0,4%, marketplaces 0,5%, franquias 0,6%, varejo físico 0,7% e venda direta 0,7%; sem canal marcado, cobra-se 0,5% (mínimo de um canal). Na aba **Praça**, cada canal e cada cobertura mostram o próprio custo em reais por rodada, e um quadro soma o custo de distribuição do produto. Na aba **Promoção**, o painel separa **Comunicação (mídias)** e **Distribuição (definida na aba Praça)**. Os percentuais são parâmetros do modelo: as fontes (comissões de marketplaces, margem do varejo, comissão da venda direta, alcance do atacado) sustentam apenas a ordem entre os canais, não o nível absoluto; o detalhamento está no Apêndice B do Manual do Aluno.
- **Verba de marketing:** método da porcentagem sobre as vendas (Kotler e Keller). Na Rodada 1, percentual de marketing do setor × receita de referência × número de produtos; nas seguintes, o mesmo percentual × receita obtida na rodada anterior, com piso de 30% da verba inicial. A verba não acumula. Comunicação **e distribuição** saem dela, e o envio final acima da verba não é aceito. O campo **Orçamento Padrão** deixa de ser usado nas rodadas valendo: antes da 1ª rodada, as equipes veem esse valor com o aviso **Verba provisória**, e na abertura da 1ª rodada o motor calcula a verba de todas. Equipe criada depois que o jogo começou (entre rodadas ou com rodada aberta) recebe a verba inicial do motor já ao ser criada, e não o Orçamento Padrão.
- **Custos:** custo dos produtos pela margem bruta real do setor; despesas administrativas calibradas para que uma empresa “média” obtenha a margem líquida real do setor (Damodaran, 2026; Apêndice B.2); tributos sobre vendas de 12% e IR/CSLL de 34% sobre o lucro positivo da empresa (resultado de todos os produtos somados: o prejuízo de um produto compensa o lucro dos outros).
- **Campos sem efeito no novo motor:** Nível de Concorrência, Estrutura de Mercado e Força dos Concorrentes continuam visíveis na configuração, mas não entram no cálculo das rodadas valendo.

#### Mercado por regiões (turmas criadas a partir de 10/12/2026)

Nessas turmas, a Praça deixa de ser só o Rio Grande do Sul. O mercado é o Brasil, dividido em quatro regiões sem sobreposição, pela população do Censo 2022 (IBGE): Frederico Westphalen (0,02% do país), restante do RS (5,34%), Santa Catarina e Paraná (9,38%) e restante do Brasil (85,26%). O mercado semanal de cada região é o mercado nacional real do setor × a parcela da região. Os itens **Praça** e **Distribuição** acima valem para as turmas anteriores; nestas, valem as regras abaixo. As fórmulas estão no Manual do Aluno.

- **Cobertura:** três níveis. **Estadual** (RS), **Região Sul** (RS, SC e PR) e **Nacional** (Brasil). Toda equipe começa no estadual, e cada produto avança no máximo um nível por rodada em relação ao nível enviado na rodada anterior; recuar é livre. Na aba **Praça**, os níveis acima do permitido aparecem desativados, com o aviso da regra e o nível máximo da rodada; o servidor recusa o envio acima do permitido. A rodada de teste usa o motor anterior, com a cobertura e os custos antigos.
- **Disputa por região:** cada região é um mercado próprio, disputado só pelas empresas que a cobrem, com o mesmo modelo de atratividade. Os concorrentes simulados cobrem o Brasil, exceto os de perfil regional, que ficam no RS.
- **Marca fora do RS:** a equipe começa conhecida só no RS. Em SC, PR e no restante do Brasil, a lembrança de marca começa em 2%.
- **Presença nas lojas:** ao entrar em SC/PR ou no restante do Brasil, a equipe começa com presença em 10% dos pontos de venda da região, que cresce 5 pontos por rodada em que ela continua cobrindo a região, até 100%. Quem deixa de cobrir a região perde a presença conquistada. Parâmetros do modelo; a ideia de presença que cresce com o tempo é a distribuição numérica da prática de mercado (Bendle et al., 2016).
- **Mídias por abrangência:** mídias digitais e de display alcançam todas as regiões que a equipe cobre; TV, rádio, jornal, revista, cinema, painéis digitais e product placement do catálogo alcançam o RS; carro de som, panfletos, busdoor, front light, outdoor, mobiliário urbano, empena, envelopamento de frota, telas em elevadores, táxis e metrô, mala direta, brindes e telemarketing alcançam Frederico Westphalen. O catálogo traz também TV, rádio e jornal **— Região Sul** e **— Nacional**, com preço proporcional à audiência (Kantar IBOPE Media, 2026): Região Sul ≈ 2,14 vezes o preço do RS e Nacional ≈ 17,4 vezes. Esses formatos só aparecem para as turmas com mercado por regiões. O mesmo investimento rende menos lembrança numa região maior.
- **Frete:** sai das vendas, como percentual da receita vendida em cada região, crescendo com a distância (proporções da tabela de contrato dos Correios, 2025) e calibrado para que uma empresa nacional tenha o custo logístico médio do ILOS (2026): Eletrônicos 0,48% em FW, 0,76% no restante do RS, 2,31% em SC/PR e 3,22% no restante do Brasil; Saúde e Bem-estar e Pet Care 1,50%, 2,41%, 7,33% e 10,18%. A despesa administrativa foi recalibrada para que a empresa média de cobertura estadual mantenha a margem líquida real do setor.
- **Canais e estrutura por região:** a cobertura não tem custo fixo próprio. O custo dos canais e a parte fixa da despesa administrativa são cobrados uma vez por região atendida (estadual 1, Região Sul 2, Nacional 3). A aba **Praça** mostra essa regra, e a conferência da verba no envio já considera o custo multiplicado.
- **Escala:** o custo unitário cai 10% a cada vez que o volume vendido dobra em relação ao volume de referência (participação justa no mercado do RS) e sobe quando o volume é menor, entre 95% e 125% do custo-base.
- **Tipo de produto e canais:** produtos de conveniência (Vitamina C, Whey Protein, Ômega 3, Probiótico, Ração seca, Petisco, Brinquedo) precisam de mais canais para alcançar o mercado; produtos de compra comparada (Smartphone, Notebook, Tablet, Smartwatch, Caminha) alcançam o mercado com menos canais (Kotler e Armstrong, 2015, Tabela 8.1). O alcance dos canais é 1 − e^(−k × nº de canais), com k = 0,35 na conveniência e 0,9 na compra comparada (parâmetros do modelo).
- **Participação de mercado:** medida no Rio Grande do Sul (FW e restante do RS), mercado em que todas as empresas atuam; por isso a soma dá 100% e a participação relativa da Matriz BCG continua comparável entre as empresas. As vendas fora do RS entram na receita e no lucro.
- **Relatório gerencial:** a seção 4 traz, por produto, as vendas de cada região atendida: unidades, receita, frete, lembrança da marca e presença nas lojas.
- **Telas:** a Análise de concorrentes e as Rodadas anteriores mostram a cobertura com os nomes Estadual, Região Sul e Nacional.

:::alerta Turmas já em andamento
Para não mudar as regras no meio do jogo, uma turma que já tem resultados de rodadas valendo calculados pelo motor anterior continua nele até o fim. O motor competitivo vale para turmas que começam do zero. A rodada de teste sempre usa o motor anterior e não conta para essa regra, porque é apagada em **Iniciar o jogo**.
:::

#### Garantia, pagamento, entrega e desconto da semana (turmas criadas a partir de 13/12/2026)

Cada P tem uma decisão a mais. A tela mostra ao aluno a opção e o custo dela; o efeito nas vendas não aparece. Quem não mexe nessas opções fica com a padrão, sem custo e sem efeito.

| P | Opções | Efeito na procura | Custo |
|---|---|---|---|
| Produto: garantia | 12 (padrão), 24 ou 36 meses | Cada ano a mais pesa como um preço 2,5% menor | 1,5% da receita do produto por ano a mais |
| Preço: forma de pagamento | Somente à vista (padrão) ou também em 4 vezes sem juros | +10,5% na atratividade | 2,26% da receita do produto |
| Praça: prazo de entrega | Normal, até 7 dias úteis (padrão), ou expressa, até 3 dias úteis | +1,45% por dia útil a menos, só na parte on-line | Frete on-line 1,65 vez o normal |
| Promoção: desconto da semana | Sem desconto (padrão), 5%, 10%, 15%, 20% ou 30% | A procura reage 1,39 vez mais do que reagiria à mesma mudança no preço normal | O preço pago cai; na rodada seguinte, 22% do ganho sai das vendas (compra adiantada), até o limite de metade |

- **Garantia:** só nos bens duráveis (smartphone, tablet, notebook, smartwatch e caminha).
- **Entrega:** só vale com e-commerce próprio ou marketplaces entre os canais. A parte on-line é a proporção de canais on-line escolhidos.
- **Custo das 4 vezes:** 76% das compras parceladas × 1,19% ao mês (antecipação de faturas de cartão, Banco Central, série 25440, outubro de 2026) × 2,5 meses de prazo médio.
- **Desconto da semana:** a receita bruta, o ticket médio e os relatórios usam o preço pago. Na rodada seguinte o preço volta ao normal.
- **Relatórios:** os custos de garantia e de parcelamento aparecem na linha "Garantia e parcelamento"; não saem da verba de marketing.
- **Concorrentes simulados:** não usam essas quatro opções.

**De onde vêm os números e os limites deles:** garantia, Guajardo, Cohen e Netessine (2012), automóveis nos Estados Unidos; custo da garantia, Warranty Week (2026), eletrônicos de consumo nos Estados Unidos; parcelamento, Maesen e Ang (2025), um varejista, só entre quem adotou; entrega, Fisher, Gallino e Xu (2019), lido apenas o resumo; compra adiantada, Van Heerde, Leeflang e Wittink (1999), bens de consumo rápido; reação ao desconto, Bijmolt, Van Heerde e Pieters (2005), por fonte secundária; frete expresso, guia de preços de 2026, não oficial. Aplicar esses resultados aos setores do Simula+ é uma analogia. O limite de metade na queda após o desconto é parâmetro do Simula+, sem fonte.

### 10.3 Análises estratégicas prontas a cada rodada

Nas turmas do motor competitivo, SWOT, 5 Forças de Porter, Matriz BCG e PESTEL são **entregues prontas** a cada rodada, na preparação (180 minutos antes da abertura) ou, se a rodada for aberta manualmente, logo após a abertura. Os alunos só as veem a partir da abertura e apenas as leem; o professor pode conferi-las antes pelo **Ver como equipe**; a **Segmentação de Mercado** continua sendo feita pela equipe e é a única análise exigida para o envio da decisão.

| Análise | Como é feita |
|---|---|
| **PESTEL** | Pela IA, uma para a turma, com os indicadores oficiais (IBGE e Banco Central), a Conjuntura Brasil, os dados reais do setor, os eventos e o boletim da semana |
| **5 Forças de Porter** | Pela IA, uma para a turma, com os dados reais do setor e a estrutura do mercado do jogo (número de empresas e participações da rodada anterior) |
| **SWOT** | Pela IA, uma por equipe: forças e fraquezas a partir dos números da equipe (resultado, participação, preço, lembrança de marca, satisfação); oportunidades e ameaças a partir da PESTEL e de Porter |
| **Matriz BCG** | Calculada, sem IA: participação relativa de cada produto na rodada anterior (equipe ÷ maior concorrente) e crescimento real do setor (fonte setorial). Na Rodada 1, a participação relativa é zero. Na tela, cada produto aparece na matriz com um número, e a tabela abaixo dela liga o número ao produto e mostra crescimento, participação relativa e receita; produtos na mesma posição dividem um só rótulo (ex.: "1, 2, 3") |

As instruções dadas à IA proíbem recomendar decisões e inventar números: os textos são diagnóstico, com os dados fornecidos pelo sistema. As análises ficam gravadas por rodada; reabrir a tela não gera conteúdo novo.

O botão **Gerar Análises**, no cartão **Análises Estratégicas Automáticas** da aba **Aula**, pede confirmação e refaz as quatro análises da rodada ativa (útil se a IA estiver indisponível na preparação). Se mesmo assim alguma análise não puder ser gerada, a tela do aluno mostra "em preparação", o envio da decisão não é bloqueado e o alinhamento estratégico daquela equipe fica neutro na rodada.

:::alerta Rodada de teste e Segmentação
A rodada de teste também recebe as análises prontas. A Segmentação feita nela é apagada em **Iniciar o jogo**; na Rodada 1, cada equipe registra a sua de novo.
:::

### 10.4 Regras de mercado acrescentadas em novembro de 2026

Estas regras foram incluídas para aumentar a dificuldade do jogo: repetir a decisão que funcionou numa semana deixa de garantir o mesmo resultado nas seguintes. Valem para as rodadas abertas a partir da publicação; rodadas já encerradas não são recalculadas. Todas estão descritas, com fórmulas, no Manual do Aluno (Apêndices A e B), sem indicar decisões. O Apêndice A do Manual do Aluno foi renumerado: segmentos em A.3, demanda e calendário em A.4, lembrança e desgaste em A.5, custos em A.7, concorrentes em A.9 e indicadores do relatório em A.11. A ficha dos produtos está no Apêndice C.

- **Reação ao líder (H1):** O concorrente que disputa o mesmo território de preço da equipe líder da categoria na semana anterior (até 30% de distância, em relação ao preço de referência) reage com força crescente (1/3, 2/3 e total a partir da 3ª semana seguida de liderança): corta o preço em direção a 97% do preço do líder (nunca abaixo de 80% do preço do próprio perfil), acompanha a comunicação do líder (até 1,6 vez a comunicação-base do perfil) e, a partir da 2ª semana seguida, iguala a qualidade quando a do líder é maior. A guerra de preço também ficou mais firme: o perfil de volume acompanha cortes de 7% por semana, até 75% do preço do perfil. No Manual do Aluno: A.9.
- **Calendário e preferência do consumidor (H2):** Semana da Black Friday (quarta sexta-feira de novembro): demanda ×1,30 e sensibilidade a preço ×1,25. Semanas de Natal (segundas de 1º a 21/12): demanda ×1,10, ×1,20 e ×1,30, sensibilidade ×0,92 e produtos premium ×1,06. A cada semana o consumidor tem uma preferência (preço, qualidade, inovação ou equilibrada), sorteada de forma estável por turma e rodada e publicada no Simula+ News como notícia: o posicionamento alinhado ganha 8% de atratividade e os demais perdem 4%. Na Black Friday, a preferência é sempre preço. No Simula+ News e no Manual do Aluno: A.4.
- **Desgaste da propaganda (H3):** Repetir a mesma combinação de mídias (75% ou mais das mídias em comum) reduz a eficácia da comunicação em 15 pontos percentuais por semana seguida, até o mínimo de 55%. O custo das mídias não muda. No Manual do Aluno: A.5.
- **Custo com dólar e inflação (H4):** O custo unitário dos produtos acompanha o dólar (PTAX) e o IPCA reais: multiplicador = [1 + repasse × (dólar atual ÷ dólar da 1ª rodada − 1)] × (1 + IPCA 12 meses)^(semanas ÷ 52), limitado entre 0,7 e 1,5. Repasse cambial: 0,6 em Eletrônicos e 0,25 nos demais setores (parâmetro do modelo). No Manual do Aluno: A.7.
- **Custo por canal (D):** Cada canal de distribuição tem custo próprio (Seção 10.2). No Manual do Aluno: 7.3 e Apêndice B.
- **Segmentação por produto (E1):** Nas turmas B2C e híbridas do setor Eletrônicos (e, nas turmas criadas a partir de 13/12/2026, também de Saúde e Bem-estar e de Pet Care), a equipe define o público-alvo de cada produto marcando opções prontas em tópicos dos quatro critérios (até 2 opções por tópico; pelo menos 3 tópicos por critério). A demanda de cada produto se divide entre cinco segmentos de consumidores (Jovem conectado, Profissional exigente, Família prática, Econômico e Sênior), com pesos próprios por categoria. Cada segmento reage de modo diferente ao preço, à qualidade, aos canais e às mídias; a oferta ganha atratividade no segmento que a equipe mirou, na proporção da aderência da segmentação (coerência interna, completude e nitidez do público), e perde um pouco nos demais. Os concorrentes também têm público: Alfa, Profissional exigente; Beta, Econômico; Gama, Jovem conectado; Delta, Família prática. Nas turmas B2B e nas turmas de Saúde e de Pet Care criadas antes de 13/12/2026, a segmentação é em texto livre e não entra no cálculo da demanda. No Manual do Aluno: 6.5, A.3 e Apêndice B.
- **Segmentos de Saúde e Bem-estar e de Pet Care (turmas criadas a partir de 13/12/2026):** o funcionamento é o mesmo, com tópicos do setor (interesses, benefício buscado, frequência e ocasião de compra, forma de pagamento) e cinco segmentos próprios.

| Setor | Segmento | Participação na demanda de cada produto |
|---|---|---|
| Saúde | Praticante de treino | Vitamina C 15%; Whey 50%; Ômega 3 20%; Probiótico 14% |
| Saúde | Bem-estar exigente | Vitamina C 15%; Whey 22%; Ômega 3 27%; Probiótico 30% |
| Saúde | Família cuidadosa | Vitamina C 35%; Whey 12%; Ômega 3 18%; Probiótico 28% |
| Saúde | Econômico | Vitamina C 20%; Whey 10%; Ômega 3 10%; Probiótico 10% |
| Saúde | Sênior | Vitamina C 15%; Whey 6%; Ômega 3 25%; Probiótico 18% |
| Pet Care | Tutor jovem conectado | Ração 18%; Petisco 24%; Brinquedo 28%; Caminha 22% |
| Pet Care | Tutor exigente | Ração 17%; Petisco 22%; Brinquedo 25%; Caminha 28% |
| Pet Care | Família com pet | Ração 30%; Petisco 28%; Brinquedo 30%; Caminha 27% |
| Pet Care | Econômico | Ração 25%; Petisco 14%; Brinquedo 9%; Caminha 11% |
| Pet Care | Sênior | Ração 10%; Petisco 12%; Brinquedo 8%; Caminha 12% |

  Público dos concorrentes em Saúde: Alfa, Família cuidadosa; Beta, Bem-estar exigente; Gama, Praticante de treino; Delta, Econômico. Em Pet Care: Alfa e Delta, Família com pet; Beta, Tutor exigente; Gama, Econômico. Perfis e pesos são parâmetros do simulador; nenhuma fonte aberta mede a demanda por segmento em cada produto. A direção dos números vem de pesquisas. Em suplementos, 62,9% dos consumidores compram pela internet, a farmácia é o principal ponto físico (66,5%) e custo-benefício é o critério mais citado (61%) (ATLASINTEL, 2026). Para pets, o alimento é comprado em pet shop (46%), loja de alimentação animal (45%), loja on-line (27%) e supermercado (25%) (OPINION BOX, 2026), e 71% das classes C, D e E preferem lojas físicas (PWC, 2023).
- **Ficha do produto (G):** na aba **Produto**, as opções de qualidade e de características passam a descrever o que cada nível representa naquele produto (exemplos de mercado, como "aparelho de entrada, corpo em plástico" ou "câmeras múltiplas com zoom óptico"), e um quadro mostra o preço médio de referência, com a fonte, e o **custo unitário estimado** da combinação escolhida, antes do efeito do dólar e da inflação. As descrições são ilustrativas e não mudam o cálculo, que continua usando os fatores de valor percebido e de custo. No Manual do Aluno: Apêndice C.
- **Onde está a explicação de cada número (B):** nas telas de resultados, cada indicador mostra a seção do Manual do Aluno em que está a sua definição e a fórmula (por exemplo, "Manual do Aluno, A.11"); o DRE, o Orçamento e os Insights de Mercado também indicam a seção correspondente. O card de cada produto mostra o que o mercado leu da segmentação (segmento identificado, aderência e número de combinações contraditórias), sem interpretar. O sistema aponta a fonte; a interpretação fica com a equipe. No Manual do Aluno: capítulo 11 e seção A.11.
- **Preço anterior, custo de produção e rodadas anteriores (novembro de 2026, Rodada 3):** só exibição; nenhum cálculo muda. Na aba **Produto**, um quadro destacado mostra o **custo de produção por unidade** da qualidade e das características escolhidas (antes do dólar e da inflação da semana) e, ao lado, o custo efetivamente cobrado na rodada anterior (já com o multiplicador de custo daquela semana) e as unidades vendidas. Na aba **Preço**, abaixo do campo de valor, aparece o preço praticado pela equipe na rodada anterior. No menu de consulta, a tela **Rodadas anteriores** mostra, para cada rodada encerrada (a rodada de teste não aparece), as decisões de cada produto (qualidade, características, posicionamento, estratégia de preço, preço, canais, cobertura e mídias com valores) e o resultado (unidades vendidas, custo de produção por unidade, receita bruta, custos totais, lucro e participação). O Manual do Aluno ganhou um exemplo resolvido de como calcular o custo da unidade vendida e o preço mínimo sem prejuízo (C.5) e explicita que o IR e a CSLL incidem sobre o resultado da empresa (A.7).
- **Análise de concorrentes (novembro de 2026, Rodada 3):** só exibição; nenhum cálculo muda. Nova tela no menu de consulta dos alunos, por produto, com o roteiro de análise da concorrência: (1) concorrentes diretos (equipes, concorrentes simulados e marcas reais), indiretos (substitutos) e novos entrantes; (2) comparação das empresas do jogo na última rodada encerrada (preço, qualidade, canais, cobertura, participação e unidades; o valor investido em comunicação das outras empresas não aparece, como no mercado real); (3) marcas reais no Brasil, com até três dados, sempre com fonte, período e critério: vendas no Brasil (Omdia, 2025, só smartphones), uso no Brasil medido por acessos à internet (StatCounter, smartphones e tablets) e mercado mundial (Omdia para tablets e Counterpoint para smartwatches); onde não há fonte aberta, aparece "não divulgado"; (4) SWOT em relação aos concorrentes, conforme Kotler e Keller (2019, p. 52-55; 15. ed.), com o número e o critério de cada item (forças e fraquezas comparadas com a média dos concorrentes; oportunidades e ameaças do ambiente externo: calendário, preferência da semana, custo, reação ao líder, concorrentes mais baratos com qualidade igual ou superior e novas marcas); (5) pontos cegos dos concorrentes (qualidades, canais e coberturas que nenhuma empresa usou). Tudo é calculado; não há texto livre de IA nem recomendação. Os dados das marcas reais foram pesquisados em 10/11/2026 e ficam em shared/marcasReais.ts; devem ser revisados a cada semestre. Em Saúde e Pet Care (pesquisa de 13/12/2026), o uso no Brasil é a parcela de entrevistados que declaram usar a marca (AtlasIntel, jan. 2026, para whey protein; Opinion Box, fev. 2026, para ração). Vitamina C, ômega 3, probiótico, petisco, brinquedo e caminha trazem só marcas encontradas à venda em grandes redes, sem percentual, porque não há dado aberto. No Manual do Aluno: Apêndice D.
- **Comparação com cada concorrente e fatores das 5 Forças (17/11/2026):** só exibição; nenhum cálculo muda. (a) Na Análise de concorrentes, a etapa 2 virou uma tabela no formato da Tabela 10.2 de Kotler e Keller (2019, p. 304): empresas nas colunas (a equipe na primeira) e atributos nas linhas (participação, variação da participação, unidades, preço, qualidade, número de canais e cobertura), alinhados às áreas de forças e fraquezas dos concorrentes de Porter (2008a, p. 81-82, Figura 3-2). Cada célula compara a equipe com aquela empresa: verde (▲) melhor, vermelho (▼) pior, amarelo (●) parecido, isto é, diferença de até 10% nos números ou o mesmo nível nas escalas. Preço e variação da participação ficam sem cor, por decisão do professor: preço alto ou baixo depende do posicionamento. Conscientização, assistência técnica e equipe de vendas não são simuladas e não aparecem. (b) Na aba 5 Forças de Porter, abaixo da nota de cada força, aparecem os fatores de Porter (2008a, cap. 1) com os dados do jogo de cada produto (número de concorrentes, participação da líder e das quatro maiores, crescimento, diferenciação, novas marcas com fonte, canais, lembrança de marca média, substitutos, presença no varejo, custo dos insumos); os fatores sem dado aparecem como "não simulado no jogo". As notas continuam as da IA, porque as regras do alinhamento usam essas notas; calcular as notas a partir dos fatores ficou para dezembro (decisão de 17/11/2026). No Manual do Aluno: Apêndice D.3 e D.7.
- **Resultados por rodada (novembro de 2026, Rodada 3):** no topo da tela Resultados do aluno, os botões "Ver rodada" mostram os KPIs, os cards dos produtos, o DRE e o balanço de qualquer rodada encerrada (a de teste não aparece), com os valores gravados no fechamento; a última rodada continua aberta por padrão. Nos gráficos de evolução, a rodada escolhida aparece destacada. Só exibição; nada é recalculado. Nas Rodadas 1 e 2, o imposto aparece como foi gravado (cálculo antigo). No Manual do Aluno: Apêndice E.
- **Textos revistos conforme Kotler e Keller (2019) (novembro de 2026):** só texto; nenhum cálculo muda. A estratégia de **desnatamento** passou a ser descrita como preço que começa alto e é reduzido aos poucos com o tempo (p. 514-515), na tela de decisão, no relatório da rodada e no Manual do Aluno (Quadro 4 e glossário); antes, dizia-se "preço alto para maximizar a margem". A fonte da Matriz BCG (Quadro 2 do Manual do Aluno) registra a ressalva do livro de que os modelos de portfólio caíram em desuso por serem considerados simplistas e subjetivos (p. 45). Penetração (p. 514), preço competitivo, que corresponde ao preço de mercado (p. 527), e preço baseado em valor, que corresponde ao preço de valor percebido (p. 524), já estavam conformes.
- **Preparação 180 minutos antes da abertura (18/11/2026):** só horário e exibição; nenhum cálculo muda. A preparação automática (eventos, boletim e análises prontas) passou de 30 para 180 minutos antes da abertura, para sobrar tempo de conferir e corrigir o conteúdo antes que a rodada abra. Até a abertura, o Boletim da semana e as análises prontas ficam ocultos para os alunos (o jornal já só aparecia com a rodada aberta); o professor os confere pelo **Ver como equipe** e os eventos na seção **Eventos de Mercado**. No Manual do Aluno, o texto já dizia que eventos e boletim são publicados na abertura (capítulo 9).
- **Régua do alinhamento estratégico:** as regras do relatório de alinhamento que envolvem preço ou investimento usavam limites fixos em reais (preço de R$ 15 a R$ 30; investimento de R$ 10 mil a R$ 25 mil), pensados para produtos baratos e para a verba padrão de R$ 100 mil. Com eletrônicos de R$ 1.500 a R$ 3.500, quase todo preço contava como "alto" e geravam-se inconsistências sem sentido (por exemplo, "rivalidade alta, mas preço elevado" para um preço igual ao da média do mercado). No motor competitivo, o preço passa a ser comparado com o preço de referência da categoria e o investimento com a verba do produto, na mesma proporção dos limites originais. Turmas no motor anterior não mudam. No Manual do Aluno: A.2 (Quadro 6).

Pontos de condução:

- **O que o relatório registra:** o resultado da rodada guarda, por produto, o segmento identificado, a aderência (0 a 1), as combinações contraditórias encontradas e o número de tópicos preenchidos por critério (registro técnico do resultado, em simulationBreakdown). Esse registro serve ao professor; a tela do aluno não interpreta a segmentação.
- **O quadro de texto livre deixou de ser pedido (a partir da Rodada 3 da turma Marketing II):** a **Visão geral da equipe**, em texto livre, continua guardada e é copiada de uma rodada para a seguinte, como as demais segmentações, mas fica só para consulta: não entra no cálculo nem no envio; quando a equipe não tem uma, o sistema a gera na abertura da rodada, como antes, para subsidiar a leitura do mercado. Nas rodadas novas, o envio da decisão e o roteiro da rodada exigem a segmentação de **todos** os produtos liberados, e o relatório de alinhamento lê a segmentação de cada produto (ver o item seguinte e a Seção 11.2).
- **Por que por produto:** Kotler e Keller (2019, cap. 9) tratam a escolha do mercado-alvo como decisão sobre cada oferta: os segmentos precisam ser diferenciáveis e acionáveis, isto é, responder de forma diferente ao mix (p. 290-291), e o posicionamento e o mix são definidos para cada segmento (Tabela 9.6, adaptada de Roger Best, p. 290). O livro também reconhece o marketing indiferenciado, apropriado quando os consumidores têm praticamente as mesmas preferências (p. 292), e a especialização por produto, em que um produto é vendido a vários segmentos (p. 293). O simulador limita cada tópico a até 2 opções e reduz a aderência de um público difuso (Manual do Aluno, A.3); isso é coerente com o livro, porque, no mercado de Eletrônicos do jogo, os segmentos reagem de modo diferente ao preço, à qualidade, aos canais e às mídias, e a condição para o marketing indiferenciado (preferências praticamente iguais) não se verifica. Schiffman e Wisenblit (Consumer Behavior, 12. ed.) definem a escolha de mercados-alvo como atender os segmentos selecionados com ofertas distintas (p. 5) [ano da edição não confirmado na folha de rosto].
- **Público-alvo da Identidade:** a classe, a faixa etária e o perfil registrados na Identidade da Empresa continuam servindo às análises da IA; o mercado do jogo usa a segmentação por produto.
- **Efeito medido em teste interno:** com quatro equipes de mix idêntico, a equipe com segmentação coerente e 4Ps alinhados ao público vendeu cerca de 9% mais do que a equipe sem segmentação; a segmentação contraditória ficou igual a não segmentar; e mirar um público com 4Ps de outro ficou levemente abaixo. São números de um cenário de teste, não uma garantia de resultado.
- **Dados de mercado dos segmentos:** os perfis e os pesos são parâmetros do modelo, construídos a partir de dados reais que indicam a direção dos números (ABEP, Critério Brasil 2026; Cetic.br, TIC Domicílios 2025; NielsenIQ, 1º trimestre de 2026; Bain & Company, citada pela Mobile Time, 2025). A distribuição de compradores por segmento dentro de cada categoria não foi encontrada em fonte aberta; os pesos de tablet e smartwatch são estimativas do autor.

## 11. Analisar Resultados

![Aba Analisar antes de qualquer rodada ser encerrada.](08-analisar-vazio.jpg)

Depois de encerrar ao menos uma rodada, a aba **Analisar** da turma reúne tudo o que você precisa para interpretar o desempenho das equipes.

### 11.1 Ranking

Uma tabela mostra, para a última rodada concluída, cada equipe ordenada por lucro, com Receita, Lucro, ROI e Market Share. Ao lado de cada equipe, um botão de feedback permite gerar (ou visualizar, se já gerado) um retorno personalizado por IA para aquela equipe naquela rodada, combinando análise de desempenho e das decisões tomadas.

### 11.2 Relatório de Alinhamento Estratégico

Logo abaixo do ranking, o Relatório de Alinhamento mostra **todas as equipes da turma**, classificadas por criticidade:

- **Crítico**: score de alinhamento abaixo de 30
- **Fraco**: score entre 30 e 49
- **Sem envio**: equipe que não enviou a decisão na rodada
- **Neutro**: equipe que enviou a decisão, mas ficou sem score porque as análises da rodada não puderam ser geradas
- **OK**: score igual ou acima de 50

Cada linha traz os principais problemas identificados naquela equipe (por exemplo, ferramentas estratégicas incompletas ou inconsistência entre o diagnóstico e as decisões de preço). É o primeiro lugar a olhar depois de encerrar uma rodada — comece pelas equipes em Crítico e Sem envio. Os problemas são escritos como diagnóstico ("Produto no quadrante ESTRELA com investimento promocional baixo"), sem dizer o que a equipe deveria fazer.

O score de alinhamento combina dois blocos: 70% mede a coerência entre as cinco ferramentas de diagnóstico e as decisões de Mix de Marketing realmente tomadas; 30% mede a completude das cinco ferramentas. Nas turmas com análises prontas, quatro delas são entregues pelo sistema, e o score passa a medir a coerência entre as decisões da equipe, o diagnóstico da rodada e a Segmentação feita pela equipe. Como a SWOT e a PESTEL são escritas pela IA, a busca de palavras no texto delas (como "lei", "inflação" ou "digital") não tira pontos da equipe nessas turmas; as inconsistências vêm das 5 Forças, da posição na Matriz BCG e da Segmentação. Se alguma análise da rodada não puder ser gerada (falha da IA), a equipe fica sem score de alinhamento naquela rodada: o motor usa efeito neutro, e o peso do alinhamento na nota é redistribuído. Os detalhes teóricos desse mecanismo estão no Apêndice A.3.

**Segmentação de cada produto no alinhamento (a partir da Rodada 3 da turma Marketing II).** Nas turmas com segmentação por produto, o alinhamento de cada produto lê a segmentação daquele produto, e não mais a Visão geral da equipe. As três regras e as pontuações não mudaram: público premium com preço abaixo de 67% do preço de referência da categoria (−18 na parte da Segmentação, que vale 100), público popular com preço acima de 133% da referência (−18) e consumidor digital sem e-commerce nem marketplace (−15); segmentação incompleta, −30. A parte da Segmentação pesa 20% dos 70% de coerência, ou seja, cada ponto dela vale 0,14 ponto na nota de alinhamento. Mudou só de onde vem a informação, que agora são as opções marcadas: **público premium** = classe A ou B1, valor Status ou benefício Design e marca; **público popular** = classe C2 ou D-E, benefício Preço baixo, valor Economia ou fidelidade Troca por promoção; **consumidor digital** = estilo Conectado ou gamer ou interesse Redes sociais. Rodadas já encerradas não mudam: sem segmentação do produto, vale a Visão geral, como antes. Na simulação feita com os dados da Rodada 2 (10/11/2026), o alinhamento das três equipes que já tinham segmentado cada produto ficou idêntico; a equipe que só tinha a Visão geral passaria de 92 para 72, situação que, nas rodadas novas, o envio da decisão impede ao exigir a segmentação de todos os produtos. Regras novas ligando o segmento a outros elementos do mix ficam para a revisão de dezembro.


**Leitura correta da nota de alinhamento (novembro de 2026).** O alinhamento mede a coerência entre as decisões do mix e as análises da rodada; não mede lucro nem resultado no mercado. Uma equipe pode ter coerência alta e prejuízo (por exemplo, vendendo abaixo do custo). Por isso, os níveis passaram a se chamar "Coerência alta" (90 a 100), "Coerência boa" (70 a 89), "Coerência média" (50 a 69), "Coerência baixa" (30 a 49) e "Coerência crítica" (abaixo de 30), no lugar de "Excelente", "Bom", "Médio", "Fraco" e "Crítico"; o card do aluno e este relatório trazem o aviso. As faixas e o cálculo não mudaram. Dois efeitos a conhecer: (1) como as análises da rodada vêm prontas, os 30% referentes ao preenchimento das ferramentas ficam praticamente garantidos, e as notas tendem a ficar acima de 90 para todas as equipes; (2) na nota da rodada, o alinhamento pesa 10% e é comparado entre as equipes, de modo que pequenas diferenças (por exemplo, 92 contra 94) viram 0 contra 100 nesse item. A revisão do cálculo (retirar os 30% garantidos, incluir verificações econômicas e rever a nota relativa) está prevista para dezembro, fora do período de rodadas.

### 11.3 Sistema de Notas

Assim que a primeira rodada é encerrada, aparece a seção **Sistema de Notas**, com uma nota de **0 a 100, com uma casa decimal**, por equipe (todos os membros da equipe recebem a mesma nota). A cada rodada encerrada entra uma nota nova, calculada com uma fórmula fixa e os seguintes pesos:

| Métrica | Peso |
|---|---|
| Lucro Líquido | 25% |
| ROI | 20% |
| Market Share | 15% |
| NPS (satisfação do cliente) | 15% |
| Margem | 15% |
| Alinhamento Estratégico | 10% |

Cada métrica é convertida em uma pontuação de 0 a 100, comparando o resultado da equipe com os das **demais equipes da turma na mesma rodada**; o alinhamento entra pelo próprio valor. Depois os pesos são aplicados. É uma nota relativa à turma em cada rodada, não uma escala absoluta. A conta depende da data de criação da turma:

**Turmas criadas a partir de 13/12/2026**

- **Participação de mercado e NPS:** a melhor equipe recebe 100, e as demais, a fração do valor da melhor (valor ÷ melhor × 100). Valor zero ou negativo vale 0.
- **Participação e NPS de equipe com prejuízo:** os pontos são multiplicados por (1 − prejuízo da equipe ÷ maior prejuízo da rodada). Quem perdeu pouco perde poucos pontos; a maior perda fica com 0 nesses dois itens. Não há desconto quando só uma equipe tem resultado ou quando todas perderam o mesmo valor.
- **Lucro, ROI e margem, quando nenhuma equipe tem valor negativo:** a mesma fração do melhor.
- **Lucro, ROI e margem, quando alguma equipe tem valor negativo:** o zero a zero vale 50 pontos.

| Situação da equipe | Pontos |
|---|---|
| Valor positivo | de 50 a 100: 50 + 50 × (valor ÷ melhor valor) |
| Zero a zero | 50 |
| Valor negativo | de 0 a 50: 50 × (1 − valor ÷ pior valor); a maior perda vale 0 |

Exemplo em que todas perdem dinheiro: prejuízos de R$ 200 mil, R$ 1 milhão e R$ 2 milhões valem 45, 25 e 0 pontos no lucro. Quem perde menos fica à frente, e quem teve prejuízo não passa de 50 nesse item. Se a equipe que perdeu R$ 1 milhão tiver a maior participação da rodada, os 100 pontos desse item viram 50 (1 − 1 ÷ 2).

Ganhar participação de mercado costuma custar lucro no curto prazo (BUZZELL; GALE; SULTAN, 1975; ARMSTRONG; GREEN, 2007); por isso a participação obtida com prejuízo vale menos. A posição do zero em 50 pontos e o tamanho do desconto são parâmetros do Simula+, não números tirados da literatura.

**Turmas criadas de 09 a 12/12/2026:** iguais às anteriores, exceto quando há valor negativo em lucro, ROI ou margem: a melhor equipe recebe 100, a pior recebe 0 e as demais ficam proporcionalmente entre elas.

**Turmas criadas até 08/12/2026:** em todas as métricas comparadas, a equipe com o maior valor recebe 100, a de menor valor recebe 0 e as demais ficam proporcionalmente entre elas.

- **A nota de uma rodada não muda depois de publicada** (out/2026): como cada rodada é comparada só com ela mesma, encerrar as rodadas seguintes não altera as notas anteriores. Antes, todas as rodadas eram comparadas juntas, e as notas antigas mudavam a cada semana.
- **Quando só uma equipe enviou** a decisão numa rodada (ou todas tiveram o mesmo valor numa métrica), aquela métrica vale 50 para todas, porque não há com quem comparar. Nas turmas criadas a partir de 09/12/2026, isso vale só para lucro, ROI e margem negativos; com valor positivo, a métrica vale 100.
- **Alinhamento indisponível:** quando a equipe enviou a decisão mas ficou sem nota de alinhamento (análises da rodada indisponíveis por falha da IA), os 10% do alinhamento são divididos igualmente entre as outras cinco métricas (2% para cada uma). No Relatório de Alinhamento, essa equipe aparece como "Neutro", e não como "sem envio".

- **Todas as rodadas encerradas contam**, inclusive a Rodada 1. A rodada de teste não conta.
- **Rodada sem decisão enviada vale 0** e entra na média, como uma falta à atividade daquele dia. Na tabela, essa célula aparece como "0,0 · sem envio". Só não contam as rodadas encerradas antes de a equipe ser formada.
- A **Nota Final** é a média das notas de cada rodada, arredondada uma única vez para uma casa decimal. Em caso de empate, a ordem da tabela segue o nome da empresa.
- O número total de rodadas da turma não interfere na nota: você pode aumentar o "Total de Rodadas" a qualquer momento.

**Nota em duas etapas (turmas criadas a partir de 13/12/2026).** A nota é dividida em duas etapas de 50%:

- **Etapa 1:** da Rodada 1 até a metade do total de rodadas da turma, arredondada para cima (6 rodadas: 1 a 3; 7 rodadas: 1 a 4). **Etapa 2:** as rodadas restantes.
- A nota de cada etapa é a média das notas das rodadas dela, com as mesmas regras acima (rodada sem envio vale 0).
- A **Nota Final** é a média das duas etapas. Enquanto só a Etapa 1 tem rodadas encerradas, a Nota Final é a da Etapa 1.
- A tabela mostra as colunas **Etapa 1** e **Etapa 2**, que também saem no CSV. O total usado na divisão é a rodada marcada como última; enquanto nenhuma estiver marcada, é o "Total de Rodadas" da turma. Se você alterar um ou outro durante o jogo, a divisão das etapas muda junto.
- Nas turmas criadas antes de 13/12/2026, a Nota Final continua sendo a média de todas as rodadas.

**Prova de recuperação.** Na coluna **Recuperação** de cada equipe, o botão **Prova** gera, para a Etapa 1 ou a Etapa 2:

- **Prova (Word):** arquivo DOCX editável, com os dados reais da equipe na etapa, para você colocar o cabeçalho da instituição e ajustar antes de aplicar. Vale de 0 a 10, com a pontuação de cada questão no enunciado. Quatro questões: preço, margem e markup (3,0); leitura do painel de indicadores (2,5); diagnóstico da participação de mercado (2,5); decisão justificada (2,0). A prova tem campo para o nome do aluno e não traz os nomes dos colegas.
- **Gabarito (PDF):** só para você, com as respostas numéricas calculadas pelo sistema, os critérios de correção das questões abertas e os dados de conferência do relatório gerencial.
- A prova usa a última rodada da etapa em que a equipe teve resultado (e a primeira, para as comparações). Se a equipe não teve resultado na etapa, o sistema avisa e não gera a prova.
- O Simula+ não calcula a recuperação nem guarda a nota da prova: você aplica a prova, corrige e lança a nota no sistema acadêmico da instituição, que faz o cálculo pela regra própria.
- Alunos da mesma equipe recebem a mesma prova. Se mais de um aluno da equipe fizer a recuperação, aplique-a ao mesmo tempo ou altere a prova no Word.

**Avaliação da aprendizagem (0 a 10).** Abaixo da tabela de notas, o botão **Calcular a avaliação** mostra, para cada equipe, uma nota sugerida de 0 a 10, calculada sobre as rodadas encerradas (pelo menos duas), com estes critérios:

| Critério | Peso | O que o sistema mede |
|---|---|---|
| Reação ao prejuízo | 1,6 | Rodadas com prejuízo seguidas de resultado melhor na rodada seguinte |
| Reação ao alerta de comunicação | 1,2 | Produtos com alerta de comunicação baixa que receberam mais comunicação na rodada seguinte |
| Redução dos alertas por produto | 1,2 | Alertas por produto na segunda metade das rodadas comparados com a primeira |
| Demonstrou que sabe acertar | 1,0 | Rodadas com lucro (cheia com lucro em metade das rodadas ou mais) |
| Evolução | 2,0 | Participação de mercado média na segunda metade comparada com a primeira |
| Participação | 2,0 | Índice médio de engajamento dos membros (cheia a partir de 0,65) |
| Coerência | 1,0 | Alinhamento estratégico médio (de 80 a 100 de alinhamento) |

- **Nota individual:** nota da equipe × fator do índice de engajamento do aluno (de 0 a 1, pelo registro de acessos: presença, leitura do relatório, consulta ao mercado e às análises, participação na decisão). Fatores: 0,65 ou mais = 100%; 0,55 a 0,64 = 90%; 0,40 a 0,54 = 80%; 0,25 a 0,39 = 65%; 0,10 a 0,24 = 50%; abaixo de 0,10 = 0.
- **Fixar nota:** digite outra nota para a equipe e clique em **Fixar nota**; a nota individual passa a usar a nota fixada. **Usar a calculada** volta à nota do sistema.
- **Copiar texto para a equipe:** copia o nome da equipe, os integrantes, a nota, o fato medido em cada critério e a nota individual, para você enviar ou colar no relatório.
- O índice de engajamento mede o uso do sistema; não registra trabalho feito em aula num único computador.

A tabela de notas pode ser exportada em **CSV** pela tela, com ponto e vírgula como separador e vírgula decimal (abre direto no Excel em português), para lançamento em outro sistema de avaliação. Cada campo vai entre aspas, para que um ponto e vírgula no nome de uma equipe não desalinhe as colunas, e um nome que comece com =, +, - ou @ recebe um apóstrofo na frente, para o Excel não tratá-lo como fórmula. O nome do arquivo leva a data de Brasília.

### 11.4 Relatório de semelhança

A penalidade automática por conteúdo da IA foi **desativada** (out/2026), em todas as turmas. Em seu lugar, a aba **Analisar** traz o **Relatório de semelhança**, que só você vê e que não altera nota nem resultado. Para a rodada escolhida, ele mostra, por equipe:

- **Semelhança com outra equipe:** percentual de palavras da Segmentação de Mercado que coincidem com as da equipe mais parecida da turma (coeficiente de Dice sobre as palavras significativas).
- **Igual à rodada anterior:** a mesma medida, comparando a Segmentação da equipe com a dela própria na rodada anterior.
- **Texto sugerido pelo sistema sem edição:** em turmas no fluxo anterior, a parte de cada ferramenta que permaneceu igual à sugestão do sistema.

Valores a partir de 70% aparecem em vermelho e merecem leitura atenta; de 40% a 69%, em laranja. São indícios, não prova de cópia, e o relatório **não identifica textos produzidos com ferramentas externas de IA**.

**Segmentação por produto (rodadas iniciadas a partir de 11/11/2026, ou seja, da Rodada 3 da turma Marketing II em diante).** Nas turmas com segmentação por produto, o relatório deixa de comparar palavras e passa a comparar as **opções marcadas**, produto a produto: para cada produto, o percentual de opções iguais às da equipe mais parecida no mesmo produto e às da própria equipe na rodada anterior (coeficiente de Dice sobre os conjuntos de opções). Como as opções são as mesmas para todas as equipes, coincidências são esperadas: o número indica escolhas iguais, não cópia. Como a segmentação é copiada de uma rodada para a seguinte, 100% em "igual à rodada anterior" indica que a equipe não reviu a segmentação daquele produto. As Rodadas 1 e 2 continuam com a comparação de texto.

### 11.5 Relatório da rodada (por que cada equipe teve o resultado que teve)

No painel, o botão **Relatório da rodada** abre, para cada rodada encerrada, uma aba por equipe. Só você vê esse relatório; ele não altera nota, ranking nem resultado. Cada aba traz:

- **Resultado em poucas palavras:** lucro ou prejuízo antes do imposto (o mesmo do ranking), receita, participação média, produtos com lucro e com prejuízo, e a variação da verba.
- **Para onde foi cada R$ 100 vendidos:** tributos, custo de produção, comunicação, distribuição, despesas administrativas e resultado, em reais e em percentual da receita bruta.
- **Produto a produto:** preço praticado e de referência, quanto a empresa recebe por unidade, custo de produção por unidade, sobra por unidade, unidades vendidas, participação (com a média da categoria), despesas e resultado.
- **O que explica o resultado:** pontos de atenção encontrados pelo sistema, cada um com a conta feita com os números da equipe. São verificados: preço abaixo do custo de produção; sobra por unidade menor que 10% do que a empresa recebe; despesas maiores que o lucro bruto; preço mínimo sem prejuízo para o volume vendido; comunicação zerada ou abaixo de 1% da receita do produto; preço mais de 10% abaixo da referência com participação abaixo da média da categoria; segmentação com contradições ou aderência abaixo de 0,5; verba usada abaixo de 70%; efeito do dólar e da inflação; e os alertas do alinhamento estratégico.
- **Para conversar com a equipe:** um parágrafo sobre o produto com o pior resultado, com a conta do preço mínimo, sem dizer o que a equipe deve decidir.

Os números são recalculados, na hora, a partir do que ficou gravado no fechamento, com as fórmulas do motor (Manual do Aluno, A.7 e C.5). A distribuição e as despesas administrativas de cada produto são obtidas por diferença entre os valores gravados. As frases são fixas e preenchidas com os números; não há texto livre da IA. Os limites (10%, 1%, 0,5 e 70%) são parâmetros do relatório, escolhidos para destacar casos claros, e não regras do jogo.


### 11.7 Ver como equipe (somente leitura)

No painel, o botão verde **Ver como equipe** abre as telas do aluno exatamente como a equipe escolhida vê (Resultados, Rodadas anteriores, Análise de concorrentes, Mix de Marketing e as demais). Serve para conferir o que os alunos estão vendo e para explicar um resultado com a tela deles aberta. Uma diferença: entre a preparação (180 minutos antes da abertura) e a abertura, o professor neste modo já vê o Boletim da semana e as análises prontas da próxima rodada, que os alunos só verão quando ela abrir.

- **Somente leitura:** enquanto o modo está ativo, o servidor recusa qualquer gravação; botões de salvar ou enviar mostram a mensagem "Modo Ver como equipe: somente leitura. Nada foi salvo."
- **Não deixa rastro na turma:** nenhuma conta é criada, nenhuma equipe é alterada e você não aparece como membro. As telas são abertas com os dados do líder da equipe (ou do primeiro membro, se não houver líder).
- **Para voltar:** use o botão "Voltar ao painel do professor" na faixa verde do topo. O botão "Sair" das telas do aluno encerra a sua sessão de professor.
- **Observação:** algumas telas do aluno geram conteúdo na primeira vez em que são abertas na rodada (por exemplo, o feedback e os insights de mercado); se você abrir antes da equipe, esse conteúdo é gerado nesse momento, igual ao que a equipe veria.

### 11.6 De onde vem cada número do relatório

Em cada linha da tabela "Produto a produto" e no quadro "Para onde foi cada R$ 100", o relatório mostra **onde o aluno encontra o número** e **a fórmula**. O mesmo guia está no Manual do Aluno, Apêndice E, para que a equipe possa refazer as contas sozinha.

- **Números que aparecem nas telas:** preço praticado (aba Preço e Rodadas anteriores); preço de referência (ficha do produto); custo de produção por unidade (quadro da aba Produto e Rodadas anteriores); unidades vendidas (Rodadas anteriores, aba Preço e Análise de concorrentes); participação por produto (Análise de concorrentes); comunicação (aba Promoção); distribuição (aba Praça); receita e lucro do produto (card do produto em Resultados e Rodadas anteriores); composição de cada R$ 100 e resultado da empresa (DRE); verba (Orçamento); segmentação lida (card do produto).
- **Números que a equipe calcula (Manual do Aluno, C.5):** quanto recebe por unidade (preço × 0,88); sobra por unidade; despesas por unidade; custo total por unidade; preço mínimo sem prejuízo (custo total ÷ 0,88).
- **O que não aparece separado na tela do aluno:** despesas administrativas por produto (só o total no DRE; fórmula na A.7); comunicação e distribuição, que o DRE soma em "Despesas com vendas" (separadas nas abas Promoção e Praça). A nota e os alertas do alinhamento estratégico aparecem para o aluno no card "Alinhamento Estratégico" da tela Resultados.


#### CLV: valor do cliente ao longo do tempo (turmas criadas a partir de 13/12/2026)

O CLV aparece na tela de Resultados e **não entra na nota**. Ele estima quanto as próximas compras de um cliente valem hoje, sem contar a primeira compra.

**CLV = m × r ÷ (1 + i − r)** (KOTLER; KELLER, 2019, p. 147-148; KUMAR; REINARTZ, 2018, p. 114)

- **m:** margem de contribuição da rodada ÷ unidades vendidas (já descontados impostos, produção, distribuição, comissão de marketplace, garantia e parcelamento).
- **r:** fidelização do cliente ÷ 100, até o limite de 90%. É o indicador do próprio simulador, não uma taxa de recompra medida no mercado.
- **i:** 15% ao ano convertidos ao prazo de recompra do produto: 1,15 elevado ao prazo em anos, menos 1. Kotler e Keller (2019, p. 147) indicam de 10% a 20%.
- **Vários produtos:** média ponderada pela receita. **Razão CLV/CAC:** CLV ÷ custo de aquisição por cliente.
- **Valor negativo** é possível: a equipe perde dinheiro em cada unidade vendida. **"Não calculado"** aparece quando o produto não vendeu ou não tem prazo de recompra.

**Exemplo:** smartphone com margem de R$ 300 por unidade e fidelização 50. O prazo é de 3,1 anos, e i = 1,15^3,1 − 1 = 54,2%. CLV = 300 × 0,50 ÷ (1 + 0,542 − 0,50) = R$ 143,92.

| Produto | Prazo de recompra | Origem |
|---|---|---|
| Smartphone | 3,1 anos | Média calculada sobre o Panorama Mobile Time/Opinion Box (jun. 2025; 2.039 brasileiros) |
| Tablet | 4 anos | S&P Global/451 Research (mar. 2024), consultado em resumo; valor próximo dos 4,2 anos do consumidor dos Estados Unidos em 2020 (Statista, em resumo). Não é dado brasileiro |
| Notebook | 5 anos | Idem |
| Smartwatch | 2,5 anos | Clutch, 379 usuários de dispositivos vestíveis em geral: 59% trocam a cada 2 a 3 anos |
| Whey Protein e Vitamina C | 1 mês | Duração da embalagem com uma dose por dia |
| Ômega 3 | 1 mês | Duração da embalagem: 60 cápsulas, com 2 a 3 por dia na instrução dos fabricantes (páginas de produtos da Pague Menos, 13/12/2026) |
| Probiótico | 1 mês | Duração da embalagem: 30 cápsulas, com 1 por dia na instrução dos fabricantes (páginas de produtos da Pague Menos e da Drogal, 13/12/2026) |
| Ração seca e Petisco | 1 mês | Sebrae (jun. 2024): 67% compram para o pet a cada 15 a 30 dias; não separa por produto |
| Brinquedo | 3 meses | GlobalPETS (set. 2026), 7 países com o Brasil; produtos de enriquecimento em geral |
| Caminha | Não calculado | Sem fonte |

**Limite da fórmula:** ela supõe retenção constante e não trata o cliente que troca de marca e depois volta (FARRIS et al., 2016, p. 174).

#### NPS: ponto de partida de cada setor (turmas criadas a partir de 13/12/2026)

**NPS = média do setor + (satisfação − 50) × 1,6**, entre −100 e +100. A satisfação 50 é a de uma oferta que entrega valor equivalente ao preço; essa empresa fica com o NPS médio do setor no Brasil. Com vários produtos, vale a média ponderada pela receita. O NPS entra na nota com peso de 15% (Seção 11.3).

| Setor do Simula+ | NPS médio | Segmento da pesquisa |
|---|---|---|
| Eletrônicos e Tecnologia | 68 | Informática e Eletrônicos |
| Pet Care | 61 | Produtos para Pet |
| Saúde e Bem-estar | 61 | Farmácias (aproximação: suplementos não têm segmento próprio) |

**Exemplo:** em Eletrônicos, satisfação 45 dá NPS 68 + (45 − 50) × 1,6 = 60.

**Fonte:** NPS Benchmarking 2026, com 590 mil avaliações de 642 marcas em 50 segmentos, cujas médias vão de 30 a 75 (MEIO & MENSAGEM, 2026). A pesquisa mede marcas conhecidas; uma empresa nova pode ter NPS menor. A variação de 1,6 ponto a cada ponto de satisfação é parâmetro do Simula+, não número tirado da literatura.

**Selo "Engajamento" da Análise de Mercado:** "excelente" a partir de 75 (maior média entre os segmentos), "bom" a partir da média do setor, "regular" a partir de 30 (menor média) e "baixo" abaixo disso.

**Turmas criadas até 12/12/2026:** NPS = (satisfação − 50) × 1,6, sem a média do setor.

### 11.8 Relatório gerencial da rodada (PDF dos alunos)

Desde 17/11/2026, o relatório gerencial substitui o Feedback Inteligente para os alunos. O simulador monta o PDF de cada empresa só com os números gravados no fechamento da rodada, sem texto de IA e sem dizer o que a equipe deve fazer. O layout segue as normas da ABNT no que se aplica (A4; margens de 3 cm à esquerda e em cima e de 2 cm à direita e embaixo; fonte equivalente à Arial, corpo 12 e espaçamento 1,5 no texto; título de tabela e de gráfico acima e fonte abaixo; logomarca só na primeira folha, que conta mas não mostra número; numeração a partir da segunda folha).

**Download obrigatório, aluno por aluno.** Encerrada a rodada, cada aluno, no primeiro acesso, vê a tela "Baixar relatório gerencial (PDF)" e só entra no simulador depois de baixar o seu. Vale só a última rodada encerrada em que a equipe teve resultado. O menu **Relatórios gerenciais** (antiga tela Feedback Inteligente) reúne os PDFs de todas as rodadas encerradas, para baixar de novo. Cada download aparece no **Relatório de Acessos às Rodadas** (aba Configurar) como "Relatório baixado", com o nome do aluno e o horário. No modo **Ver como equipe**, você não é bloqueado e o seu download não é registrado em nome do aluno; é por esse modo que você baixa o PDF de qualquer equipe.

**O que o relatório contém.**
1. Apresentação.
2. Painel de indicadores: rodada a rodada, com média e posição na turma; separa resultados financeiros, mercado e clientes, e decisões de marketing (KAPLAN; NORTON, 1996; FARRIS et al., 2016).
3. O que os números mostram: frases fixas preenchidas com os números, sem interpretação.
4. Análise de vendas: decomposição preço × volume (KOTLER; KELLER, 2019, p. 756).
5. Participação de mercado: participação de cada empresa e participação relativa (KOTLER; KELLER, 2019, p. 757).
6. Despesas de marketing em relação à receita (KOTLER; KELLER, 2019, p. 758).
7. Lucratividade por produto. O produto que não esteve na rodada aparece como "não vendido", com os valores das rodadas em que foi vendido.
8. Das análises às decisões: para cada produto, as notas das 5 Forças (com a rodada anterior), o quadrante da BCG, o público marcado na Segmentação, o que a empresa decidiu (preço, comunicação, canais) e se as duas coisas combinam pelas regras do alinhamento. Traz também o quadro que associa os quadrantes da BCG aos estágios do ciclo de vida do produto (KOTLER; KELLER, 2019, p. 45 e 380-381), com a nota de que essa associação é uma aproximação didática da disciplina, não do livro, e com as críticas ao conceito (p. 392). Quando todas as categorias têm o mesmo crescimento de mercado, o relatório avisa que os produtos só aparecem como ponto de interrogação ou estrela.
9. Alinhamento estratégico: cada alerta explicado em quatro partes (o que a análise diz, o que a empresa decidiu, por que não combina, quanto pesou), com os limites das regras convertidos em reais. As regras completas estão no Apêndice E.4 do Manual do Aluno.
10. Nota da rodada: a mesma conta do seu painel (Seção 11.3), indicador a indicador.
11. Fórmulas com os números da própria empresa.

**O que mudou para os alunos.** O feedback da IA deixou de ser gerado no encerramento (você ainda pode gerá-lo pelo botão do Ranking, Seção 11.1). Na tela Análises, saíram os cartões "Feedback da Rodada" e "Feedback da IA". A IA continua nas análises estratégicas da rodada, nos indicadores econômicos, nos eventos e no jornal.

### 11.9 O painel da equipe (Dashboard do aluno)

Na seção **Evolução da empresa**, o aluno vê um gráfico para cada indicador, por rodada encerrada: **Receita**, **Lucro antes do imposto**, **Participação de mercado** e **ROI**. Cada gráfico tem a sua unidade no título e a sua própria escala, o valor escrito em cada rodada e a rodada encerrada mais recente em azul. No gráfico do lucro, as barras abaixo da linha do zero são prejuízo.

Nas turmas criadas a partir de 13/12/2026, há também o gráfico **Nota da equipe**, com a nota de 0 a 100 de cada rodada (a mesma do Sistema de Notas, Seção 11.3) e o aviso de que a nota final da disciplina é definida por você e pode ser diferente. Os gráficos mostram só os dados; a interpretação é tarefa da equipe.

## 12. A Aba Configurar

![Aba Configurar, com as quatro seções de configuração pouco frequente.](09-configurar-tab.jpg)

![Aba Configurar rolada até o final, mostrando o botão de configuração de mercado e a Zona de Perigo.](17-configurar-completo.jpg)

A aba **Configurar** reúne o que você mexe com pouca frequência, depois da configuração inicial da turma:

1. **Abrir Configurações de Mercado** — já descrita na Seção 3.1.
- **Conjuntura Brasil (economia e política)** — mostra os indicadores oficiais (IBGE e Banco Central do Brasil) e o texto de conjuntura que a IA usa na PESTEL, nos eventos e no boletim. O texto padrão é atualizado pelo sistema (com data e fontes); se quiser, edite-o para a sua turma e clique em **Salvar para esta turma**, ou use **Voltar ao texto padrão**. Mantenha o texto factual, datado e neutro em temas políticos.
- **Relatório de Acessos** — um painel expansível que mostra o histórico de acessos dos alunos à turma (quem acessou, quando), com exportação em CSV. O resumo por aluno e por rodada fica na aba **Equipes**, no cartão **Registro de atividades dos alunos**: uma tabela por equipe, com um **X**, a data e o horário da primeira vez em que cada aluno acessou o painel, baixou o relatório gerencial, acertou as perguntas sobre o relatório, leu o Simula+ News, abriu as ferramentas estratégicas, gravou cada análise e gravou ou enviou o mix de marketing. O traço indica que não há registro. Escolha a rodada na lista e use **Baixar PDF** se precisar do documento. A leitura do relatório é registrada quando o aluno baixa o PDF; consultar os resultados só na tela não conta.
- **Aviso de participação** (aba **Aula**): lista, para a rodada mais recente, os alunos sem nenhuma atividade registrada e os que só acessaram o painel, com a equipe de cada um. Some quando todos participam. É o registro do sistema: um aluno pode ter ajudado a equipe sem entrar com a própria conta.
- **E-mails de atenção da rodada encerrada** — depois do encerramento de cada rodada, o sistema prepara um e-mail para cada equipe que teve **prejuízo na rodada** ou **queda da participação média de mercado** em relação à rodada anterior. O número de e-mails à espera aparece ao lado do título. Leia o texto, altere o assunto ou a mensagem se quiser e clique em **Enviar para a equipe** ou em **Descartar**. Nada é enviado sem o seu clique. O e-mail vai para todos os integrantes, com cópia para você, e traz só os números da rodada e a indicação do relatório gerencial. A lista é sempre a da rodada encerrada mais recente: resolva os e-mails antes de encerrar a seguinte.
- **Enviar Email para Equipes** — permite mandar uma mensagem por email para uma ou mais equipes da turma diretamente pelo sistema. Pelo botão **Anexar PDF** é possível incluir arquivos em PDF (até 5 arquivos, no máximo 10 MB no total); outros formatos não são aceitos. Cada membro das equipes selecionadas recebe o email com os anexos, e você recebe uma cópia.
2. **Excluir Turma** (dentro da **Zona de Perigo**) — exclusão definitiva da turma. Apaga permanentemente equipes, alunos matriculados nela, rodadas e todas as decisões. Não há como desfazer; use apenas quando tiver certeza absoluta.

## 13. Painel de Administração (Dados Brutos)

![Painel de Administração, aba Usuários.](10-admin-usuarios.jpg)

![Painel de Administração, aba Turmas.](11-admin-turmas.jpg)

O botão **Admin**, no topo do Painel do Professor, abre um painel separado com seis abas de dados brutos, sempre restritos às suas próprias turmas: **Usuários**, **Turmas**, **Equipes**, **Rodadas**, **Mix Marketing** e **Eventos**. É útil quando você precisa consultar ou conferir um dado específico fora do fluxo normal das telas (por exemplo, verificar rapidamente um registro de decisão de uma equipe). Para o uso do dia a dia descrito neste manual, você não vai precisar dele — ele é um recurso de consulta avançada, não uma etapa obrigatória do fluxo.

## 14. Recuperação de Senha dos Alunos

Quando um aluno esquece a senha, ele tem duas opções na tela de login, no link **"Esqueci minha senha"**:

1. **Aba "Código"**: no momento do cadastro, cada aluno recebe um código de recuperação no formato `XXXX-XXXX-XXXX`, mostrado uma única vez, em uma janela que pede explicitamente para ele guardar ou fotografar o código. Com email + código + nova senha, o aluno redefine a senha na hora, sem depender de email.
2. **Aba "Email"**: um link de redefinição de senha, válido por 1 hora, é enviado para o email cadastrado do aluno.

Se nenhuma das duas formas funcionar, você pode gerar uma **senha temporária** para o aluno (válida por 1 hora). No primeiro login com ela, o sistema exige que o aluno crie uma senha nova antes de liberar qualquer outra tela; essa exigência é feita pelo servidor, não só pela tela. Toda troca ou redefinição de senha encerra as outras sessões abertas daquele aluno.

Por segurança, o login, o cadastro e a recuperação de senha têm limite de tentativas seguidas por email. Um aluno que errar a senha muitas vezes precisa aguardar alguns minutos; os demais alunos do laboratório, mesmo usando a mesma rede, não são afetados.

Vale orientar a turma, logo na apresentação do sistema, a guardar esse código de recuperação assim que se cadastrarem — é o caminho mais rápido, e o código não é mostrado de novo depois.

## 15. Checklist Resumido

Para consulta rápida, depois de já ter lido o manual completo uma vez:

1. Criar a turma (Nome da Turma é o único campo obrigatório).
2. Completar a configuração de mercado em Configurar → Configuração de Mercado (use **Preencher com dados reais do setor** para tamanho, crescimento e consumidores potenciais) e conferir a Conjuntura Brasil.
3. Informar aos alunos o nome da turma: eles se cadastram com o email institucional, escolhem a turma e formam as equipes de 3 alunos (sem poder sair depois), escolhendo o líder em consenso. A rodada só abre quando todas as equipes estiverem no tamanho certo (Seção 5).
4. Aguardar os alunos formarem suas próprias equipes (você não cria equipes).
5. Definir as datas e horários de cada rodada no calendário (rodada de teste: vários dias, até 23h59 do último; rodadas que valem nota, inclusive a Rodada 1: dia da aula, abertura no horário da aula e fechamento sugerido 2 horas depois) ou definir a quantidade de produtos e clicar em Iniciar Rodada. Marcar a última rodada do ano letivo.
6. Acompanhar submissões e, se quiser, criar ou gerar eventos de mercado.
7. Conferir se todas as equipes enviaram decisões antes de clicar em Encerrar Rodada.
8. Analisar o ranking e o Relatório de Alinhamento na aba Analisar.
9. Repetir os passos 5 a 8 para cada rodada seguinte.
10. A partir da primeira rodada concluída, consultar o Sistema de Notas (rodada sem envio vale 0).
11. A cada 12 rodadas, acompanhar o Fechamento anual e as reflexões das equipes (botão Fechamento anual).

## 16. Solução de Problemas Comuns

**Uma equipe ficou de fora dos resultados de uma rodada** — normalmente é porque ela não enviou nenhuma decisão antes do encerramento (Seção 9). Não há aviso automático disso; é preciso conferir antes de encerrar. Dois pontos importantes para reduzir esse risco:

- **A responsabilidade pelo envio é do líder da equipe**: o sistema só permite que o líder salve e envie as decisões de Mix de Marketing (e também a identidade da empresa e a segmentação) — os demais membros acompanham em modo de visualização. Equipe sem líder não consegue enviar: confira no seu painel se alguma aparece com **Sem líder escolhido**. Se uma equipe está com decisões pendentes, é o líder quem precisa entrar e clicar em enviar; vale reforçar isso com a turma logo no início.
- **Recomendação de prazo**: cerca de **3 horas antes do horário previsto para encerrar a rodada** (manualmente ou por agendamento, Seção 10), verifique na aba Aula quais equipes ainda não enviaram e avise **todos os membros** dessas equipes — não só o líder, já que a equipe inteira participa da decisão e qualquer membro pode trocar o líder se ele não estiver disponível. A forma mais direta é pelo recurso **Enviar Email para Equipes** (Seção 12): selecione a(s) equipe(s) pendente(s) e envie a mensagem — o sistema manda o email para o endereço cadastrado de cada membro da equipe automaticamente, não é preciso digitar os emails um a um. Isso dá tempo hábil para a equipe corrigir antes do fechamento, já que o sistema não bloqueia nem avisa automaticamente sobre equipes pendentes.

**Uma rodada pré-adicionada abriu com só 1 produto por equipe, mesmo eu tendo configurado mais** — é o comportamento das rodadas criadas pelo botão "Adicionar" e abertas pelo agendamento (Seção 7.1). Para usar outra quantidade, abra essa rodada pelo botão "Iniciar Rodada", que respeita o seletor de produtos.

**Um aluno diz que se cadastrou mas não consegue fazer nada** — ele ainda precisa escolher a turma no Dashboard e entrar em uma equipe (Seção 4). Se a equipe dele não consegue enviar decisões, verifique se ela já escolheu o líder.

**Não consigo achar onde configurar algo, e o botão de ajuda "Onde está o quê?" do sistema me manda para uma aba que não existe** — esse painel de ajuda interno ainda referencia nomes antigos de abas (por exemplo, "Resultados" e "Notas", que hoje são a aba "Analisar"; ou "Visão Geral" e "Acessos", que hoje ficam dentro de "Aula" e "Configurar"). Use a estrutura de abas real descrita neste manual (Aula, Equipes, Analisar, Configurar) em vez do texto desse painel.

![O painel "Onde está o quê?" (Mapa do Painel do Professor) ainda referencia abas antigas, como "Aba Rodadas" e "Aba Resultados".](13-onde-esta-o-que.jpg)

**O aluno não consegue se cadastrar** — confira se o email usado é institucional (termina no domínio aceito pelo sistema). Qualquer outro email é recusado automaticamente, com uma mensagem de erro explicando o motivo.

**As equipes não conseguem acessar as Decisões de Marketing Mix** — lembre que SWOT, Porter, BCG e PESTEL são obrigatórias antes; a Segmentação não bloqueia, mas conta na nota (Seção 8).

---

## Apêndice A — Fundamentação Teórica

Nenhuma regra do simulador foi criada de forma arbitrária: cada ferramenta de análise estratégica e cada decisão de Mix de Marketing tem uma teoria de referência específica, que orientou tanto o desenho pedagógico quanto — sempre que aplicável — a lógica de cálculo implementada no sistema. Esta seção existe para que você possa, em sala de aula, dizer ao aluno não apenas "preencha a Matriz BCG", mas "preencha a Matriz BCG porque ela aplica o modelo de Bruce Henderson (1970) de gestão de portfólio de produtos".

### A.1 As cinco ferramentas de diagnóstico estratégico

As cinco ferramentas ficam na tela **Estratégia**. Quatro delas são pré-requisito obrigatório para a equipe acessar a tela de Decisões (Marketing Mix); a quinta (Segmentação de Mercado) não bloqueia esse acesso, mas compõe a pontuação de Alinhamento Estratégico da equipe (ver Seção 11.2).

| Ferramenta | Autor(es) de referência | Conceito-chave | O que ela ensina ao aluno |
|---|---|---|---|
| **Análise SWOT** | Albert Humphrey (década de 1960); Kotler & Armstrong; Pride & Ferrell; Hoskisson, Hitt, Ireland & Harrison | Diagnóstico interno (Forças/Fraquezas) e externo (Oportunidades/Ameaças) | Ligar o autodiagnóstico da empresa a uma decisão concreta — no simulador, a coerência entre a SWOT declarada e o preço praticado é verificada automaticamente |
| **5 Forças de Porter** | Michael Porter (1979; 1980; 2008a; 2008b) | Intensidade competitiva do setor (rivalidade, poder de barganha de clientes e fornecedores, ameaça de novos entrantes e de substitutos) | Traduzir a leitura do ambiente competitivo em decisões de preço e investimento promocional |
| **Matriz BCG** | Bruce Henderson / Boston Consulting Group (1970) | Gestão de portfólio por crescimento de mercado (corte em 10% ao ano) × participação relativa (empresa ÷ maior concorrente, corte em 1,0×), no desenho original: escala logarítmica com a participação alta à esquerda e bolhas proporcionais à receita (Estrela, Vaca Leiteira, Ponto de Interrogação, Abacaxi) | Diferenciar a lógica de investimento conforme a posição do produto no portfólio; no simulador, o sistema calcula a posição com as participações reais da última rodada. Kotler e Keller (2019, p. 45) aplicam a matriz a unidades de negócio e registram que esses modelos de portfólio caíram em desuso por serem considerados simplistas e subjetivos; vale apresentar a ressalva aos alunos |
| **PESTEL** | Hoskisson, Hitt, Ireland & Harrison; Kotler & Armstrong; Piercy, Hooley & Nicoulaud | Macroambiente (Político, Econômico, Social, Tecnológico, Ambiental, Legal) | Conectar variáveis macroambientais amplas a decisões táticas de preço e canal |
| **Segmentação — B2C** | Kotler & Keller (modelo STP: Segmentation, Targeting, Positioning); Wedel & Kamakura | Critérios demográfico, geográfico, psicográfico e comportamental | Ajustar preço e canal ao segmento-alvo declarado, evitando dissonância entre discurso e prática |
| **Segmentação — B2B** | Hutt & Speh; Kotler & Armstrong | Variáveis firmográficas e centro de compras organizacional | Reconhecer que a lógica de segmentação organizacional difere estruturalmente da segmentação de consumidor final |

### A.2 As decisões de Mix de Marketing (4 Ps)

| Decisão | Autor(es) de referência | Ideia central aplicada |
|---|---|---|
| Qualidade e Características do Produto | Kotler & Armstrong (três níveis de produto; produto ampliado); Pride & Ferrell | Produto como pacote de benefícios — qualidade superior custa mais e não é "grátis" |
| Posicionamento de Marca | Ries & Trout; Piercy, Hooley & Nicoulaud | Posicionamento como disputa pela percepção do consumidor; consistência da mensagem |
| Estratégia e Valor de Preço | Kotler & Armstrong; Piercy, Hooley & Nicoulaud | Preço como único elemento do mix que gera receita diretamente, e como sinal de valor percebido |
| Canais e Cobertura de Distribuição | Pride & Ferrell; Kotler & Armstrong; Piercy, Hooley & Nicoulaud | Distribuição como conjunto de decisões de canal e alcance, com custo de oportunidade |
| Seleção de Mídias e Intensidade Promocional | Kotler & Armstrong (mix promocional); Krugman (1972), Naples (1979), Tellis (1997) — frequência efetiva de mídia; Pride & Ferrell | Planejar composição e intensidade de mídia sob restrição orçamentária, com retornos decrescentes |
| Identidade da Empresa (nome, slogan, logomarca) | Aaker (1991) — Brand Equity | Construção de identidade de marca como exercício próprio, complementar ao cálculo financeiro |

### A.3 O elo entre teoria e prática: o Alinhamento Estratégico

A pontuação de Alinhamento Estratégico (Seção 11.2) não é uma ferramenta isolada: é o mecanismo que conecta as cinco ferramentas de diagnóstico (A.1) às decisões de Mix de Marketing (A.2). Cada uma das cinco ferramentas contribui igualmente para o bloco de coerência (70% da pontuação); a completude das cinco ferramentas soma os 30% restantes. Pedagogicamente, é neste ponto que o simulador testa se o aluno integrou diagnóstico e execução — não apenas se preencheu cada instrumento isoladamente. Nas turmas com análises prontas, o teste passa a ser se a equipe lê o diagnóstico entregue e decide de forma coerente com ele e com a própria segmentação.

## Apêndice B — Setores de Mercado Disponíveis

Os setores disponíveis para configurar uma turma (Seção 3) são:

1. Eletrônicos e Tecnologia
2. Alimentos e Bebidas
3. Vestuário e Moda
4. Cosméticos e Beleza
5. Móveis e Decoração
6. Automotivo
7. Esportes e Fitness
8. Saúde e Bem-estar
9. Educação e Cursos
10. Pet Care
11. Construção e Materiais (não é oferecido para turmas novas desde out/2026: a verba real de marketing do setor, 1% da receita, não paga nenhuma mídia no jogo; turmas que já usam o setor continuam funcionando)
12. Entretenimento e Mídia

Cada setor tem quatro categorias de produto associadas e dados de referência de tamanho de mercado e crescimento, com fonte e ano (Seção 3.1). Os números vêm de entidades setoriais e órgãos oficiais (base 2024 na maioria dos setores) e são revisados uma vez por ano. Alguns são estimativas, e isso aparece indicado na tela:

| Setor | Tamanho de referência | Crescimento | Fonte principal |
|---|---|---|---|
| Eletrônicos e Tecnologia | R$ 227 bi | 11% | Abinee (2024) |
| Alimentos e Bebidas | R$ 918 bi (mercado interno) | 6,1% (real) | ABIA (2024) |
| Vestuário e Moda | R$ 215 bi | 7% | Abit (2024) |
| Cosméticos e Beleza | cerca de R$ 200 bi (estimativa) | 7% | Abihpec/Euromonitor (2024) |
| Móveis e Decoração | R$ 91,5 bi | 12,1% | Abimóvel (2024) |
| Automotivo (reposição de autopeças) | R$ 43 bi | 3,3% | McKinsey para Sindipeças/Abipeças (2024) |
| Esportes e Fitness | R$ 183,4 bi (PIB do Esporte, estimativa) | 8% | Sou do Esporte/EY (2023); Abenutri (2024) |
| Saúde e Bem-estar | R$ 160,7 bi (mercado farmacêutico) | 12,9% | CMED/Anvisa (2024) |
| Educação e Cursos | R$ 44,7 bi (graduação privada, estimativa) | 3,3% | Censo INEP 2024; Hoper/ABMES |
| Pet Care | R$ 77 bi | 12,1% | Abinpet/Instituto Pet Brasil (2024) |
| Construção e Materiais | R$ 318,6 bi | 6,1% | Abramat/Ecconit (2024) |
| Entretenimento e Mídia | cerca de R$ 279 bi (estimativa) | 6,7% | PwC (2024) |

Atenção: em alguns setores, o dado disponível cobre um recorte diferente dos produtos do jogo. Em Saúde e Bem-estar, por exemplo, o número é do mercado farmacêutico, enquanto as categorias do jogo são suplementos. Ajuste os campos da turma se quiser um recorte mais próximo.

### B.1 Preço médio de cada categoria

Cada categoria tem um **preço médio real**, usado como referência de preço no cálculo dos resultados e mostrado aos alunos na Análise de Mercado (aba Setor), com a unidade e a fonte. A ordem de preferência das fontes é:

1. **Fonte institucional**, quando existe (IDC, Procon, as próprias empresas, pesquisa Hoper/ABMES).
2. **Levantamento de preços em lojas online**: mediana das ofertas reunidas no comparador Buscapé em 17/10/2026, sem kits nem pacotes. Reflete o mercado de massa e o varejo on-line, que pode ficar acima do preço de gôndola em itens de supermercado.

A coluna Confiança indica **alta** (fonte institucional), **média** (levantamento com muitas ofertas) ou **baixa** (poucas ofertas). Em Educação e Entretenimento, que são **serviços**, o preço é uma mensalidade, assinatura ou ingresso.

| Setor | Categoria | Unidade | Preço médio | Confiança |
|---|---|---|---|---|
| Eletrônicos e Tecnologia | Smartphone | unidade | R$ 2.557,00 | alta |
| Eletrônicos e Tecnologia | Tablet | unidade | R$ 1.573,00 | média |
| Eletrônicos e Tecnologia | Notebook | unidade | R$ 3.430,00 | média |
| Eletrônicos e Tecnologia | Smartwatch | unidade | R$ 1.564,00 | média |
| Alimentos e Bebidas | Refrigerante | garrafa 2 L | R$ 14,90 | média |
| Alimentos e Bebidas | Suco Natural | 1 L (integral) | R$ 30,22 | baixa |
| Alimentos e Bebidas | Snack Saudável | unidade (barra) | R$ 16,99 | média |
| Alimentos e Bebidas | Chocolate | barra 90 g | R$ 11,83 | alta |
| Vestuário e Moda | Tênis Esportivo | par | R$ 98,90 | média |
| Vestuário e Moda | Jaqueta | unidade | R$ 192,95 | média |
| Vestuário e Moda | Mochila | unidade | R$ 238,25 | média |
| Vestuário e Moda | Relógio de Pulso | unidade (analógico) | R$ 389,90 | média |
| Cosméticos e Beleza | Perfume | frasco 100 ml | R$ 123,41 | média |
| Cosméticos e Beleza | Creme Facial | unidade | R$ 53,90 | média |
| Cosméticos e Beleza | Shampoo | frasco | R$ 32,99 | média |
| Cosméticos e Beleza | Batom | unidade | R$ 30,08 | média |
| Móveis e Decoração | Sofá | unidade (3 lugares) | R$ 1.437,34 | média |
| Móveis e Decoração | Mesa de Jantar | unidade (4 lugares) | R$ 828,73 | média |
| Móveis e Decoração | Luminária | unidade (de mesa) | R$ 75,91 | média |
| Móveis e Decoração | Estante | unidade | R$ 343,77 | média |
| Automotivo | Óleo de Motor | 1 L (sintético 5W30) | R$ 52,08 | média |
| Automotivo | Filtro de Ar | unidade | R$ 22,84 | baixa |
| Automotivo | Pastilha de Freio | jogo (dianteira) | R$ 116,41 | média |
| Automotivo | Amortecedor | unidade (dianteiro) | R$ 400,50 | média |
| Esportes e Fitness | Tênis de Corrida | par | R$ 341,24 | média |
| Esportes e Fitness | Bicicleta | unidade (aro 29) | R$ 1.145,37 | média |
| Esportes e Fitness | Bola de Futebol | unidade | R$ 132,40 | média |
| Esportes e Fitness | Smartband | unidade | R$ 354,02 | média |
| Saúde e Bem-estar | Vitamina C | frasco | R$ 44,26 | média |
| Saúde e Bem-estar | Whey Protein | pote 900 g | R$ 177,90 | média |
| Saúde e Bem-estar | Ômega 3 | frasco | R$ 75,91 | média |
| Saúde e Bem-estar | Probiótico | frasco | R$ 72,89 | média |
| Educação e Cursos | Curso Técnico | mensalidade | R$ 109,00 | média |
| Educação e Cursos | Graduação EAD | mensalidade | R$ 214,00 | alta |
| Educação e Cursos | Graduação Presencial | mensalidade | R$ 835,00 | alta |
| Educação e Cursos | Pós-graduação (Especialização/MBA) | mensalidade | R$ 550,00 | média |
| Pet Care | Ração seca | saco 15 kg | R$ 175,89 | média |
| Pet Care | Petisco | pacote 500 g | R$ 29,00 | média |
| Pet Care | Brinquedo | unidade (mordedor) | R$ 21,76 | média |
| Pet Care | Caminha | unidade | R$ 67,85 | média |
| Construção e Materiais | Cimento | saco 50 kg | R$ 47,37 | média |
| Construção e Materiais | Tinta Látex | lata 18 L | R$ 337,25 | média |
| Construção e Materiais | Porcelanato | caixa (60×60) | R$ 77,51 | baixa |
| Construção e Materiais | Torneira | unidade (cozinha) | R$ 218,80 | média |
| Entretenimento e Mídia | Streaming de Vídeo | assinatura mensal | R$ 44,90 | alta |
| Entretenimento e Mídia | Streaming de Música | assinatura mensal | R$ 23,90 | alta |
| Entretenimento e Mídia | Jogo Digital | unidade (lançamento) | R$ 399,90 | alta |
| Entretenimento e Mídia | Ingresso de Show | ingresso | R$ 200,00 | média |

### B.2 Margens e verba de marketing por setor

| Fonte | Uso |
|---|---|
| **Margens:** Damodaran (NYU Stern), *Margins by Sector – Emerging Markets*, jan. 2026. Pet Care usa a categoria varejo especializado como aproximação. | Custo dos produtos no novo motor de resultados, a partir da Rodada 1 do jogo |
| **Verba de marketing:** Gartner CMO Spend Survey 2025 (América do Norte e Europa); para Construção, The CMO Survey (Duke), 2024. Não há pesquisa brasileira por setor; são referências internacionais. | Verba das rodadas, pelo método da porcentagem sobre as vendas (Kotler e Keller), no novo motor |

| Setor | Margem bruta | Margem líquida | Verba de marketing (% da receita) |
|---|---|---|---|
| Eletrônicos e Tecnologia | 18,6% | 1,7% | 9,5% |
| Alimentos e Bebidas | 23,5% | 5,1% | 9,7% |
| Vestuário e Moda | 22% | 4,2% | 7,7% |
| Cosméticos e Beleza | 47,5% | 5,5% | 9,7% |
| Móveis e Decoração | 27,9% | 8,2% | 9,5% |
| Automotivo | 18,8% | 4,5% | 9,5% |
| Esportes e Fitness | 31,8% | 3,9% | 7,7% |
| Saúde e Bem-estar | 45,6% | 10% | 9% |
| Educação e Cursos | 51,1% | 13,4% | 7,7% |
| Pet Care | 32,1% | 3,5% | 7,7% |
| Construção e Materiais | 23,9% | 3,8% | 1% |
| Entretenimento e Mídia | 58,5% | 12,1% | 7,7% |

## Apêndice C — Referências Bibliográficas (ABNT)

As obras abaixo compõem o aparato acadêmico incorporado ao Simula+. Duas entradas têm a edição/editora da tradução brasileira ainda não confirmada com segurança bibliográfica — isso está sinalizado explicitamente, em vez de apresentar uma edição não verificada como certa.

AAKER, David A. **Managing Brand Equity**. New York: Free Press, 1991.

ANSOFF, H. Igor. Strategies for Diversification. **Harvard Business Review**, 1957.

ARMSTRONG, J. Scott; GREEN, Kesten C. Competitor-oriented objectives: the myth of market share. **International Journal of Business**, v. 12, n. 1, p. 117-136, 2007.

ASSAF NETO, Alexandre. **Finanças Corporativas e Valor**. 7. ed. São Paulo: Atlas, 2014.

BIJMOLT, Tammo H. A.; VAN HEERDE, Harald J.; PIETERS, Rik G. M. New empirical generalizations on the determinants of price elasticity. **Journal of Marketing Research**, v. 42, n. 2, p. 141-156, 2005.

BUZZELL, Robert D.; GALE, Bradley T.; SULTAN, Ralph G. M. Market share: a key to profitability. **Harvard Business Review**, v. 53, n. 1, p. 97-106, 1975.

BUZZELL, Robert D.; GALE, Bradley T. **The PIMS Principles: Linking Strategy to Performance**. New York: Free Press, 1987.

CABRAL, Luís M. B. **Introduction to Industrial Organization**. Cambridge: MIT Press, 2000.

CHIAVENATO, Idalberto; SAPIRO, Arão. **Planejamento Estratégico: Fundamentos e Aplicações**. Rio de Janeiro: Elsevier, 2003.

BELL, David E.; KEENEY, Ralph L.; LITTLE, John D. C. A market share theorem. **Journal of Marketing Research**, v. 12, n. 2, p. 136-141, 1975.

ABEP – ASSOCIAÇÃO BRASILEIRA DE EMPRESAS DE PESQUISA. **Evolução das classes econômicas no Brasil**. São Paulo: ABEP, 2026. Disponível em: https://abep.org. Acesso em: 31 out. 2026.

ATLASINTEL. **Consumo de suplementos e prática esportiva no Brasil**. Jan. 2026. Resultados publicados por O Povo, Fortaleza, 29 jan. 2026. Acesso em: 13 dez. 2026.

ABAD – ASSOCIAÇÃO BRASILEIRA DE ATACADISTAS E DISTRIBUIDORES. Faturamento do atacado distribuidor chega a R$ 616,6 bilhões em 2025. São Paulo: ABAD, 13 maio 2026. Disponível em: https://abad.com.br. Acesso em: 31 out. 2026.

CETIC.BR – CENTRO REGIONAL DE ESTUDOS PARA O DESENVOLVIMENTO DA SOCIEDADE DA INFORMAÇÃO. **TIC Domicílios 2025: principais resultados**. São Paulo: Comitê Gestor da Internet no Brasil, 2025. Disponível em: https://cetic.br. Acesso em: 31 out. 2026.

BROADBENT, Simon. One way TV advertisements work. **Journal of the Market Research Society**, v. 21, n. 3, p. 139-166, 1979.

CHRISTENSEN, Clayton M. **The Innovator's Dilemma: When New Technologies Cause Great Firms to Fail**. Boston: Harvard Business School Press, 1997.

COOPER, Lee G.; NAKANISHI, Masao. **Market-Share Analysis: Evaluating Competitive Marketing Effectiveness**. Boston: Kluwer Academic Publishers, 1988.

DAMODARAN, Aswath. **Investment Valuation: Tools and Techniques for Determining the Value of Any Asset**. 3. ed. Hoboken: Wiley Finance, 2012.

DRÈZE, Xavier; HUSSHERR, François-Xavier. Internet advertising: Is anybody watching? **Journal of Interactive Marketing**, 2003.

DRUCKER, Peter F. **The Essential Drucker: The Best of Sixty Years of Peter Drucker's Essential Writings on Management**. New York: HarperBusiness, 2001.

FARRIS, Paul W.; BENDLE, Neil T.; PFEIFER, Phillip E.; REIBSTEIN, David J. **Marketing Metrics: The Definitive Guide to Measuring Marketing Performance**. 2. ed. Upper Saddle River: Pearson Education, 2010.

FARRIS, Paul W.; BENDLE, Neil T.; PFEIFER, Phillip E.; REIBSTEIN, David J. **Marketing Metrics: The Manager's Guide to Measuring Marketing Performance**. 3. ed. Upper Saddle River: Pearson, 2016.

FISHER, Marshall L.; GALLINO, Santiago; XU, Joseph Jiaqi. The value of rapid delivery in omnichannel retailing. **Journal of Marketing Research**, v. 56, n. 5, p. 732-748, 2019.

GITMAN, Lawrence J. **Princípios de Administração Financeira**. 12. ed. São Paulo: Pearson Prentice Hall, 2010.

GUAJARDO, Jose A.; COHEN, Morris A.; NETESSINE, Serguei. **Service competition and product quality in the U.S. automobile industry**. Fontainebleau: INSEAD, 2012. (Working paper 2012/54/TOM/ACGRE).

HENDERSON, Bruce D. **The Product Portfolio**. Boston: Boston Consulting Group, 1970.

HOSKISSON, Robert E.; HITT, Michael A.; IRELAND, R. Duane; HARRISON, Jeffrey S. **Estratégia Competitiva**. São Paulo: Cengage Learning, 2013.

HUTT, Michael D.; SPEH, Thomas W. **Business Marketing Management: B2B**. Mason: Cengage Learning. [Edição consultada não confirmada com segurança.]

JOHNSON, Gerry; SCHOLES, Kevan; WHITTINGTON, Richard. **Explorando a Estratégia Corporativa: Texto e Casos**. 7. ed. Porto Alegre: Bookman, 2007.

KAPLAN, Robert S.; NORTON, David P. **The Balanced Scorecard: Translating Strategy into Action**. Boston: Harvard Business School Press, 1996.

KOTLER, Philip; ARMSTRONG, Gary. **Princípios de Marketing**. 15. ed. São Paulo: Pearson Education do Brasil, 2018.

KOTLER, Philip; KELLER, Kevin Lane. **Administração de Marketing**. 15. ed. São Paulo: Pearson Education do Brasil, 2019.

KUMAR, V.; REINARTZ, Werner. **Customer Relationship Management: Concept, Strategy, and Tools**. 3. ed. Berlin: Springer, 2018.

KRUGMAN, Herbert E. Why three exposures may be enough. **Journal of Advertising Research**, v. 12, n. 6, p. 11-14, 1972.

MAESEN, Stijn; ANG, Dionysius. Buy now, pay later: impact of installment payments on customer purchases. **Journal of Marketing**, v. 89, n. 3, p. 13-35, 2025.

MEIO & MENSAGEM. As marcas mais recomendadas do Brasil, segundo o NPS Benchmarking 2026. **Meio & Mensagem**, São Paulo, 18 maio 2026. Disponível em: https://www.meioemensagem.com.br/marketing/as-marcas-mais-recomendadas-do-brasil-segundo-o-nps-benchmarking-2026. Acesso em: 13 dez. 2026.

MINTZBERG, Henry; AHLSTRAND, Bruce; LAMPEL, Joseph. **Safári de Estratégia: Um Roteiro pela Selva do Planejamento Estratégico**. 2. ed. Porto Alegre: Bookman, 2010.

NAPLES, Michael J. **Effective Frequency: The Relationship Between Frequency and Advertising Effectiveness**. New York: Association of National Advertisers, 1979.

OPINION BOX. **Mercado Pet no Brasil 2026**. Belo Horizonte: Opinion Box, abr. 2026. Acesso em: 13 dez. 2026.

PIERCY, Nigel F.; HOOLEY, Graham J.; NICOULAUD, Brigitte. **Estratégia de Marketing e Posicionamento Competitivo**. 5. ed. São Paulo: Pearson Prentice Hall, 2017.

PORTER, Michael E. **Competitive Strategy: Techniques for Analyzing Industries and Competitors**. New York: Free Press, 1980.

PORTER, Michael E. How competitive forces shape strategy. **Harvard Business Review**, v. 57, n. 2, p. 137-145, mar./abr. 1979.

PORTER, Michael E. **Vantagem Competitiva: Criando e Sustentando um Desempenho Superior**. Rio de Janeiro: Elsevier, 1989.

PORTER, Michael E. What is strategy? **Harvard Business Review**, v. 74, n. 6, p. 61-78, nov./dez. 1996.

PORTER, Michael E. **Estrategia Competitiva: Técnicas para el Análisis de los Sectores Industriales y de la Competencia**. Ed. rev., 38. reimpr. México: Grupo Editorial Patria, 2008a.

PORTER, Michael E. The five competitive forces that shape strategy. **Harvard Business Review**, v. 86, n. 1, p. 78-93, jan. 2008b.

PRIDE, William M.; FERRELL, O. C. **Fundamentos de Marketing: Conceitos e Estratégias**. São Paulo: Cengage Learning, 2015.

PWC. **Mercado da maioria: destaques – produtos pets**. São Paulo: PwC Brasil, 2023. Consultado em resumo. Acesso em: 13 dez. 2026.

REICHHELD, Frederick F. **The Ultimate Question: Driving Good Profits and True Growth**. Boston: Harvard Business School Press, 2006.

ROGERS, Everett M. **Diffusion of Innovations**. 5. ed. New York: Free Press, 2003.

RIES, Al; TROUT, Jack. **Posicionamento: A Batalha por sua Mente**. São Paulo: Pearson Makron Books, 2009.

TELLIS, Gerard J. Effective frequency: One exposure or three factors? **Journal of Advertising Research**, v. 37, n. 4, 1997.

THOMPSON, Arthur A.; STRICKLAND, A. J. **Strategic Management: Concepts and Cases**. 12. ed. Boston: McGraw-Hill, 2000.

TIROLE, Jean. **The Theory of Industrial Organization**. Cambridge: MIT Press, 1988.

VAN HEERDE, Harald J.; LEEFLANG, Peter S. H.; WITTINK, Dick R. **The estimation of pre- and postpromotion dips with store-level scanner data**. Groningen: University of Groningen, 1999.

VARIAN, Hal R. **Microeconomia: Uma Abordagem Moderna**. 8. ed. Rio de Janeiro: Elsevier, 2012.

VYGOTSKY, Lev S. **Mind in Society: The Development of Higher Psychological Processes**. Cambridge: Harvard University Press, 1978.

WEDEL, Michel; KAMAKURA, Wagner A. **Market Segmentation: Conceptual and Methodological Foundations**. 2. ed. Boston: Kluwer Academic Publishers. [Edição consultada não confirmada com segurança.]

---

**Versão**: 2.4
**Última Atualização**: Dezembro 2026
**Simula+ | Simulador de Marketing no Mercado**
