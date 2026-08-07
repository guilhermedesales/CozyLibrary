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

      // ---- Crop adaptativo da borda da capa ----
      //
      // Ideia: em vez de sempre cortar uma % fixa cega, tenta detectar
      // de verdade se existe uma faixa de cor sólida (fundo/borda) nas
      // extremidades da página renderizada, e corta só o necessário
      // pra sair dela. Se não der pra concluir com confiança (borda
      // não é uniforme, ou a faixa uniforme é grande demais e pode ser
      // uma capa de cor única em vez de uma borda), cai no crop fixo
      // de 5% como padrão de segurança.
      const PROPORCAO_CROP_PADRAO = 0.05; // fallback quando a detecção falha
      const PROPORCAO_MAX_CROP_DINAMICO = 0.18; // limite pra não "comer" capa de cor única
      const LIMIAR_UNIFORMIDADE = 10; // dispersão máxima de cor dentro de uma linha/coluna pra considerá-la sólida
      const LIMIAR_DIFERENCA_COR = 14; // diferença mínima de cor pra considerar que "saiu" da borda
      const PASSO_VARREDURA_PX = 2; // incremento ao caminhar pra dentro (velocidade x precisão)

      function obterPixel(dados, largura, x, y) {
        const i = (y * largura + x) * 4;
        return [dados[i], dados[i + 1], dados[i + 2]];
      }

      // Estatísticas de uma linha (horizontal) ou coluna (vertical):
      // cor média e dispersão média (quão uniforme ela é).
      function estatisticasLinha(dados, largura, altura, orientacao, indice) {
        let somaR = 0, somaG = 0, somaB = 0;
        const total = orientacao === 'horizontal' ? largura : altura;

        for (let p = 0; p < total; p++) {
          const [r, g, b] =
            orientacao === 'horizontal'
              ? obterPixel(dados, largura, p, indice)
              : obterPixel(dados, largura, indice, p);
          somaR += r; somaG += g; somaB += b;
        }
        const mediaR = somaR / total;
        const mediaG = somaG / total;
        const mediaB = somaB / total;

        let somaDesvio = 0;
        for (let p = 0; p < total; p++) {
          const [r, g, b] =
            orientacao === 'horizontal'
              ? obterPixel(dados, largura, p, indice)
              : obterPixel(dados, largura, indice, p);
          somaDesvio += Math.abs(r - mediaR) + Math.abs(g - mediaG) + Math.abs(b - mediaB);
        }
        const dispersaoMedia = somaDesvio / total / 3;

        return { r: mediaR, g: mediaG, b: mediaB, dispersaoMedia };
      }

      function diferencaCor(a, b) {
        return (Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b)) / 3;
      }

      // Retorna a distância em pixels a cortar num lado específico, ou
      // null se a detecção for ambígua (deve usar o fallback fixo).
      function detectarCorteLado(dados, largura, altura, lado) {
        const orientacao = lado === 'esquerda' || lado === 'direita' ? 'vertical' : 'horizontal';
        const dimensao = orientacao === 'horizontal' ? altura : largura;
        const maxPasso = Math.round(dimensao * PROPORCAO_MAX_CROP_DINAMICO);

        function indiceParaPasso(passo) {
          switch (lado) {
            case 'topo': return passo;
            case 'base': return altura - 1 - passo;
            case 'esquerda': return passo;
            case 'direita': return largura - 1 - passo;
            default: return passo;
          }
        }

        const estatisticaBorda = estatisticasLinha(dados, largura, altura, orientacao, indiceParaPasso(0));

        // Linha da borda não é uniforme: provavelmente já é conteúdo
        // real (arte), não uma margem de fundo. Não corta nada.
        if (estatisticaBorda.dispersaoMedia > LIMIAR_UNIFORMIDADE) {
          return 0;
        }

        let ultimoPassoUniforme = 0;
        for (let passo = PASSO_VARREDURA_PX; passo <= maxPasso; passo += PASSO_VARREDURA_PX) {
          const estatisticaAtual = estatisticasLinha(dados, largura, altura, orientacao, indiceParaPasso(passo));
          const mudouDeCor = diferencaCor(estatisticaAtual, estatisticaBorda) > LIMIAR_DIFERENCA_COR;

          if (mudouDeCor) {
            return passo;
          }
          ultimoPassoUniforme = passo;
        }

        // Andou até o limite máximo e a cor continuou uniforme o tempo
        // todo: ambíguo (pode ser capa de cor única inteira). Deixa o
        // fallback fixo decidir.
        return null;
      }

      function cortarBordaAdaptativa(canvasOrigem) {
        const contexto = canvasOrigem.getContext('2d');
        const imageData = contexto.getImageData(0, 0, canvasOrigem.width, canvasOrigem.height);
        const dados = imageData.data;
        const largura = canvasOrigem.width;
        const altura = canvasOrigem.height;

        const cropPadraoX = Math.round(largura * PROPORCAO_CROP_PADRAO);
        const cropPadraoY = Math.round(altura * PROPORCAO_CROP_PADRAO);

        const resultados = {
          topo: detectarCorteLado(dados, largura, altura, 'topo'),
          base: detectarCorteLado(dados, largura, altura, 'base'),
          esquerda: detectarCorteLado(dados, largura, altura, 'esquerda'),
          direita: detectarCorteLado(dados, largura, altura, 'direita'),
        };

        const cropTopo = resultados.topo === null ? cropPadraoY : resultados.topo;
        const cropBase = resultados.base === null ? cropPadraoY : resultados.base;
        const cropEsquerda = resultados.esquerda === null ? cropPadraoX : resultados.esquerda;
        const cropDireita = resultados.direita === null ? cropPadraoX : resultados.direita;

        const larguraCortada = largura - cropEsquerda - cropDireita;
        const alturaCortada = altura - cropTopo - cropBase;

        // Rede de segurança: se por algum motivo o corte calculado for
        // inválido (raro, PDFs muito pequenos/atípicos), volta pro
        // crop fixo simétrico de 5% em vez de quebrar.
        if (larguraCortada <= 0 || alturaCortada <= 0) {
          const larguraFallback = largura - cropPadraoX * 2;
          const alturaFallback = altura - cropPadraoY * 2;
          const canvasFallback = document.createElement('canvas');
          canvasFallback.width = larguraFallback;
          canvasFallback.height = alturaFallback;
          canvasFallback.getContext('2d').drawImage(
            canvasOrigem,
            cropPadraoX, cropPadraoY, larguraFallback, alturaFallback,
            0, 0, larguraFallback, alturaFallback
          );
          return canvasFallback;
        }

        const canvasCortado = document.createElement('canvas');
        canvasCortado.width = larguraCortada;
        canvasCortado.height = alturaCortada;
        canvasCortado.getContext('2d').drawImage(
          canvasOrigem,
          cropEsquerda, cropTopo, larguraCortada, alturaCortada,
          0, 0, larguraCortada, alturaCortada
        );
        return canvasCortado;
      }
      // ---- fim do crop adaptativo ----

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

          // Detecta e corta a borda de forma adaptativa (cai no fixo
          // de 5% por lado quando a detecção não é confiável).
          const canvasCortado = cortarBordaAdaptativa(canvas);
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