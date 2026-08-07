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
por categoria — vai exigir backend no futuro, mas o MVP atual é 100% local,
sem backend.

## Stack técnica

- React Native + Expo SDK 55 + TypeScript
- Expo Router (navegação por arquivos, pasta raiz: `src/app`)
- Zustand (estado global)
- React Native Reanimated + Gesture Handler (animações e gestos)
- Three.js + @react-three/fiber + @react-three/drei (cenário 3D)
- expo-file-system (armazenamento local de PDFs e capas)
- expo-document-picker (importação de arquivos)
- react-native-webview + PDF.js (processamento e leitura de PDF —
  escolhido especificamente por ser 100% compatível com Expo Go, sem
  exigir Dev Build, já que bibliotecas nativas como react-native-pdf
  não funcionam no Expo Go)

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
   script carregou (mensagem `pronto` da WebView) antes de enviar dados
   para processar — não confiar apenas no `onLoadEnd` da WebView.

6. **Peer dependency conflicts (npm)**: o projeto tem um `.npmrc` com
   `legacy-peer-deps=true` para evitar erros de ERESOLVE entre
   dependências internas do `expo-router` (Radix UI) e React 19.

7. **Sensibilidade/performance de gestos com Reanimated**: usar
   `useSharedValue` + lógica dentro de worklets (`'worklet'`), evitar
   `runOnJS` a cada frame de movimento (só usar em `onEnd` ou eventos
   pontuais como tap).

## Progresso atual (MVP)

**Concluído:**
- Setup do projeto (Expo Router, Reanimated, Gesture Handler, Three.js).
- Sala 3D básica (chão, teto, 4 paredes) com câmera fixa em um ponto,
  rotação livre limitada (yaw/pitch travados para não ver de cabeça
  para baixo nem a parte de trás da sala) — controlada por gesto de
  arrastar.
- Estante 3D simples com prateleira interna.
- Janela com efeito de cruz (mullions) e luz direcional forte simulando
  sol entrando.
- Importação de PDF: seleciona arquivo → copia para armazenamento local
  → processa via WebView+PDF.js (conta páginas, gera imagem da primeira
  página como capa, calcula cor média para a lombada) → salva capa como
  arquivo separado → adiciona ao store.
- Livros aparecem na estante com espessura proporcional ao número de
  páginas e cor da lombada extraída da capa.
- Detecção de toque nos livros (raycasting) funcionando — ao tocar,
  o livro "salta" para frente com destaque visual.

**Em andamento / próximos passos:**
- Melhorar distribuição visual dos livros na prateleira (ainda meio
  "improvisado", vai refinar com o tempo).
- Construir a interação completa de "virar o livro": ao tocar, o livro
  deve deslizar para fora, girar mostrando a capa (textura real da
  imagem extraída, ainda não implementada — hoje só temos destaque de
  cor), e abrir um painel/tela com botões "Ler" e "Guardar".
- Tela de leitura de PDF (via WebView + PDF.js, renderizando o
  documento completo, navegável).
- Refinar câmera (posição found: mais à esquerda, vista diagonal de
  cima — já ajustado, mas pode evoluir).
- Iluminação e visual da sala ainda são propositalmente simples
  (formas geométricas, cores sólidas) — planejado usar modelos `.glb`
  do Blender no futuro para mobília/decoração (mas NÃO para os livros,
  que precisam continuar sendo gerados por código, já que os dados são
  dinâmicos).

**Adiado para depois do MVP:**
- Múltiplas estantes, adicionar/mover/remover estante.
- Suporte a EPUB, MOBI, CBZ, CBR (hoje só PDF).
- Backend, contas de usuário, sincronização em nuvem.
- Features sociais (clubes do livro, chat, visitar bibliotecas de outros
  usuários).
- Metadados automáticos via API pública (título/autor reais, hoje é só
  o nome do arquivo).