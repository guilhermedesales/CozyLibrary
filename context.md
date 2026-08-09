# CozyLibrary — Contexto do Projeto

> Este arquivo deve ser mantido sempre atualizado por qualquer instância de Claude
> (ou outro assistente de IA) trabalhando neste projeto. Sempre que uma feature
> nova for concluída, uma decisão técnica importante for tomada, ou o rumo do
> projeto mudar, **atualize este arquivo antes de encerrar a sessão**.

## O que é o projeto

CozyLibrary é um app mobile (React Native + Expo) que reinventa a experiência
de ter uma biblioteca digital. Em vez de listas/grades de arquivos (como
Kindle, Google Play Books), o usuário entra em uma sala 3D estilizada com
estantes, onde os livros aparecem como objetos físicos (lombada visível,
espessura proporcional ao tamanho do arquivo). O usuário toca em um livro
para "puxá-lo" da estante, ver a capa, e então ler.

Visão de longo prazo (ainda não implementada): sincronização em nuvem,
compartilhar/visitar bibliotecas de outros usuários, clubes do livro, chat
por categoria, sistema tipo "IMDB para livros" (notas por capítulo, gráficos
de avaliação), navbar em formato de pílula (flutuante, deslocada do fundo,
ainda sem paleta de cores definida) com telas de configurações, leitura e
perfil (dados de leitura, tempo de leitura, etc.) — vai exigir backend no
futuro, mas o MVP atual é 100% local, sem backend.

## Stack técnica

- React Native + Expo SDK 55 + TypeScript
- Expo Router (navegação por arquivos, pasta raiz: `src/app`) — construído
  sobre React Navigation por baixo (usamos `useNavigation()` do
  `@react-navigation/native` diretamente quando precisamos de APIs que o
  Expo Router não expõe, como o evento `beforeRemove`).
- Zustand (estado global)
- React Native Reanimated + Gesture Handler (animações e gestos)
- Three.js + @react-three/fiber + @react-three/drei (cenário 3D)
- expo-file-system (armazenamento local de PDFs e capas)
- expo-document-picker (importação de arquivos)
- react-native-webview + PDF.js (processamento e leitura de PDF —
  escolhido especificamente por ser 100% compatível com Expo Go, sem
  exigir Dev Build, já que bibliotecas nativas como react-native-pdf
  não funcionam no Expo Go)
- @expo/vector-icons (ícones — já vem com o Expo, sem instalação extra;
  usando o set `Feather`)

**Decisão importante:** o projeto roda inteiramente no **Expo Go** por
escolha do desenvolvedor (não tem emulador local, prefere não gerar Dev
Build por enquanto). Isso significa: evitar qualquer biblioteca com código
nativo customizado que exija `expo prebuild`/Dev Build. Sempre que uma
feature precisar de algo nativo, buscar alternativa via WebView/JS puro
primeiro.

## Convenções de código

- Nomes de pastas, arquivos, variáveis, funções e componentes em
  **português** (ex: `src/components/cenario/Estante.tsx`,
  `calcularEspessura`, `useControleCamera`).
- Estrutura de pastas dentro de `src/`:

src/
app/ → rotas (Expo Router)
components/ → componentes React, organizados por domínio
cenario/ → tudo relacionado à cena 3D (sala, estante, livro, câmera)
livro/ → componentes de UI relacionados ao livro (painel, editor de lombada)
pdf/ → processamento de PDF via WebView
hooks/ → hooks customizados
stores/ → stores Zustand
constants/ → valores fixos, configurações
types/ → tipos TypeScript
utils/ → funções utilitárias puras

- Alias de import: `@/` aponta para `src/` (configurado em `babel.config.js`
  e `tsconfig.json`).

## Armadilhas já resolvidas (não repetir)

1. **Zustand + React 19**: nunca retornar `.filter()`/`.map()`/objeto criado
   na hora dentro de um seletor (`useStore(state => state.x.filter(...))`).
   Isso quebra `useSyncExternalStore` e causa loop infinito. Sempre
   selecionar o dado bruto e derivar com `useMemo` no componente.

2. **Gestos + Canvas 3D**: o `GestureDetector` do Gesture Handler e o
   Canvas do R3F competem pelo toque. Não usar `pointerEvents="none"` no
   Canvas (bloqueia toque nos objetos 3D). Em vez disso, capturar toque
   via gestos (`Gesture.Race(pan, tap)`) e fazer raycasting manual
   (ver `DetectorToque.tsx`) para saber em qual objeto 3D o toque caiu.

3. **`Gesture.Pan()` não detecta toque parado**: um tap sem nenhum
   deslocamento nunca ativa o gesto de Pan. Por isso usamos um
   `Gesture.Tap()` separado, combinado via `Gesture.Race()`.

4. **`expo-file-system` (API nova, SDK 54+)**: não usa mais
   `FileSystem.documentDirectory`/`EncodingType`. Agora é orientado a
   objetos: `new Directory(Paths.document, 'nome')`, `new File(...)`,
   métodos `.copy()`, `.write()`, `.base64()` — todos assíncronos.

