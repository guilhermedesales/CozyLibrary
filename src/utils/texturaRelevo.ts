import * as THREE from 'three';

// Pequenas variações únicas por livro (amassados/desgastes sutis) em vez
// de um padrão fino repetido — o padrão repetido antigo ficava fino
// demais pra notar a essa escala. Cada face de cada livro usa uma seed
// própria (id do livro + nome da face), então os detalhes são
// consistentes entre re-renders mas diferentes de livro pra livro.

function hashSeed(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function criarGeradorAleatorio(seed: number) {
  let estado = seed;
  return function aleatorio() {
    estado |= 0;
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAMANHO_TEXTURA = 128;
const cache = new Map<string, THREE.DataTexture>();

interface Amassado {
  cx: number;
  cy: number;
  raio: number;
  intensidade: number;
}

// Sem repeat/tiling: a textura cobre a face inteira (UV padrão 0-1 de um
// BoxGeometry), então os amassados aparecem em tamanho real, não
// diluídos por repetição.
export function criarTexturaRelevoUnica(seedTexto: string): THREE.DataTexture {
  const existente = cache.get(seedTexto);
  if (existente) return existente;

  const aleatorio = criarGeradorAleatorio(hashSeed(seedTexto));

  const numeroAmassados = 2 + Math.floor(aleatorio() * 4);
  const amassados: Amassado[] = [];
  for (let i = 0; i < numeroAmassados; i++) {
    amassados.push({
      cx: aleatorio() * TAMANHO_TEXTURA,
      cy: aleatorio() * TAMANHO_TEXTURA,
      raio: TAMANHO_TEXTURA * (0.07 + aleatorio() * 0.12),
      intensidade: 30 + aleatorio() * 35,
    });
  }

  const dados = new Uint8Array(TAMANHO_TEXTURA * TAMANHO_TEXTURA * 4);

  for (let y = 0; y < TAMANHO_TEXTURA; y++) {
    for (let x = 0; x < TAMANHO_TEXTURA; x++) {
      const i = (y * TAMANHO_TEXTURA + x) * 4;
      let perturbacaoX = 0;
      let perturbacaoY = 0;

      for (const amassado of amassados) {
        const dx = x - amassado.cx;
        const dy = y - amassado.cy;
        const distancia = Math.sqrt(dx * dx + dy * dy);
        if (distancia < amassado.raio) {
          // Perto do centro do amassado a normal se inclina radialmente
          // pra dentro, criando a sensação de uma pequena depressão.
          const forca = (1 - distancia / amassado.raio) * amassado.intensidade;
          const norma = distancia > 0.001 ? distancia : 0.001;
          perturbacaoX += (dx / norma) * forca;
          perturbacaoY += (dy / norma) * forca;
        }
      }

      dados[i] = Math.max(0, Math.min(255, 128 + perturbacaoX));
      dados[i + 1] = Math.max(0, Math.min(255, 128 + perturbacaoY));
      dados[i + 2] = 255;
      dados[i + 3] = 255;
    }
  }

  const textura = new THREE.DataTexture(dados, TAMANHO_TEXTURA, TAMANHO_TEXTURA, THREE.RGBAFormat);
  textura.wrapS = THREE.ClampToEdgeWrapping;
  textura.wrapT = THREE.ClampToEdgeWrapping;
  textura.needsUpdate = true;
  cache.set(seedTexto, textura);
  return textura;
}

// Bem mais intenso que a versão anterior (0.22) — o valor antigo era
// quase invisível combinado com o padrão fino repetido.
export const NORMAL_SCALE_CAPA_DURA = 0.3;