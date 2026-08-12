import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Text, ActivityIndicator, Animated } from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { CenaWebGL, CenaWebGLHandle } from '@/components/cenario/cenaWebGL';
import { PainelAcaoLivro } from '@/components/livro/PainelAcaoLivro';
import { useImportarPdf } from '@/hooks/useImportarPdf';
import { ProcessadorPdf } from '@/components/pdf/ProcessadorPdf';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { NavbarPilula } from '@/components/navegacao/NavbarPilula';

const DURACAO_FADE_TRANSICAO_MS = 550;
// Pequena folga depois de navegar antes de "desarmar" o overlay de
// abertura — dá tempo da tela de leitura assentar visualmente.
const DELAY_LIMPEZA_TRANSICAO_MS = 400;

export default function TelaInicial() {
  const router = useRouter();
  const todosLivros = useBibliotecaStore((state) => state.livros);
  const [livroSelecionadoId, setLivroSelecionadoId] = useState<string | null>(null);

  const cenaRef = useRef<CenaWebGLHandle>(null);
  const [transicaoAtiva, setTransicaoAtiva] = useState(false);
  const opacidadeTransicao = useRef(new Animated.Value(0)).current;

  // Marca que, da próxima vez que esta tela recuperar o foco (ou seja,
  // o usuário voltou da tela de leitura), precisamos tocar a animação
  // de FECHAR o livro antes de revelar o cenário de novo. Sem isso, a
  // capa ficava travada aberta ao sair rápido da leitura — não existia
  // nenhum reset/animação reversa antes.
  const precisaFecharAoRetomarFocoRef = useRef(false);

  const livrosEstantePrincipal = useMemo(
    () => todosLivros.filter((l) => l.estanteId === 'estante-principal'),
    [todosLivros]
  );

  const livroSelecionado = useMemo(
    () => todosLivros.find((l) => l.id === livroSelecionadoId) ?? null,
    [todosLivros, livroSelecionadoId]
  );

  const {
    processando,
    arquivoPendente,
    selecionarArquivo,
    finalizarImportacao,
    cancelarImportacao,
  } = useImportarPdf();

  // Dispara a animação de capa+páginas abrindo na cena 3D e, em
  // paralelo, um fade nativo — a navegação real só acontece quando a
  // WebView confirma que a animação terminou (tratarAberturaConcluida).
  function tratarLer() {
    if (!livroSelecionado) return;
    precisaFecharAoRetomarFocoRef.current = true;
    setTransicaoAtiva(true);
    Animated.timing(opacidadeTransicao, {
      toValue: 1,
      duration: DURACAO_FADE_TRANSICAO_MS,
      useNativeDriver: true,
    }).start();
    cenaRef.current?.iniciarAberturaLivro();
  }

  function tratarAberturaConcluida() {
    if (!livroSelecionado) return;
    router.push(`/leitura/${livroSelecionado.id}`);
    setTimeout(() => {
      setTransicaoAtiva(false);
      opacidadeTransicao.setValue(0);
    }, DELAY_LIMPEZA_TRANSICAO_MS);
  }

  // Chamado quando a WebView confirma que a animação de FECHAR
  // terminou — só então revelamos o cenário de novo (fade-out).
  function tratarFechamentoConcluido() {
    Animated.timing(opacidadeTransicao, {
      toValue: 0,
      duration: DURACAO_FADE_TRANSICAO_MS,
      useNativeDriver: true,
    }).start(() => setTransicaoAtiva(false));
  }

  // Dispara sempre que esta tela ganha foco — incluindo na montagem
  // inicial (quando a ref ainda é false, então não faz nada) e, mais
  // importante, quando o usuário volta da tela de leitura via router.back()
  // ou pelo gesto de swipe. O overlay é colocado a 100% de opacidade
  // INSTANTANEAMENTE (sem animação) porque a cena, sob o cenário
  // ainda coberto pela tela de leitura, está exatamente como ficou
  // (capa aberta) — só depois disparamos o fechamento de verdade e
  // fazemos o fade revelar o resultado já fechado.
  useFocusEffect(
    useCallback(() => {
      if (!precisaFecharAoRetomarFocoRef.current) return;
      precisaFecharAoRetomarFocoRef.current = false;
      setTransicaoAtiva(true);
      opacidadeTransicao.setValue(1);
      cenaRef.current?.iniciarFechamentoLivro();
    }, [opacidadeTransicao])
  );

  function tratarGuardar() {
    setLivroSelecionadoId(null);
  }

  function tratarEditarLombada() {
    if (!livroSelecionado) return;
    router.push(`/edicao-lombada/${livroSelecionado.id}`);
  }

  return (
    <View style={styles.container}>
      <CenaWebGL
        ref={cenaRef}
        livros={livrosEstantePrincipal}
        livroSelecionadoId={livroSelecionadoId}
        onLivroSelecionado={setLivroSelecionadoId}
        onAberturaConcluida={tratarAberturaConcluida}
        onFechamentoConcluido={tratarFechamentoConcluido}
      />

      {!livroSelecionado && (
        <Pressable style={styles.botaoAdicionar} onPress={selecionarArquivo} disabled={processando}>
          {processando ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.textoBotao}>+ Adicionar Livro</Text>
          )}
        </Pressable>
      )}

      {livroSelecionado && (
        <PainelAcaoLivro
          livro={livroSelecionado}
          onLer={tratarLer}
          onGuardar={tratarGuardar}
          onEditarLombada={tratarEditarLombada}
        />
      )}

      {arquivoPendente && (
        <ProcessadorPdf
          caminhoArquivo={arquivoPendente.caminho}
          titulo={arquivoPendente.titulo}
          onConcluido={finalizarImportacao}
          onErro={cancelarImportacao}
        />
      )}

      {transicaoAtiva && (
        <Animated.View
          pointerEvents="none"
          style={[styles.overlayTransicao, { opacity: opacidadeTransicao }]}
        />
      )}

      <NavbarPilula />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1310',
  },
  botaoAdicionar: {
    position: 'absolute',
    top: 54,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    zIndex: 10,
  },
  textoBotao: {
    color: '#EFE6D8',
    fontSize: 14,
    fontWeight: '600',
  },
  overlayTransicao: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#1a1310',
    zIndex: 50,
  },
});