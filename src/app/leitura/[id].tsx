import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Text, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useNavigation } from '@react-navigation/native';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { File } from 'expo-file-system';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { useConfiguracaoLeituraStore } from '@/stores/useConfiguracaoLeituraStore';
import { useEstatisticasLeituraStore } from '@/stores/useEstatisticasLeituraStore';
import { useMarcacoesStore } from '@/stores/useMarcacoesStore';
import { useCorPapelLeitura } from '@/hooks/useCorPapelLeitura';
import { useOrientacaoLeitura } from '@/hooks/useOrientacaoLeitura';
import { useNavegacaoTemporaria } from '@/hooks/useNavegacaoTemporaria';
import { COR_SEPARADOR_PAGINAS } from '@/constants/temasLeitura';
import { PainelInferiorLeitura, VisaoPainelLeitura } from '@/components/pdf/PainelInferiorLeitura';
import { ControleFlutuanteLeituraAutomatica } from '@/components/pdf/ControleFlutuanteLeituraAutomatica';
import { MenuContextualTexto } from '@/components/pdf/MenuContextualTexto';
import { AcoesDestaque } from '@/components/pdf/AcoesDestaque';
import { EditorNota } from '@/components/pdf/EditorNota';
import { BotaoVoltarNavegacao } from '@/components/pdf/BotaoVoltarNavegacao';
import { DicionarioSheet } from '@/components/pdf/DicionarioSheet';
import { TipoLeituraAutomatica } from '@/types/leitura';
import { Destaque, Marcacao, Nota, RetanguloRelativo } from '@/types/marcacao';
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
  <script src="https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/legacy/build/pdf.min.js"></script>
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
      position: relative;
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

    .camada-texto {
      position: absolute;
      left: 0;
      top: 0;
      overflow: hidden;
      line-height: 1;
      z-index: 4;
    }
    .camada-texto span {
      position: absolute;
      color: transparent;
      white-space: pre;
      cursor: text;
      transform-origin: 0% 0%;
    }
    .camada-texto ::selection {
      background: rgba(90,150,255,0.35);
    }

    .camada-marcacoes {
      position: absolute;
      left: 0;
      top: 0;
      z-index: 5;
      pointer-events: none;
    }
    .marca-destaque {
      position: absolute;
      pointer-events: auto;
      mix-blend-mode: multiply;
      border-radius: 2px;
    }
    .marca-destaque.flash {
      animation: piscarDestaque 900ms ease;
    }
    @keyframes piscarDestaque {
      0% { outline: 3px solid rgba(255,255,255,0.9); outline-offset: 1px; }
      100% { outline: 3px solid rgba(255,255,255,0); outline-offset: 1px; }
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
      'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/legacy/build/pdf.worker.min.js';

    const PAGINA_INICIAL = ${paginaInicial};
    const MARGEM_LATERAL_PX = 4;
    const DPR_MAXIMO = ${DPR_MAXIMO_RENDERIZACAO};
    const MARGEM_PRE_RENDERIZACAO = '150% 0px 150% 0px';
    const LIMIAR_SWIPE_PX = 50;
    const LIMIAR_SWIPE_VERTICAL_MAX_PX = 60;

    function larguraDisponivelCssAtual() {
      return window.innerWidth - MARGEM_LATERAL_PX * 2;
    }

    // Espera a largura da WebView se estabilizar antes de calcular o
    // layout inicial. Em alguns dispositivos/momentos de carregamento,
    // o container nativo da WebView ainda não tinha assumido seu
    // tamanho final quando este script começava a rodar — isso fazia
    // a escala inicial (escalaCss) ser calculada com uma largura
    // TRANSITÓRIA errada. Como nem sempre um 'resize' disparava depois
    // pra corrigir, o desalinhamento entre texto selecionável e página
    // visível ficava permanente pelo resto da sessão — proporcional ao
    // tamanho do erro de medição inicial. É isso que explica o padrão
    // observado: às vezes perfeito, às vezes levemente torto, às vezes
    // bem torto, sem relação com o conteúdo do PDF em si.
    async function aguardarLarguraEstavel() {
      let ultimaLargura = larguraDisponivelCssAtual();
      for (let tentativa = 0; tentativa < 6; tentativa++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const larguraAgora = larguraDisponivelCssAtual();
        if (larguraAgora > 0 && Math.abs(larguraAgora - ultimaLargura) < 1) {
          return larguraAgora;
        }
        ultimaLargura = larguraAgora;
      }
      return ultimaLargura;
    }

    let documento = null;
    let paginasCache = {};
    let canvasesPorPagina = {};
    let camadasTextoPorPagina = {};
    let camadasMarcacoesPorPagina = {};
    let geracaoRenderTextoPorPagina = {};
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

    let marcacoesPorPagina = {};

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

    function mostrarSomentePaginaAtiva(numero) {
      document.querySelectorAll('.pagina-placeholder').forEach((el) => {
        el.classList.toggle('pagina-ativa', parseInt(el.dataset.numeroPagina, 10) === numero);
      });
      const canvas = canvasesPorPagina[numero];
      if (canvas) renderizarPaginaNoCanvas(numero, canvas).then(() => garantirTextoEDestaquesRenderizados(numero));
      const vizinhaAnterior = canvasesPorPagina[numero - 1];
      if (vizinhaAnterior) renderizarPaginaNoCanvas(numero - 1, vizinhaAnterior).then(() => garantirTextoEDestaquesRenderizados(numero - 1));
      const vizinhaSeguinte = canvasesPorPagina[numero + 1];
      if (vizinhaSeguinte) renderizarPaginaNoCanvas(numero + 1, vizinhaSeguinte).then(() => garantirTextoEDestaquesRenderizados(numero + 1));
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

    window.irParaTrechoNaPagina = function (numero, retangulo) {
      window.irParaPagina(numero);
      setTimeout(() => {
        if (modoRolagemAtual !== 'paginado') {
          const placeholder = document.querySelector('.pagina-placeholder[data-numero-pagina="' + numero + '"]');
          if (placeholder && retangulo) {
            const altura = parseFloat(placeholder.style.height) || placeholder.offsetHeight;
            const offsetDentroDaPagina = retangulo.yProporcional * altura;
            const alvoScroll = placeholder.offsetTop + offsetDentroDaPagina - window.innerHeight / 2;
            window.scrollTo({ top: Math.max(0, alvoScroll), behavior: 'smooth' });
          }
        }
        setTimeout(() => destacarFlash(numero), 280);
      }, 350);
    };

    function destacarFlash(numero) {
      const camada = camadasMarcacoesPorPagina[numero];
      if (!camada) return;
      const divs = camada.querySelectorAll('.marca-destaque');
      divs.forEach((div) => {
        div.classList.remove('flash');
        void div.offsetWidth;
        div.classList.add('flash');
      });
    }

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

    let scrollTravadoDuranteSelecao = false;
    let scrollYTravadoDuranteSelecao = 0;

    document.body.addEventListener('touchstart', () => {
      if (modoRolagemAtual !== 'continuo') return;
      const selecao = window.getSelection();
      if (selecao && !selecao.isCollapsed) {
        scrollTravadoDuranteSelecao = true;
        scrollYTravadoDuranteSelecao = window.scrollY;
      }
    }, { passive: true });

    document.body.addEventListener('touchend', () => {
      scrollTravadoDuranteSelecao = false;
    }, { passive: true });

    document.body.addEventListener('touchcancel', () => {
      scrollTravadoDuranteSelecao = false;
    }, { passive: true });

    window.addEventListener('scroll', () => {
      if (scrollTravadoDuranteSelecao && window.scrollY !== scrollYTravadoDuranteSelecao) {
        window.scrollTo(0, scrollYTravadoDuranteSelecao);
      }
    }, { passive: true });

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

    async function renderizarPaginaNoCanvas(numeroPagina, canvas, escalaOverride) {
      if (canvas.dataset.renderizado === '1' || canvas.dataset.renderizando === '1') return;
      canvas.dataset.renderizando = '1';
      const pagina = paginasCache[numeroPagina] || (paginasCache[numeroPagina] = await documento.getPage(numeroPagina));
      const escalaUsada = escalaOverride || escalaRenderizacao;
      const viewport = pagina.getViewport({ scale: escalaUsada });

      // Desenha tudo num canvas OFFSCREEN primeiro. O canvas VISÍVEL só
      // é tocado depois que o novo conteúdo já está pronto — evita o
      // "flash" em branco que acontecia porque reatribuir
      // canvas.width/height limpa o canvas instantaneamente, ANTES do
      // novo desenho estar pronto (havia um await no meio do caminho).
      const camadaOffscreen = document.createElement('canvas');
      camadaOffscreen.width = viewport.width;
      camadaOffscreen.height = viewport.height;
      await pagina.render({ canvasContext: camadaOffscreen.getContext('2d'), viewport }).promise;

      const temImagem = await detectarSeTemImagem(pagina);

      // Só agora, com o novo conteúdo pronto, tocamos no canvas
      // visível: redimensionar + desenhar acontece em sequência
      // síncrona (sem await no meio), então o navegador nunca chega a
      // pintar um frame intermediário em branco.
      canvas.width = viewport.width;
      canvas.height = viewport.height;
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

      canvas.dataset.temImagem = temImagem ? '1' : '0';
      aplicarFiltroNoCanvas(canvas);

      canvas.dataset.renderizado = '1';
      canvas.dataset.renderizando = '0';
    }

    // Orquestrador único: canvas primeiro, depois texto, depois
    // destaques — nessa ordem, sempre pelo mesmo caminho.
    async function garantirTextoEDestaquesRenderizados(numeroPagina) {
      await renderizarCamadaTexto(numeroPagina);
      desenharDestaquesDaPagina(numeroPagina);
    }

    async function renderizarCamadaTexto(numeroPagina) {
      const camada = camadasTextoPorPagina[numeroPagina];
      if (!camada || camada.dataset.renderizada === '1') return;
      camada.dataset.renderizada = '1';

      const geracaoAtual = (geracaoRenderTextoPorPagina[numeroPagina] || 0) + 1;
      geracaoRenderTextoPorPagina[numeroPagina] = geracaoAtual;

      try {
        const pagina = paginasCache[numeroPagina] || (paginasCache[numeroPagina] = await documento.getPage(numeroPagina));

        if (geracaoRenderTextoPorPagina[numeroPagina] !== geracaoAtual) return;

        // CAUSA RAIZ DO DESALINHAMENTO INTERMITENTE: antes, a escala usada
        // pra dimensionar esta camada vinha da variavel global escalaCss,
        // lida no instante em que esta funcao RETOMAVA depois do await
        // acima. Como escalaCss pode ter sido alterada por um
        // recalcularLayout() (resize, ResizeObserver de assentamento
        // inicial da WebView, mudanca de orientacao) ENQUANTO esta funcao
        // estava suspensa, o valor lido aqui podia divergir do valor usado
        // pra dimensionar o .pagina-placeholder (via CSS) no momento em
        // que ele foi de fato posicionado na tela.
        //
        // Como esta camada usa inset:0 (preenche o placeholder) E
        // tambem um width/height explicito em px, essa divergência
        // sobre-restringia a caixa (CSS 2.1 par. 10.3.7): o navegador
        // ignora 'left'/'top' e os recalcula a partir do width/height
        // explicito - deslocando a camada de texto (e a selecao nativa
        // do navegador, que vive dentro dela) por uma distancia
        // PROPORCIONAL ao tamanho da divergência. Isso e exatamente o
        // padrao relatado: as vezes perfeito, as vezes um pouco torto,
        // as vezes muito torto, sem relação com o conteudo do PDF.
        //
        // Correcao: nunca ler escalaCss aqui. Em vez disso, medimos a
        // largura REAL e AO VIVO do placeholder (getBoundingClientRect) -
        // exatamente a mesma caixa que o canvas preenche via
        // width:100%/height:100%, que NUNCA sofre desse problema porque
        // nunca tem width/height explicitos conflitando com inset:0.
        // Ancorando a camada de texto na mesma medicao ao vivo que rege o
        // canvas, as duas ficam garantidamente no mesmo sistema de
        // coordenadas, nao importa o que aconteceu antes deste ponto.
        const placeholder = document.querySelector(
          '.pagina-placeholder[data-numero-pagina="' + numeroPagina + '"]'
        );
        if (!placeholder) return;
        const retanguloPlaceholder = placeholder.getBoundingClientRect();
        if (retanguloPlaceholder.width <= 0 || retanguloPlaceholder.height <= 0) return;

        const viewportBase1x = pagina.getViewport({ scale: 1 });
        const escalaReal = retanguloPlaceholder.width / viewportBase1x.width;
        const viewportCss = pagina.getViewport({ scale: escalaReal });

        camada.style.width = viewportCss.width + 'px';
        camada.style.height = viewportCss.height + 'px';
        const camadaMarcacoes = camadasMarcacoesPorPagina[numeroPagina];
        if (camadaMarcacoes) {
          camadaMarcacoes.style.width = viewportCss.width + 'px';
          camadaMarcacoes.style.height = viewportCss.height + 'px';
        }
        camada.style.setProperty('--scale-factor', String(viewportCss.scale));
        camada.style.setProperty('--total-scale-factor', String(viewportCss.scale));

        const conteudoTexto = await pagina.getTextContent();
        if (geracaoRenderTextoPorPagina[numeroPagina] !== geracaoAtual) return;

        camada.innerHTML = '';
        await pdfjsLib.renderTextLayer({
          textContentSource: conteudoTexto,
          container: camada,
          viewport: viewportCss,
        }).promise;

        if (geracaoRenderTextoPorPagina[numeroPagina] !== geracaoAtual) return;
      } catch (erro) {
        // PDF sem texto extraível — a seleção não fica disponível.
      }
    }

    const ALPHA_DESTAQUE = 0.32;

    function hexParaRgba(hex, alpha) {
      const limpo = String(hex || '').replace('#', '');
      if (limpo.length !== 6) return 'rgba(245,213,71,' + alpha + ')';
      const r = parseInt(limpo.substring(0, 2), 16);
      const g = parseInt(limpo.substring(2, 4), 16);
      const b = parseInt(limpo.substring(4, 6), 16);
      if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return 'rgba(245,213,71,' + alpha + ')';
      return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
    }

    const LARGURA_MINIMA_RETANGULO_PX = 1;
    const ALTURA_MINIMA_RETANGULO_PX = 2;
    const LIMIAR_MESMA_LINHA_PX = 3;
    const MARGEM_TOLERANCIA_PAGINA_PX = 2;

    function normalizarRetangulos(rects, retanguloCamadaTexto, larguraCamadaTexto, alturaCamadaTexto) {
      const validos = rects
        .filter((r) => r.width >= LARGURA_MINIMA_RETANGULO_PX && r.height >= ALTURA_MINIMA_RETANGULO_PX)
        .map((r) => ({
          left: r.left - retanguloCamadaTexto.left,
          top: r.top - retanguloCamadaTexto.top,
          right: r.right - retanguloCamadaTexto.left,
          bottom: r.bottom - retanguloCamadaTexto.top,
        }))
        .filter(
          (r) =>
            r.left >= -MARGEM_TOLERANCIA_PAGINA_PX &&
            r.top >= -MARGEM_TOLERANCIA_PAGINA_PX &&
            r.right <= larguraCamadaTexto + MARGEM_TOLERANCIA_PAGINA_PX &&
            r.bottom <= alturaCamadaTexto + MARGEM_TOLERANCIA_PAGINA_PX
        );

      if (validos.length === 0) return [];

      validos.sort((a, b) => a.top - b.top || a.left - b.left);

      const linhas = [];
      validos.forEach((r) => {
        const ultima = linhas[linhas.length - 1];
        if (ultima && Math.abs(r.top - ultima.top) <= LIMIAR_MESMA_LINHA_PX) {
          ultima.left = Math.min(ultima.left, r.left);
          ultima.top = Math.min(ultima.top, r.top);
          ultima.right = Math.max(ultima.right, r.right);
          ultima.bottom = Math.max(ultima.bottom, r.bottom);
        } else {
          linhas.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
        }
      });

      return linhas.map((r) => ({
        xProporcional: r.left / larguraCamadaTexto,
        yProporcional: r.top / alturaCamadaTexto,
        larguraProporcional: (r.right - r.left) / larguraCamadaTexto,
        alturaProporcional: (r.bottom - r.top) / alturaCamadaTexto,
      }));
    }

    function desenharDestaquesDaPagina(numeroPagina) {
      const camada = camadasMarcacoesPorPagina[numeroPagina];
      if (!camada) return;
      const lista = marcacoesPorPagina[numeroPagina] || marcacoesPorPagina[String(numeroPagina)] || [];
      camada.innerHTML = '';
      const placeholder = document.querySelector('.pagina-placeholder[data-numero-pagina="' + numeroPagina + '"]');
      if (!placeholder) return;

      const retanguloCamadaMarcacoes = camada.getBoundingClientRect();
      const largura = retanguloCamadaMarcacoes.width;
      const altura = retanguloCamadaMarcacoes.height;
      if (largura <= 0 || altura <= 0) return;

      lista.forEach((item) => {
        const corComAlpha = hexParaRgba(item.cor, ALPHA_DESTAQUE);
        (item.retangulos || []).forEach((r) => {
          const div = document.createElement('div');
          div.className = 'marca-destaque';
          div.dataset.destaqueId = item.id;
          div.style.left = (r.xProporcional * largura) + 'px';
          div.style.top = (r.yProporcional * altura) + 'px';
          div.style.width = (r.larguraProporcional * largura) + 'px';
          div.style.height = (r.alturaProporcional * altura) + 'px';
          div.style.background = corComAlpha;
          div.addEventListener('click', (evento) => {
            evento.stopPropagation();
            window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'tocouDestaque', id: item.id }));
          });
          camada.appendChild(div);
        });
      });
    }

    window.aplicarMarcacoes = function (json) {
      try {
        marcacoesPorPagina = JSON.parse(json);
        Object.keys(marcacoesPorPagina).forEach((chave) => {
          desenharDestaquesDaPagina(parseInt(chave, 10));
        });
      } catch (erro) {
        // ignora payload malformado
      }
    };

    let timeoutSelecao = null;
    document.addEventListener('selectionchange', () => {
      if (timeoutSelecao) clearTimeout(timeoutSelecao);
      timeoutSelecao = setTimeout(tratarMudancaSelecao, 150);
    });

    function tratarMudancaSelecao() {
      const selecao = window.getSelection();
      if (!selecao || selecao.isCollapsed || selecao.rangeCount === 0) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'selecaoLimpa' }));
        return;
      }
      const texto = selecao.toString().trim();
      if (!texto) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'selecaoLimpa' }));
        return;
      }

      const range = selecao.getRangeAt(0);
      const nodoInicial = range.startContainer.nodeType === 1
        ? range.startContainer
        : range.startContainer.parentElement;
      const placeholder = nodoInicial ? nodoInicial.closest('.pagina-placeholder') : null;
      if (!placeholder) return;

      const numeroPagina = parseInt(placeholder.dataset.numeroPagina, 10);

      const camadaTexto = camadasTextoPorPagina[numeroPagina];
      if (!camadaTexto) return;
      const retanguloCamadaTexto = camadaTexto.getBoundingClientRect();
      const larguraCamadaTexto = retanguloCamadaTexto.width;
      const alturaCamadaTexto = retanguloCamadaTexto.height;
      if (larguraCamadaTexto <= 0 || alturaCamadaTexto <= 0) return;

      const rectsBrutos = Array.from(range.getClientRects());
      const retangulos = normalizarRetangulos(
        rectsBrutos,
        retanguloCamadaTexto,
        larguraCamadaTexto,
        alturaCamadaTexto
      );
      if (retangulos.length === 0) return;

      if (DEBUG_SELECAO_ATIVO) {
        var camadaTextoDebug = camadaTexto;
        var spanSelecionadoDebug = nodoInicial && nodoInicial.nodeName === 'SPAN'
          ? nodoInicial
          : (nodoInicial ? nodoInicial.closest('span') : null);
        if (camadaTextoDebug) {
          diagnosticarSelecao(numeroPagina, placeholder, camadaTextoDebug, range, spanSelecionadoDebug);
        }
      }

      window.ReactNativeWebView.postMessage(JSON.stringify({
        tipo: 'selecaoTexto',
        pagina: numeroPagina,
        texto,
        retangulos,
      }));

    }

    // ============================================================
    // INSTRUMENTACAO TEMPORARIA DE DIAGNOSTICO (selecao de texto)
    // ============================================================
    // NAO E UMA CORRECAO. Desenha, na tela, as caixas reais de cada
    // camada envolvida na selecao (pagina, canvas, camada de texto,
    // span, Range) com cores diferentes, e manda pro RN um snapshot
    // completo das metricas geometricas no instante exato da selecao -
    // pra comparar uma selecao BOA com uma RUIM sem depender de
    // suposicao. Ativar/desativar via window.ativarDebugSelecao(bool).
    var DEBUG_SELECAO_ATIVO = false;

    window.ativarDebugSelecao = function (ativo) {
      DEBUG_SELECAO_ATIVO = !!ativo;
      if (!DEBUG_SELECAO_ATIVO) limparDebugSelecao();
    };

    var containerDebug = null;
    function obterContainerDebug() {
      if (containerDebug) return containerDebug;
      containerDebug = document.createElement('div');
      containerDebug.id = 'debug-overlay';
      containerDebug.style.position = 'fixed';
      containerDebug.style.inset = '0';
      containerDebug.style.pointerEvents = 'none';
      containerDebug.style.zIndex = '99999';
      document.body.appendChild(containerDebug);
      return containerDebug;
    }

    function limparDebugSelecao() {
      if (containerDebug) containerDebug.innerHTML = '';
    }

    function desenharRetanguloDebug(rect, cor, rotulo) {
      if (!rect) return;
      var container = obterContainerDebug();
      var div = document.createElement('div');
      div.style.position = 'fixed';
      div.style.left = rect.left + 'px';
      div.style.top = rect.top + 'px';
      div.style.width = rect.width + 'px';
      div.style.height = rect.height + 'px';
      div.style.border = '2px solid ' + cor;
      div.style.boxSizing = 'border-box';
      div.style.pointerEvents = 'none';
      container.appendChild(div);

      if (rotulo) {
        var etiqueta = document.createElement('div');
        etiqueta.textContent = rotulo;
        etiqueta.style.position = 'fixed';
        etiqueta.style.left = rect.left + 'px';
        etiqueta.style.top = (rect.top - 14) + 'px';
        etiqueta.style.fontSize = '10px';
        etiqueta.style.fontFamily = 'monospace';
        etiqueta.style.color = cor;
        etiqueta.style.background = 'rgba(0,0,0,0.6)';
        etiqueta.style.padding = '0 2px';
        etiqueta.style.pointerEvents = 'none';
        container.appendChild(etiqueta);
      }
    }

    function retanguloParaJson(rect) {
      if (!rect) return null;
      return {
        left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
        width: rect.width, height: rect.height,
      };
    }

    // Painel textual fixo no canto com os deltas mais importantes ja
    // calculados - da pra ver o problema sem precisar puxar log do
    // Metro/remote debugger.
    var painelDebug = null;
    function obterPainelDebug() {
      if (painelDebug) return painelDebug;
      painelDebug = document.createElement('div');
      painelDebug.style.position = 'fixed';
      painelDebug.style.left = '4px';
      painelDebug.style.bottom = '4px';
      painelDebug.style.maxWidth = '96vw';
      painelDebug.style.fontSize = '9px';
      painelDebug.style.fontFamily = 'monospace';
      painelDebug.style.color = '#0f0';
      painelDebug.style.background = 'rgba(0,0,0,0.85)';
      painelDebug.style.padding = '6px';
      painelDebug.style.zIndex = '100000';
      painelDebug.style.whiteSpace = 'pre';
      painelDebug.style.pointerEvents = 'none';
      document.body.appendChild(painelDebug);
      return painelDebug;
    }

    function diagnosticarSelecao(numeroPagina, placeholder, camadaTexto, range, spanSelecionado) {
      var pageRect = placeholder.getBoundingClientRect();
      var canvas = canvasesPorPagina[numeroPagina];
      var canvasRect = canvas ? canvas.getBoundingClientRect() : null;
      var textLayerRect = camadaTexto.getBoundingClientRect();
      var spanRect = spanSelecionado ? spanSelecionado.getBoundingClientRect() : null;
      var rangeRect = range.getBoundingClientRect();
      var rangeRects = Array.from(range.getClientRects()).map(retanguloParaJson);

      limparDebugSelecao();
      desenharRetanguloDebug(pageRect, '#2d9cdb', 'PAGINA');
      desenharRetanguloDebug(canvasRect, '#00e0ff', 'CANVAS');
      desenharRetanguloDebug(textLayerRect, '#27ae60', 'TEXTLAYER');
      if (spanRect) desenharRetanguloDebug(spanRect, '#9b51e0', 'SPAN');
      desenharRetanguloDebug(rangeRect, '#eb5757', 'RANGE');
      rangeRects.forEach(function (r, i) {
        desenharRetanguloDebug(r, '#f2c94c', 'RECT' + i);
      });

      var pagina = paginasCache[numeroPagina];
      var viewportPdf = pagina ? pagina.getViewport({ scale: escalaCss }) : null;

      var fontesCarregadas = [];
      try {
        document.fonts.forEach(function (f) {
          fontesCarregadas.push({ family: f.family, status: f.status });
        });
      } catch (e) {
        fontesCarregadas = ['erro ao ler document.fonts: ' + e.message];
      }

      var dados = {
        numeroPagina: numeroPagina,
        fontesCarregadas: fontesCarregadas,
        timestamp: Date.now(),
        pageRect: retanguloParaJson(pageRect),
        canvasRect: retanguloParaJson(canvasRect),
        textLayerRect: retanguloParaJson(textLayerRect),
        spanRect: retanguloParaJson(spanRect),
        rangeBoundingRect: retanguloParaJson(rangeRect),
        rangeClientRects: rangeRects,
        canvas: canvas ? {
          width: canvas.width, height: canvas.height,
          clientWidth: canvas.clientWidth, clientHeight: canvas.clientHeight,
          offsetWidth: canvas.offsetWidth, offsetHeight: canvas.offsetHeight,
        } : null,
        textLayer: {
          clientWidth: camadaTexto.clientWidth, clientHeight: camadaTexto.clientHeight,
          offsetWidth: camadaTexto.offsetWidth, offsetHeight: camadaTexto.offsetHeight,
          styleWidth: camadaTexto.style.width, styleHeight: camadaTexto.style.height,
          scaleFactorVar: camadaTexto.style.getPropertyValue('--scale-factor'),
        },
        scale: {
          viewportScalePdf: viewportPdf ? viewportPdf.scale : null,
          escalaCss: escalaCss,
          escalaRenderizacao: escalaRenderizacao,
          devicePixelRatio: window.devicePixelRatio || 1,
          visualViewportScale: window.visualViewport ? window.visualViewport.scale : null,
        },
        scroll: { scrollX: window.scrollX, scrollY: window.scrollY },
        viewport: {
          innerWidth: window.innerWidth, innerHeight: window.innerHeight,
          visualViewportWidth: window.visualViewport ? window.visualViewport.width : null,
          visualViewportHeight: window.visualViewport ? window.visualViewport.height : null,
        },
        modoRolagemAtual: modoRolagemAtual,
      };

      var painel = obterPainelDebug();
      var deltaCanvasTexto = canvasRect
        ? 'canvas-vs-textLayer dLeft=' + (canvasRect.left - textLayerRect.left).toFixed(2) +
          ' dTop=' + (canvasRect.top - textLayerRect.top).toFixed(2) +
          ' dW=' + (canvasRect.width - textLayerRect.width).toFixed(2) +
          ' dH=' + (canvasRect.height - textLayerRect.height).toFixed(2)
        : 'canvas ausente';
      var deltaSpanRange = spanRect
        ? 'span-vs-range dLeft=' + (spanRect.left - rangeRect.left).toFixed(2) +
          ' dTop=' + (spanRect.top - rangeRect.top).toFixed(2)
        : 'span ausente';
      var deltaPaginaTexto = 'pagina-vs-textLayer dLeft=' + (pageRect.left - textLayerRect.left).toFixed(2) +
        ' dTop=' + (pageRect.top - textLayerRect.top).toFixed(2);

      painel.textContent =
        'pag ' + numeroPagina + ' escala=' + escalaCss.toFixed(4) + ' dpr=' + (window.devicePixelRatio || 1) + '\\n' +
        deltaPaginaTexto + '\\n' + deltaCanvasTexto + '\\n' + deltaSpanRange;

      window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'debugSelecao', dados: dados }));
    }

    window.limparSelecao = function () {
      const selecao = window.getSelection();
      if (selecao) selecao.removeAllRanges();
    };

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

        const camadaTexto = camadasTextoPorPagina[numeroPagina];
        if (camadaTexto) camadaTexto.dataset.renderizada = '0';
        // Removida a chamada direta a renderizarCamadaTexto daqui —
        // era o segundo caminho de disparo que causava a corrida.
        // observarTodosPlaceholders(), chamado no fim desta função,
        // já vai reconectar o IntersectionObserver e refazer
        // canvas+texto juntos, pelo único caminho unificado, pras
        // páginas que estiverem visíveis agora.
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

    // Rede de segurança adicional: ResizeObserver captura mudanças de
    // tamanho do container nativo da WebView com mais confiabilidade
    // do que o evento 'resize' do window, que em alguns cenários não
    // dispara para esse tipo de mudança. Reusa o mesmo debounce e o
    // mesmo recalcularLayout() do fluxo de resize normal.
    if (typeof ResizeObserver !== 'undefined') {
      let ultimaLarguraObservada = null;
      const observadorTamanho = new ResizeObserver(() => {
        if (!documento) return;
        const larguraAtual = larguraDisponivelCssAtual();
        if (ultimaLarguraObservada !== null && Math.abs(larguraAtual - ultimaLarguraObservada) < 1) return;
        ultimaLarguraObservada = larguraAtual;

        if (timeoutDebounceResize) clearTimeout(timeoutDebounceResize);
        timeoutDebounceResize = setTimeout(() => {
          const paginaFixar = modoRolagemAtual === 'paginado' ? paginaAtualEnviada : (calcularPaginaVisivel() || PAGINA_INICIAL);
          recalcularLayout();
          window.irParaPagina(paginaFixar);
        }, 200);
      });
      observadorTamanho.observe(document.documentElement);
    }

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

    let zoomAtual = 1;
    let timeoutDebounceZoom = null;
    const ESCALA_MAXIMA_COM_ZOOM = 4; // teto pra não estourar memória em zoom extremo

    function tratarMudancaZoom() {
      if (!window.visualViewport) return;
      const novoZoom = window.visualViewport.scale || 1;
      if (Math.abs(novoZoom - zoomAtual) < 0.05) return; // ignora ruído mínimo
      zoomAtual = novoZoom;

      if (timeoutDebounceZoom) clearTimeout(timeoutDebounceZoom);
      timeoutDebounceZoom = setTimeout(() => {
        const escalaComZoom = Math.min(dpr * zoomAtual, ESCALA_MAXIMA_COM_ZOOM);

        const paginasParaAtualizar =
          modoRolagemAtual === 'paginado'
            ? [paginaAtualEnviada - 1, paginaAtualEnviada, paginaAtualEnviada + 1]
            : paginasInfo
                .filter((info) => {
                  const topoViewport = window.scrollY - info.altura;
                  const baseViewport = window.scrollY + window.innerHeight + info.altura;
                  return info.topo >= topoViewport && info.topo <= baseViewport;
                })
                .map((info) => info.numero);

        paginasParaAtualizar.forEach((numeroPagina) => {
          const canvas = canvasesPorPagina[numeroPagina];
          if (!canvas) return;
          canvas.dataset.renderizado = '0';
          renderizarPaginaNoCanvas(numeroPagina, canvas, escalaComZoom);
        });
      }, 250);
    }

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', tratarMudancaZoom);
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
      const larguraDisponivelCss = await aguardarLarguraEstavel();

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

        const camadaTexto = document.createElement('div');
        camadaTexto.className = 'camada-texto';
        placeholder.appendChild(camadaTexto);
        camadasTextoPorPagina[i] = camadaTexto;

        const camadaMarcacoes = document.createElement('div');
        camadaMarcacoes.className = 'camada-marcacoes';
        placeholder.appendChild(camadaMarcacoes);
        camadasMarcacoesPorPagina[i] = camadaMarcacoes;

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

    let observador = null;

    function observarTodosPlaceholders() {
      if (observador) observador.disconnect();
      observador = new IntersectionObserver(
        (entradas) => {
          for (const entrada of entradas) {
            if (!entrada.isIntersecting) continue;
            const numeroPagina = parseInt(entrada.target.dataset.numeroPagina, 10);
            const canvas = canvasesPorPagina[numeroPagina];
            if (canvas) {
              renderizarPaginaNoCanvas(numeroPagina, canvas).then(() =>
                garantirTextoEDestaquesRenderizados(numeroPagina)
              );
            }
          }
        },
        { rootMargin: MARGEM_PRE_RENDERIZACAO }
      );
      document.querySelectorAll('.pagina-placeholder').forEach((el) => observador.observe(el));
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

  // ---- Marcações (marcador/destaque/nota) ----
  const marcacoesTodas = useMarcacoesStore((s) => s.marcacoes);
  const adicionarMarcador = useMarcacoesStore((s) => s.adicionarMarcador);
  const removerMarcadorDaPagina = useMarcacoesStore((s) => s.removerMarcadorDaPagina);
  const adicionarDestaque = useMarcacoesStore((s) => s.adicionarDestaque);
  const atualizarDestaque = useMarcacoesStore((s) => s.atualizarDestaque);
  const removerDestaque = useMarcacoesStore((s) => s.removerDestaque);
  const adicionarNota = useMarcacoesStore((s) => s.adicionarNota);
  const atualizarNota = useMarcacoesStore((s) => s.atualizarNota);
  const removerNota = useMarcacoesStore((s) => s.removerNota);

  const marcacoesDoLivro = useMemo(
    () => (livro ? marcacoesTodas.filter((m) => m.livroId === livro.id) : []),
    [marcacoesTodas, livro?.id]
  );

  const [selecaoAtual, setSelecaoAtual] = useState<{
    pagina: number;
    texto: string;
    retangulos: RetanguloRelativo[];
  } | null>(null);

  const [notaEmEdicao, setNotaEmEdicao] = useState<{
    modo: 'criar' | 'editar';
    notaId?: string;
    destaqueId?: string;
    pagina: number;
    texto: string;
    retangulos: RetanguloRelativo[];
    conteudoInicial?: string;
  } | null>(null);

  const [destaqueSelecionadoId, setDestaqueSelecionadoId] = useState<string | null>(null);

  // ALTERADO: estado do painel de dicionário. Guarda só o texto que
  // será consultado — a normalização/decisão de suportar ou não
  // acontece dentro do DicionarioSheet, reaproveitando o MESMO
  // `selecaoAtual` que já alimenta destaque/nota (nenhum novo sistema
  // de captura de seleção).
  const [dicionarioAberto, setDicionarioAberto] = useState<{ texto: string } | null>(null);

  const destaqueAberto = useMemo<Destaque | null>(
    () =>
      (marcacoesDoLivro.find(
        (m) => m.tipo === 'destaque' && m.id === destaqueSelecionadoId
      ) as Destaque | undefined) ?? null,
    [marcacoesDoLivro, destaqueSelecionadoId]
  );

  const notaVinculadaAoDestaqueAberto = useMemo<Nota | null>(
    () =>
      (marcacoesDoLivro.find(
        (m) => m.tipo === 'nota' && (m as Nota).destaqueId === destaqueSelecionadoId
      ) as Nota | undefined) ?? null,
    [marcacoesDoLivro, destaqueSelecionadoId]
  );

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

  const { emNavegacao, paginaAncora, iniciarNavegacao, sairNavegacao } = useNavegacaoTemporaria();

  const marcadorPaginaAtual = useMemo(
    () => marcacoesDoLivro.find((m) => m.tipo === 'marcador' && m.pagina === paginaAtualExibida),
    [marcacoesDoLivro, paginaAtualExibida]
  );

  function alternarMarcadorPaginaAtual() {
    if (!livro) return;
    if (marcadorPaginaAtual) {
      removerMarcadorDaPagina(livro.id, paginaAtualExibida);
    } else {
      adicionarMarcador(livro.id, paginaAtualExibida);
    }
  }

  useEffect(() => {
  if (!webviewRef.current || !html || !__DEV__) return;
  webviewRef.current.injectJavaScript(
    'window.ativarDebugSelecao && window.ativarDebugSelecao(true); true;'
  );
}, [html]);

  // ---- Controle flutuante de leitura automática ----
  const [controleFlutuanteVisivel, setControleFlutuanteVisivel] = useState(false);
  useEffect(() => {
    if (leituraAutomaticaAtiva) setControleFlutuanteVisivel(true);
  }, [leituraAutomaticaAtiva]);

  const escondidoPeloMenuRef = useRef(false);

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

  useEffect(() => {
    if (!webviewRef.current || !html) return;
    const porPagina: Record<number, { id: string; cor: string; retangulos: RetanguloRelativo[] }[]> = {};
    marcacoesDoLivro.forEach((m) => {
      if (m.tipo === 'destaque') {
        if (!porPagina[m.pagina]) porPagina[m.pagina] = [];
        porPagina[m.pagina].push({ id: m.id, cor: m.cor, retangulos: m.retangulos });
      }
    });
    webviewRef.current.injectJavaScript(
      `window.aplicarMarcacoes && window.aplicarMarcacoes(${JSON.stringify(
        JSON.stringify(porPagina)
      )}); true;`
    );
  }, [marcacoesDoLivro, html]);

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

      if (dados.tipo === 'selecaoTexto') {
        setSelecaoAtual({ pagina: dados.pagina, texto: dados.texto, retangulos: dados.retangulos });
        return;
      }

      if (dados.tipo === 'selecaoLimpa') {
        setSelecaoAtual(null);
        return;
      }

      if (dados.tipo === 'tocouDestaque' && typeof dados.id === 'string') {
        setDestaqueSelecionadoId(dados.id);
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
      if (dados.tipo === 'debugSelecao') {
        console.log('[DEBUG_SELECAO] pagina=' + dados.dados.numeroPagina);
        console.log(JSON.stringify(dados.dados, null, 2));
        return;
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

  // ---- Ações do menu contextual de seleção de texto ----
  function limparSelecaoNaWebview() {
    webviewRef.current?.injectJavaScript('window.limparSelecao && window.limparSelecao(); true;');
  }

  function tratarDestacar(cor: string) {
    if (!livro || !selecaoAtual) return;
    adicionarDestaque(livro.id, selecaoAtual.pagina, selecaoAtual.texto, selecaoAtual.retangulos, cor);
    limparSelecaoNaWebview();
    setSelecaoAtual(null);
  }

  function tratarIniciarNotaDaSelecao() {
    if (!selecaoAtual) return;
    setNotaEmEdicao({
      modo: 'criar',
      pagina: selecaoAtual.pagina,
      texto: selecaoAtual.texto,
      retangulos: selecaoAtual.retangulos,
    });
    setSelecaoAtual(null);
  }

  function tratarCopiar() {
    if (!selecaoAtual) return;
    webviewRef.current?.injectJavaScript(
      `navigator.clipboard && navigator.clipboard.writeText(${JSON.stringify(
        selecaoAtual.texto
      )}); true;`
    );
    limparSelecaoNaWebview();
    setSelecaoAtual(null);
  }

  // ALTERADO: abre o painel de dicionário. NÃO limpa a seleção nem
  // fecha o menu contextual sozinho — o usuário pode fechar o
  // dicionário e continuar com a mesma seleção pra destacar/anotar
  // logo em seguida (seção 28 do pedido: dicionário coexiste com
  // marcações, não "consome" a seleção).
  function tratarAbrirDicionario() {
    if (!selecaoAtual) return;
    setDicionarioAberto({ texto: selecaoAtual.texto });
  }

  // ---- Ações do menu de um destaque já existente ----
  function tratarAlterarCorDestaque(cor: string) {
    if (!destaqueAberto) return;
    atualizarDestaque(destaqueAberto.id, { cor });
  }

  function tratarExcluirDestaqueAberto() {
    if (!destaqueAberto) return;
    removerDestaque(destaqueAberto.id);
    setDestaqueSelecionadoId(null);
  }

  function tratarNotaDoDestaqueAberto() {
    if (!destaqueAberto) return;
    if (notaVinculadaAoDestaqueAberto) {
      setNotaEmEdicao({
        modo: 'editar',
        notaId: notaVinculadaAoDestaqueAberto.id,
        pagina: notaVinculadaAoDestaqueAberto.pagina,
        texto: notaVinculadaAoDestaqueAberto.texto,
        retangulos: notaVinculadaAoDestaqueAberto.retangulos,
        conteudoInicial: notaVinculadaAoDestaqueAberto.conteudo,
      });
    } else {
      setNotaEmEdicao({
        modo: 'criar',
        destaqueId: destaqueAberto.id,
        pagina: destaqueAberto.pagina,
        texto: destaqueAberto.texto,
        retangulos: destaqueAberto.retangulos,
      });
    }
    setDestaqueSelecionadoId(null);
  }

  // ---- Editor de nota (criação e edição) ----
  function tratarSalvarNota(conteudo: string) {
    if (!livro || !notaEmEdicao) return;
    if (notaEmEdicao.modo === 'criar') {
      adicionarNota(
        livro.id,
        notaEmEdicao.pagina,
        notaEmEdicao.texto,
        notaEmEdicao.retangulos,
        conteudo,
        notaEmEdicao.destaqueId
      );
    } else if (notaEmEdicao.notaId) {
      atualizarNota(notaEmEdicao.notaId, conteudo);
    }
    setNotaEmEdicao(null);
  }

  function tratarExcluirNotaEmEdicao() {
    if (notaEmEdicao?.notaId) removerNota(notaEmEdicao.notaId);
    setNotaEmEdicao(null);
  }

  // ---- Marcações: navegar/excluir a partir da sub-aba dentro do Sumário ----
  function navegarParaMarcacao(marcacao: Marcacao) {
    iniciarNavegacao(paginaAtualExibidaRef.current);

    mudarVisaoPainel('padrao');
    const retangulo = marcacao.tipo !== 'marcador' ? marcacao.retangulos[0] : null;
    webviewRef.current?.injectJavaScript(
      `window.irParaTrechoNaPagina && window.irParaTrechoNaPagina(${marcacao.pagina}, ${
        retangulo ? JSON.stringify(retangulo) : 'null'
      }); true;`
    );
    setPaginaAtualExibida(marcacao.pagina);
  }

  function excluirMarcacaoDaLista(marcacao: Marcacao) {
    if (marcacao.tipo === 'marcador') removerMarcadorDaPagina(marcacao.livroId, marcacao.pagina);
    else if (marcacao.tipo === 'destaque') removerDestaque(marcacao.id);
    else removerNota(marcacao.id);
  }

  function tratarVoltarNavegacao() {
    if (paginaAncora === null) return;
    selecionarPagina(paginaAncora);
    sairNavegacao();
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

          <Pressable
            style={[styles.botaoIconeTopo, { backgroundColor: corPapelComBrilho }]}
            onPress={alternarMarcadorPaginaAtual}
          >
            {marcadorPaginaAtual ? (
              <MaterialIcons name="bookmark" size={19} color="#E3B23C" />
            ) : (
              <Feather name="bookmark" size={18} color={corTexto} style={{ opacity: 0.85 }} />
            )}
          </Pressable>
        </View>
      )}

      {controlesVisiveis && emNavegacao && paginaAncora !== null && (
        <BotaoVoltarNavegacao
          paginaAncora={paginaAncora}
          corFundo={corPapelComBrilho}
          corTexto={corTexto}
          onVoltar={tratarVoltarNavegacao}
          onFechar={sairNavegacao}
        />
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
          marcacoes={marcacoesDoLivro}
          onNavegarMarcacao={navegarParaMarcacao}
          onExcluirMarcacao={excluirMarcacaoDaLista}
        />
      )}

      {/* ---- Sistema de marcações ---- */}
      <MenuContextualTexto
        visivel={!!selecaoAtual}
        texto={selecaoAtual?.texto ?? ''}
        onDestacar={tratarDestacar}
        onAdicionarNota={tratarIniciarNotaDaSelecao}
        onCopiar={tratarCopiar}
        onDicionario={tratarAbrirDicionario}
        onFechar={() => {
          limparSelecaoNaWebview();
          setSelecaoAtual(null);
        }}
      />

      <AcoesDestaque
        visivel={!!destaqueAberto}
        destaque={destaqueAberto}
        notaVinculada={notaVinculadaAoDestaqueAberto}
        onAlterarCor={tratarAlterarCorDestaque}
        onNota={tratarNotaDoDestaqueAberto}
        onExcluir={tratarExcluirDestaqueAberto}
        onFechar={() => setDestaqueSelecionadoId(null)}
      />

      <EditorNota
        visivel={!!notaEmEdicao}
        trecho={notaEmEdicao?.texto ?? ''}
        conteudoInicial={notaEmEdicao?.conteudoInicial}
        onSalvar={tratarSalvarNota}
        onCancelar={() => setNotaEmEdicao(null)}
        onExcluir={notaEmEdicao?.modo === 'editar' ? tratarExcluirNotaEmEdicao : undefined}
      />

      {/* ALTERADO: painel de dicionário — respeita o tema atual do
          leitor (corPapelComBrilho/corTexto vêm de useCorPapelLeitura,
          o mesmo hook que já pinta a página e a barra inferior) */}
      <DicionarioSheet
        visivel={!!dicionarioAberto}
        textoSelecionado={dicionarioAberto?.texto ?? ''}
        corFundo={corPapelComBrilho}
        corTexto={corTexto}
        corTextoSecundario={corTexto + '90'}
        corDestaque={corTexto}
        onFechar={() => setDicionarioAberto(null)}
      />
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
    flexDirection: 'row',
    gap: 10,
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