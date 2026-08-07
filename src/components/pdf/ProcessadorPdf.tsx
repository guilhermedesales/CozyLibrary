import React, { useRef, useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { File } from 'expo-file-system';

interface ResultadoProcessamento {
  numeroPaginas: number;
  imagemCapaBase64: string;
  corMedia: string;
}

interface ProcessadorPdfProps {
  caminhoArquivo: string;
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
        return '#' + paraHex(r) + paraHex(g) + paraHex(b);
      }

      async function processar(base64Pdf) {
        try {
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

          const imagemCapaBase64 = canvas.toDataURL('image/jpeg', 0.7);
          const imageData = contexto.getImageData(0, 0, canvas.width, canvas.height);
          const corMedia = calcularCorMedia(imageData);

          window.ReactNativeWebView.postMessage(JSON.stringify({
            sucesso: true,
            numeroPaginas,
            imagemCapaBase64,
            corMedia,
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
    webviewRef.current?.postMessage(base64);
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