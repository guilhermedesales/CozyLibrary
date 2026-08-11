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

## ⚠️ DECISÃO ARQUITETURAL CRÍTICA: motor 3D via WebView, não expo-gl

**O cenário 3D inteiro foi migrado de `@react-three/fiber/native` (expo-gl)
para Three.js puro rodando dentro de uma `WebView`.** Isso não é opcional
nem um detalhe de implementação — é a correção de um problema sério de
performance que afetou o projeto desde o início.

**Histórico do problema:** desde as primeiras versões do cenário (só sala +
estante, sem livros), a câmera e qualquer interação 3D travavam/reagiam
lentamente no Expo Go. Diagnóstico inicial (incorreto) foi "limitação do
Expo Go, vai melhorar num build de produção". Isso se provou falso: um APK
compilado de verdade apresentou exatamente o mesmo travamento. A causa raiz
real: `expo-gl` (usado por baixo do `@react-three/fiber/native`) implementa
uma ponte JS↔nativo onde cada comando de desenho (draw call) atravessa essa
ponte — isso tem overhead alto e **fixo por frame**, independente da
complexidade da cena. Mesmo uma cena mínima (sala + estante, sem sombra,
poucos objetos) já era lenta o suficiente pra "lagar" visivelmente.

**Teste que confirmou a causa:** um projeto Expo isolado
(`TesteWebGL`) rodando Three.js puro (via CDN) dentro de uma `WebView`
comum, desenhando 40 cubos girando com sombra, chegou a 120 FPS no monitor
de performance do Expo — fluidez completamente diferente do `expo-gl`.
Isso confirmou que o gargalo era a tecnologia de renderização (`expo-gl`),
não a cena em si. A migração pra WebView resolveu o problema por completo
no app principal.

**Por que isso funciona:** o `WebView` tem seu próprio contexto WebGL
acelerado por hardware, gerenciado pelo motor de navegador nativo do
sistema (Chrome no Android, Safari no iOS) — sem a ponte JS↔nativo que o
`expo-gl` precisa. É a mesma técnica que o projeto já usava com sucesso
para o PDF.js (ver seção de leitura de PDF abaixo).

**Implicações práticas para qualquer trabalho futuro no cenário 3D:**
- Nenhum código novo do cenário deve usar `@react-three/fiber`,
  `@react-three/drei`, `expo-gl`, ou o pacote npm `three` diretamente no
  lado React Native. Essas dependências foram removidas do projeto.
- Toda a lógica 3D (sala, estante, livros, câmera, luzes, raycasting de
  toque) vive dentro de uma string de HTML/JS em
  `src/components/cenario/CenaWebGL.tsx`, executada numa `WebView`, com
  Three.js carregado via CDN (`cdnjs.cloudflare.com`, r128).
- Comunicação RN ↔ cena 3D segue o mesmo padrão já usado no processamento
  de PDF: `injectJavaScript` (RN → WebView) e `postMessage`/`onMessage`
  (WebView → RN), com JSON serializado.
- Dados de livros (cor, espessura, altura, caminho da capa) são
  serializados e enviados via `window.atualizarLivros(json)`.
- Seleção de livro por toque usa `THREE.Raycaster` dentro do próprio JS da
  WebView (não precisa mais de raycasting manual do lado React Native).
- Arrastar controla câmera OU rotação do livro selecionado (mesma lógica
  de antes, portada para JS puro): sensibilidade, limites de yaw/pitch,
  distinção entre tap e arrasto por deslocamento mínimo.

**Arquivos removidos nessa migração** (não devem ser recriados nesse
padrão): `Sala.tsx`, `Estante.tsx`, `Janela.tsx`, `LivroInteragivel.tsx`,
`CameraControlada.tsx`, `DetectorToque.tsx` (antigos, baseados em R3F),
`useControleCamera.ts`, `texturaRelevo.ts`, `texturaPapel.ts` (efeitos
visuais de relevo/papel gerados via `DataTexture` do Three.js — adiados,
ver pendências abaixo). Dependências desinstaláveis do `package.json`:
`@react-three/fiber`, `@react-three/drei`, `expo-gl`, `three`,
`@types/three`.

