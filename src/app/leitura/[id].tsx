import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Text, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { File } from 'expo-file-system';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';

// Espera esse intervalo sem receber nova página visível antes de gravar
// no store — evita escrever no Zustand a cada pixel de scroll.
const DEBOUNCE_PROGRESSO_MS = 600;

function gerarHtmlLeitor(base64Pdf: string, paginaInicial: number): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
  <style>
    body { margin: 0; background: #2a1d12; }
    canvas { display: block; margin: 12px auto; box-shadow: 0 4px 12px rgba(0,0,0,0.5); }
  </style>
</head>
<body>
  <div id="paginas"></div>
  <script>
    const { pdfjsLib } = globalThis;
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    const PAGINA_INICIAL = ${paginaInicial};

    // Detecção de página atual por posição de scroll em vez de
    // IntersectionObserver: em vários WebViews (principalmente Android
    // mais antigo) o observer não dispara de forma confiável para
    // elementos criados/anexados dinamicamente depois do carregamento
    // inicial da página. Calcular manualmente qual canvas está no
    // centro da viewport é mais previsível e funciona em qualquer
    // engine.
    let paginasInfo = []; // [{ numero, topo, altura }]
    let paginaAtualReportada = null;
    let quadroAgendado = false;

    function capturarPosicoesDasPaginas() {
      const canvases = document.querySelectorAll('canvas[data-numero-pagina]');
      paginasInfo = Array.from(canvases).map((canvas) => ({
        numero: parseInt(canvas.dataset.numeroPagina, 10),
        topo: canvas.offsetTop,
        altura: canvas.offsetHeight,
      }));
    }

    function calcularPaginaVisivel() {
      if (paginasInfo.length === 0) return;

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

      if (paginaMaisProxima !== paginaAtualReportada) {
        paginaAtualReportada = paginaMaisProxima;
        window.ReactNativeWebView.postMessage(
          JSON.stringify({ tipo: 'progresso', paginaAtual: paginaMaisProxima })
        );
      }
    }

    function agendarCalculo() {
      if (quadroAgendado) return;
      quadroAgendado = true;
      requestAnimationFrame(() => {
        quadroAgendado = false;
        calcularPaginaVisivel();
      });
    }

    window.addEventListener('scroll', agendarCalculo, { passive: true });

    async function renderizar() {
      const dadosBinarios = atob('${base64Pdf}');
      const bytes = new Uint8Array(dadosBinarios.length);
      for (let i = 0; i < dadosBinarios.length; i++) {
        bytes[i] = dadosBinarios.charCodeAt(i);
      }
      const documento = await pdfjsLib.getDocument({ data: bytes }).promise;
      const container = document.getElementById('paginas');

      for (let i = 1; i <= documento.numPages; i++) {
        const pagina = await documento.getPage(i);
        const viewport = pagina.getViewport({ scale: 1.2 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.dataset.numeroPagina = String(i);
        container.appendChild(canvas);
        await pagina.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      }

      capturarPosicoesDasPaginas();

      // Retoma a leitura de onde parou, se houver progresso salvo.
      if (PAGINA_INICIAL > 1) {
        const canvasAlvo = document.querySelector(
          'canvas[data-numero-pagina="' + PAGINA_INICIAL + '"]'
        );
        if (canvasAlvo) {
          canvasAlvo.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
      }

      // Cálculo inicial (cobre o caso de o livro caber inteiro sem
      // precisar rolar, ou de já abrir direto numa página específica).
      setTimeout(calcularPaginaVisivel, 50);
    }
    renderizar();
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

  const [html, setHtml] = useState<string | null>(null);
  const timeoutDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const paginaPendenteRef = useRef<number | null>(null);
  const idLivroRef = useRef(livro?.id);

  // Guarda a página inicial numa ref pra não recalcular/re-renderizar o
  // HTML da WebView quando o progresso for atualizado durante a própria
  // leitura (o `livro.paginaAtual` muda constantemente enquanto lê).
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

  // Grava qualquer progresso pendente ao sair da tela, mesmo que o
  // debounce ainda não tenha disparado — antes disso, sair rápido da
  // leitura fazia o timeout ser cancelado sem nunca chegar a salvar.
  useEffect(() => {
    return () => {
      if (timeoutDebounce.current) clearTimeout(timeoutDebounce.current);
      if (paginaPendenteRef.current != null && idLivroRef.current) {
        atualizarProgressoLeitura(idLivroRef.current, paginaPendenteRef.current);
      }
    };
  }, []);

  function tratarMensagem(evento: WebViewMessageEvent) {
    if (!livro) return;
    try {
      const dados = JSON.parse(evento.nativeEvent.data);
      if (dados.tipo === 'progresso' && typeof dados.paginaAtual === 'number') {
        paginaPendenteRef.current = dados.paginaAtual;

        if (timeoutDebounce.current) clearTimeout(timeoutDebounce.current);
        timeoutDebounce.current = setTimeout(() => {
          if (paginaPendenteRef.current != null) {
            atualizarProgressoLeitura(livro.id, paginaPendenteRef.current);
            paginaPendenteRef.current = null;
          }
        }, DEBOUNCE_PROGRESSO_MS);
      }
    } catch {
      // Mensagem em formato inesperado — ignora silenciosamente, não é
      // crítico para a leitura em si.
    }
  }

  if (!livro) {
    return (
      <View style={styles.container}>
        <Text style={styles.textoErro}>Livro não encontrado</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Pressable style={styles.botaoVoltar} onPress={() => router.back()}>
        <Feather name="x" size={16} color="#EFE6D8" />
        <Text style={styles.textoBotaoVoltar}>Fechar</Text>
      </Pressable>

      {html ? (
        <WebView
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