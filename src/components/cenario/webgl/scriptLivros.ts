// Construção dos livros na estante (mesh de lombada/capas/papel/capa
// de destaque + páginas simuladas para a animação de abertura) e as
// funções expostas ao React Native: window.atualizarLivros e
// window.selecionarLivro.
// Depende de: scene, OFFSET_Z_ESTANTE (scriptCena.ts) e das funções de
// textura (scriptTexturas.ts).

export const SCRIPT_LIVROS = `
const LARGURA_UTIL_PRATELEIRA = 1.7;
const PROFUNDIDADE_LIVRO = 0.3;
const ESPESSURA_CAPA = 0.005;
const ESPESSURA_LOMBADA = 0.010;
const RECUO_PAPEL_BORDA = 0.012;
const COR_PAPEL = 0xede3cc;
const NUMERO_PAGINAS_ABERTURA = 3;

const carregadorTextura = new THREE.TextureLoader();
const meshesPorLivro = {};
let livroSelecionadoId = null;

function calcularPosicoesX(livros) {
  const espacamento = 0.015;
  let larguraTotal = -espacamento;
  livros.forEach((l) => { larguraTotal += l.espessura + espacamento; });
  let x = -Math.min(larguraTotal, LARGURA_UTIL_PRATELEIRA) / 2;
  const posicoes = [];
  livros.forEach((l) => {
    posicoes.push(x + l.espessura / 2);
    x += l.espessura + espacamento;
  });
  return posicoes;
}

function limparLivros() {
  Object.values(meshesPorLivro).forEach((entrada) => { scene.remove(entrada.grupo); });
  for (const chave in meshesPorLivro) delete meshesPorLivro[chave];
}

function corValida(hex) {
  if (typeof hex === 'string' && /^#([0-9a-fA-F]{6})$/.test(hex)) return hex;
  return '#6B4226';
}

// Textura simples de "página com texto" — fundo quase branco com
// linhas finas cinza simulando parágrafos. Gerada UMA VEZ e reutilizada
// em todas as páginas de todos os livros (é só um efeito genérico de
// "tem texto aqui", não precisa ser único por livro).
let texturaPaginaGenericaCache = null;
function obterTexturaPaginaGenerica() {
  if (texturaPaginaGenericaCache) return texturaPaginaGenericaCache;

  const tamanho = 96;
  const canvas = document.createElement('canvas');
  canvas.width = tamanho;
  canvas.height = tamanho;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f7f3e9';
  ctx.fillRect(0, 0, tamanho, tamanho);

  ctx.fillStyle = 'rgba(60,50,40,0.35)';
  const margem = tamanho * 0.14;
  const alturaLinha = tamanho * 0.045;
  let y = margem;
  while (y < tamanho - margem) {
    const larguraLinha = (tamanho - margem * 2) * (0.6 + Math.random() * 0.4);
    ctx.fillRect(margem, y, larguraLinha, alturaLinha * 0.4);
    y += alturaLinha;
  }

  const textura = new THREE.CanvasTexture(canvas);
  textura.needsUpdate = true;
  texturaPaginaGenericaCache = textura;
  return textura;
}

function construirLivros(livros) {
  limparLivros();
  const posicoesX = calcularPosicoesX(livros);

  livros.forEach((livro, i) => {
    const cor = corValida(livro.corLombada);
    const grupo = new THREE.Group();
    const posicaoRepouso = new THREE.Vector3(posicoesX[i], 0.78 + livro.altura / 2, 0.15 + OFFSET_Z_ESTANTE);
    grupo.position.copy(posicaoRepouso);

    const espessuraPapel = Math.max(livro.espessura - 2 * ESPESSURA_CAPA, 0.006);
    const profundidadeCapas = PROFUNDIDADE_LIVRO - ESPESSURA_LOMBADA;
    const profundidadePapel = profundidadeCapas - RECUO_PAPEL_BORDA;
    const zCentroLombada = PROFUNDIDADE_LIVRO / 2 - ESPESSURA_LOMBADA / 2;
    const zCentroCapas = -ESPESSURA_LOMBADA / 2;
    const zCentroPapel = zCentroCapas + RECUO_PAPEL_BORDA / 2;
    const xCapaFrontal = livro.espessura / 2 - ESPESSURA_CAPA / 2;

    const materialCorSolida = new THREE.MeshStandardMaterial({ color: cor });
    const materialFrenteLombada = new THREE.MeshStandardMaterial({
      map: criarTexturaCapaComRelevo(livro.id + '-lombada', cor),
    });
    const lombada = new THREE.Mesh(
      new THREE.BoxGeometry(livro.espessura, livro.altura, ESPESSURA_LOMBADA),
      [materialCorSolida, materialCorSolida, materialCorSolida, materialCorSolida, materialFrenteLombada, materialCorSolida]
    );
    lombada.position.z = zCentroLombada;
    lombada.castShadow = true;
    lombada.userData.livroId = livro.id;
    grupo.add(lombada);

    if (livro.lombadaBase64) {
      carregadorTextura.load(
        livro.lombadaBase64,
        (textura) => { materialFrenteLombada.map = textura; materialFrenteLombada.needsUpdate = true; },
        undefined,
        (erro) => logErro('Falha ao carregar lombada ' + livro.id + ': ' + erro)
      );
    }

    const capaFrontalFixa = new THREE.Mesh(
      new THREE.BoxGeometry(ESPESSURA_CAPA, livro.altura, profundidadeCapas),
      new THREE.MeshStandardMaterial({ map: criarTexturaCapaComRelevo(livro.id + '-frontal', cor) })
    );
    capaFrontalFixa.position.set(xCapaFrontal, 0, zCentroCapas);
    capaFrontalFixa.castShadow = true;
    capaFrontalFixa.userData.livroId = livro.id;
    grupo.add(capaFrontalFixa);

    const capaTraseira = new THREE.Mesh(
      new THREE.BoxGeometry(ESPESSURA_CAPA, livro.altura, profundidadeCapas),
      new THREE.MeshStandardMaterial({ map: criarTexturaCapaComRelevo(livro.id + '-traseira', cor) })
    );
    capaTraseira.position.set(-xCapaFrontal, 0, zCentroCapas);
    capaTraseira.castShadow = true;
    capaTraseira.userData.livroId = livro.id;
    grupo.add(capaTraseira);

    const numeroBlocos = calcularNumeroBlocos(espessuraPapel);
    const texTopo = criarTexturaPapel(livro.id + '-topo', numeroBlocos);
    const texBase = criarTexturaPapel(livro.id + '-base', numeroBlocos);
    const texBorda = criarTexturaPapel(livro.id + '-borda', numeroBlocos);
    const matPapelSolido = new THREE.MeshStandardMaterial({ color: COR_PAPEL });
    const papel = new THREE.Mesh(
      new THREE.BoxGeometry(espessuraPapel, livro.altura - 0.006, profundidadePapel),
      [
        matPapelSolido, matPapelSolido,
        new THREE.MeshStandardMaterial({ map: texTopo }),
        new THREE.MeshStandardMaterial({ map: texBase }),
        matPapelSolido,
        new THREE.MeshStandardMaterial({ map: texBorda }),
      ]
    );
    papel.position.z = zCentroPapel;
    papel.userData.livroId = livro.id;
    grupo.add(papel);

    // ---- Grupo "dobradiça" da capa frontal animável ----
    // A capa de destaque (imagem real, mostrada só quando o livro está
    // selecionado) fica dentro de um grupo próprio pivotado na borda do
    // livro (a "lombada" da capa) — girar esse grupo em Y simula a capa
    // abrindo/fechando. Existe SEMPRE (não só quando há capaBase64),
    // porque a animação de abrir precisa funcionar mesmo sem imagem de
    // capa carregada (usa a cor da lombada como fallback visual).
    const grupoAbertura = new THREE.Group();
    grupoAbertura.position.x = -livro.espessura / 2;
    grupo.add(grupoAbertura);

    const materialCapaImagem = new THREE.MeshStandardMaterial({ color: cor, side: THREE.DoubleSide });
    const capaPlane = new THREE.Mesh(new THREE.PlaneGeometry(PROFUNDIDADE_LIVRO, livro.altura), materialCapaImagem);
    capaPlane.position.x = livro.espessura + 0.001;
    capaPlane.rotation.y = Math.PI / 2;
    capaPlane.visible = livroSelecionadoId === livro.id;
    grupoAbertura.add(capaPlane);

    if (livro.capaBase64) {
      carregadorTextura.load(
        livro.capaBase64,
        (textura) => {
          materialCapaImagem.map = textura;
          materialCapaImagem.color.set(0xffffff);
          materialCapaImagem.needsUpdate = true;
        },
        undefined,
        (erro) => logErro('Falha ao carregar capa ' + livro.id + ': ' + erro)
      );
    }

    // ---- Páginas simuladas (efeito "livro folheando" na abertura) ----
    // Grupos próprios, pivotados na mesma dobradiça, mas cada um gira
    // até um ângulo MENOR que a capa e com atraso diferente (definido em
    // scriptTransicao.ts) — cria a sensação de várias folhas abrindo em
    // leque atrás da capa, em vez de um painel único "chapado".
    const texturaPagina = obterTexturaPaginaGenerica();
    const gruposPaginas = [];
    for (let p = 0; p < NUMERO_PAGINAS_ABERTURA; p++) {
      const grupoPagina = new THREE.Group();
      grupoPagina.position.x = -livro.espessura / 2;
      grupo.add(grupoPagina);

      const alturaPagina = livro.altura * (0.93 - p * 0.02);
      const profundidadePagina = PROFUNDIDADE_LIVRO * (0.9 - p * 0.03);
      const planoPagina = new THREE.Mesh(
        new THREE.PlaneGeometry(profundidadePagina, alturaPagina),
        new THREE.MeshStandardMaterial({ map: texturaPagina, side: THREE.DoubleSide })
      );
      planoPagina.position.x = livro.espessura * (0.9 - p * 0.05);
      planoPagina.rotation.y = Math.PI / 2;
      planoPagina.visible = false;
      grupoPagina.add(planoPagina);

      gruposPaginas.push({ grupo: grupoPagina, plano: planoPagina });
    }

    scene.add(grupo);
    meshesPorLivro[livro.id] = {
      grupo,
      posicaoRepouso,
      capaPlane,
      grupoAbertura,
      gruposPaginas,
    };
  });
}

window.atualizarLivros = function (jsonLivros) {
  try {
    const livros = JSON.parse(jsonLivros);
    construirLivros(livros);
  } catch (erro) {
    logErro('Falha ao atualizar livros: ' + erro);
  }
};

window.selecionarLivro = function (id) {
  livroSelecionadoId = id;
  rotacaoLivroY = 0;
  rotacaoLivroX = 0;

  // Reset defensivo: qualquer capa/páginas que tenham ficado abertas
  // (ex: usuário voltou da leitura sem a animação de fechamento chegar
  // a rodar/terminar) voltam pro estado fechado instantaneamente aqui,
  // ANTES de qualquer nova seleção. Isso é o que impede o bug de "capa
  // travada pra cima" ao trocar de livro ou reabrir o mesmo livro.
  //
  // Também destrava a orientação (ver scriptInteracao.ts) — se por
  // algum motivo uma troca de seleção acontecer no meio de uma
  // animação de abrir/fechar (não deveria, mas por segurança), o
  // livro não deve continuar travado indefinidamente.
  if (typeof travarOrientacaoLivro !== 'undefined') {
    travarOrientacaoLivro = false;
  }

  Object.entries(meshesPorLivro).forEach(([livroId, entrada]) => {
    if (entrada.capaPlane) entrada.capaPlane.visible = livroId === id;
    if (entrada.grupoAbertura) entrada.grupoAbertura.rotation.y = 0;
    if (entrada.gruposPaginas) {
      entrada.gruposPaginas.forEach(({ grupo: grupoPagina, plano }) => {
        grupoPagina.rotation.y = 0;
        plano.visible = false;
      });
    }
  });
};
`;