## Stack técnica

- React Native + Expo SDK 55 + TypeScript
- Expo Router (navegação por arquivos, pasta raiz: `src/app`) — construído
  sobre React Navigation por baixo (usamos `useNavigation()` do
  `@react-navigation/native` diretamente quando precisamos de APIs que o
  Expo Router não expõe, como o evento `beforeRemove`).
- Zustand (estado global)
- React Native Reanimated + Gesture Handler (animações e gestos — usado
  fora do cenário 3D agora, já que o cenário passou a gerenciar seus
  próprios gestos de toque dentro da WebView)
- **Three.js puro (via CDN) dentro de `react-native-webview`** para todo o
  cenário 3D — ver seção crítica acima. NÃO usar `@react-three/fiber`.
- expo-file-system (armazenamento local de PDFs e capas)
- expo-document-picker (importação de arquivos)
- react-native-webview + PDF.js (processamento e leitura de PDF —
  escolhido especificamente por ser 100% compatível com Expo Go, sem
  exigir Dev Build, já que bibliotecas nativas como react-native-pdf
  não funcionam no Expo Go). Mesma técnica agora usada também pro 3D.
- @expo/vector-icons (ícones — já vem com o Expo, sem instalação extra;
  usando o set `Feather`)

**Decisão importante:** o projeto roda inteiramente no **Expo Go** por
escolha do desenvolvedor (não tem emulador local, prefere não gerar Dev
Build por enquanto), embora builds via EAS já tenham sido gerados para
teste (foi um desses builds que ajudou a diagnosticar o problema de
performance do `expo-gl`, provando que não era exclusivo do Expo Go).
Continua valendo: evitar qualquer biblioteca com código nativo customizado
que exija `expo prebuild`/Dev Build. Sempre que uma feature precisar de
algo nativo, buscar alternativa via WebView/JS puro primeiro — essa
filosofia se provou ainda mais importante depois do episódio do `expo-gl`.

## Convenções de código

- Nomes de pastas, arquivos, variáveis, funções e componentes em
  **português** (ex: `src/components/cenario/CenaWebGL.tsx`,
  `calcularEspessura`, `useImportarPdf`).
- Estrutura de pastas dentro de `src/`:

src/
app/ → rotas (Expo Router)
components/ → componentes React, organizados por domínio
cenario/ → cenário 3D (agora: CenaWebGL.tsx, WebView + Three.js puro)
livro/ → componentes de UI relacionados ao livro (painel, editor de lombada)
pdf/ → processamento/leitura de PDF via WebView
navegacao/ → navbar em pílula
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

2. ~~Gestos + Canvas 3D (R3F)~~ — **obsoleto**, não se aplica mais depois
   da migração pra WebView. O cenário agora trata seus próprios gestos de
   toque dentro do JS da WebView (`touchstart`/`touchmove`/`touchend`).

3. ~~`Gesture.Pan()` não detecta toque parado~~ — obsoleto pelo mesmo
   motivo do item 2 (ver `CenaWebGL.tsx`: distingue tap de arrasto medindo
   deslocamento acumulado em pixels, `LIMIAR_TAP_PX`).

4. **`expo-file-system` (API nova, SDK 54+)**: não usa mais
   `FileSystem.documentDirectory`/`EncodingType`. Agora é orientado a
   objetos: `new Directory(Paths.document, 'nome')`, `new File(...)`,
   métodos `.copy()`, `.write()`, `.base64()` — todos assíncronos.

5. **PDF.js/Three.js via CDN**: usar `cdnjs.cloudflare.com`, não
   `mozilla.github.io` (instável como CDN direto). Sempre confirmar que o
   script carregou antes de enviar dados para processar.

6. **Peer dependency conflicts (npm)**: o projeto tem um `.npmrc` com
   `legacy-peer-deps=true` para evitar erros de ERESOLVE entre
   dependências internas do `expo-router` (Radix UI) e React 19.

