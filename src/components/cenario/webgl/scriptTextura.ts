// Geradores de textura via canvas 2D (papel das páginas e relevo
// amassado da capa/lombada). Depende só de utilitários puros — não
// referencia scene/camera, então pode ser reaproveitado por qualquer
// script que precise pintar livros.

export const SCRIPT_TEXTURAS = `
function hashSeed(texto) {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function criarGeradorAleatorio(seed) {
  let estado = seed;
  return function () {
    estado |= 0;
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cachePapel = {};
function criarTexturaPapel(seedTexto, numeroBlocos) {
  const chave = seedTexto + ':' + numeroBlocos;
  if (cachePapel[chave]) return cachePapel[chave];

  const tamanho = 328;
  const canvas = document.createElement('canvas');
  canvas.width = tamanho;
  canvas.height = tamanho;
  const ctx = canvas.getContext('2d');

  const aleatorio = criarGeradorAleatorio(hashSeed(seedTexto));
  const juntas = [];
  for (let i = 1; i < numeroBlocos; i++) {
    juntas.push(i / numeroBlocos + (aleatorio() - 0.5) * (0.4 / numeroBlocos));
  }
  const tomPorBloco = [];
  for (let b = 0; b < numeroBlocos; b++) tomPorBloco.push((aleatorio() - 0.5) * 14);

  const imageData = ctx.createImageData(tamanho, tamanho);
  const dados = imageData.data;
  const base = { r: 237, g: 227, b: 204 };

  for (let y = 0; y < tamanho; y++) {
    const jitterY = Math.sin(y * 0.35) * 1.4 + Math.sin(y * 0.11 + 3) * 0.9;
    for (let x = 0; x < tamanho; x++) {
      const i = (y * tamanho + x) * 4;
      const posNorm = x / tamanho;
      let indiceBloco = 0;
      for (let b = 0; b < juntas.length; b++) if (posNorm > juntas[b]) indiceBloco = b + 1;

      let distanciaJunta = 999;
      for (const junta of juntas) {
        const xJunta = junta * tamanho + jitterY * 1.5;
        distanciaJunta = Math.min(distanciaJunta, Math.abs(x - xJunta));
      }

      let tom = tomPorBloco[indiceBloco] || 0;
      if (distanciaJunta < 1.6) tom -= (1.6 - distanciaJunta) * 40;

      dados[i] = Math.max(0, Math.min(255, base.r + tom));
      dados[i + 1] = Math.max(0, Math.min(255, base.g + tom));
      dados[i + 2] = Math.max(0, Math.min(255, base.b + tom * 0.85));
      dados[i + 3] = 255;
    }
  }
  ctx.putImageData(imageData, 0, 0);

  const textura = new THREE.CanvasTexture(canvas);
  textura.needsUpdate = true;
  cachePapel[chave] = textura;
  return textura;
}

const cacheRelevo = {};
function criarTexturaCapaComRelevo(seedTexto, corHex) {
  const chave = seedTexto + ':' + corHex;
  if (cacheRelevo[chave]) return cacheRelevo[chave];

  const tamanho = 128;
  const canvas = document.createElement('canvas');
  canvas.width = tamanho;
  canvas.height = tamanho;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = corHex;
  ctx.fillRect(0, 0, tamanho, tamanho);

  const aleatorio = criarGeradorAleatorio(hashSeed(seedTexto));
  const numeroAmassados = 2 + Math.floor(aleatorio() * 4);
  for (let i = 0; i < numeroAmassados; i++) {
    const cx = aleatorio() * tamanho;
    const cy = aleatorio() * tamanho;
    const raio = tamanho * (0.08 + aleatorio() * 0.1);
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, raio);
    grad.addColorStop(0, 'rgba(0,0,0,0.18)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, raio, 0, Math.PI * 2);
    ctx.fill();
  }

  const textura = new THREE.CanvasTexture(canvas);
  textura.needsUpdate = true;
  cacheRelevo[chave] = textura;
  return textura;
}

function calcularNumeroBlocos(espessura) {
  const proporcao = Math.min(Math.max(espessura / 0.14, 0), 1);
  return Math.round(4 + proporcao * 10);
}
`;