5. **PDF.js via CDN**: usar `cdnjs.cloudflare.com`, não
   `mozilla.github.io` (instável como CDN direto). Sempre confirmar que o
   script carregou antes de enviar dados para processar.

6. **Peer dependency conflicts (npm)**: o projeto tem um `.npmrc` com
   `legacy-peer-deps=true` para evitar erros de ERESOLVE entre
   dependências internas do `expo-router` (Radix UI) e React 19.

7. **Sensibilidade/performance de gestos com Reanimated**: usar
   `useSharedValue` + lógica dentro de worklets (`'worklet'`), evitar
   `runOnJS` a cada frame de movimento (só usar em `onEnd` ou eventos
   pontuais como tap).

8. **Campos novos em objetos salvos no Zustand**: como não há
   persistência em disco ainda (tudo é estado em memória, perdido ao
   reiniciar o app), não existe migração real de dados — mas ao adicionar
   campos novos a tipos existentes (`Livro`, `CamadaTexto` etc.), sempre
   tratar como opcionais ou normalizar com fallback (`??`) no ponto de
   leitura, para não quebrar o TypeScript nem o app.

9. **WebView: fechar a tela NÃO espera mensagens pendentes.** Se o RN
   desmonta a `WebView` (ex: `router.back()`), o JS dela morre na hora —
   qualquer `postMessage` que ainda não tenha sido processado é perdido.
   Nunca assumir que "vai dar tempo" com um `setTimeout` fixo antes de
   navegar; sempre esperar a confirmação real da mensagem antes de
   desmontar (ver solução completa no item 11 abaixo).

10. **`BackHandler` do RN só cobre o botão físico/gesto de voltar do
    Android.** Ele NÃO cobre o gesto de swipe-back (iOS e Android com
    navegação por gestos) nem outras formas de sair da tela. Para
    interceptar **qualquer** forma de sair de uma tela (botão customizado,
    físico, swipe, navegação programática), usar o evento `beforeRemove`
    do React Navigation (`useNavigation().addListener('beforeRemove', ...)`),
    com `evento.preventDefault()` para segurar a saída e
    `navigation.dispatch(evento.data.action)` para completá-la depois.

11. **Renderizar um PDF inteiro em alta resolução de uma vez trava a
    WebView.** Nunca fazer um loop síncrono chamando `pagina.render()`
    para todas as páginas de um PDF antes de liberar a tela — em
    documentos grandes isso pode levar dezenas de segundos, durante os
    quais scroll/restauração de posição/qualquer interação ficam
    travados. Padrão correto (implementado em `TelaLeitura`):
    1. Calcular só as *dimensões* de cada página (`getViewport`, não
       desenha nada, é rápido) e criar placeholders vazios do tamanho
       exato.
    2. Fazer qualquer restauração de posição de scroll usando os
       placeholders (já têm o tamanho certo, não precisa esperar
       renderização real).
    3. Usar `IntersectionObserver` (com `rootMargin` generoso, tipo
       `150%`) para só desenhar de verdade (canvas) as páginas perto de
       ficar visíveis, conforme o usuário rola.

12. **Canvas borrado em telas retina/high-DPI.** Sempre renderizar o
    canvas na resolução física real (`escalaCss * devicePixelRatio`,
    com um teto tipo 2.5 para não pesar demais) e depois exibir no
    tamanho visual correto via `canvas.style.width/height` em CSS. Sem
    isso, o canvas é desenhado em baixa resolução e esticado pelo
    navegador, borrando o texto.

## Progresso atual (MVP)

**Concluído:**
- Setup do projeto (Expo Router, Reanimated, Gesture Handler, Three.js).
- Sala 3D básica (chão, teto, 4 paredes) com câmera fixa em um ponto,
  rotação livre limitada — controlada por gesto de arrastar.
- Estante 3D simples com prateleira interna.
- Janela com efeito de cruz (mullions) e luz direcional forte simulando
  sol entrando.
- Importação de PDF: seleciona arquivo → copia para armazenamento local
  → processa via WebView+PDF.js (conta páginas, gera imagem da primeira
  página como capa, calcula cor média para a lombada, com crop
  adaptativo de borda) → salva capa como arquivo separado → adiciona ao
  store.
- Livros aparecem na estante com espessura proporcional ao número de
  páginas e cor da lombada extraída da capa. Texturas de relevo/desgaste
  e blocos de página geradas por código.
- Detecção de toque nos livros (raycasting), rotação manual livre do
  livro selecionado (gesto de pan gira em Y/X) para ver a capa.
- **Editor de lombada** (`EditorLombada.tsx` + `GeradorLombada.tsx`):
  múltiplas camadas de texto (até 4) com posicionamento livre 2D
  (arrasta na prévia), rotação livre (-180 a 180°), 6 fontes web-safe,
  espaçamento entre letras, duplicar camada, cor sólida ou extraída da
  capa, prévia ao vivo debounced. Lombada cilíndrica foi removida
  (não ficava boa visualmente) — só existe lombada reta.