7. ~~Sensibilidade/performance de gestos com Reanimated~~ — obsoleto para
   o cenário 3D (gestos agora são JS puro na WebView). Ainda vale para
   qualquer gesto React Native fora do cenário (ex: sliders custom).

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
    para todas as páginas de um PDF antes de liberar a tela. Padrão
    correto (implementado em `TelaLeitura`): placeholders com dimensões
    calculadas primeiro, renderização real sob demanda via
    `IntersectionObserver` (`rootMargin` generoso, tipo `150%`).

12. **Canvas borrado em telas retina/high-DPI.** Sempre renderizar o
    canvas na resolução física real (`escalaCss * devicePixelRatio`,
    com um teto tipo 2.5 para não pesar demais) e depois exibir no
    tamanho visual correto via `canvas.style.width/height` em CSS.

13. **`expo-gl` (`@react-three/fiber/native`) tem overhead fixo alto por
    frame, independente da complexidade da cena — não é limitação do
    Expo Go, persiste em builds de produção (APK/EAS).** Não usar
    `expo-gl`/`@react-three/fiber/native` para nada no projeto. Qualquer
    necessidade de 3D deve usar Three.js puro dentro de uma `WebView`
    (ver decisão arquitetural crítica no topo deste arquivo). Se em algum
    momento futuro for cogitado usar R3F/expo-gl de novo (ex: sugestão de
    outra IA, tutorial desatualizado), **não fazer** — o problema já foi
    diagnosticado e resolvido definitivamente por essa migração.

## Progresso atual (MVP)

**Concluído:**
- Setup do projeto (Expo Router).
- **Cenário 3D via WebView + Three.js puro** (`CenaWebGL.tsx`): sala
  (chão, teto, 4 paredes), estante com prateleira, janela com cruz e luz
  direcional simulando sol, livros posicionados dinamicamente a partir do
  store. Câmera fixa em um ponto com rotação livre limitada (arrastar).
  Toque num livro seleciona (desliza pra frente, mostra a capa
  brevemente — ver pendência abaixo) e permite girar o livro arrastando;
  toque fora ou botão "Guardar" desseleciona. Performance excelente
  (~120 FPS observados no teste isolado que validou a migração,
  fluidez confirmada no app principal também).
- Importação de PDF: seleciona arquivo → copia para armazenamento local
  → processa via WebView+PDF.js (conta páginas, gera imagem da primeira
  página como capa, calcula cor média para a lombada, com crop
  adaptativo de borda, gera imagem de lombada) → salva capa/lombada como
  arquivos separados → adiciona ao store.
- Livros com espessura proporcional ao número de páginas e cor da
  lombada extraída da capa.
- **Editor de lombada** (`EditorLombada.tsx` + `GeradorLombada.tsx`):
  múltiplas camadas de texto (até 4) com posicionamento livre 2D
  (arrasta na prévia), rotação livre (-180 a 180°), 6 fontes web-safe,
  espaçamento entre letras, duplicar camada, cor sólida ou extraída da
  capa, prévia ao vivo debounced.
- **Painel de ações do livro** (`PainelAcaoLivro.tsx`): bottom sheet com
  "modo edição" (título/autor/nota), badges (nota estilo IMDB 0-10 em
  passos de 0.5, gênero, favorito), barra de progresso de leitura,
  botões Ler/Guardar/Editar lombada.
- **Tela de leitura de PDF** (`src/app/leitura/[id].tsx`): renderização
  lazy/progressiva via `IntersectionObserver`, canvas em alta resolução
  (DPR até 2.5x), escala dinâmica pela largura da tela, rastreamento de
  progresso robusto (scroll + heartbeat + confirmação de restauração
  inicial), fechamento sincronizado via `beforeRemove`, retomada de
  leitura na página salva.
