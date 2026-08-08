import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Text, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useNavigation } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { File } from 'expo-file-system';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';

const TIMEOUT_FALLBACK_FECHAMENTO_MS = 600;
const DPR_MAXIMO_RENDERIZACAO = 2.5;

function gerarHtmlLeitor(base64Pdf: string, paginaInicial: number): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
  <style>
    html, body { margin: 0; background: #2a1d12; }
    .pagina-placeholder {
      display: block;
      margin: 0 auto 6px auto;
      background: #241a10;
    }
    .pagina-placeholder canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
  </style>
</head>
<body>
  <div id="paginas"></div>
  <script>
    const { pdfjsLib } = globalThis;
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    const PAGINA_INICIAL = ${paginaInicial};
    const MARGEM_LATERAL_PX = 4;
    const DPR_MAXIMO = ${DPR_MAXIMO_RENDERIZACAO};
    // Quantas telas de distância (acima/abaixo) já disparam a
    // renderização antecipada de uma página, pra ela já estar pronta
    // quando o usuário chegar perto rolando.
    const MARGEM_PRE_RENDERIZACAO = '150% 0px 150% 0px';

    let paginasInfo = []; // [{ numero, topo, altura }]
    let paginaAtualEnviada = null;
    let timeoutDebounceScroll = null;
    let prontoParaRastrear = false;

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
      if (!prontoParaRastrear) return;
      if (timeoutDebounceScroll) clearTimeout(timeoutDebounceScroll);
      timeoutDebounceScroll = setTimeout(() => enviarProgresso(false), 400);
    }

    window.addEventListener('scroll', agendarEnvioComDebounce, { passive: true });

    function iniciarHeartbeat() {
      setInterval(() => enviarProgresso(false), 1200);
    }

    // Se a sincronização for pedida ANTES da restauração terminar
    // (situação rara, mas possível se o usuário fechar muito rápido),
    // usa PAGINA_INICIAL como fallback em vez de calcular a partir do
    // scroll (que ainda estaria em 0 = "página 1", sobrescrevendo o
    // progresso salvo incorretamente).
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

    async function renderizarPaginaNoCanvas(documento, numeroPagina, canvas, escalaRenderizacao, dpr) {
      if (canvas.dataset.renderizado === '1' || canvas.dataset.renderizando === '1') return;
      canvas.dataset.renderizando = '1';
      const pagina = await documento.getPage(numeroPagina);
      const viewport = pagina.getViewport({ scale: escalaRenderizacao });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await pagina.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      canvas.dataset.renderizado = '1';
      canvas.dataset.renderizando = '0';
    }

    async function montar() {
      const dadosBinarios = atob('${base64Pdf}');
      const bytes = new Uint8Array(dadosBinarios.length);
      for (let i = 0; i < dadosBinarios.length; i++) {
        bytes[i] = dadosBinarios.charCodeAt(i);
      }
      const documento = await pdfjsLib.getDocument({ data: bytes }).promise;
      const container = document.getElementById('paginas');

      const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAXIMO);
      const larguraDisponivelCss = window.innerWidth - MARGEM_LATERAL_PX * 2;

      // FASE 1 (rápida): pega só as dimensões de cada página — não
      // desenha nada ainda — e cria um placeholder do tamanho exato.
      // Isso é o que permite abrir o PDF e restaurar a posição quase
      // instantaneamente, mesmo em documentos com centenas de páginas.
      const primeiraPagina = await documento.getPage(1);
      const viewportBase = primeiraPagina.getViewport({ scale: 1 });
      const escalaCss = larguraDisponivelCss / viewportBase.width;
      const escalaRenderizacao = escalaCss * dpr;

      const paginasCache = { 1: primeiraPagina };
      const canvasesPorPagina = {};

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

      // FASE 2: restaura a posição de leitura IMEDIATAMENTE (os
      // placeholders já têm o tamanho final, não precisa esperar
      // nenhuma renderização de canvas pra isso funcionar).
      if (PAGINA_INICIAL > 1) {
        const placeholderAlvo = document.querySelector(
          '.pagina-placeholder[data-numero-pagina="' + PAGINA_INICIAL + '"]'
        );
        if (placeholderAlvo) {
          placeholderAlvo.scrollIntoView({ behavior: 'auto', block: 'start' });
          paginaAtualEnviada = PAGINA_INICIAL;
        }
      }

      prontoParaRastrear = true;
      iniciarHeartbeat();

      // FASE 3: renderização progressiva. Um IntersectionObserver
      // desenha (de verdade, em canvas) só as páginas que estão perto
      // de aparecer na tela, conforme o usuário rola — em vez de
      // travar o app inteiro renderizando o PDF completo de uma vez.
      const observador = new IntersectionObserver(
        (entradas) => {
          for (const entrada of entradas) {
            if (!entrada.isIntersecting) continue;
            const numeroPagina = parseInt(entrada.target.dataset.numeroPagina, 10);
            const canvas = canvasesPorPagina[numeroPagina];
            if (canvas) {
              renderizarPaginaNoCanvas(documento, numeroPagina, canvas, escalaRenderizacao, dpr);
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
  const livro = useBibliotecaStore((state) =>
    state.livros.find((l) => l.id === id)
  );
  const atualizarProgressoLeitura = useBibliotecaStore((s) => s.atualizarProgressoLeitura);
  const navigation = useNavigation();

  const [html, setHtml] = useState<string | null>(null);
  const webviewRef = useRef<WebView>(null);

  const podeSairRef = useRef(false);
  const aguardandoConfirmacaoRef = useRef(false);
  const timeoutFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const acaoPendenteRef = useRef<any>(null);

  const paginaInicialRef = useRef(livro?.paginaAtual ?? 1);

  useEffect(() => {
    async function carregarPdf() {
      if (!livro) return;
      const arquivo = new File(livro.caminhoArquivoPdf);
      const base64 = await arquivo.base64();
      setHtml(gerarHtmlLeitor(base64, paginaInicialRef.current));
    }
    carregarPdf();
  }, [livro?.caminhoArquivoPdf]);

  useEffect(() => {
    return () => {
      if (timeoutFallbackRef.current) clearTimeout(timeoutFallbackRef.current);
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
      if (dados.tipo === 'progresso' && typeof dados.paginaAtual === 'number') {
        atualizarProgressoLeitura(livro.id, dados.paginaAtual);

        if (aguardandoConfirmacaoRef.current) {
          concluirSaida();
        }
      }
    } catch {
      // Mensagem em formato inesperado — ignora silenciosamente.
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

  if (!livro) {
    return (
      <View style={styles.container}>
        <Text style={styles.textoErro}>Livro não encontrado</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Pressable style={styles.botaoVoltar} onPress={fecharPeloBotao}>
        <Feather name="x" size={16} color="#EFE6D8" />
        <Text style={styles.textoBotaoVoltar}>Fechar</Text>
      </Pressable>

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
          <ActivityIndicator color="#fff" size="large" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#2a1d12',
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
  botaoVoltar: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
  },
  textoBotaoVoltar: {
    color: '#EFE6D8',
    fontSize: 13,
    fontWeight: '600',
  },
  textoErro: {
    color: '#fff',
    textAlign: 'center',
    marginTop: 100,
  },
});