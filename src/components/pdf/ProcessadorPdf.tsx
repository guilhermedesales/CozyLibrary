import React, { useRef, useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { File } from 'expo-file-system';

interface ResultadoProcessamento {
  numeroPaginas: number;
  imagemCapaBase64: string;
  imagemLombadaBase64: string;
  corMedia: string;
}

interface ProcessadorPdfProps {
  caminhoArquivo: string;
  titulo: string;
  onConcluido: (resultado: ResultadoProcessamento) => void;
  onErro: (mensagem: string) => void;
}

const HTML_PDFJS = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
</head>
<body style="margin:0;">
  <canvas id="canvas"></canvas>
  <script>
    function avisarErro(mensagem) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        sucesso: false,
        erro: mensagem,
      }));
    }

    try {
      const { pdfjsLib } = globalThis;
      pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

      const LARGURA_LOMBADA_PX = 46;
      const LARGURA_TIRA_ORIGEM_PX = 16;
      const PADDING_TEXTO_PX = 10;

      // Crop cego de margem fixa nas capas renderizadas: a maioria dos
      // PDFs de capa (principalmente exportados de forma "solta" numa
      // página maior) tem uma borda/fundo em volta da arte real. Um
      // corte de 4% de cada lado aproxima a arte da borda do livro sem
      // precisar de detecção de bordas de verdade.
      const PROPORCAO_CROP_CAPA = 0.05;

      function cortarMargemCanvas(canvasOrigem, proporcao) {
        const corteX = Math.round(canvasOrigem.width * proporcao);
        const corteY = Math.round(canvasOrigem.height * proporcao);
        const larguraCortada = canvasOrigem.width - corteX * 2;
        const alturaCortada = canvasOrigem.height - corteY * 2;

        if (larguraCortada <= 0 || alturaCortada <= 0) {
          return canvasOrigem;
        }

        const canvasCortado = document.createElement('canvas');
        canvasCortado.width = larguraCortada;
        canvasCortado.height = alturaCortada;
        const ctx = canvasCortado.getContext('2d');
        ctx.drawImage(
          canvasOrigem,
          corteX, corteY, larguraCortada, alturaCortada,
          0, 0, larguraCortada, alturaCortada
        );
        return canvasCortado;
      }

      function calcularCorMedia(imageData) {
        let r = 0, g = 0, b = 0, total = 0;
        const dados = imageData.data;
        for (let i = 0; i < dados.length; i += 40) {
          r += dados[i];
          g += dados[i + 1];
          b += dados[i + 2];
          total++;
        }
        r = Math.round(r / total);
        g = Math.round(g / total);
        b = Math.round(b / total);
        const paraHex = (v) => v.toString(16).padStart(2, '0');
        return { hex: '#' + paraHex(r) + paraHex(g) + paraHex(b), r, g, b };
      }

      function corTextoContraste(r, g, b) {
        // Fórmula padrão de luminância percebida (YIQ)
        const luminancia = (r * 299 + g * 587 + b * 114) / 1000;
        return luminancia > 150 ? '#2A1D12' : '#F5EFE3';
      }

      function truncarTexto(contexto, texto, larguraMaxima) {
        if (contexto.measureText(texto).width <= larguraMaxima) return texto;
        let cortado = texto;
        while (cortado.length > 1 && contexto.measureText(cortado + '…').width > larguraMaxima) {
          cortado = cortado.slice(0, -1);
        }
        return cortado + '…';
      }

      function gerarImagemLombada(canvasCapa, corMedia, titulo) {
        const canvasLombada = document.createElement('canvas');
        canvasLombada.width = LARGURA_LOMBADA_PX;
        canvasLombada.height = canvasCapa.height;
        const ctx = canvasLombada.getContext('2d');

        // Fatia fina da borda esquerda da capa (já cortada), esticada
        // para preencher a largura toda da lombada — mantém
        // padrões/cores reais da capa em vez de uma cor média chapada.
        ctx.drawImage(
          canvasCapa,
          0, 0, LARGURA_TIRA_ORIGEM_PX, canvasCapa.height,
          0, 0, canvasLombada.width, canvasLombada.height
        );

        // Título rotacionado, como texto de lombada de verdade.
        const corTexto = corTextoContraste(corMedia.r, corMedia.g, corMedia.b);
        ctx.save();
        ctx.translate(canvasLombada.width / 2, canvasLombada.height / 2);
        ctx.rotate(-Math.PI / 2);

        const tamanhoFonte = Math.max(14, Math.round(canvasLombada.width * 0.42));
        ctx.font = 'bold ' + tamanhoFonte + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = corTexto;
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 3;

        const larguraMaximaTexto = canvasLombada.height - PADDING_TEXTO_PX * 2;
        const textoFinal = truncarTexto(ctx, titulo, larguraMaximaTexto);
        ctx.fillText(textoFinal, 0, 0);
        ctx.restore();

        return canvasLombada.toDataURL('image/jpeg', 0.85);
      }

      async function processar(mensagemBruta) {
        try {
          const { base64: base64Pdf, titulo } = JSON.parse(mensagemBruta);

          const dadosBinarios = atob(base64Pdf);
          const bytes = new Uint8Array(dadosBinarios.length);
          for (let i = 0; i < dadosBinarios.length; i++) {
            bytes[i] = dadosBinarios.charCodeAt(i);
          }

          const documento = await pdfjsLib.getDocument({ data: bytes }).promise;
          const numeroPaginas = documento.numPages;

          const pagina = await documento.getPage(1);
          const viewport = pagina.getViewport({ scale: 0.5 });
          const canvas = document.getElementById('canvas');
          const contexto = canvas.getContext('2d');
          canvas.width = viewport.width;
          canvas.height = viewport.height;

          await pagina.render({ canvasContext: contexto, viewport }).promise;

          // Corta a margem fixa da página renderizada antes de gerar
          // capa e lombada, pra arte ficar mais colada na borda.
          const canvasCortado = cortarMargemCanvas(canvas, PROPORCAO_CROP_CAPA);
          const contextoCortado = canvasCortado.getContext('2d');

          const imagemCapaBase64 = canvasCortado.toDataURL('image/jpeg', 0.7);
          const imageData = contextoCortado.getImageData(0, 0, canvasCortado.width, canvasCortado.height);
          const corMedia = calcularCorMedia(imageData);
          const imagemLombadaBase64 = gerarImagemLombada(canvasCortado, corMedia, titulo || '');

          window.ReactNativeWebView.postMessage(JSON.stringify({
            sucesso: true,
            numeroPaginas,
            imagemCapaBase64,
            imagemLombadaBase64,
            corMedia: corMedia.hex,
          }));
        } catch (erro) {
          avisarErro('Erro ao processar PDF: ' + erro.message);
        }
      }

      document.addEventListener('message', (evento) => processar(evento.data));
      window.addEventListener('message', (evento) => processar(evento.data));

      window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'pronto' }));
    } catch (erro) {
      avisarErro('Erro ao carregar PDF.js: ' + erro.message);
    }
  </script>
