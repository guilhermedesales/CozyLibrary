// Constantes de cena, setup de scene/camera/renderer, luzes e geometria
// estática (sala, janela, estante). Nenhuma dependência de outros
// arquivos de script — é a base que os demais (texturas, livros,
// interação) usam como escopo compartilhado dentro da mesma tag
// <script> na WebView.

export const SCRIPT_CENA = `
function logErro(mensagem) {
  window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'erro', mensagem: String(mensagem) }));
}
window.onerror = function (mensagem) { logErro(mensagem); };

const DIMENSOES_SALA = { largura: 6, altura: 3.5, profundidade: 6 };
const POSICAO_CAMERA = [-1.6, 1.8, 1.8];
const ROTACAO_BASE = { yaw: -0.349, pitch: -0.169 };
const LIMITES = {
  yawMin: ROTACAO_BASE.yaw - Math.PI / 2.3,
  yawMax: ROTACAO_BASE.yaw + Math.PI / 2.3,
  pitchMin: ROTACAO_BASE.pitch - Math.PI / 4,
  pitchMax: ROTACAO_BASE.pitch + Math.PI / 4,
};
const DISTANCIA_DESTAQUE_LIVRO = 0.9;
const OFFSET_Z_ESTANTE = -2.6;
const SENSIBILIDADE_CAMERA = 0.0016;
const SENSIBILIDADE_ROTACAO_LIVRO = 0.006;
const LIMITE_INCLINACAO_LIVRO = Math.PI / 3;
const LIMIAR_TAP_PX = 8;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.05, 100);
camera.position.set(POSICAO_CAMERA[0], POSICAO_CAMERA[1], POSICAO_CAMERA[2]);
camera.rotation.order = 'YXZ';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

// ---- Luzes ----
// Intensidades reduzidas em relação à versão anterior — a cena estava
// estourando muito claro (ambient 1.4 + pontual 1.2 + direcional 2.5
// somadas deixavam tudo lavado). Valores atuais dão um ambiente mais
// aconchegante/contido, mais parecido com luz de leitura noturna do
// que com um estúdio fotográfico.
scene.add(new THREE.AmbientLight(0xffe8c2, 0.55));
const pontoCentral = new THREE.PointLight(0xffd9a0, 0.5, 8, 2);
pontoCentral.position.set(0, 3, 0);
scene.add(pontoCentral);
const pontoLateral = new THREE.PointLight(0xfff3dd, 0.28, 6, 2);
pontoLateral.position.set(-1.5, 1.5, 1);
scene.add(pontoLateral);

function criarSala() {
  const { largura, altura, profundidade } = DIMENSOES_SALA;
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(largura, profundidade), new THREE.MeshStandardMaterial({ color: 0x6b4a32 }));
  chao.rotation.x = -Math.PI / 2;
  chao.receiveShadow = true;
  scene.add(chao);

  const teto = new THREE.Mesh(new THREE.PlaneGeometry(largura, profundidade), new THREE.MeshStandardMaterial({ color: 0x3a2a1e }));
  teto.rotation.x = Math.PI / 2;
  teto.position.y = altura;
  scene.add(teto);

  const paredeFundo = new THREE.Mesh(new THREE.PlaneGeometry(largura, altura), new THREE.MeshStandardMaterial({ color: 0x4a3428 }));
  paredeFundo.position.set(0, altura / 2, -profundidade / 2);
  scene.add(paredeFundo);

  const matParede = new THREE.MeshStandardMaterial({ color: 0x43301f });
  const paredeEsq = new THREE.Mesh(new THREE.PlaneGeometry(profundidade, altura), matParede);
  paredeEsq.rotation.y = Math.PI / 2;
  paredeEsq.position.set(-largura / 2, altura / 2, 0);
  scene.add(paredeEsq);

  const paredeDir = new THREE.Mesh(new THREE.PlaneGeometry(profundidade, altura), matParede);
  paredeDir.rotation.y = -Math.PI / 2;
  paredeDir.position.set(largura / 2, altura / 2, 0);
  scene.add(paredeDir);
}
criarSala();

function criarJanela() {
  const larguraJanela = 1.4, alturaJanela = 1.8, espessuraCruz = 0.04;
  const x = DIMENSOES_SALA.largura / 2 - 0.02;
  const y = DIMENSOES_SALA.altura / 2 + 0.3;
  const grupo = new THREE.Group();
  grupo.position.set(x, y, 0);

  const vidro = new THREE.Mesh(new THREE.PlaneGeometry(larguraJanela, alturaJanela), new THREE.MeshStandardMaterial({ color: 0xdceeff, emissive: 0xffd9a0, emissiveIntensity: 0.35 }));
  vidro.rotation.y = -Math.PI / 2;
  grupo.add(vidro);

  const matMoldura = new THREE.MeshStandardMaterial({ color: 0x2a1d12 });
  const barraV = new THREE.Mesh(new THREE.BoxGeometry(espessuraCruz, alturaJanela, 0.03), matMoldura);
  barraV.rotation.y = -Math.PI / 2;
  barraV.position.x = 0.02;
  grupo.add(barraV);

  const barraH = new THREE.Mesh(new THREE.BoxGeometry(espessuraCruz, larguraJanela, 0.03), matMoldura);
  barraH.rotation.set(0, -Math.PI / 2, Math.PI / 2);
  barraH.position.x = 0.02;
  grupo.add(barraH);

  scene.add(grupo);

  // Luz direcional bem mais suave — antes (2.5) era a maior responsável
  // pelo "estouro" de claridade na sala inteira.
  const luz = new THREE.DirectionalLight(0xffd9a0, 1.0);
  luz.position.set(x + 1.5, y, 0);
  luz.castShadow = true;
  luz.shadow.mapSize.set(1024, 1024);
  scene.add(luz);
}
criarJanela();

function criarEstante() {
  const grupo = new THREE.Group();
  grupo.position.set(0, 0, OFFSET_Z_ESTANTE);

  const corpo = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.4), new THREE.MeshStandardMaterial({ color: 0x5c3a1e }));
  corpo.position.y = 1;
  corpo.castShadow = true;
  corpo.receiveShadow = true;
  grupo.add(corpo);

  const prateleira = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.05, 0.35), new THREE.MeshStandardMaterial({ color: 0x3e2612 }));
  prateleira.position.set(0, 0.75, 0.05);
  prateleira.castShadow = true;
  grupo.add(prateleira);

  scene.add(grupo);
}
criarEstante();
`;