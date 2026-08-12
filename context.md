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

**O cenário 3D inteiro roda como Three.js puro dentro de uma `WebView`**,
não `@react-three/fiber`/`expo-gl`. Isso não é opcional nem um detalhe de
implementação — é a correção de um problema sério de performance que afetou
o projeto desde o início.

**Histórico do problema:** desde as primeiras versões do cenário (só sala +
estante, sem livros), a câmera e qualquer interação 3D travavam/reagiam
lentamente no Expo Go. Diagnóstico inicial (incorreto) foi "limitação do
Expo Go, vai melhorar num build de produção". Isso se provou falso: um APK
compilado de verdade apresentou exatamente o mesmo travamento. A causa raiz
real: `expo-gl` (usado por baixo do `@react-three/fiber/native`) implementa
uma ponte JS↔nativo onde cada comando de desenho (draw call) atravessa essa
ponte — isso tem overhead alto e **fixo por frame**, independente da
complexidade da cena.

**Teste que confirmou a causa:** Three.js puro (via CDN) dentro de uma
`WebView` comum chegou a 120 FPS numa cena de teste — a migração pra
WebView resolveu o problema por completo.

**Por que isso funciona:** o `WebView` tem seu próprio contexto WebGL
acelerado por hardware, gerenciado pelo motor de navegador nativo do
sistema — sem a ponte JS↔nativo que o `expo-gl` precisa. Mesma técnica já
usada com sucesso para o PDF.js.

**Implicações práticas para qualquer trabalho futuro no cenário 3D:**
- Nenhum código novo do cenário deve usar `@react-three/fiber`,
  `@react-three/drei`, `expo-gl`, ou o pacote npm `three` diretamente no
  lado React Native. Essas dependências foram removidas do projeto.
- Toda a lógica 3D (sala, estante, livros, câmera, luzes, raycasting de
  toque, animações de seleção/abertura/fechamento) vive em **strings de JS
  separadas por responsabilidade**, concatenadas e injetadas numa única
  `WebView`. Ver estrutura de arquivos abaixo.
- Comunicação RN ↔ cena 3D: `injectJavaScript` (RN → WebView) e
  `postMessage`/`onMessage` (WebView → RN), com JSON serializado.
- Dados de livros (cor, espessura, altura, capa/lombada) são serializados
  e enviados via `window.atualizarLivros(json)`.
- Seleção de livro por toque usa `THREE.Raycaster` dentro do próprio JS da
  WebView.

**Arquivos removidos nessa migração** (não devem ser recriados nesse
padrão): `Sala.tsx`, `Estante.tsx`, `Janela.tsx`, `LivroInteragivel.tsx`,
`CameraControlada.tsx`, `DetectorToque.tsx`, `useControleCamera.ts`,
`useCapaTextura.ts`, `texturaRelevo.ts`, `texturaPapel.ts` (todos
baseados em R3F/`three` importado no lado RN — removidos definitivamente
numa limpeza posterior, pois seguiam causando erros de tipo depois que o
pacote `three` foi desinstalado). Dependências desinstaladas:
`@react-three/fiber`, `@react-three/drei`, `expo-gl`, `three`,
`@types/three`.

## ⚠️ Estrutura do cenário 3D (`CenaWebGL`)

O cenário foi dividido em múltiplos arquivos de script (cada um é uma
string JS pura, sem imports entre si — dependem de ordem de concatenação,
não de módulos) para não repetir o problema de um único arquivo gigante
tratando responsabilidades demais:

