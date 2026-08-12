import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { File } from 'expo-file-system';
import { Livro } from '@/types/livro';
import { gerarHtmlCena } from './webgl/gerarHtmlCena';

interface CenaWebGLProps {
  livros: Livro[];
  livroSelecionadoId: string | null;
  onLivroSelecionado: (id: string | null) => void;
  // Chamados quando as animações de abrir/fechar a capa (ver
  // iniciarAberturaLivro/iniciarFechamentoLivro) terminam do lado da
  // WebView. Opcionais — só quem dispara a transição precisa.
  onAberturaConcluida?: () => void;
  onFechamentoConcluido?: () => void;
}

export interface CenaWebGLHandle {
  // Anima a capa do livro selecionado abrindo (transição pra leitura).
  iniciarAberturaLivro: () => void;
  // Reverso: anima a capa fechando (transição de volta da leitura).
  iniciarFechamentoLivro: () => void;
}

interface LivroParaCena {
  id: string;
  corLombada: string;
  espessura: number;
  altura: number;
  capaBase64: string | null;
  lombadaBase64: string | null;
}

const HTML_CENA = gerarHtmlCena();

export const CenaWebGL = forwardRef<CenaWebGLHandle, CenaWebGLProps>(function CenaWebGL(
  { livros, livroSelecionadoId, onLivroSelecionado, onAberturaConcluida, onFechamentoConcluido },
  ref
) {
  const webviewRef = useRef<WebView>(null);
  const prontoRef = useRef(false);
  const [livrosComBase64, setLivrosComBase64] = useState<LivroParaCena[]>([]);

  useImperativeHandle(ref, () => ({
    iniciarAberturaLivro() {
      webviewRef.current?.injectJavaScript(
        'window.iniciarAnimacaoAbertura && window.iniciarAnimacaoAbertura(); true;'
      );
    },
    iniciarFechamentoLivro() {
      webviewRef.current?.injectJavaScript(
        'window.iniciarAnimacaoFechamento && window.iniciarAnimacaoFechamento(); true;'
      );
    },
  }));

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

  useEffect(() => {
    if (!prontoRef.current) return;
    webviewRef.current?.injectJavaScript(
      `window.selecionarLivro && window.selecionarLivro(${JSON.stringify(livroSelecionadoId)}); true;`
    );
  }, [livroSelecionadoId]);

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
        if (livroSelecionadoId) {
          webviewRef.current?.injectJavaScript(
            `window.selecionarLivro && window.selecionarLivro(${JSON.stringify(livroSelecionadoId)}); true;`
          );
        }
        return;
      }

      if (dados.tipo === 'livroSelecionado') {
        onLivroSelecionado(dados.id);
        return;
      }

      if (dados.tipo === 'aberturaConcluida') {
        onAberturaConcluida?.();
        return;
      }

      if (dados.tipo === 'fechamentoConcluido') {
        onFechamentoConcluido?.();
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
});

const styles = StyleSheet.create({
  webview: {
    flex: 1,
    backgroundColor: '#1a1310',
  },
});