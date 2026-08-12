import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Text, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useNavigation } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { File } from 'expo-file-system';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { useConfiguracaoLeituraStore } from '@/stores/useConfiguracaoLeituraStore';
import { useEstatisticasLeituraStore } from '@/stores/useEstatisticasLeituraStore';
import { useCorPapelLeitura } from '@/hooks/useCorPapelLeitura';
import { useOrientacaoLeitura } from '@/hooks/useOrientacaoLeitura';
import { COR_SEPARADOR_PAGINAS } from '@/constants/temasLeitura';
import { PainelInferiorLeitura, VisaoPainelLeitura } from '@/components/pdf/PainelInferiorLeitura';
import { ControleFlutuanteLeituraAutomatica } from '@/components/pdf/ControleFlutuanteLeituraAutomatica';
import { TipoLeituraAutomatica } from '@/types/leitura';
import {
  nivelParaProporcao,
  proporcaoParaNivel,
  proporcaoParaSegundosPular,
  proporcaoParaVelocidadeRolar,
  segundosParaProporcaoPular,
  velocidadeParaProporcaoRolar,
  NIVEIS_VELOCIDADE_LEITURA_AUTOMATICA,
} from '@/utils/velocidadeLeituraAutomatica';
import { obterBase64PdfCacheado, salvarBase64PdfCache } from '@/utils/cachePdfBase64';

const TIMEOUT_FALLBACK_FECHAMENTO_MS = 600;
const TIMEOUT_FALLBACK_DESBLOQUEIO_SLIDER_MS = 1500;
const DPR_MAXIMO_RENDERIZACAO = 2.5;

function gerarHtmlLeitor(
  base64Pdf: string,
  paginaInicial: number,
  corFundoInicial: string,
  filtroCanvasInicial: string,
  filtroImagensInicial: string,
  brilhoInicial: number,
  modoRolagemInicial: string
): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
  <style>
    html, body {
      margin: 0;
      background: ${corFundoInicial};
      transition: background-color 0.25s ease;
      overflow-x: hidden;
    }
    body.modo-paginado-body {
      overflow: hidden;
      height: 100vh;
      width: 100vw;
    }
    .pagina-placeholder {
      display: block;
      margin: 0 auto;
      background: transparent;
      border-bottom: 1px solid ${COR_SEPARADOR_PAGINAS};
    }
    .pagina-placeholder canvas {
      display: block;
      width: 100%;
      height: 100%;
      transition: filter 0.2s ease;
    }
    #paginas.modo-paginado {
      position: relative;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
    }
    #paginas.modo-paginado .pagina-placeholder {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      display: none;
      border-bottom: none;
      margin: 0;
    }
    #paginas.modo-paginado .pagina-placeholder.pagina-ativa {
      display: block;
    }
    #zona-esquerda, #zona-direita {
      position: fixed;
      top: 0;
      bottom: 0;
      width: 28%;
      z-index: 500;
      pointer-events: none;
    }
    body.modo-paginado-body #zona-esquerda,
    body.modo-paginado-body #zona-direita {
      pointer-events: auto;
    }
    #zona-esquerda { left: 0; }
    #zona-direita { right: 0; }
    #overlay-brilho {
      position: fixed;
      inset: 0;
      background: #000;
      pointer-events: none;
      opacity: ${1 - brilhoInicial};
      transition: opacity 0.15s ease;
      z-index: 999;
    }
  </style>
