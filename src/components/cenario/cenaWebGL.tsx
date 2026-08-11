import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { File } from 'expo-file-system';
import { Livro } from '@/types/livro';

interface CenaWebGLProps {
  livros: Livro[];
  onLivroSelecionado: (id: string | null) => void;
}

interface LivroParaCena {
  id: string;
  corLombada: string;
  espessura: number;
  altura: number;
  capaBase64: string | null;
  lombadaBase64: string | null;
}

const HTML_CENA = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <style>
    html, body { margin: 0; overflow: hidden; background: #1a1310; touch-action: none; }
    canvas { display: block; }
  </style>
</head>
<body>
  <script>
    function logErro(mensagem) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'erro', mensagem: String(mensagem) }));
    }
    window.onerror = function (mensagem) { logErro(mensagem); };

    const DIMENSOES_SALA = { largura: 6, altura: 3.5, profundidade: 6 };
    const POSICAO_CAMERA = [-1.6, 1.8, 1.8];
    const ROTACAO_BASE = { yaw: 0.349, pitch: -0.17 };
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

    scene.add(new THREE.AmbientLight(0xffe8c2, 1.4));
    const pontoCentral = new THREE.PointLight(0xffd9a0, 1.2);
    pontoCentral.position.set(0, 3, 0);
    scene.add(pontoCentral);
    const pontoLateral = new THREE.PointLight(0xfff3dd, 0.6);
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

      const vidro = new THREE.Mesh(new THREE.PlaneGeometry(larguraJanela, alturaJanela), new THREE.MeshStandardMaterial({ color: 0xdceeff, emissive: 0xffd9a0, emissiveIntensity: 0.6 }));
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

      const luz = new THREE.DirectionalLight(0xffd9a0, 2.5);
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

    // ---- Geradores de textura (portados de texturaRelevo.ts / texturaPapel.ts,
    // adaptados pra canvas 2D em vez de DataTexture + normalMap, pra manter o
    // efeito visual de "muitas páginas" sem o custo extra de relevo real) ----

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

      const tamanho = 128;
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

    // ---- Livros ----
    const LARGURA_UTIL_PRATELEIRA = 1.7;
    const PROFUNDIDADE_LIVRO = 0.3;
    const ESPESSURA_CAPA = 0.005;
    const ESPESSURA_LOMBADA = 0.010;
    const RECUO_PAPEL_BORDA = 0.012;
    const COR_PAPEL = 0xede3cc;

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

        // Lombada: box com 6 materiais (grupos de face padrão do BoxGeometry:
        // 0=+x,1=-x,2=+y,3=-y,4=+z,5=-z) — a face +z (índice 4) é a que fica
        // visível na sala e recebe a textura/imagem da lombada.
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

        // Capas frontal e traseira (finas, com leve relevo de "amassado")
        const capaFrontal = new THREE.Mesh(
          new THREE.BoxGeometry(ESPESSURA_CAPA, livro.altura, profundidadeCapas),
          new THREE.MeshStandardMaterial({ map: criarTexturaCapaComRelevo(livro.id + '-frontal', cor) })
        );
        capaFrontal.position.set(xCapaFrontal, 0, zCentroCapas);
        capaFrontal.castShadow = true;
        capaFrontal.userData.livroId = livro.id;
        grupo.add(capaFrontal);

        const capaTraseira = new THREE.Mesh(
          new THREE.BoxGeometry(ESPESSURA_CAPA, livro.altura, profundidadeCapas),
          new THREE.MeshStandardMaterial({ map: criarTexturaCapaComRelevo(livro.id + '-traseira', cor) })
        );
        capaTraseira.position.set(-xCapaFrontal, 0, zCentroCapas);
        capaTraseira.castShadow = true;
        capaTraseira.userData.livroId = livro.id;
        grupo.add(capaTraseira);

        // Bloco de papel, recuado em relação às capas (dá a sensação de
        // profundidade — capa "sobrando" além do miolo de páginas).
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

        // Capa (imagem real do PDF), visível só quando o livro está selecionado
        let capaPlane = null;
        if (livro.capaBase64) {
          const materialCapaImagem = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide });
          capaPlane = new THREE.Mesh(new THREE.PlaneGeometry(PROFUNDIDADE_LIVRO, livro.altura), materialCapaImagem);
          capaPlane.position.x = livro.espessura / 2 + 0.001;
          capaPlane.rotation.y = Math.PI / 2;
          capaPlane.visible = livroSelecionadoId === livro.id;
          grupo.add(capaPlane);

          carregadorTextura.load(
            livro.capaBase64,
            (textura) => { materialCapaImagem.map = textura; materialCapaImagem.needsUpdate = true; },
            undefined,
            (erro) => logErro('Falha ao carregar capa ' + livro.id + ': ' + erro)
          );
        }

        scene.add(grupo);
        meshesPorLivro[livro.id] = { grupo, posicaoRepouso, capaPlane };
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

    let yaw = ROTACAO_BASE.yaw, pitch = ROTACAO_BASE.pitch;
    let rotacaoLivroY = 0, rotacaoLivroX = 0;
    const vetorFrente = new THREE.Vector3();
    const vetorAlvo = new THREE.Vector3();

    function clamp(v, min, max) { return Math.min(Math.max(v, min), max); }

    window.selecionarLivro = function (id) {
      livroSelecionadoId = id;
      rotacaoLivroY = 0;
      rotacaoLivroX = 0;
      Object.entries(meshesPorLivro).forEach(([livroId, entrada]) => {
        if (entrada.capaPlane) entrada.capaPlane.visible = livroId === id;
      });
    };

    function atualizarFrame() {
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;

      Object.entries(meshesPorLivro).forEach(([id, entrada]) => {
        const selecionado = id === livroSelecionadoId;
        let alvoPos, alvoRotY, alvoRotX;

        if (selecionado) {
          camera.getWorldDirection(vetorFrente);
          vetorAlvo.copy(camera.position).addScaledVector(vetorFrente, DISTANCIA_DESTAQUE_LIVRO);
          alvoPos = vetorAlvo;
          alvoRotY = camera.rotation.y - Math.PI / 2 + rotacaoLivroY;
          alvoRotX = rotacaoLivroX;
        } else {
          alvoPos = entrada.posicaoRepouso;
          alvoRotY = 0;
          alvoRotX = 0;
        }

        entrada.grupo.position.lerp(alvoPos, selecionado ? 0.15 : 0.12);
        entrada.grupo.rotation.y += (alvoRotY - entrada.grupo.rotation.y) * (selecionado ? 0.35 : 0.12);
        entrada.grupo.rotation.x += (alvoRotX - entrada.grupo.rotation.x) * (selecionado ? 0.35 : 0.12);
      });
    }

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
  </script>
