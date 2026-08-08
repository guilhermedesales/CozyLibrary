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
por categoria, e um sistema tipo "IMDB para livros" (notas por capítulo,
gráficos de avaliação) — vai exigir backend no futuro, mas o MVP atual é
100% local, sem backend.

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
   script carregou (mensagem `pronto` da WebView) antes de enviar dados
   para processar — não confiar apenas no `onLoadEnd` da WebView.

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
   leitura, para não quebrar o TypeScript nem o app caso a estrutura
   volte a ser persistida no futuro (ex: `normalizarCamada` no
   `EditorLombada.tsx`).

## Progresso atual (MVP)

**Concluído:**
- Setup do projeto (Expo Router, Reanimated, Gesture Handler, Three.js).
- Sala 3D básica (chão, teto, 4 paredes) com câmera fixa em um ponto,
  rotação livre limitada (yaw/pitch travados) — controlada por gesto de
  arrastar.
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
  e blocos de página geradas por código (não são imagens estáticas).
- Detecção de toque nos livros (raycasting) funcionando — ao tocar,
  o livro "salta" para frente com destaque visual, com rotação manual
  livre (gesto de pan gira o livro selecionado em Y/X) para ver a capa.
- Tela de leitura de PDF (via WebView + PDF.js, renderizando o documento
  completo, navegável por scroll).
- **Editor de lombada** (`EditorLombada.tsx` + `GeradorLombada.tsx`):
  - Múltiplas camadas de texto (até 4), cada uma com texto, tamanho,
    fonte (6 opções web-safe) e espaçamento entre letras independentes.
  - Posicionamento livre 2D (X e Y, não só um eixo): arrasta direto na
    prévia pra posicionar o texto onde quiser na lombada.
  - Rotação livre por camada (-180 a 180°), com atalhos para "Vertical"
    (-90°) e "Em pé" (0°).
  - Duplicar camada de texto (cria cópia deslocada, pronta pra editar).
  - Cor da lombada: cor extraída da capa ou cor sólida (paleta fixa).
  - Prévia ao vivo debounced (350ms) enquanto edita.
  - **Removido:** lombada cilíndrica (opção `cilindrica` no tipo
    `ConfiguracaoLombada`) — tirada completamente, não ficava boa o
    suficiente visualmente. Hoje só existe lombada reta.
  - Layout em coluna única scrollável com rodapé fixo (Cancelar/Salvar),
    corrigindo bug antigo de espaço vazio na metade inferior da tela.

**Em andamento / próximos passos:**
- **Painel de ações do livro (`PainelAcaoLivro.tsx`) — EM ANDAMENTO
  AGORA:** expandir de um painel simples (nome, nº de páginas, botões
  Ler/Guardar/Editar lombada) para um painel mais completo:
  - Nome do livro editável diretamente no painel.
  - Autor (editável).
  - Gênero/categoria (pensando já no sistema de busca/filtro futuro).
  - Nota do usuário estilo IMDB (base para um sistema maior de
    avaliação por capítulo com gráficos, planejado pra depois).
  - Favoritar (útil pra busca/filtro).
  - Barra/linha de progresso de leitura: porcentagem + página atual.
  - Manter os botões existentes (Ler, Guardar, Editar lombada), só que
    redesenhados dentro do novo layout.
- Melhorar distribuição visual dos livros na prateleira (ainda meio
  "improvisado").
- Refinar câmera (pode evoluir mais).
- Iluminação e visual da sala ainda propositalmente simples — planejado
  usar modelos `.glb` do Blender no futuro para mobília/decoração (mas
  NÃO para os livros, que continuam sendo gerados por código).

**Adiado para depois do MVP:**
- Sistema de busca (usará gênero/favorito/nome que estão sendo
  adicionados agora no painel).
- Sistema tipo "IMDB para livros": nota por capítulo, gráficos de
  avaliação ao longo da leitura.
- Múltiplas estantes, adicionar/mover/remover estante.
- Suporte a EPUB, MOBI, CBZ, CBR (hoje só PDF).
- Backend, contas de usuário, sincronização em nuvem.
- Persistência local real (hoje o Zustand é só em memória, perde tudo
  ao reiniciar o app — provavelmente vai precisar de
  `AsyncStorage`/`expo-sqlite` em algum momento).
- Features sociais (clubes do livro, chat, visitar bibliotecas de outros
  usuários).
- Metadados automáticos via API pública (título/autor reais, hoje é só
  o nome do arquivo, editável manualmente).