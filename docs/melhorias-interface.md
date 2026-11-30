# Melhorias de interface e funcionamento

## Interface

- Login com a escrita **Atend-Car** em Sonic Extra Bold branca, conforme a orientação final. Não depende de um asset externo de logo.
- Verde principal compartilhado com o sistema (`#2ECC71`), diagonais discretas e neon no card, botão, foco e ilustração automotiva. Layout desktop em duas colunas e mobile sem overflow.
- Dashboard com vencidos de qualquer mês, vencimentos de hoje e próximos sete dias; os cards filtram a lista no próprio dashboard. Clicar novamente no card ativo volta ao filtro Todos, sem navegar para outra página.
- Identidade visual interna preservada: fundos e cards cinza-azulados originais (`#0F1117` e `#1A1D27`), bordas neutras, cabeçalho Financeiro Atend-Car e verde somente nos destaques. Nenhuma sobrescrita dos tokens de fundo do sistema.
- Menu lateral recolhível como no layout anterior; atalhos no mobile e menu com teclado, Escape e bloqueio do foco nos elementos ocultos.
- Lista com busca, filtros de prazo, mês, intervalo, dia e fornecedor; banco e método são colunas opcionais. Cards no mobile e estados de carregamento, erro e vazio com ações claras.
- Fornecedores e histórico com busca, recuperação de falhas e cards no mobile. Detalhes do histórico podem ser expandidos sem truncar o conteúdo.
- Modais principais usam `dialog` nativo, foco contido/restaurado, Escape e confirmação de descarte. Os formulários bloqueiam novos envios enquanto salvam.
- Relatórios cancelam requisições antigas quando o período muda. A tela e o DRE em PDF usam o mesmo recorte inclusivo de vencimentos, incluindo intervalos com apenas um limite.
- Páginas secundárias e scanner carregam sob demanda.
- Administração, Relatórios, Metas e Perfil usam ícones SVG do mesmo conjunto do menu e do dashboard, sem emojis. Títulos, campos do perfil, seções expansíveis e ações seguem os cards e bordas neutras do sistema. Relatórios preservam as cores dos gráficos e a geração de PDF.
- As seções expansíveis compartilham `AccordionSection.jsx`, com identificação acessível e conteúdo fechado fora da navegação por teclado. As ações das metas usam o diálogo nativo compartilhado.
- Filtro de dia sempre visível junto de mês e fornecedor. O campo de categoria informa que nomes novos são criados ao salvar o boleto e aparecem nas sugestões seguintes.
- Filtros de data usam calendário nativo, com navegação entre meses. O filtro principal seleciona uma data completa de vencimento; em Relatórios, selecionar outra competência ajusta mês e ano e limpa o outro limite para manter o intervalo dentro do mês do relatório.

## Pagamentos, cadastro e scanner

- Seleção em lote inclui somente contas pendentes da página; mudar filtros limpa a seleção. A confirmação mostra quantidade, valor total, contas, banco, método e data.
- A ação se chama **Registrar pagamento**: atualiza o controle financeiro de um pagamento já realizado.
- O registro individual, o lote e a reversão travam os boletos antes de alterar seu estado. Se alguma conta do lote estiver paga, excluída ou indisponível, a transação rejeita o lote inteiro. A auditoria é registrada separadamente depois da confirmação da transação.
- A data de pagamento não pode estar no futuro. Banco, método e data são enviados também no lote.
- Previsões podem ser cadastradas sem código. Códigos vazios não participam da checagem de duplicidade.
- O modelo recorrente guarda fornecedor, valor, categoria e dia, sem reutilizar o código de barras nas próximas contas. A opção aparece para administradores, que gerenciam os modelos na Administração.
- Depois que a gravação da conta é confirmada, o cadastro guarda o modelo pendente na sessão. Reabrir o formulário ou entrar novamente permite tentar só o modelo. A opção **Concluir sem modelo** encerra essa pendência.
- O scanner serializa o uso da câmera entre sessões, inclusive ao fechar e reabrir durante a inicialização. A leitura por câmera ou arquivo valida e preenche o código. Valor e vencimento passam por revisão explícita antes de serem aplicados. O fator de vencimento pode corresponder a duas épocas: compare com o documento impresso.
- Rascunhos de novo cadastro ficam no `sessionStorage`, associados ao usuário. Uma resposta 401 pede novo login e preserva o rascunho. Descartar ou concluir o cadastro limpa o rascunho. Não é armazenamento permanente nem modo offline.

## Arquivos

- Integração: `frontend/src/App.jsx`, `api.js`, `main.jsx`, `index.css`, `app-ui.css`, `boletosView.js`, `dadosBoleto.js`, `formatar.js`.
- Componentes: `Login.jsx`, `Login.css`, `Sidebar.jsx`, `Icon.jsx`, `Dialog.jsx`, `ConfirmDialog.jsx`, `Toast.jsx`, `BoletosList.jsx`, `ModalNovoBoleto.jsx`, `ModalAcaoBoleto.jsx`, `ModalPagamento.jsx`, `FornecedoresPage.jsx`, `AuditoriaPage.jsx`, `RelatoriosPage.jsx`, `AdminPage.jsx`, `MetasPage.jsx`, `PaginaPerfil.jsx`, `AccordionSection.jsx`, `ScannerBoleto.jsx`.
- Backend: `backend/main.py`; nenhum arquivo de migração ou modelo de banco foi alterado.
- Testes de regressão: `frontend/tests/` e `backend/tests/`.

## Validação

Em `frontend/`:

```sh
npm run lint
npm run build
npm test
npm run test:login:browser
npm run test:scanner:browser
```

Na raiz:

```sh
DATABASE_URL=postgresql://localhost/autoshop_test python -m pytest backend/tests
```

Use um banco PostgreSQL dedicado a testes. A suíte executa as migrações da aplicação e testa relatórios e pagamentos pelo HTTP. O teste de concorrência usa duas conexões e um schema próprio.

O teste de login usa API simulada. Cobre autenticação, senha visível, Caps Lock, envio único, scanner, revisão de leitura, filtros, lote, falha e retry, previsão, navegação mobile, expiração da sessão, recuperação do rascunho e falha parcial de recorrência. Capturas ficam em `frontend/.local/login-browser/` (login desktop/mobile, dashboard, contas, menu e fornecedores).

O scanner também tem testes com câmera sintética, fechamento durante inicialização, imagem inválida, página inteira, baixo contraste e código na vertical.

O build foi conferido também em `frontend/.local/production-check/`, com as versões exatas do lockfile. A página de relatórios ainda gera aviso de chunk grande; ela carrega sob demanda. Os testes em Chromium não substituem validação em aparelhos Android/iPhone nem integração com PostgreSQL.

## Publicação

Publicar frontend e backend juntos para disponibilizar o tratamento transacional do lote e seus metadados. Nenhum commit, push, deploy ou alteração em banco de produção foi realizado nesta tarefa.

Sugestão de commit: `feat: aprimora interface e torna pagamentos e recorrencia mais confiaveis`.

Próximas melhorias possíveis: URLs por página com histórico de navegação, carregamento de ferramentas PDF somente ao exportar e testes de regressão visual em CI.