src/components/cenario/
CenaWebGL.tsx → componente React (fino, forwardRef): recebe
livros, seleção controlada
(livroSelecionadoId) e expõe via ref os
métodos iniciarAberturaLivro() e
iniciarFechamentoLivro()
webgl/
scriptCena.ts → scene/camera/renderer, luzes, sala, janela,
estante (geometria estática)
scriptTexturas.ts → geradores de textura via canvas 2D (papel
das páginas, relevo amassado da capa)
scriptLivros.ts → construção dos meshes de cada livro
(lombada/capas/papel + grupo de
"dobradiça" da capa + páginas simuladas
pra animação de abertura/fechamento) e
window.atualizarLivros /
window.selecionarLivro
scriptTransicao.ts → window.iniciarAnimacaoAbertura e
window.iniciarAnimacaoFechamento: animam
a capa (grupoAbertura) e um pequeno leque
de páginas girando em torno da dobradiça,
cada uma com atraso/ângulo próprio;
postMessage 'aberturaConcluida' /
'fechamentoConcluido' ao terminar
scriptInteracao.ts → loop de animação, câmera/rotação do livro
selecionado (incluindo oscilação idle
quando não está sendo arrastado, e uma
transição com tempo real + easing —
não lerp de fator fixo — ao pegar/guardar
o livro), raycasting de toque, listeners
de gesto
gerarHtmlCena.ts → monta o HTML final concatenando os scripts
acima na ordem certa de dependência

**Ordem de concatenação importa**: cena (base) → texturas (função pura) →
livros (usa cena + texturas) → transição (usa livros) → interação (usa
cena + livros + transição, e é quem dispara `requestAnimationFrame` e o
`postMessage({tipo:'pronto'})` no fim).

**`CenaWebGL` é controlado por seleção**: recebe `livroSelecionadoId` como
prop (não só um callback `onLivroSelecionado`) e sincroniza com
`window.selecionarLivro` sempre que a prop mudar — isso é o que faz o
botão "Guardar" do `PainelAcaoLivro` (que só mexe em state React)
realmente devolver o livro pra prateleira na cena 3D. **Não voltar** a um
modelo onde a seleção só existe do lado da WebView.

**`window.selecionarLivro` também faz um reset defensivo**: toda vez que é
chamado (seleção OU deseleção), zera `grupoAbertura.rotation.y` e a
rotação/visibilidade de todas as páginas simuladas, pra QUALQUER livro. Isso
existe especificamente pra nunca deixar uma capa "travada aberta" visível —
ver bug corrigido na seção de Progresso.

**`CenaWebGL` expõe um handle via `forwardRef`/`useImperativeHandle`**:
`iniciarAberturaLivro()` e `iniciarFechamentoLivro()` — injetam
`window.iniciarAnimacaoAbertura()`/`window.iniciarAnimacaoFechamento()` na
WebView, e as props `onAberturaConcluida`/`onFechamentoConcluido` são
chamadas quando a WebView confirma que a animação correspondente terminou
(mensagens `{tipo:'aberturaConcluida'}` / `{tipo:'fechamentoConcluido'}`).
Usado pela tela inicial (`src/app/index.tsx`) para:
- **Ao entrar na leitura** ("Ler Agora"): tocar a animação de abrir +
  fade nativo, só navegando para `/leitura/[id]` depois que a WebView
  confirma que a abertura terminou.
- **Ao voltar da leitura**: via `useFocusEffect` (de
  `@react-navigation/native`), detecta quando a tela recupera o foco e,
  se uma flag (`precisaFecharAoRetomarFocoRef`) indicar que a saída foi
  por causa da leitura, dispara a animação de fechar + fade nativo
  ANTES de revelar o cenário — nunca deixa a cena reaparecer com a capa
  ainda aberta.

## Stack técnica

- React Native + Expo SDK 55 + TypeScript
- Expo Router (navegação por arquivos, pasta raiz: `src/app`) — construído
  sobre React Navigation por baixo. Usamos `useNavigation()` e
  `useFocusEffect()` de `@react-navigation/native` diretamente quando
  precisamos de APIs que o Expo Router não expõe (`beforeRemove`, detectar
  volta de foco pra sincronizar animações da WebView).
- Zustand (estado global)
- React Native Reanimated + Gesture Handler (animações e gestos fora do
  cenário 3D — sliders custom, etc. O cenário 3D gerencia seus próprios
  gestos de toque e animações dentro do JS da WebView)
- **Three.js puro (via CDN) dentro de `react-native-webview`** para todo o
  cenário 3D — ver seções acima. NÃO usar `@react-three/fiber`/`expo-gl`/
  o pacote npm `three` no lado React Native.
