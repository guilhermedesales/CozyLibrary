import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Text, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useNavigation } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { File } from 'expo-file-system';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { useConfiguracaoLeituraStore } from '@/stores/useConfiguracaoLeituraStore';
import { useCorPapelLeitura } from '@/hooks/useCorPapelLeitura';
import { useOrientacaoLeitura } from '@/hooks/useOrientacaoLeitura';
import { COR_SEPARADOR_PAGINAS } from '@/constants/temasLeitura';
import { PainelInferiorLeitura, VisaoPainelLeitura } from '@/components/pdf/PainelInferiorLeitura';

const TIMEOUT_FALLBACK_FECHAMENTO_MS = 600;
const TIMEOUT_FALLBACK_DESBLOQUEIO_SLIDER_MS = 1500;
const DPR_MAXIMO_RENDERIZACAO = 2.5;

function gerarHtmlLeitor(
  base64Pdf: string,
  paginaInicial: number,
  corFundoInicial: string,
  filtroCanvasInicial: string,
  filtroImagensInicial: string,
  brilhoInicial: number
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
  <div id="overlay-brilho"></div>
  <script>
    const { pdfjsLib } = globalThis;
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    const PAGINA_INICIAL = ${paginaInicial};
    const MARGEM_LATERAL_PX = 4;
    const DPR_MAXIMO = ${DPR_MAXIMO_RENDERIZACAO};
    const MARGEM_PRE_RENDERIZACAO = '150% 0px 150% 0px';

    let documento = null;
    let paginasCache = {};
    let canvasesPorPagina = {};
    let viewportBase = null;
    let escalaCss = 1;
    let escalaRenderizacao = 1;
    let dpr = 1;

    let paginasInfo = [];
    let paginaAtualEnviada = null;
    let timeoutDebounceScroll = null;
    let timeoutDebounceResize = null;
    let prontoParaRastrear = false;
    let navegandoProgramaticamente = false;

    // Cor de papel ATUAL (mesma corPapel usada pelo body). Diferente
    // do filtro CSS, essa cor é pintada de verdade nos pixels do
    // canvas — não é uma aproximação visual, é a MESMA cor, exata.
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

      // Diferente do filtro (que é instantâneo), a cor de fundo real
      // da página está pintada nos pixels do canvas desde a
      // renderização — então trocar de tema exige REDESENHAR as
      // páginas já renderizadas, não só reaplicar um filtro CSS.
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

    // Navegação programática: em vez de "torcer" pra que um timeout
    // fixo tenha sido tempo suficiente, esperamos dois
    // requestAnimationFrame (garante que o layout/scroll já assentou de
    // verdade) e SÓ ENTÃO avisamos o RN que a navegação terminou. O RN
    // só volta a aceitar mensagens de progresso normais depois dessa
    // confirmação real — não de um cronômetro.
    window.irParaPagina = function (numero) {
      const alvo = document.querySelector('.pagina-placeholder[data-numero-pagina="' + numero + '"]');
      if (!alvo) return;
      navegandoProgramaticamente = true;
      alvo.scrollIntoView({ behavior: 'auto', block: 'start' });
      paginaAtualEnviada = numero;

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          navegandoProgramaticamente = false;
          window.ReactNativeWebView.postMessage(
            JSON.stringify({ tipo: 'navegacaoConcluida', pagina: numero })
          );
        });
      });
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
      if (!prontoParaRastrear || navegandoProgramaticamente) return;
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

      // Renderiza a página normalmente (fundo branco padrão) numa
      // camada separada, fora da tela.
      const camadaOffscreen = document.createElement('canvas');
      camadaOffscreen.width = viewport.width;
      camadaOffscreen.height = viewport.height;
      await pagina.render({ canvasContext: camadaOffscreen.getContext('2d'), viewport }).promise;

      const ctxFinal = canvas.getContext('2d');
      const usaInversaoDeCor = filtroTextoAtual.indexOf('invert') !== -1;

      if (usaInversaoDeCor) {
        // Temas escuros: precisam do branco "normal" intacto, é o
        // filtro invert() (aplicado depois, via CSS) que vira tudo.
        ctxFinal.globalCompositeOperation = 'source-over';
        ctxFinal.drawImage(camadaOffscreen, 0, 0);
      } else {
        // Pinta o canvas final com a cor EXATA do papel
        // (corFundoAtual — a mesma do body e do painel inferior) e
        // depois desenha a página por cima em modo 'multiply': áreas
        // brancas da página viram exatamente corFundoAtual, texto
        // escuro continua escuro. Composição padrão do Canvas 2D, não
        // depende de nenhum parâmetro específico do pdf.js.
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
        const paginaFixar = calcularPaginaVisivel() || PAGINA_INICIAL;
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

      if (PAGINA_INICIAL > 1) {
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

  // Fonte ÚNICA da cor de papel ativa. `corPapel` (cor "pura" do
  // tema) alimenta a WebView, que já escurece a página sozinha via
  // overlay quando o brilho está abaixo de 100%. `corPapelComBrilho`
  // é a mesma cor já escurecida na mesma proporção — usada em
  // qualquer superfície NATIVA (fora da WebView) que deve parecer a
  // mesma folha, como o container de fundo e o botão de voltar.
  const { corPapel, corPapelComBrilho, corTexto, filtroCanvas, filtroImagens } = useCorPapelLeitura();
  const brilho = useConfiguracaoLeituraStore((s) => s.brilho);
  const orientacao = useConfiguracaoLeituraStore((s) => s.orientacao);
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

  // Bloqueia mensagens de progresso vindas do scroll enquanto uma
  // navegação (clique/arrasto no slider) está em andamento. É liberado
  // pela confirmação real da WebView ('navegacaoConcluida'), com um
  // timeout de segurança bem maior só como rede de proteção.
  const arrastandoSliderRef = useRef(false);
  const timeoutSeguroSliderRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const paginaInicialRef = useRef(livro?.paginaAtual ?? 1);
  const [paginaAtualExibida, setPaginaAtualExibida] = useState(paginaInicialRef.current);

  useEffect(() => {
    async function carregarPdf() {
      if (!livro) return;
      const arquivo = new File(livro.caminhoArquivoPdf);
      const base64 = await arquivo.base64();
      // Usa a cor de papel/filtragem do tema no momento em que o HTML
      // é gerado — atualizações posteriores de tema são propagadas via
      // `aplicarConfiguracaoLeitura` no efeito abaixo, não regerando o
      // HTML inteiro (o que recarregaria o PDF).
      setHtml(
        gerarHtmlLeitor(base64, paginaInicialRef.current, corPapel, filtroCanvas, filtroImagens, brilho)
      );
    }
    carregarPdf();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [livro?.caminhoArquivoPdf]);

  // Reativo: qualquer mudança de tema (logo, de `corPapel`) ou brilho
  // é empurrada pra dentro da WebView imediatamente, sem recarregar o
  // PDF e sem precisar fechar/reabrir o painel.
  useEffect(() => {
    if (!webviewRef.current || !html) return;
    webviewRef.current.injectJavaScript(
      `window.aplicarConfiguracaoLeitura && window.aplicarConfiguracaoLeitura(${JSON.stringify(
        corPapel
      )}, ${JSON.stringify(filtroCanvas)}, ${JSON.stringify(filtroImagens)}, ${brilho}); true;`
    );
  }, [corPapel, filtroCanvas, filtroImagens, brilho, html]);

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
          setVisaoPainel('padrao');
        } else {
          setControlesVisiveis((atual) => !atual);
        }
        return;
      }

      if (dados.tipo === 'capitulos' && Array.isArray(dados.capitulos)) {
        setCapitulos(dados.capitulos);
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
    // Rede de segurança: se por algum motivo a confirmação da WebView
    // nunca chegar, libera de qualquer forma depois de um tempo maior.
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
    // O container nativo por trás da WebView usa `corPapelComBrilho`
    // — assim, durante o carregamento inicial (antes do `html`
    // existir) ou em qualquer frestinha de layout, o fundo já aparece
    // com o mesmo nível de escurecimento da página, em vez de
    // "acender" de repente quando o brilho está baixo.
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
          onPress={() => setVisaoPainel('padrao')}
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

      {controlesVisiveis && (
        <PainelInferiorLeitura
          visao={visaoPainel}
          onMudarVisao={setVisaoPainel}
          paginaAtual={paginaAtualExibida}
          totalPaginas={livro.numeroPaginas}
          onSelecionarPagina={selecionarPagina}
          onInicioArrasto={iniciarArrastoSlider}
          capitulos={capitulos}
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