</body>
</html>
`;

export function CenaWebGL({ livros, onLivroSelecionado }: CenaWebGLProps) {
  const webviewRef = useRef<WebView>(null);
  const prontoRef = useRef(false);
  const [livrosComBase64, setLivrosComBase64] = useState<LivroParaCena[]>([]);

  useEffect(() => {
    let cancelado = false;

    async function converter() {
      const resultado: LivroParaCena[] = await Promise.all(
        livros.map(async (livro) => {
          let capaBase64: string | null = null;
          let lombadaBase64: string | null = null;

          try {
            if (livro.caminhoImagemCapa) {
              const arquivo = new File(livro.caminhoImagemCapa);
              const base64 = await arquivo.base64();
              capaBase64 = `data:image/jpeg;base64,${base64}`;
            }
          } catch {
            capaBase64 = null;
          }

          try {
            if (livro.caminhoImagemLombada) {
              const arquivo = new File(livro.caminhoImagemLombada);
              const base64 = await arquivo.base64();
              lombadaBase64 = `data:image/jpeg;base64,${base64}`;
            }
          } catch {
            lombadaBase64 = null;
          }

          return {
            id: livro.id,
            corLombada: livro.corLombada,
            espessura: livro.espessura,
            altura: livro.altura,
            capaBase64,
            lombadaBase64,
          };
        })
      );

      if (!cancelado) setLivrosComBase64(resultado);
    }

    converter();
    return () => {
      cancelado = true;
    };
  }, [livros]);

  useEffect(() => {
    if (!prontoRef.current) return;
    webviewRef.current?.injectJavaScript(
      `window.atualizarLivros && window.atualizarLivros(${JSON.stringify(
        JSON.stringify(livrosComBase64)
      )}); true;`
    );
  }, [livrosComBase64]);

  function tratarMensagem(evento: WebViewMessageEvent) {
    try {
      const dados = JSON.parse(evento.nativeEvent.data);

      if (dados.tipo === 'pronto') {
        prontoRef.current = true;
        webviewRef.current?.injectJavaScript(
          `window.atualizarLivros && window.atualizarLivros(${JSON.stringify(
            JSON.stringify(livrosComBase64)
          )}); true;`
        );
        return;
      }

      if (dados.tipo === 'livroSelecionado') {
        onLivroSelecionado(dados.id);
        return;
      }

      if (dados.tipo === 'erro') {
        console.warn('Erro na cena 3D:', dados.mensagem);
      }
    } catch {
      // ignora
    }
  }

  return (
    <WebView
      ref={webviewRef}
      originWhitelist={['*']}
      source={{ html: HTML_CENA }}
      style={styles.webview}
      javaScriptEnabled
      allowFileAccess
      allowUniversalAccessFromFileURLs
      onMessage={tratarMensagem}
    />
  );
}

const styles = StyleSheet.create({
  webview: {
    flex: 1,
    backgroundColor: '#1a1310',
  },
});