- **Painel de ações do livro** (`PainelAcaoLivro.tsx`): ancorado na
  parte inferior da tela (bottom sheet), com "modo edição" (ícone de
  lápis) que libera edição de título/autor/nota; fora do modo edição
  mostra badges compactos (título, autor, nota estilo IMDB 0-10 em
  passos de 0.5, gênero, favorito). Barra de progresso de leitura
  (porcentagem + página atual). Botões Ler/Guardar/Editar lombada com
  ícones Feather.
- Tipo `Livro` ganhou `genero`, `favorito`, `nota`, `paginaAtual`
  (todos opcionais). Store ganhou `atualizarLivro` (genérica) e
  `atualizarProgressoLeitura` (dedicada).
- **Tela de leitura de PDF** (`src/app/leitura/[id].tsx`) — reescrita
  várias vezes nesta sessão até chegar numa versão robusta:
  - **Renderização lazy/progressiva**: só calcula dimensões das páginas
    de início (placeholders), e renderiza o canvas de cada página sob
    demanda via `IntersectionObserver` conforme o usuário rola. Evita
    travar a WebView processando um PDF inteiro de uma vez (ver
    armadilha 11).
  - **Canvas em alta resolução** (`devicePixelRatio`, teto 2.5x) para
    texto nítido em telas retina (ver armadilha 12).
  - **Escala dinâmica** baseada na largura da tela — página preenche a
    largura da WebView, sem o "zoom out" fixo que existia antes.
  - **Rastreamento de progresso de leitura**: calcula a página mais
    próxima do centro da viewport via posição de scroll (não
    `IntersectionObserver` para isso — só para lazy-render), com
    debounce de scroll + heartbeat de 1.2s como redundância, mas SÓ
    depois que a restauração de posição inicial for confirmada
    (variável `prontoParaRastrear` no JS da WebView) — evita
    sobrescrever o progresso salvo com "página 1" antes da restauração
    rodar.
  - **Fechamento sincronizado**: usa `navigation.addListener('beforeRemove', ...)`
    (não `BackHandler`, que não cobre swipe-back — ver armadilha 10)
    para interceptar QUALQUER forma de sair da tela, forçar o envio
    imediato do progresso via `injectJavaScript`, e só then completar a
    navegação — com timeout de segurança de 600ms.
  - Retoma a leitura na página salva ao reabrir o livro.

**Estado da sessão atual / observação importante:** o sistema de
progresso de leitura (rastrear + restaurar posição) passou por VÁRIAS
iterações nesta sessão até chegar na versão lazy-render acima, que
resolveu tanto o bug de "sempre volta pra página 1" quanto a lentidão
ao abrir PDFs grandes. A causa raiz real era renderização síncrona de
todas as páginas travando a WebView antes de qualquer restauração de
scroll rodar — não bugs na lógica de sincronização em si (que já
estava correta desde uma iteração anterior). **Ainda não foi
re-testada pelo usuário** a versão mais recente (com lazy-render) —
próxima sessão deve confirmar se resolveu de fato antes de considerar
fechado.

**Em andamento / próximos passos (não iniciado ainda):**
- Usuário vai iterar no **design visual** (painel do livro, navbar em
  pílula, paleta de cores) usando outras ferramentas de IA para UI
  antes de trazer decisões mais concretas de volta pro projeto.
- **Configurações do leitor de PDF** — próxima feature grande
  mencionada pelo usuário como "muito importante", ainda não
  especificada em detalhe. Pensar em: modo de zoom (largura da tela vs
  página inteira vs zoom manual), tema claro/escuro/sépia de leitura,
  espaçamento entre páginas, modo de rolagem (contínuo vs paginado),
  brilho/temperatura de cor, orientação. Vale revisar o HTML gerado em
  `gerarHtmlLeitor()` (`TelaLeitura`) como base, já que ele já tem a
  lógica de escala/renderização que qualquer configuração de zoom vai
  precisar tocar.
- Navbar em pílula (formato esférico/comprido, flutuante, deslocada do
  fundo) + telas de configurações e perfil (dados de leitura, tempo de
  leitura) — ainda não iniciado, aguardando definição de design.
- Melhorar distribuição visual dos livros na prateleira.
- Refinar câmera.
- Modelos `.glb` do Blender para mobília/decoração (não para os
  livros, que continuam sendo gerados por código).

**Adiado para depois do MVP:**
- Sistema de busca (usará gênero/favorito/nome do painel).
- Sistema tipo "IMDB para livros": nota por capítulo, gráficos.
- Múltiplas estantes, adicionar/mover/remover estante.
- Suporte a EPUB, MOBI, CBZ, CBR (hoje só PDF).
- Backend, contas de usuário, sincronização em nuvem.
- Persistência local real (hoje o Zustand é só em memória, perde tudo
  ao reiniciar o app — provavelmente vai precisar de
  `AsyncStorage`/`expo-sqlite` em algum momento — isso passa a
  importar mais agora que o progresso de leitura é um dado valioso que
  se perde a cada restart).
- Features sociais (clubes do livro, chat, visitar bibliotecas de
  outros usuários).
- Metadados automáticos via API pública (título/autor reais, hoje é só
  o nome do arquivo, editável manualmente).