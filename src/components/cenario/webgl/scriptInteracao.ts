// Loop de animação, controle de câmera/rotação do livro, raycasting de
// toque e listeners de gesto. Depende de: scene, camera, renderer
// (scriptCena.ts) e meshesPorLivro/livroSelecionadoId (scriptLivros.ts).

export const SCRIPT_INTERACAO = `
let yaw = ROTACAO_BASE.yaw, pitch = ROTACAO_BASE.pitch;
let rotacaoLivroY = 0, rotacaoLivroX = 0;
const vetorFrente = new THREE.Vector3();
const vetorAlvo = new THREE.Vector3();

const AMPLITUDE_OSCILACAO_IDLE = 0.045; // radianos (~2.6°)
const VELOCIDADE_OSCILACAO_IDLE = 0.0009; // multiplicador de performance.now()

// Duração da transição de "pegar"/"guardar" o livro — antes disso era
// um lerp de fator fixo (0.12-0.35) aplicado direto no loop, o que
// convergia tão rápido que parecia um corte/zoom instantâneo em vez de
// uma animação. Agora é uma interpolação com tempo real e easing,
// disparada no exato frame em que o estado selecionado/não-selecionado
// de um livro muda.
const DURACAO_TRANSICAO_SELECAO_MS = 480;

// Enquanto true, o livro selecionado é "travado" de frente pra câmera:
// nenhuma rotação de arrasto do usuário (rotacaoLivroY/X) nem
// oscilação idle é aplicada, e a posição/rotação vão DIRETO pro alvo
// (sem lerp) em vez de convergir gradualmente. Ligado logo antes de
// iniciar a animação de abrir/fechar a capa (scriptTransicao.ts) —
// sem isso, se o usuário tivesse girado o livro com o dedo antes de
// apertar "Ler Agora", a dobradiça giraria em torno de um livro
// "torto", e a capa pareceria abrir pro lado errado em vez de pra
// tela.
let travarOrientacaoLivro = false;

function clamp(v, min, max) { return Math.min(Math.max(v, min), max); }

function facilitarEntradaSaidaCubica(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function atualizarFrame() {
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;
  const agora = performance.now();

  Object.entries(meshesPorLivro).forEach(([id, entrada]) => {
    const selecionado = id === livroSelecionadoId;

    if (entrada.selecionadoAnterior === undefined) {
      entrada.selecionadoAnterior = false;
    }
    // Detecta a MUDANÇA de estado (virou selecionado, ou deixou de
    // ser) e tira uma "foto" da posição/rotação atuais como ponto de
    // partida da transição — assim a animação sempre começa de onde o
    // livro estava de verdade, mesmo que a transição anterior tenha
    // sido interrompida no meio (troca rápida de seleção).
    if (selecionado !== entrada.selecionadoAnterior) {
      entrada.tempoInicioTransicaoSelecao = agora;
      entrada.posOrigemTransicao = entrada.grupo.position.clone();
      entrada.rotYOrigemTransicao = entrada.grupo.rotation.y;
      entrada.rotXOrigemTransicao = entrada.grupo.rotation.x;
      entrada.selecionadoAnterior = selecionado;
    }

    let alvoPos, alvoRotY, alvoRotX;

    if (selecionado) {
      camera.getWorldDirection(vetorFrente);
      vetorAlvo.copy(camera.position).addScaledVector(vetorFrente, DISTANCIA_DESTAQUE_LIVRO);
      alvoPos = vetorAlvo;
      const semOscilacao = arrastando || travarOrientacaoLivro;
      const oscilacao = semOscilacao ? 0 : Math.sin(agora * VELOCIDADE_OSCILACAO_IDLE) * AMPLITUDE_OSCILACAO_IDLE;
      alvoRotY = camera.rotation.y - Math.PI / 2 + rotacaoLivroY + oscilacao;
      alvoRotX = rotacaoLivroX;
    } else {
      alvoPos = entrada.posicaoRepouso;
      alvoRotY = 0;
      alvoRotX = 0;
    }

    if (selecionado && travarOrientacaoLivro) {
      // Snap direto pro alvo, sem lerp/transição — garante que, no
      // frame em que a animação de abrir/fechar a capa começa, o
      // livro já esteja EXATAMENTE de frente pra câmera.
      entrada.grupo.position.copy(alvoPos);
      entrada.grupo.rotation.y = alvoRotY;
      entrada.grupo.rotation.x = alvoRotX;
      return;
    }

    const tempoDecorrido = agora - (entrada.tempoInicioTransicaoSelecao || 0);
    const tBruto = clamp(tempoDecorrido / DURACAO_TRANSICAO_SELECAO_MS, 0, 1);
    const emTransicao = tBruto < 1 && entrada.posOrigemTransicao;

    if (emTransicao) {
      const tSuave = facilitarEntradaSaidaCubica(tBruto);
      entrada.grupo.position.lerpVectors(entrada.posOrigemTransicao, alvoPos, tSuave);
      entrada.grupo.rotation.y = entrada.rotYOrigemTransicao + (alvoRotY - entrada.rotYOrigemTransicao) * tSuave;
      entrada.grupo.rotation.x = entrada.rotXOrigemTransicao + (alvoRotX - entrada.rotXOrigemTransicao) * tSuave;
    } else {
      // Fora da transição principal: segue suavemente o alvo "vivo"
      // (a posição do livro selecionado se move um pouco junto da
      // câmera/oscilação idle, então continua havendo um lerp leve
      // aqui — só não é mais ele quem faz o trabalho pesado do pick-up).
      entrada.grupo.position.lerp(alvoPos, 0.14);
      entrada.grupo.rotation.y += (alvoRotY - entrada.grupo.rotation.y) * 0.14;
      entrada.grupo.rotation.x += (alvoRotX - entrada.grupo.rotation.x) * 0.14;
    }
  });
}

// Trava o livro selecionado de frente pra câmera (zera qualquer
// rotação de arrasto residual) e faz o próximo frame do loop de
// animação aplicar essa orientação INSTANTANEAMENTE — chamado pelo
// scriptTransicao.ts logo antes de girar a dobradiça da capa, tanto
// na abertura quanto no fechamento.
window.prepararLivroParaTransicao = function () {
  rotacaoLivroY = 0;
  rotacaoLivroX = 0;
  travarOrientacaoLivro = true;
};

// Destrava a orientação — o livro volta a responder a arrasto e
// oscilação idle normalmente. Chamado ao fim da animação de
// fechamento.
window.destravarOrientacaoLivro = function () {
  travarOrientacaoLivro = false;
};

function animar() {
  requestAnimationFrame(animar);
  atualizarFrame();
  renderer.render(scene, camera);
}
animar();

const raycaster = new THREE.Raycaster();
let inicioX = 0, inicioY = 0, ultimoX = 0, ultimoY = 0, arrastando = false;
let yawInicial = yaw, pitchInicial = pitch;
let rotYInicial = 0, rotXInicial = 0;

function coordenadasNormalizadas(x, y) {
  return new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
}

function tratarTap(x, y) {
  raycaster.setFromCamera(coordenadasNormalizadas(x, y), camera);
  const intersecoes = raycaster.intersectObjects(scene.children, true);
  for (const intersecao of intersecoes) {
    let objeto = intersecao.object;
    while (objeto) {
      if (objeto.userData && objeto.userData.livroId) {
        const id = objeto.userData.livroId;
        window.selecionarLivro(id);
        window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'livroSelecionado', id }));
        return;
      }
      objeto = objeto.parent;
    }
  }
  if (livroSelecionadoId) {
    window.selecionarLivro(null);
    window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'livroSelecionado', id: null }));
  }
}

document.body.addEventListener('touchstart', (e) => {
  if (!e.touches[0]) return;
  arrastando = true;
  inicioX = ultimoX = e.touches[0].clientX;
  inicioY = ultimoY = e.touches[0].clientY;
  yawInicial = yaw; pitchInicial = pitch;
  rotYInicial = rotacaoLivroY; rotXInicial = rotacaoLivroX;
});

document.body.addEventListener('touchmove', (e) => {
  if (!arrastando || !e.touches[0]) return;
  const x = e.touches[0].clientX, y = e.touches[0].clientY;
  const deltaX = x - inicioX, deltaY = y - inicioY;

  if (livroSelecionadoId) {
    rotacaoLivroY = rotYInicial + deltaX * SENSIBILIDADE_ROTACAO_LIVRO;
    rotacaoLivroX = clamp(rotXInicial + deltaY * SENSIBILIDADE_ROTACAO_LIVRO, -LIMITE_INCLINACAO_LIVRO, LIMITE_INCLINACAO_LIVRO);
  } else {
    yaw = clamp(yawInicial + deltaX * SENSIBILIDADE_CAMERA, LIMITES.yawMin, LIMITES.yawMax);
    pitch = clamp(pitchInicial + deltaY * SENSIBILIDADE_CAMERA, LIMITES.pitchMin, LIMITES.pitchMax);
  }
  ultimoX = x; ultimoY = y;
});

document.body.addEventListener('touchend', () => {
  arrastando = false;
  const deslocamento = Math.abs(ultimoX - inicioX) + Math.abs(ultimoY - inicioY);
  if (deslocamento < LIMIAR_TAP_PX) {
    tratarTap(inicioX, inicioY);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'pronto' }));
`;