- expo-file-system (armazenamento local de PDFs e capas)
- expo-document-picker (importação de arquivos)
- react-native-webview + PDF.js (processamento e leitura de PDF, e agora
  também todo o cenário 3D — escolhido por ser 100% compatível com Expo
  Go, sem exigir Dev Build).
- @expo/vector-icons (ícones, set `Feather`)

**Decisão importante:** o projeto roda inteiramente no **Expo Go** por
escolha do desenvolvedor (não tem emulador local, prefere não gerar Dev
Build por enquanto), embora builds via EAS já tenham sido gerados para
teste. Continua valendo: evitar qualquer biblioteca com código nativo
customizado que exija `expo prebuild`/Dev Build. Sempre que uma feature
precisar de algo nativo, buscar alternativa via WebView/JS puro primeiro.

## Convenções de código

- Nomes de pastas, arquivos, variáveis, funções e componentes em
  **português** (ex: `src/components/cenario/CenaWebGL.tsx`,
  `calcularEspessura`, `useImportarPdf`).
- Estrutura de pastas dentro de `src/`:

src/
app/ → rotas (Expo Router)
components/ → componentes React, organizados por domínio
cenario/ → cenário 3D (CenaWebGL.tsx + subpasta webgl/ com os
scripts por responsabilidade — ver seção acima)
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
   na hora dentro de um seletor. Sempre selecionar o dado bruto e derivar
   com `useMemo` no componente.

2-3. ~~Gestos + Canvas 3D (R3F)~~ / ~~`Gesture.Pan()` não detecta toque
   parado~~ — obsoletos, não se aplicam mais depois da migração pra
   WebView.

4. **`expo-file-system` (API nova, SDK 54+)**: orientado a objetos —
   `new Directory(...)`, `new File(...)`, `.copy()`, `.write()`,
   `.base64()`, todos assíncronos.

5. **PDF.js/Three.js via CDN**: usar `cdnjs.cloudflare.com`, não
   `mozilla.github.io`. Sempre confirmar que o script carregou antes de
   enviar dados para processar.

6. **Peer dependency conflicts (npm)**: `.npmrc` com
   `legacy-peer-deps=true`.

7. ~~Sensibilidade/performance de gestos com Reanimated~~ — obsoleto para
   o cenário 3D. Ainda vale para gestos React Native fora do cenário.

8. **Campos novos em objetos salvos no Zustand**: sem persistência em
   disco ainda, tratar campos novos como opcionais com fallback (`??`) no
   ponto de leitura.

9. **WebView: fechar a tela NÃO espera mensagens pendentes.** Sempre
   esperar a confirmação real da mensagem antes de desmontar.

10. **`BackHandler` do RN só cobre botão físico/gesto de voltar do
    Android.** Usar `beforeRemove` do React Navigation para interceptar
    qualquer forma de sair de uma tela.

11. **Renderizar um PDF inteiro em alta resolução de uma vez trava a
    WebView.** Renderização sob demanda via `IntersectionObserver`.

12. **Canvas borrado em telas retina/high-DPI.** Renderizar na resolução
    física real (`escalaCss * devicePixelRatio`, teto ~2.5).

13. **`expo-gl`/`@react-three/fiber/native` tem overhead fixo alto por
    frame, independente da complexidade da cena — persiste em builds de
    produção.** Não usar de novo, mesmo que sugerido por outra IA/tutorial.

14. **Seleção de livro precisa ser controlada de fora da WebView.** Se um
    botão nativo (ex: "Guardar") só muda `state` do React sem avisar a
    WebView via `injectJavaScript(window.selecionarLivro(...))`, a cena 3D
    nunca sabe que o livro foi deselecionado. `CenaWebGL` resolve isso
    recebendo `livroSelecionadoId` como prop controlada.

