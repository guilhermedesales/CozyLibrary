import * as THREE from 'three';

// Poucos "blocos" de páginas (não centenas de listras finas), separados
// por linhas de junta irregulares — é assim que a olho nu a gente
// percebe "muitas páginas juntas" em um livro real: pequenas
// imperfeições entre grupos de folhas, não uma listra por folha.

const TAMANHO_TEXTURA = 128;
const COR_PAPEL_BASE = { r: 237, g: 227, b: 204 };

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

interface JuntaBloco {
  posicao: number; // 0 a 1, ao longo do eixo de espessura
  irregularidade: number;
}

interface TexturasPapel {
  cor: THREE.DataTexture;
  relevo: THREE.DataTexture;
}

const cache = new Map<string, TexturasPapel>();

// numeroBlocos: quantos grupos de páginas mostrar. Fica sempre num
// intervalo baixo (ver calcularNumeroBlocos) — o realismo vem da
// irregularidade das juntas, não da quantidade de listras.
export function criarTexturasPapelUnicas(seedTexto: string, numeroBlocos: number): TexturasPapel {
  const chave = `${seedTexto}:${numeroBlocos}`;
  const existente = cache.get(chave);
  if (existente) return existente;

  const aleatorio = criarGeradorAleatorio(hashSeed(seedTexto));

  const juntas: JuntaBloco[] = [];
  for (let i = 1; i < numeroBlocos; i++) {
    juntas.push({
      posicao: i / numeroBlocos + (aleatorio() - 0.5) * (0.4 / numeroBlocos),
      irregularidade: 1.5 + aleatorio() * 2.5,
    });
  }

  const tomPorBloco: number[] = [];
  for (let b = 0; b < numeroBlocos; b++) {
    tomPorBloco.push((aleatorio() - 0.5) * 9);
  }

  const dadosCor = new Uint8Array(TAMANHO_TEXTURA * TAMANHO_TEXTURA * 4);
  const dadosRelevo = new Uint8Array(TAMANHO_TEXTURA * TAMANHO_TEXTURA * 4);

  for (let y = 0; y < TAMANHO_TEXTURA; y++) {
    // Jitter vertical da posição das juntas, pra elas não ficarem retas
    // (papel real amassa de forma irregular ao longo do comprimento).
    const jitterY = Math.sin(y * 0.35) * 1.4 + Math.sin(y * 0.11 + 3) * 0.9;

    for (let x = 0; x < TAMANHO_TEXTURA; x++) {
      const i = (y * TAMANHO_TEXTURA + x) * 4;
      const posNormalizada = x / TAMANHO_TEXTURA;

      let indiceBloco = 0;
      for (let b = 0; b < juntas.length; b++) {
        if (posNormalizada > juntas[b].posicao) indiceBloco = b + 1;
      }

      let distanciaJunta = 999;
      for (const junta of juntas) {
        const xJunta = junta.posicao * TAMANHO_TEXTURA + jitterY * junta.irregularidade * 0.3;
        distanciaJunta = Math.min(distanciaJunta, Math.abs(x - xJunta));
      }

      const tom = tomPorBloco[indiceBloco] ?? 0;
      dadosCor[i] = Math.max(0, Math.min(255, COR_PAPEL_BASE.r + tom));
      dadosCor[i + 1] = Math.max(0, Math.min(255, COR_PAPEL_BASE.g + tom));
      dadosCor[i + 2] = Math.max(0, Math.min(255, COR_PAPEL_BASE.b + tom * 0.8));
      dadosCor[i + 3] = 255;

      if (distanciaJunta < 2.5) {
        const profundidade = (2.5 - distanciaJunta) * 22;
        dadosRelevo[i] = 128 - Math.round(profundidade * 0.4);
        dadosRelevo[i + 1] = 128;
        dadosRelevo[i + 2] = 255;
      } else {
        dadosRelevo[i] = 128;
        dadosRelevo[i + 1] = 128;
        dadosRelevo[i + 2] = 255;
      }
      dadosRelevo[i + 3] = 255;
    }
  }

  const texturaCor = new THREE.DataTexture(dadosCor, TAMANHO_TEXTURA, TAMANHO_TEXTURA, THREE.RGBAFormat);
  texturaCor.wrapS = THREE.ClampToEdgeWrapping;
  texturaCor.wrapT = THREE.ClampToEdgeWrapping;
  texturaCor.needsUpdate = true;

  const texturaRelevo = new THREE.DataTexture(dadosRelevo, TAMANHO_TEXTURA, TAMANHO_TEXTURA, THREE.RGBAFormat);
  texturaRelevo.wrapS = THREE.ClampToEdgeWrapping;
  texturaRelevo.wrapT = THREE.ClampToEdgeWrapping;
  texturaRelevo.needsUpdate = true;

  const resultado = { cor: texturaCor, relevo: texturaRelevo };
  cache.set(chave, resultado);
  return resultado;
}

export const NORMAL_SCALE_PAPEL = 0.7;

// Varia pouco com a espessura — só pra um livro bem fino ter menos
// blocos que um bem grosso — mas sempre num intervalo baixo, nunca vira
// "centenas de listras".
export function calcularNumeroBlocos(espessuraLivro: number): number {
  const proporcao = Math.min(Math.max(espessuraLivro / 0.14, 0), 1);
  return Math.round(4 + proporcao * 10); // 4 a 9 blocos
}