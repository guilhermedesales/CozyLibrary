import React, { useRef, useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { File } from 'expo-file-system';
import { CamadaTexto } from '@/types/livro';

interface GeradorLombadaProps {
  caminhoImagemCapa: string;
  camadasTexto: CamadaTexto[];
  corSolida?: string;
  onConcluido: (base64: string) => void;
  onErro: (mensagem: string) => void;
}

const HTML_GERADOR = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;">
  <script>
    function avisarErro(mensagem) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ sucesso: false, erro: mensagem }));
    }

    const LARGURA_LOMBADA_PX = 46;
    const LARGURA_TIRA_ORIGEM_PX = 16;
    const PADDING_TEXTO_PX = 8;

    function corTextoContraste(r, g, b) {
      const luminancia = (r * 299 + g * 587 + b * 114) / 1000;
      return luminancia > 150 ? '#2A1D12' : '#F5EFE3';
    }

    function hexParaRgb(hex) {
      const limpo = hex.replace('#', '');
      return {
        r: parseInt(limpo.substring(0, 2), 16),
        g: parseInt(limpo.substring(2, 4), 16),
        b: parseInt(limpo.substring(4, 6), 16),
      };
    }

    // Espaçamento manual entre letras: desenha caractere por caractere
    // em vez de usar ctx.letterSpacing, que não tem suporte garantido
    // em todas as engines de WebView (Android/iOS variam de versão).
    function medirLarguraComEspacamento(ctx, texto, espacamento) {
      if (!texto) return 0;
      let largura = 0;
      for (const caractere of texto) {
        largura += ctx.measureText(caractere).width + espacamento;
      }
      return largura - espacamento;
    }

    function truncarTextoComEspacamento(ctx, texto, larguraMaxima, espacamento) {
      if (medirLarguraComEspacamento(ctx, texto, espacamento) <= larguraMaxima) return texto;
      let cortado = texto;
      while (
        cortado.length > 1 &&
        medirLarguraComEspacamento(ctx, cortado + '…', espacamento) > larguraMaxima
      ) {
        cortado = cortado.slice(0, -1);
      }
      return cortado + '…';
    }

    function desenharTextoComEspacamento(ctx, texto, espacamento) {
      const larguraTotal = medirLarguraComEspacamento(ctx, texto, espacamento);
      let cursorX = -larguraTotal / 2;
      const alinhamentoOriginal = ctx.textAlign;
      ctx.textAlign = 'left';
      for (const caractere of texto) {
        ctx.fillText(caractere, cursorX, 0);
        cursorX += ctx.measureText(caractere).width + espacamento;
      }
      ctx.textAlign = alinhamentoOriginal;
    }

    // Estimativa do comprimento máximo de texto disponível para um dado
    // ângulo de rotação: perto de ±90° (vertical) o limite é a altura da
    // lombada; perto de 0°/180° (horizontal) é a largura fina. Para
    // ângulos intermediários, interpola entre os dois (aproximação tipo
    // "losango", suficiente pra não estourar a borda visualmente).
    function larguraMaximaParaAngulo(anguloRad, larguraLombada, alturaLombada) {
      const disponivelHorizontal = larguraLombada - PADDING_TEXTO_PX * 0.6;
      const disponivelVertical = alturaLombada - PADDING_TEXTO_PX * 2;
      return (
        Math.abs(Math.cos(anguloRad)) * disponivelHorizontal +
        Math.abs(Math.sin(anguloRad)) * disponivelVertical
      );
    }

    async function gerar(mensagemBruta) {
      try {
        const { imagemCapaBase64, camadasTexto, corSolida } = JSON.parse(mensagemBruta);

        const imagemCapa = new Image();
        await new Promise((resolve, reject) => {
          imagemCapa.onload = resolve;
          imagemCapa.onerror = () => reject(new Error('Falha ao carregar imagem da capa'));
          imagemCapa.src = imagemCapaBase64;
        });

        const canvasLombada = document.createElement('canvas');
        canvasLombada.width = LARGURA_LOMBADA_PX;
        canvasLombada.height = imagemCapa.height;
        const ctx = canvasLombada.getContext('2d');

        let corParaContraste;

        if (corSolida) {
          const rgb = hexParaRgb(corSolida);
          ctx.fillStyle = corSolida;
          ctx.fillRect(0, 0, canvasLombada.width, canvasLombada.height);
          corParaContraste = rgb;
        } else {
          ctx.drawImage(
            imagemCapa,
            0, 0, LARGURA_TIRA_ORIGEM_PX, imagemCapa.height,
            0, 0, canvasLombada.width, canvasLombada.height
          );
          const amostra = ctx.getImageData(0, 0, canvasLombada.width, canvasLombada.height).data;
          let r = 0, g = 0, b = 0, total = 0;
          for (let i = 0; i < amostra.length; i += 40) {
            r += amostra[i]; g += amostra[i + 1]; b += amostra[i + 2]; total++;
          }
          corParaContraste = { r: r / total, g: g / total, b: b / total };
        }

        const corTexto = corTextoContraste(corParaContraste.r, corParaContraste.g, corParaContraste.b);

        for (const camada of camadasTexto) {
          if (!camada.texto || !camada.texto.trim()) continue;

          const anguloRad = ((camada.rotacao ?? -90) * Math.PI) / 180;
          const espacamento = camada.espacamentoLetras || 0;
          const fonte = camada.fonte || 'sans-serif';

          const margemX = LARGURA_LOMBADA_PX / 2 - PADDING_TEXTO_PX * 0.4;
          const deslocamentoXPx = (camada.posicaoX || 0) * margemX;
          const deslocamentoYPx = (camada.posicaoY || 0) * (canvasLombada.height / 2 - PADDING_TEXTO_PX);
          const tamanhoFonte = Math.max(
            10,
            Math.round(canvasLombada.width * 0.42 * (camada.tamanho || 1))
          );

          ctx.save();
          ctx.translate(
            canvasLombada.width / 2 + deslocamentoXPx,
            canvasLombada.height / 2 + deslocamentoYPx
          );
          ctx.rotate(anguloRad);

          ctx.font = 'bold ' + tamanhoFonte + 'px ' + fonte;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = corTexto;
          ctx.shadowColor = 'rgba(0,0,0,0.35)';
          ctx.shadowBlur = 3;

          const larguraMaximaTexto = larguraMaximaParaAngulo(
            anguloRad,
            LARGURA_LOMBADA_PX,
            canvasLombada.height
          );
          const textoFinal = truncarTextoComEspacamento(
            ctx,
            camada.texto.trim(),
            larguraMaximaTexto,
            espacamento
          );
          desenharTextoComEspacamento(ctx, textoFinal, espacamento);
          ctx.restore();
        }

        const base64Final = canvasLombada.toDataURL('image/jpeg', 0.85);
        window.ReactNativeWebView.postMessage(JSON.stringify({ sucesso: true, base64: base64Final }));
      } catch (erro) {
        avisarErro('Erro ao gerar lombada: ' + erro.message);
      }
    }

    document.addEventListener('message', (evento) => gerar(evento.data));
    window.addEventListener('message', (evento) => gerar(evento.data));

    window.ReactNativeWebView.postMessage(JSON.stringify({ tipo: 'pronto' }));
  </script>