15. **Ângulo inicial de câmera calculado "de cabeça" facilmente sai com o
    sinal do yaw invertido.** Ao mirar a câmera num alvo manualmente (sem
    `lookAt`, porque a rotação é controlada por yaw/pitch pra permitir
    arrasto livre), vale a pena conferir numericamente o sinal em vez de
    estimar — `ROTACAO_BASE.yaw` já esteve com o sinal trocado, fazendo a
    câmera iniciar de costas pra estante (corrigido: `-0.349`, não
    `0.349`).

16. **Animação "de mão única" sem estado reverso trava visualmente.**
    A primeira versão da animação de abrir a capa (dobradiça) não tinha
    NENHUMA lógica de fechamento — ao sair da tela de leitura rápido
    (antes ou sem disparar qualquer reset), a capa ficava travada no
    ângulo aberto na próxima vez que o cenário aparecia. Toda animação
    "de ida" que muda um estado visual persistente (rotação, visibilidade)
    precisa de uma "de volta" simétrica disparada em algum ponto
    determinístico do ciclo de vida — aqui, isso é o
    `window.iniciarAnimacaoFechamento` disparado via `useFocusEffect`
    quando a tela do cenário recupera o foco, MAIS um reset defensivo
    instantâneo dentro do próprio `window.selecionarLivro` como rede de
    segurança adicional.

17. **Transições de posição/rotação baseadas em `lerp` de fator fixo por
    frame (ex: `pos.lerp(alvo, 0.15)`) convergem rápido demais e parecem
    um corte/zoom instantâneo, não uma animação.** Para qualquer
    transição que precise "se sentir" como uma animação (pegar/guardar
    o livro, por exemplo), usar interpolação com tempo real
    (`performance.now()` como referência) e uma função de easing
    explícita, capturando o estado de origem no exato frame em que o
    alvo muda — não um lerp contínuo sem noção de duração.

## Progresso atual (MVP)

**Concluído:**
- Setup do projeto (Expo Router).
- **Cenário 3D via WebView + Three.js puro**, dividido em módulos por
  responsabilidade (ver seção "Estrutura do cenário 3D" acima): sala,
  estante, janela com luz direcional, livros posicionados dinamicamente.
  Câmera fixa com rotação livre limitada (arrastar), iniciando
  corretamente virada para a estante (bug de sinal no yaw corrigido).
  Iluminação recalibrada (intensidades de luz ambiente, pontual e
  direcional reduzidas em relação à versão original, que estava
  estourada).
- **Seleção e destaque do livro**: toque num livro seleciona (desliza
  pra frente, mostra a capa) e permite girar arrastando; quando
  selecionado e sem estar sendo arrastado, tem uma leve oscilação idle
  (balanço sutil, como "na mão" de alguém). O movimento de
  pegar/guardar (posição e rotação do grupo do livro) usa uma transição
  de **tempo real com easing** (~480ms, easeInOutCubic) disparada no
  frame exato em que a seleção muda — não mais um `lerp` de fator fixo,
  que antes convergia tão rápido que parecia um corte/zoom instantâneo
  em vez de uma animação perceptível.
  Toque fora ou botão "Guardar" desseleciona (ambos sincronizados
  corretamente com a WebView).
- **Animação de abrir/fechar o livro** (capa + páginas simuladas): ao
  apertar "Ler Agora", a capa do livro selecionado gira em torno de uma
  dobradiça (`grupoAbertura`) e um pequeno leque de 3 "páginas" (planos
  com textura genérica de texto, gerada via canvas 2D) abre atrás dela
  com ângulos e atrasos diferentes, dando sensação de folhas fanning —
  disparada via `CenaWebGL.iniciarAberturaLivro()` e sincronizada com um
  fade nativo, só navegando para `/leitura/[id]` depois que a WebView
  confirma `{tipo:'aberturaConcluida'}`. **Ao voltar da leitura**, a
  tela inicial detecta o retorno de foco (`useFocusEffect`) e dispara a
  animação REVERSA (`iniciarFechamentoLivro`, easing de entrada,
  ~500ms) antes de revelar o cenário com fade — isso também corrigiu um
  bug onde sair rápido da leitura deixava a capa visualmente travada
  aberta (não existia nenhuma lógica de fechamento antes). Como rede de
  segurança adicional, `window.selecionarLivro` sempre reseta
  instantaneamente a rotação/visibilidade de capa e páginas de todos os
  livros, então mesmo um caso não previsto de interrupção não deixa
  estado visual inconsistente.