</body>
</html>
`;

export function ProcessadorPdf({
  caminhoArquivo,
  titulo,
  onConcluido,
  onErro,
}: ProcessadorPdfProps) {
  const webviewRef = useRef<WebView>(null);
  const pdfEnviado = useRef(false);

  useEffect(() => {
    const timeout = setTimeout(() => {
      onErro('Tempo esgotado ao processar o PDF. Verifique sua conexão.');
    }, 20000);

    return () => clearTimeout(timeout);
  }, []);

  async function enviarPdfParaProcessamento() {
    if (pdfEnviado.current) return;
    pdfEnviado.current = true;

    const arquivo = new File(caminhoArquivo);
    const base64 = await arquivo.base64();
    webviewRef.current?.postMessage(JSON.stringify({ base64, titulo }));
  }

  function tratarMensagem(evento: WebViewMessageEvent) {
    try {
      const dados = JSON.parse(evento.nativeEvent.data);

      if (dados.tipo === 'pronto') {
        enviarPdfParaProcessamento();
        return;
      }

      if (dados.sucesso) {
        onConcluido({
          numeroPaginas: dados.numeroPaginas,
          imagemCapaBase64: dados.imagemCapaBase64,
          imagemLombadaBase64: dados.imagemLombadaBase64,
          corMedia: dados.corMedia,
        });
      } else {
        onErro(dados.erro ?? 'Erro desconhecido ao processar PDF');
      }
    } catch {
      onErro('Falha ao interpretar resposta do processador de PDF');
    }
  }

  return (
    <WebView
      ref={webviewRef}
      source={{ html: HTML_PDFJS }}
      onMessage={tratarMensagem}
      style={styles.escondido}
      javaScriptEnabled
      originWhitelist={['*']}
    />
  );
}

const styles = StyleSheet.create({
  escondido: {
    width: 1,
    height: 1,
    opacity: 0,
    position: 'absolute',
  },
});