- **Configurações avançadas de leitura**: múltiplos temas (papel, claro,
  algodão, sépia, noturno, escuro — só noturno/escuro usam inversão de
  cor de verdade, os demais pintam o fundo do canvas diretamente),
  brilho via overlay, orientação de tela (auto/retrato/paisagem) com
  `expo-screen-orientation`, modo de rolagem contínuo vs paginado (com
  zonas de toque nas bordas + swipe), leitura automática (modo "pular
  página" em intervalo configurável, ou "rolar" suavemente — só no modo
  contínuo), controle flutuante arrastável de leitura automática,
  velocidade ajustável via slider de 10 níveis com escala exponencial
  (compartilhada entre painel expandido e controle flutuante),
  estatísticas de leitura por livro (tempo total, sessões, velocidade
  média, tempo restante estimado) via `useEstatisticasLeituraStore`.
  Painel inferior único (não empilha modais), sem véu escuro
  (`Modal` do RN foi trocado por `View` absoluta — `Modal` sempre aplica
  véu do sistema no Android, impossível de remover). Marcadores de
  capítulo na barra de progresso (extraídos do PDF via
  `getOutline()`/`getPageIndex()`), com indicador de "X páginas até o
  próximo capítulo".
- Navbar em pílula (`NavbarPilula.tsx`) com 3 abas: Configurações,
  Biblioteca (home), Perfil — telas de Configurações e Perfil ainda são
  placeholders vazios.

**Pendências imediatas (deixadas para a próxima sessão, migração ainda
"quente"):**
- **Capa e lombada não estão aparecendo visualmente** no cenário WebGL
  novo — o carregamento de textura via `THREE.TextureLoader` dentro da
  WebView pode estar falhando silenciosamente (verificar se o caminho
  `file://` do `caminhoImagemCapa` é acessível de dentro da WebView —
  pode precisar de `allowFileAccess`/`allowUniversalAccessFromFileURLs`
  ajustados, ou de servir a imagem como base64 em vez de caminho de
  arquivo direto, similar ao que já se faz no `GeradorLombada.tsx` e
  `ProcessadorPdf.tsx`). A lombada em si também não está usando a
  textura de lombada gerada (`caminhoImagemLombada`) ainda — o
  `CenaWebGL.tsx` atual só pinta a lombada com `corLombada` sólida,
  ainda não foi conectada a textura da lombada gerada pelo editor.
- **Sensibilidade de arrasto (câmera e rotação do livro) está alta
  demais** no `CenaWebGL.tsx` — reduzir `SENSIBILIDADE_CAMERA` (hoje
  0.0035) e `SENSIBILIDADE_ROTACAO_LIVRO` (hoje 0.012).

**Em andamento / próximos passos (depois das pendências acima):**
- Reintroduzir efeito de relevo/desgaste sutil e textura de blocos de
  papel (existiam na versão R3F antiga via `DataTexture`, adiados na
  migração — precisam ser reimplementados em Three.js puro/JS de canvas
  dentro da WebView).
- Usuário vai iterar no **design visual** (painel do livro, navbar em
  pílula, paleta de cores) usando outras ferramentas de IA para UI
  antes de trazer decisões mais concretas de volta pro projeto.
- Telas de Configurações e Perfil (hoje placeholders).
- Melhorar distribuição visual dos livros na prateleira.
- Refinar câmera.
- Modelos `.glb`/objetos decorativos para mobília (agora mais viável
  puramente em termos de performance, já que o gargalo do `expo-gl` foi
  eliminado — mas ainda precisa ser adaptado para o pipeline
  WebView/Three.js puro, não R3F).

**Adiado para depois do MVP:**
- Sistema de busca (usará gênero/favorito/nome do painel).
- Sistema tipo "IMDB para livros": nota por capítulo, gráficos.
- Múltiplas estantes, adicionar/mover/remover estante.
- Suporte a EPUB, MOBI, CBZ, CBR (hoje só PDF).
- Backend, contas de usuário, sincronização em nuvem.
- Persistência local real (hoje o Zustand é só em memória, perde tudo
  ao reiniciar o app — provavelmente vai precisar de
  `AsyncStorage`/`expo-sqlite` em algum momento — isso importa mais
  agora que existem estatísticas de leitura e progresso valiosos que se
  perdem a cada restart).
- Features sociais (clubes do livro, chat, visitar bibliotecas de
  outros usuários).
- Metadados automáticos via API pública (título/autor reais, hoje é só
  o nome do arquivo, editável manualmente).