</head>
<body>
  <div id="paginas"></div>
  <div id="zona-esquerda"></div>
  <div id="zona-direita"></div>
  <div id="overlay-brilho"></div>
  <script>
    const { pdfjsLib } = globalThis;
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    const PAGINA_INICIAL = ${paginaInicial};
    const MARGEM_LATERAL_PX = 4;
    const DPR_MAXIMO = ${DPR_MAXIMO_RENDERIZACAO};
    const MARGEM_PRE_RENDERIZACAO = '150% 0px 150% 0px';
    const LIMIAR_SWIPE_PX = 50;
    const LIMIAR_SWIPE_VERTICAL_MAX_PX = 60;

    let documento = null;
    let paginasCache = {};
    let canvasesPorPagina = {};
    let viewportBase = null;
    let escalaCss = 1;
    let escalaRenderizacao = 1;
    let dpr = 1;

    let paginasInfo = [];
    let paginaAtualEnviada = PAGINA_INICIAL;
    let timeoutDebounceScroll = null;
    let timeoutDebounceResize = null;
    let prontoParaRastrear = false;
    let navegandoProgramaticamente = false;

    let modoRolagemAtual = '${modoRolagemInicial}';

    let corFundoAtual = '${corFundoInicial}';
    let filtroTextoAtual = '${filtroCanvasInicial}';
    let filtroImagensAtual = '${filtroImagensInicial}';

    window.aplicarConfiguracaoLeitura = function (corFundo, filtroTexto, filtroImagens, brilho) {
      document.body.style.backgroundColor = corFundo;
      corFundoAtual = corFundo;
      filtroTextoAtual = filtroTexto;
      filtroImagensAtual = filtroImagens;
      const overlay = document.getElementById('overlay-brilho');
      if (overlay) overlay.style.opacity = String(1 - brilho);

      Object.keys(canvasesPorPagina).forEach((chave) => {
        const numeroPagina = parseInt(chave, 10);
        const canvas = canvasesPorPagina[numeroPagina];
        if (canvas && canvas.dataset.renderizado === '1') {
          canvas.dataset.renderizado = '0';
          renderizarPaginaNoCanvas(numeroPagina, canvas);
        }
      });
    };

    function aplicarFiltroNoCanvas(canvas) {
      canvas.style.filter = canvas.dataset.temImagem === '1' ? filtroImagensAtual : filtroTextoAtual;
    }

    // ---- Modo de rolagem (contínuo vs paginado) ----

    function mostrarSomentePaginaAtiva(numero) {
      document.querySelectorAll('.pagina-placeholder').forEach((el) => {
        el.classList.toggle('pagina-ativa', parseInt(el.dataset.numeroPagina, 10) === numero);
      });
      const canvas = canvasesPorPagina[numero];
      if (canvas) renderizarPaginaNoCanvas(numero, canvas);
      const vizinhaAnterior = canvasesPorPagina[numero - 1];
      if (vizinhaAnterior) renderizarPaginaNoCanvas(numero - 1, vizinhaAnterior);
      const vizinhaSeguinte = canvasesPorPagina[numero + 1];
      if (vizinhaSeguinte) renderizarPaginaNoCanvas(numero + 1, vizinhaSeguinte);
    }

    window.definirModoRolagem = function (modo) {
      if (modo !== 'continuo') window.pararRolagemAutomatica();

      modoRolagemAtual = modo;
      const container = document.getElementById('paginas');
      if (!container) return;

      if (modo === 'paginado') {
        container.classList.add('modo-paginado');
        document.body.classList.add('modo-paginado-body');
        mostrarSomentePaginaAtiva(paginaAtualEnviada);
      } else {
        container.classList.remove('modo-paginado');
        document.body.classList.remove('modo-paginado-body');
        document.querySelectorAll('.pagina-placeholder').forEach((el) => el.classList.remove('pagina-ativa'));
        capturarPosicoesDosPlaceholders();
        window.irParaPagina(paginaAtualEnviada);
      }
    };

    window.irParaPagina = function (numero) {
      if (documento) numero = Math.max(1, Math.min(numero, documento.numPages));
      paginaAtualEnviada = numero;
      navegandoProgramaticamente = true;

      if (modoRolagemAtual === 'paginado') {
        mostrarSomentePaginaAtiva(numero);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            navegandoProgramaticamente = false;
            window.ReactNativeWebView.postMessage(
              JSON.stringify({ tipo: 'navegacaoConcluida', pagina: numero })
            );
          });
        });
        return;
      }

      const alvo = document.querySelector('.pagina-placeholder[data-numero-pagina="' + numero + '"]');
      if (!alvo) {
        navegandoProgramaticamente = false;
        return;
      }
      alvo.scrollIntoView({ behavior: 'auto', block: 'start' });

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          navegandoProgramaticamente = false;
          window.ReactNativeWebView.postMessage(
            JSON.stringify({ tipo: 'navegacaoConcluida', pagina: numero })
          );
        });
      });
    };

    document.getElementById('zona-esquerda').addEventListener('click', () => {
      if (modoRolagemAtual !== 'paginado') return;
      window.irParaPagina(paginaAtualEnviada - 1);
    });
    document.getElementById('zona-direita').addEventListener('click', () => {
      if (modoRolagemAtual !== 'paginado') return;
      window.irParaPagina(paginaAtualEnviada + 1);
    });

    let inicioToqueX = null;
    let inicioToqueY = null;
    document.body.addEventListener('touchstart', (evento) => {
      if (modoRolagemAtual !== 'paginado' || !evento.touches[0]) return;
      inicioToqueX = evento.touches[0].clientX;
      inicioToqueY = evento.touches[0].clientY;
    });
    document.body.addEventListener('touchend', (evento) => {
      if (modoRolagemAtual !== 'paginado' || inicioToqueX === null || !evento.changedTouches[0]) return;
      const toqueFinal = evento.changedTouches[0];
      const deltaX = toqueFinal.clientX - inicioToqueX;
      const deltaY = toqueFinal.clientY - inicioToqueY;
      inicioToqueX = null;
      inicioToqueY = null;
      if (Math.abs(deltaX) > LIMIAR_SWIPE_PX && Math.abs(deltaY) < LIMIAR_SWIPE_VERTICAL_MAX_PX) {
        if (deltaX < 0) window.irParaPagina(paginaAtualEnviada + 1);
        else window.irParaPagina(paginaAtualEnviada - 1);
      }
    });

    // ---- Leitura automática — modo "rolar" (rolagem suave) ----
    let rolagemAutomaticaAtiva = false;
    let ultimoTimestampRolagem = null;
    let velocidadeRolagemPxPorSegundo = 35;
    let posicaoAcumuladaScroll = 0;

    function passoRolagemAutomatica(timestamp) {
      if (!rolagemAutomaticaAtiva) return;
      if (ultimoTimestampRolagem === null) {
        ultimoTimestampRolagem = timestamp;
        posicaoAcumuladaScroll = window.scrollY;
      }
      const deltaSegundos = (timestamp - ultimoTimestampRolagem) / 1000;
      ultimoTimestampRolagem = timestamp;

      posicaoAcumuladaScroll += velocidadeRolagemPxPorSegundo * deltaSegundos;
      window.scrollTo(0, posicaoAcumuladaScroll);

      const chegouAoFim = window.innerHeight + window.scrollY >= document.body.scrollHeight - 2;
      if (chegouAoFim) {
        rolagemAutomaticaAtiva = false;
        window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'rolagemAutomaticaFim' }));
        return;
      }
      requestAnimationFrame(passoRolagemAutomatica);
    }

    window.iniciarRolagemAutomatica = function (velocidadePxPorSegundo) {
      if (modoRolagemAtual !== 'continuo') return;
      velocidadeRolagemPxPorSegundo = velocidadePxPorSegundo;
      if (rolagemAutomaticaAtiva) return;
      rolagemAutomaticaAtiva = true;
      ultimoTimestampRolagem = null;
      requestAnimationFrame(passoRolagemAutomatica);
    };

    window.pararRolagemAutomatica = function () {
      rolagemAutomaticaAtiva = false;
      ultimoTimestampRolagem = null;
    };

    window.reiniciarRolagemAutomatica = function (velocidadePxPorSegundo) {
      window.pararRolagemAutomatica();
      window.iniciarRolagemAutomatica(velocidadePxPorSegundo);
    };

    // ---- fim leitura automática / modo de rolagem ----

    function capturarPosicoesDosPlaceholders() {
      const elementos = document.querySelectorAll('.pagina-placeholder');
      paginasInfo = Array.from(elementos).map((el) => ({
        numero: parseInt(el.dataset.numeroPagina, 10),
        topo: el.offsetTop,
        altura: el.offsetHeight,
      }));
    }

    function calcularPaginaVisivel() {
      if (paginasInfo.length === 0) return null;
      const centroViewport = window.scrollY + window.innerHeight / 2;
      let paginaMaisProxima = paginasInfo[0].numero;
      let menorDistancia = Infinity;
      for (const info of paginasInfo) {
        const centroPagina = info.topo + info.altura / 2;
        const distancia = Math.abs(centroPagina - centroViewport);
        if (distancia < menorDistancia) {
          menorDistancia = distancia;
          paginaMaisProxima = info.numero;
        }
      }
      return paginaMaisProxima;
    }

    function enviarProgresso(forcar) {
      if (navegandoProgramaticamente && !forcar) return;
      if (!prontoParaRastrear && !forcar) return;

      if (modoRolagemAtual === 'paginado') {
        if (!forcar) return;
        window.ReactNativeWebView.postMessage(
          JSON.stringify({ tipo: 'progresso', paginaAtual: paginaAtualEnviada })
        );
        return;
      }

      capturarPosicoesDosPlaceholders();
      const pagina = calcularPaginaVisivel();
      if (pagina === null) return;
      if (!forcar && pagina === paginaAtualEnviada) return;
      paginaAtualEnviada = pagina;
      window.ReactNativeWebView.postMessage(
        JSON.stringify({ tipo: 'progresso', paginaAtual: pagina })
      );
    }

    function agendarEnvioComDebounce() {
      if (!prontoParaRastrear || navegandoProgramaticamente || modoRolagemAtual === 'paginado') return;
      if (timeoutDebounceScroll) clearTimeout(timeoutDebounceScroll);
      timeoutDebounceScroll = setTimeout(() => enviarProgresso(false), 400);
    }

    window.addEventListener('scroll', agendarEnvioComDebounce, { passive: true });

    document.body.addEventListener('click', () => {
      window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'toqueNaPagina' }));
    });

    function iniciarHeartbeat() {
      setInterval(() => enviarProgresso(false), 1200);
    }

    window.forcarSincronizacaoImediata = function () {
      if (timeoutDebounceScroll) clearTimeout(timeoutDebounceScroll);
      if (!prontoParaRastrear) {
        window.ReactNativeWebView.postMessage(
          JSON.stringify({ tipo: 'progresso', paginaAtual: PAGINA_INICIAL })
        );
        return;
      }
      enviarProgresso(true);
    };

    async function detectarSeTemImagem(pagina) {
      try {
        const opList = await pagina.getOperatorList();
        return opList.fnArray.some((fn) =>
          fn === pdfjsLib.OPS.paintImageXObject ||
          fn === pdfjsLib.OPS.paintInlineImageXObject ||
          fn === pdfjsLib.OPS.paintJpegXObject ||
          fn === pdfjsLib.OPS.paintImageMaskXObject
        );
      } catch (erro) {
        return false;
      }
    }

    async function renderizarPaginaNoCanvas(numeroPagina, canvas) {
      if (canvas.dataset.renderizado === '1' || canvas.dataset.renderizando === '1') return;
      canvas.dataset.renderizando = '1';
      const pagina = paginasCache[numeroPagina] || (paginasCache[numeroPagina] = await documento.getPage(numeroPagina));
      const viewport = pagina.getViewport({ scale: escalaRenderizacao });
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const camadaOffscreen = document.createElement('canvas');
      camadaOffscreen.width = viewport.width;
      camadaOffscreen.height = viewport.height;
      await pagina.render({ canvasContext: camadaOffscreen.getContext('2d'), viewport }).promise;

      const ctxFinal = canvas.getContext('2d');
      const usaInversaoDeCor = filtroTextoAtual.indexOf('invert') !== -1;

      if (usaInversaoDeCor) {
        ctxFinal.globalCompositeOperation = 'source-over';
        ctxFinal.drawImage(camadaOffscreen, 0, 0);
      } else {
        ctxFinal.globalCompositeOperation = 'source-over';
        ctxFinal.fillStyle = corFundoAtual;
        ctxFinal.fillRect(0, 0, canvas.width, canvas.height);
        ctxFinal.globalCompositeOperation = 'multiply';
        ctxFinal.drawImage(camadaOffscreen, 0, 0);
        ctxFinal.globalCompositeOperation = 'source-over';
      }

      const temImagem = await detectarSeTemImagem(pagina);
      canvas.dataset.temImagem = temImagem ? '1' : '0';
      aplicarFiltroNoCanvas(canvas);

      canvas.dataset.renderizado = '1';
      canvas.dataset.renderizando = '0';
    }

    let observador = null;

    function observarTodosPlaceholders() {
      if (observador) observador.disconnect();
      observador = new IntersectionObserver(
        (entradas) => {
          for (const entrada of entradas) {
            if (!entrada.isIntersecting) continue;
            const numeroPagina = parseInt(entrada.target.dataset.numeroPagina, 10);
            const canvas = canvasesPorPagina[numeroPagina];
            if (canvas) renderizarPaginaNoCanvas(numeroPagina, canvas);
          }
        },
        { rootMargin: MARGEM_PRE_RENDERIZACAO }
      );
      document.querySelectorAll('.pagina-placeholder').forEach((el) => observador.observe(el));
    }

    function recalcularLayout() {
      const larguraDisponivelCss = window.innerWidth - MARGEM_LATERAL_PX * 2;
      escalaCss = larguraDisponivelCss / viewportBase.width;
      escalaRenderizacao = escalaCss * dpr;

      document.querySelectorAll('.pagina-placeholder').forEach((el) => {
        const numeroPagina = parseInt(el.dataset.numeroPagina, 10);
        const pagina = paginasCache[numeroPagina];
        if (!pagina) return;
        const viewportCss = pagina.getViewport({ scale: escalaCss });
        el.style.width = viewportCss.width + 'px';
        el.style.height = viewportCss.height + 'px';

        const canvas = canvasesPorPagina[numeroPagina];
        if (canvas && canvas.dataset.renderizado === '1') {
          canvas.dataset.renderizado = '0';
        }
      });

      capturarPosicoesDosPlaceholders();
      observarTodosPlaceholders();
    }

    window.addEventListener('resize', () => {
      if (!documento) return;
      if (timeoutDebounceResize) clearTimeout(timeoutDebounceResize);
      timeoutDebounceResize = setTimeout(() => {
        const paginaFixar = modoRolagemAtual === 'paginado' ? paginaAtualEnviada : (calcularPaginaVisivel() || PAGINA_INICIAL);
        recalcularLayout();
        window.irParaPagina(paginaFixar);
      }, 200);
    });

    async function extrairCapitulos() {
      try {
        const outline = await documento.getOutline();
        if (!outline || outline.length === 0) return;

        const capitulos = [];
        for (const item of outline.slice(0, 40)) {
          try {
            let dest = item.dest;
            if (typeof dest === 'string') {
              dest = await documento.getDestination(dest);
            }
            if (!dest) continue;
            const indice = await documento.getPageIndex(dest[0]);
            capitulos.push({ titulo: item.title, pagina: indice + 1 });
          } catch {
            continue;
          }
        }
        if (capitulos.length > 0) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'capitulos', capitulos }));
        }
      } catch {
        // PDF sem sumário — ignora.
      }
    }

    async function montar() {
      const dadosBinarios = atob('${base64Pdf}');
      const bytes = new Uint8Array(dadosBinarios.length);
      for (let i = 0; i < dadosBinarios.length; i++) {
        bytes[i] = dadosBinarios.charCodeAt(i);
      }
      documento = await pdfjsLib.getDocument({ data: bytes }).promise;
      const container = document.getElementById('paginas');

      dpr = Math.min(window.devicePixelRatio || 1, DPR_MAXIMO);
      const larguraDisponivelCss = window.innerWidth - MARGEM_LATERAL_PX * 2;

      const primeiraPagina = await documento.getPage(1);
      paginasCache[1] = primeiraPagina;
      viewportBase = primeiraPagina.getViewport({ scale: 1 });
      escalaCss = larguraDisponivelCss / viewportBase.width;
      escalaRenderizacao = escalaCss * dpr;

      for (let i = 1; i <= documento.numPages; i++) {
        const pagina = paginasCache[i] || (paginasCache[i] = await documento.getPage(i));
        const viewportCss = pagina.getViewport({ scale: escalaCss });

        const placeholder = document.createElement('div');
        placeholder.className = 'pagina-placeholder';
        placeholder.dataset.numeroPagina = String(i);
        placeholder.style.width = viewportCss.width + 'px';
        placeholder.style.height = viewportCss.height + 'px';

        const canvas = document.createElement('canvas');
        placeholder.appendChild(canvas);
        canvasesPorPagina[i] = canvas;

        container.appendChild(placeholder);
      }

      capturarPosicoesDosPlaceholders();

      if (modoRolagemAtual === 'paginado') {
        container.classList.add('modo-paginado');
        document.body.classList.add('modo-paginado-body');
        mostrarSomentePaginaAtiva(PAGINA_INICIAL);
      } else if (PAGINA_INICIAL > 1) {
        window.irParaPagina(PAGINA_INICIAL);
      }

      prontoParaRastrear = true;
      iniciarHeartbeat();
      observarTodosPlaceholders();
      extrairCapitulos();
    }
    montar();
  </script>
