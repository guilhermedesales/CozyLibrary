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
- @expo/vector-icons (ícones, sets `Feather` e `MaterialIcons` — este
  último usado especificamente para o ícone de marcador de página
  preenchido, já que `Feather` só tem a versão outline do bookmark).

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
pdf/ → processamento/leitura de PDF via WebView, sistema de
marcações (marcador/destaque/nota) e navegação
temporária (ver seção "Sistema de marcações" abaixo)
navegacao/ → navbar em pílula
hooks/ → hooks customizados
stores/ → stores Zustand
constants/ → valores fixos, configurações
types/ → tipos TypeScript
utils/ → funções utilitárias puras

- Alias de import: `@/` aponta para `src/` (configurado em `babel.config.js`
  e `tsconfig.json`).

## ⚠️ Sistema de marcações (marcador / destaque / nota)

Store: `useMarcacoesStore.ts` (Zustand, expõe só o array bruto
`marcacoes` — filtragem por livro/página/tipo sempre via `useMemo` no
componente consumidor, seguindo a regra geral de Zustand do projeto).
Tipos em `src/types/marcacao.ts` (`Marcador`, `Destaque`, `Nota`, união
`Marcacao`). Notas podem existir sem destaque vinculado e vice-versa —
excluir um nunca exclui o outro (`destaqueId` é opcional em `Nota`).

**Fluxo de criação:**
- Seleção de texto no PDF → `MenuContextualTexto` (barra flutuante, não
  mais um `Modal` de tela cheia — trocado assim especificamente pra não
  bloquear os puxadores nativos de seleção do WebView, que ficam por
  baixo) → Destacar (1 toque, cor já escolhida na própria barra) ou
  Nota (abre `EditorNota` com o trecho selecionado como contexto).
- Marcador de página: botão na barra superior (`barraTopo`), 1 por
  página, alterna com o `alternarMarcadorPaginaAtual`.

**Fluxo de edição (destaque já existente):** tocar em cima da marcação
renderizada no PDF dispara `{tipo:'tocouDestaque', id}` da WebView →
abre `AcoesDestaque` (bottom sheet) com opções de mudar cor, editar/criar
nota vinculada, excluir. **Bug corrigido nessa feature:** a camada de
marcações (`.camada-marcacoes`) tinha z-index MENOR que a camada de
texto do PDF.js (`.camada-texto`) — como a camada de texto cobre a
página inteira (mesmo transparente), ela roubava todo clique antes de
chegar no listener do próprio destaque, então o popup de edição nunca
abria depois de criado. Corrigido invertendo os z-index (marcações
acima do texto). **Se o texto realçável parar de responder a clique de
novo no futuro, essa é a primeira coisa a checar.**

**Marcador de página preenchido quando ativo:** `Feather` só tem o
ícone `bookmark` na versão outline (stroke) — não existe uma variante
preenchida no set. Resolvido usando `MaterialIcons` (`@expo/vector-icons`)
para o estado ativo (ícone sólido, cor `#E3B23C`) e mantendo `Feather`
outline pro estado inativo. Qualquer ícone futuro que precise de um
estado "preenchido" claramente diferente do outline deve checar se
`Feather` cobre isso antes de tentar simular preenchimento via estilo
(borda grossa, fundo colorido etc. — não fica bom).

## ⚠️ Navegação temporária / rollback (`useNavegacaoTemporaria`)

Hook genérico em `src/hooks/useNavegacaoTemporaria.ts` — **não é
específico de marcações**, foi desenhado assim de propósito pra ser
reaproveitado por qualquer feature que precise de "pulei pra outro
lugar do documento, deixa eu voltar pro que eu tava lendo antes".
Guarda só `emNavegacao` (bool) e `paginaAncora` (number | null).

Regra importante embutida no hook: se o usuário já está em modo
navegação e pula pra uma SEGUNDA marcação sem voltar antes, a âncora
original **não é sobrescrita** — o objetivo é sempre voltar pro ponto
real de leitura, não pro meio de um pulo anterior.

UI: `BotaoVoltarNavegacao.tsx` — pill flutuante no topo da tela de
leitura ("Voltar à pág. X"), aparece quando `emNavegacao` é `true`.
Tocar no corpo volta direto pra `paginaAncora` e sai do modo navegação;
tocar no "x" descarta o rollback sem mover a página.

Uso atual: `navegarParaMarcacao` (chamado ao tocar numa marcação na
sub-aba "Marcações" do Sumário) chama `iniciarNavegacao(paginaAtual)`
antes de pular. **Próximo consumidor planejado: busca avançada** (ainda
não implementada) — ao pular pra um resultado de busca, deve chamar
esse mesmo hook do mesmo jeito. Não recriar lógica de rollback
específica pra busca; importar e usar `useNavegacaoTemporaria` de novo.

## Dicionário (DicionarioSheet)

- Fonte: Wikcionário em português (`pt.wiktionary.org`), via API REST
  do MediaWiki (`/w/rest.php/v1/page/{palavra}`).
- Toda a lógica de acesso e parsing vive em
  `services/dictionary/dictionaryService.ts`. A UI (`DicionarioSheet`)
  só conhece o formato interno `ResultadoDicionario`
  (`dictionaryTypes.ts`) — nunca o Wikitexto ou o JSON bruto da API.