- Importação de PDF: seleciona arquivo → copia para armazenamento local
  → processa via WebView+PDF.js (conta páginas, gera imagem da primeira
  página como capa, calcula cor média para a lombada, com crop
  adaptativo de borda, gera imagem de lombada) → salva capa/lombada como
  arquivos separados → adiciona ao store.
- Livros com espessura proporcional ao número de páginas e cor da
  lombada extraída da capa.
- **Editor de lombada** (`EditorLombada.tsx` + `GeradorLombada.tsx`):
  múltiplas camadas de texto (até 4) com posicionamento livre 2D, rotação
  livre, 6 fontes web-safe, espaçamento entre letras, duplicar camada,
  cor sólida ou extraída da capa, prévia ao vivo debounced.
- **Painel de ações do livro** (`PainelAcaoLivro.tsx`): bottom sheet com
  "modo edição" (título/autor/nota), badges (nota estilo IMDB 0-10 em
  passos de 0.5, gênero, favorito), barra de progresso de leitura,
  botões Ler/Guardar/Editar lombada.
- **Tela de leitura de PDF** (`src/app/leitura/[id].tsx`): renderização
  lazy/progressiva, canvas em alta resolução (DPR até 2.5x), escala
  dinâmica pela largura da tela, rastreamento de progresso robusto,
  fechamento sincronizado via `beforeRemove`, retomada de leitura na
  página salva.
- **Configurações avançadas de leitura**: múltiplos temas, brilho via
  overlay, orientação de tela, modo de rolagem contínuo vs paginado,
  leitura automática (pular página ou rolar suave), controle flutuante
  arrastável, velocidade ajustável via slider de 10 níveis com escala
  exponencial, estatísticas de leitura por livro. Marcadores de capítulo
  na barra de progresso.
- Navbar em pílula (`NavbarPilula.tsx`) com 3 abas: Configurações,
  Biblioteca (home), Perfil — telas de Configurações e Perfil ainda são
  placeholders vazios.

**Pendências imediatas:**
- **Textura de lombada gerada pelo editor** (`caminhoImagemLombada`)
  ainda não está sendo aplicada como textura real na lombada dentro do
  `CenaWebGL` — hoje só pinta com `corLombada` sólida.
- Validar em device físico que a animação de fechamento realmente cobre
  TODOS os caminhos de saída da tela de leitura (botão de voltar, swipe
  no iOS, gesto de voltar do Android) — o `useFocusEffect` deve cobrir
  os três por depender de foco de navegação, não de um evento
  específico, mas vale confirmar visualmente.

**Em andamento / próximos passos:**
- Reintroduzir efeito de relevo/desgaste mais elaborado (a versão atual
  em `scriptTexturas.ts` já dá conta do básico via canvas 2D).
- Usuário vai iterar no **design visual** (painel do livro, navbar em
  pílula, paleta de cores) usando outras ferramentas de IA para UI antes
  de trazer decisões mais concretas de volta pro projeto.
- Telas de Configurações e Perfil (hoje placeholders).
- Melhorar distribuição visual dos livros na prateleira.
- Modelos `.glb`/objetos decorativos para mobília.

**Adiado para depois do MVP:**
- Sistema de busca (usará gênero/favorito/nome do painel).
- Sistema tipo "IMDB para livros": nota por capítulo, gráficos.
- Múltiplas estantes, adicionar/mover/remover estante.
- Suporte a EPUB, MOBI, CBZ, CBR (hoje só PDF).
- Backend, contas de usuário, sincronização em nuvem.
- Persistência local real (hoje o Zustand é só em memória — importa mais
  agora que existem estatísticas de leitura e progresso valiosos que se
  perdem a cada restart).
- Features sociais (clubes do livro, chat, visitar bibliotecas de
  outros usuários).
- Metadados automáticos via API pública.