</body>
</html>
`;
}

export default function TelaLeitura() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const livro = useBibliotecaStore((state) => state.livros.find((l) => l.id === id));
  const atualizarProgressoLeitura = useBibliotecaStore((s) => s.atualizarProgressoLeitura);
  const navigation = useNavigation();

  const { corPapel, corPapelComBrilho, corTexto, filtroCanvas, filtroImagens } = useCorPapelLeitura();
  const brilho = useConfiguracaoLeituraStore((s) => s.brilho);
  const orientacao = useConfiguracaoLeituraStore((s) => s.orientacao);
  const modoRolagem = useConfiguracaoLeituraStore((s) => s.modoRolagem);
  const leituraAutomaticaAtiva = useConfiguracaoLeituraStore((s) => s.leituraAutomaticaAtiva);
  const tipoLeituraAutomatica = useConfiguracaoLeituraStore((s) => s.tipoLeituraAutomatica);
  const velocidadeLeituraAutomaticaSegundos = useConfiguracaoLeituraStore(
    (s) => s.velocidadeLeituraAutomaticaSegundos
  );
  const velocidadeRolagemAutomaticaPxSegundo = useConfiguracaoLeituraStore(
    (s) => s.velocidadeRolagemAutomaticaPxSegundo
  );
  const continuarAutomaticamenteAoAbrir = useConfiguracaoLeituraStore((s) => s.continuarAutomaticamenteAoAbrir);
  const definirLeituraAutomaticaAtiva = useConfiguracaoLeituraStore((s) => s.definirLeituraAutomaticaAtiva);
  const definirVelocidadeLeituraAutomatica = useConfiguracaoLeituraStore(
    (s) => s.definirVelocidadeLeituraAutomatica
  );
  const definirVelocidadeRolagemAutomatica = useConfiguracaoLeituraStore(
    (s) => s.definirVelocidadeRolagemAutomatica
  );
  const cicloReinicioLeituraAutomatica = useConfiguracaoLeituraStore((s) => s.cicloReinicioLeituraAutomatica);
  const registrarSessao = useEstatisticasLeituraStore((s) => s.registrarSessao);
  useOrientacaoLeitura(orientacao);

  const [html, setHtml] = useState<string | null>(null);
  const [controlesVisiveis, setControlesVisiveis] = useState(true);
  const [visaoPainel, setVisaoPainel] = useState<VisaoPainelLeitura>('padrao');
  const [capitulos, setCapitulos] = useState<{ titulo: string; pagina: number }[]>([]);
  const webviewRef = useRef<WebView>(null);

  const podeSairRef = useRef(false);
  const aguardandoConfirmacaoRef = useRef(false);
  const timeoutFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const acaoPendenteRef = useRef<any>(null);

  const arrastandoSliderRef = useRef(false);
  const timeoutSeguroSliderRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const paginaInicialRef = useRef(livro?.paginaAtual ?? 1);
  const [paginaAtualExibida, setPaginaAtualExibida] = useState(paginaInicialRef.current);

  const paginaAtualExibidaRef = useRef(paginaAtualExibida);
  useEffect(() => {
    paginaAtualExibidaRef.current = paginaAtualExibida;
  }, [paginaAtualExibida]);

  // ---- Controle flutuante de leitura automática ----
  const [controleFlutuanteVisivel, setControleFlutuanteVisivel] = useState(false);
  useEffect(() => {
    if (leituraAutomaticaAtiva) setControleFlutuanteVisivel(true);
  }, [leituraAutomaticaAtiva]);

  // Guarda se foi o PRÓPRIO menu avançado (sumário/aparência/leitura)
  // quem escondeu o widget e pausou a leitura — só nesse caso
  // restauramos os dois automaticamente ao voltar pra visão 'padrao'.
  // Sem essa distinção, reabrir o widget depois que o usuário o fechou
  // manualmente pelo X (ou nunca teve leitura automática ativa) seria
  // um comportamento indesejado.
  const escondidoPeloMenuRef = useRef(false);

  // Posição commitada do widget flutuante — vive AQUI (no pai, que
  // nunca desmonta enquanto a tela de leitura está aberta) justamente
  // pra sobreviver aos ciclos de esconder/mostrar do próprio widget.
  const [posicaoControleFlutuante, setPosicaoControleFlutuante] = useState<{ x: number; y: number } | null>(null);

  const tipoEfetivoLeituraAutomatica: TipoLeituraAutomatica =
    modoRolagem === 'continuo' ? tipoLeituraAutomatica : 'pular';

  const proporcaoVelocidadeAtual =
    tipoEfetivoLeituraAutomatica === 'rolar'
      ? velocidadeParaProporcaoRolar(velocidadeRolagemAutomaticaPxSegundo)
      : segundosParaProporcaoPular(velocidadeLeituraAutomaticaSegundos);
  const nivelVelocidadeAtual = proporcaoParaNivel(proporcaoVelocidadeAtual);

  function aplicarNivelVelocidadeAutomatica(nivel: number) {
    const nivelClampado = Math.min(
      Math.max(nivel, 1),
      NIVEIS_VELOCIDADE_LEITURA_AUTOMATICA
    );
    const proporcao = nivelParaProporcao(nivelClampado);
    if (tipoEfetivoLeituraAutomatica === 'rolar') {
      definirVelocidadeRolagemAutomatica(Math.round(proporcaoParaVelocidadeRolar(proporcao)));
    } else {
      definirVelocidadeLeituraAutomatica(
        Math.round(proporcaoParaSegundosPular(proporcao) * 10) / 10
      );
    }
  }

  // Ao abrir qualquer menu avançado (sumário/aparência/leitura): some
  // com o widget e pausa a leitura automática (evita a página "andar
  // sozinha" atrás do painel de config e poluir a tela). Ao FECHAR o
  // menu (voltar pra 'padrao'), se foi este mesmo gesto que causou o
  // esconder/pausar, desfaz os dois — reabre o widget e retoma a
  // leitura automática de onde parou.
  function mudarVisaoPainel(visao: VisaoPainelLeitura) {
    if (visao !== 'padrao') {
      if (controleFlutuanteVisivel) {
        setControleFlutuanteVisivel(false);
        if (leituraAutomaticaAtiva) {
          definirLeituraAutomaticaAtiva(false);
          escondidoPeloMenuRef.current = true;
        }
      }
    } else if (escondidoPeloMenuRef.current) {
      escondidoPeloMenuRef.current = false;
      setControleFlutuanteVisivel(true);
      definirLeituraAutomaticaAtiva(true);
    }
    setVisaoPainel(visao);
  }
  // ---- fim controle flutuante de leitura automática ----

  useEffect(() => {
    async function carregarPdf() {
      if (!livro) return;

      // Reabrir o mesmo livro nesta sessão do app pula a leitura +
      // codificação base64 do arquivo (a parte mais cara desse
      // processo pra PDFs grandes) usando o cache em memória — é isso
      // que faz a segunda abertura de um livro parecer bem mais
      // rápida que a primeira, como em outros leitores.
      const cacheado = obterBase64PdfCacheado(livro.caminhoArquivoPdf);
      let base64: string;
      if (cacheado) {
        base64 = cacheado;
      } else {
        const arquivo = new File(livro.caminhoArquivoPdf);
        base64 = await arquivo.base64();
        salvarBase64PdfCache(livro.caminhoArquivoPdf, base64);
      }

      setHtml(
        gerarHtmlLeitor(
          base64,
          paginaInicialRef.current,
          corPapel,
          filtroCanvas,
          filtroImagens,
          brilho,
          modoRolagem
        )
      );
    }
    carregarPdf();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [livro?.caminhoArquivoPdf]);

  useEffect(() => {
    if (!webviewRef.current || !html) return;
    webviewRef.current.injectJavaScript(
      `window.aplicarConfiguracaoLeitura && window.aplicarConfiguracaoLeitura(${JSON.stringify(
        corPapel
      )}, ${JSON.stringify(filtroCanvas)}, ${JSON.stringify(filtroImagens)}, ${brilho}); true;`
    );
  }, [corPapel, filtroCanvas, filtroImagens, brilho, html]);

  useEffect(() => {
    if (!webviewRef.current || !html) return;
    webviewRef.current.injectJavaScript(
      `window.definirModoRolagem && window.definirModoRolagem(${JSON.stringify(modoRolagem)}); true;`
    );
  }, [modoRolagem, html]);

  const jaAplicouContinuarAoAbrirRef = useRef(false);
  useEffect(() => {
    if (!html || jaAplicouContinuarAoAbrirRef.current) return;
    jaAplicouContinuarAoAbrirRef.current = true;
    if (continuarAutomaticamenteAoAbrir) {
      definirLeituraAutomaticaAtiva(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);

  useEffect(() => {
    if (!livro) return;
    const inicioSessaoMs = Date.now();
    const livroId = livro.id;
    return () => {
      const segundosNestaSessao = Math.round((Date.now() - inicioSessaoMs) / 1000);
      registrarSessao(livroId, segundosNestaSessao);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [livro?.id]);

  useEffect(() => {
    if (!leituraAutomaticaAtiva || tipoLeituraAutomatica !== 'pular' || !livro || !html) return;
    const intervalo = setInterval(() => {
      const proxima = paginaAtualExibidaRef.current + 1;
      if (proxima > livro.numeroPaginas) return;
      selecionarPagina(proxima);
    }, velocidadeLeituraAutomaticaSegundos * 1000);
    return () => clearInterval(intervalo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    leituraAutomaticaAtiva,
    tipoLeituraAutomatica,
    velocidadeLeituraAutomaticaSegundos,
    livro?.numeroPaginas,
    html,
    cicloReinicioLeituraAutomatica,
  ]);

  useEffect(() => {
    if (!webviewRef.current || !html) return;
    const deveRolar = leituraAutomaticaAtiva && tipoLeituraAutomatica === 'rolar' && modoRolagem === 'continuo';
    if (deveRolar) {
      webviewRef.current.injectJavaScript(
        `window.iniciarRolagemAutomatica && window.iniciarRolagemAutomatica(${velocidadeRolagemAutomaticaPxSegundo}); true;`
      );
    } else {
      webviewRef.current.injectJavaScript('window.pararRolagemAutomatica && window.pararRolagemAutomatica(); true;');
    }
  }, [leituraAutomaticaAtiva, tipoLeituraAutomatica, modoRolagem, velocidadeRolagemAutomaticaPxSegundo, html]);

  const primeiroCicloReinicioRef = useRef(true);
  useEffect(() => {
    if (primeiroCicloReinicioRef.current) {
      primeiroCicloReinicioRef.current = false;
      return;
    }
    if (!webviewRef.current || !html) return;
    const deveRolar = leituraAutomaticaAtiva && tipoLeituraAutomatica === 'rolar' && modoRolagem === 'continuo';
    if (deveRolar) {
      webviewRef.current.injectJavaScript(
        `window.reiniciarRolagemAutomatica && window.reiniciarRolagemAutomatica(${velocidadeRolagemAutomaticaPxSegundo}); true;`
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cicloReinicioLeituraAutomatica]);

  useEffect(() => {
    return () => {
      if (timeoutFallbackRef.current) clearTimeout(timeoutFallbackRef.current);
      if (timeoutSeguroSliderRef.current) clearTimeout(timeoutSeguroSliderRef.current);
    };
  }, []);

  function concluirSaida() {
    aguardandoConfirmacaoRef.current = false;
    if (timeoutFallbackRef.current) {
      clearTimeout(timeoutFallbackRef.current);
      timeoutFallbackRef.current = null;
    }
    podeSairRef.current = true;
    if (acaoPendenteRef.current) {
      navigation.dispatch(acaoPendenteRef.current);
      acaoPendenteRef.current = null;
    }
  }

  function tratarMensagem(evento: WebViewMessageEvent) {
    if (!livro) return;
    try {
      const dados = JSON.parse(evento.nativeEvent.data);

      if (dados.tipo === 'toqueNaPagina') {
        if (visaoPainel !== 'padrao') {
          mudarVisaoPainel('padrao');
        } else {
          setControlesVisiveis((atual) => !atual);
        }
        return;
      }

      if (dados.tipo === 'capitulos' && Array.isArray(dados.capitulos)) {
        setCapitulos(dados.capitulos);
        return;
      }

      if (dados.tipo === 'rolagemAutomaticaFim') {
        definirLeituraAutomaticaAtiva(false);
        return;
      }

      if (dados.tipo === 'navegacaoConcluida' && typeof dados.pagina === 'number') {
        if (timeoutSeguroSliderRef.current) {
          clearTimeout(timeoutSeguroSliderRef.current);
          timeoutSeguroSliderRef.current = null;
        }
        arrastandoSliderRef.current = false;
        atualizarProgressoLeitura(livro.id, dados.pagina);
        setPaginaAtualExibida(dados.pagina);
        return;
      }

      if (dados.tipo === 'progresso' && typeof dados.paginaAtual === 'number') {
        if (arrastandoSliderRef.current) return;

        atualizarProgressoLeitura(livro.id, dados.paginaAtual);
        setPaginaAtualExibida(dados.paginaAtual);

        if (aguardandoConfirmacaoRef.current) {
          concluirSaida();
        }
      }
    } catch {
      // Mensagem em formato inesperado — ignora.
    }
  }

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (evento: any) => {
      if (podeSairRef.current) return;

      evento.preventDefault();

      if (aguardandoConfirmacaoRef.current) return;

      aguardandoConfirmacaoRef.current = true;
      acaoPendenteRef.current = evento.data.action;

      if (webviewRef.current) {
        webviewRef.current.injectJavaScript(
          'window.forcarSincronizacaoImediata && window.forcarSincronizacaoImediata(); true;'
        );
      } else {
        concluirSaida();
        return;
      }

      timeoutFallbackRef.current = setTimeout(concluirSaida, TIMEOUT_FALLBACK_FECHAMENTO_MS);
    });

    return unsubscribe;
  }, [navigation]);

  const fecharPeloBotao = useCallback(() => {
    router.back();
  }, []);

  function selecionarPagina(pagina: number) {
    setPaginaAtualExibida(pagina);
    webviewRef.current?.injectJavaScript(`window.irParaPagina && window.irParaPagina(${pagina}); true;`);
  }

  function iniciarArrastoSlider() {
    arrastandoSliderRef.current = true;
    if (timeoutSeguroSliderRef.current) clearTimeout(timeoutSeguroSliderRef.current);
    timeoutSeguroSliderRef.current = setTimeout(() => {
      arrastandoSliderRef.current = false;
    }, TIMEOUT_FALLBACK_DESBLOQUEIO_SLIDER_MS);
  }

  if (!livro) {
    return (
      <View style={styles.container}>
        <Text style={styles.textoErro}>Livro não encontrado</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: corPapelComBrilho }]}>
      {html ? (
        <WebView
          ref={webviewRef}
          originWhitelist={['*']}
          source={{ html }}
          style={styles.webview}
          onMessage={tratarMensagem}
        />
      ) : (
        <View style={styles.carregando}>
          <ActivityIndicator color={corTexto} size="large" />
        </View>
      )}

      {controlesVisiveis && visaoPainel !== 'padrao' && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => mudarVisaoPainel('padrao')}
        />
      )}

      {controlesVisiveis && (
        <View style={styles.barraTopo}>
          <Pressable
            style={[styles.botaoIconeTopo, { backgroundColor: corPapelComBrilho }]}
            onPress={fecharPeloBotao}
          >
            <Feather name="arrow-left" size={18} color={corTexto} />
          </Pressable>
        </View>
      )}

      {controlesVisiveis && controleFlutuanteVisivel && html && (
        <ControleFlutuanteLeituraAutomatica
          ativo={leituraAutomaticaAtiva}
          nivelVelocidade={nivelVelocidadeAtual}
          totalNiveis={NIVEIS_VELOCIDADE_LEITURA_AUTOMATICA}
          corFundo={corPapelComBrilho}
          corTexto={corTexto}
          corDestaque={corTexto}
          posicaoInicial={posicaoControleFlutuante}
          onMudarPosicao={setPosicaoControleFlutuante}
          onTogglePlayPause={() => definirLeituraAutomaticaAtiva(!leituraAutomaticaAtiva)}
          onDiminuirVelocidade={() => aplicarNivelVelocidadeAutomatica(nivelVelocidadeAtual - 1)}
          onAumentarVelocidade={() => aplicarNivelVelocidadeAutomatica(nivelVelocidadeAtual + 1)}
          onFechar={() => {
            escondidoPeloMenuRef.current = false;
            setControleFlutuanteVisivel(false);
          }}
        />
      )}

      {controlesVisiveis && (
        <PainelInferiorLeitura
          visao={visaoPainel}
          onMudarVisao={mudarVisaoPainel}
          paginaAtual={paginaAtualExibida}
          totalPaginas={livro.numeroPaginas}
          onSelecionarPagina={selecionarPagina}
          onInicioArrasto={iniciarArrastoSlider}
          capitulos={capitulos}
          livroId={livro.id}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  carregando: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barraTopo: {
    position: 'absolute',
    top: 50,
    left: 20,
    zIndex: 10,
  },
  botaoIconeTopo: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  textoErro: {
    color: '#fff',
    textAlign: 'center',
    marginTop: 100,
  },
});