- Requer os headers `User-Agent` e `Api-User-Agent` em toda chamada
  (exigência da Wikimedia; sem eles a API responde 403 em ambientes
  React Native, que não enviam User-Agent por padrão como um browser
  faz).
- Formas flexionadas (ex: "brilhavam", "juntos") são resolvidas
  automaticamente para o lema (ex: "brilhar", "junto"), buscando o
  ÚLTIMO link `[[...]]` da definição — resolução limitada a 1 nível,
  sem lematização genérica. `palavra` no resultado sempre mostra a
  forma originalmente consultada, mesmo quando a definição vem do lema.
- Cache em memória por `idioma:palavra`; suporta cancelamento via
  `AbortSignal` (evita resultado antigo sobrescrever consulta nova).
- Sinônimos (`DefinicaoDicionario.sinonimos`) ainda não são extraídos
  — campo existe no tipo mas fica sempre `undefined` (a associação
  "De X:" com o índice da definição no Wikitexto é frágil demais pra
  extrair com confiança hoje).
- `DicionarioSheet` suporta fechar arrastando a alça/cabeçalho pra
  baixo (PanResponder), além de tocar no fundo ou no X.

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

18. **Camadas sobrepostas dentro da WebView do leitor de PDF: a ordem de
    z-index decide quem recebe o clique, não a intenção lógica do
    elemento.** A camada de texto do PDF.js cobre a página inteira (span
    por span, todos transparentes) — se ela tiver z-index maior que a
    camada de marcações por baixo, TODO clique em cima de um destaque é
    interceptado pela camada de texto antes de chegar no listener do
    destaque, mesmo sem nenhum erro visível no console. Ao adicionar
    qualquer nova camada sobreposta dentro do leitor (ex: futura camada
    de anotação livre/desenho), pensar explicitamente em qual camada
    "vence" o toque em cada região, não assumir que a mais nova por
    padrão fica por cima do jeito certo.

20. **Seleção/destaque do PDF deve usar a mesma origem geométrica da text layer, não a caixa externa da página.** A seleção nativa vem de `Range.getClientRects()` em coordenadas de viewport do navegador para spans da `.camada-texto`; se esses retângulos forem normalizados contra `.pagina-placeholder` enquanto a text layer estiver deslocada/redimensionada por regras CSS sobre-restritas (`inset` + `width/height`) ou por diferenças subpixel entre camadas, o destaque fica proporcionalmente desalinhado. A regra é: `.camada-texto` e `.camada-marcacoes` ficam ancoradas em `left:0/top:0` com o mesmo `viewportCss` do PDF.js; retângulos selecionados são convertidos para proporções usando o `getBoundingClientRect()` da text layer, e a renderização dos destaques usa o `getBoundingClientRect()` da camada de marcações. Nunca corrigir com offsets mágicos, DPR manual ou z-index.

21. **Ícone "preenchido" nem sempre existe no set de ícones usado.**
    `Feather` (set padrão do projeto) só tem `bookmark` outline, sem
    variante sólida. Antes de tentar simular preenchimento via estilo
    customizado (fundo, borda grossa), checar se outro set já instalado
    (`@expo/vector-icons` inclui vários — `MaterialIcons`,
    `Ionicons` etc.) já tem a variante sólida pronta.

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
- **Sistema de marcações completo** (marcador de página / destaque /
  nota — ver seção "Sistema de marcações" acima): criação via seleção
  de texto (`MenuContextualTexto`, barra flutuante não-modal pra não
  bloquear puxadores nativos de seleção), **edição de destaque já
  existente tocando na marcação renderizada no PDF** (`AcoesDestaque` —
  mudar cor, criar/editar nota vinculada, excluir; exigiu corrigir
  z-index entre camada de texto e camada de marcações, que antes
  bloqueava o clique), sub-aba "Marcações" dentro do Sumário com filtro
  por tipo e navegação direta pro trecho (com flash de destaque),
  marcador de página com ícone preenchido (`MaterialIcons`) quando
  ativo em vez de outline.
- **Navegação temporária / rollback genérico**
  (`useNavegacaoTemporaria` + `BotaoVoltarNavegacao`): ao pular pra uma
  marcação a partir do Sumário, guarda a página de origem e mostra um
  pill "Voltar à pág. X" até o usuário voltar ou descartar. Desenhado
  de propósito como hook genérico, não específico de marcações — **a
  feature de busca avançada (ainda não implementada) deve reusar esse
  mesmo hook** ao pular pra um resultado de busca, não recriar a lógica.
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
- Validar em device físico que tocar num destaque bem pequeno/fino (uma
  única palavra curta) ainda abre o `AcoesDestaque` de forma confiável
  — a hitbox da `<div class="marca-destaque">` segue exatamente o
  retângulo do texto, sem padding extra de toque.

**Em andamento / próximos passos:**
- Reintroduzir efeito de relevo/desgaste mais elaborado (a versão atual
  em `scriptTexturas.ts` já dá conta do básico via canvas 2D).
- Usuário vai iterar no **design visual** (painel do livro, navbar em
  pílula, paleta de cores) usando outras ferramentas de IA para UI antes
  de trazer decisões mais concretas de volta pro projeto.
- Telas de Configurações e Perfil (hoje placeholders).
- Melhorar distribuição visual dos livros na prateleira.
- Modelos `.glb`/objetos decorativos para mobília.
- **Busca avançada** (reusará `useNavegacaoTemporaria` para o rollback
  de "voltar pra onde eu tava" — ver seção dedicada acima).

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