</body>
</html>
`;

export function GeradorLombada({
  caminhoImagemCapa,
  camadasTexto,
  corSolida,
  onConcluido,
  onErro,
}: GeradorLombadaProps) {
  const webviewRef = useRef<WebView>(null);
  const dadosEnviados = useRef(false);

  useEffect(() => {
    const timeout = setTimeout(() => {
      onErro('Tempo esgotado ao gerar a lombada.');
    }, 15000);
    return () => clearTimeout(timeout);
  }, []);

  async function enviarDados() {
    if (dadosEnviados.current) return;
    dadosEnviados.current = true;

    const arquivo = new File(caminhoImagemCapa);
    const base64Capa = await arquivo.base64();
    const imagemCapaBase64 = `data:image/jpeg;base64,${base64Capa}`;

    webviewRef.current?.postMessage(
      JSON.stringify({ imagemCapaBase64, camadasTexto, corSolida })
    );
  }

  function tratarMensagem(evento: WebViewMessageEvent) {
    try {
      const dados = JSON.parse(evento.nativeEvent.data);

      if (dados.tipo === 'pronto') {
        enviarDados();
        return;
      }

      if (dados.sucesso) {
        onConcluido(dados.base64);
      } else {
        onErro(dados.erro ?? 'Erro desconhecido ao gerar lombada');
      }
    } catch {
      onErro('Falha ao interpretar resposta do gerador de lombada');
    }
  }

  return (
    <WebView
      ref={webviewRef}
      source={{ html: HTML_GERADOR }}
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