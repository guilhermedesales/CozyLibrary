import React, { useMemo, useState } from 'react';
import { View, StyleSheet, Pressable, Text, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { CenaWebGL } from '@/components/cenario/cenaWebGL';
import { PainelAcaoLivro } from '@/components/livro/PainelAcaoLivro';
import { useImportarPdf } from '@/hooks/useImportarPdf';
import { ProcessadorPdf } from '@/components/pdf/ProcessadorPdf';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { NavbarPilula } from '@/components/navegacao/NavbarPilula';

export default function TelaInicial() {
  const router = useRouter();
  const todosLivros = useBibliotecaStore((state) => state.livros);
  const [livroSelecionadoId, setLivroSelecionadoId] = useState<string | null>(null);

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

  function tratarLer() {
    if (!livroSelecionado) return;
    router.push(`/leitura/${livroSelecionado.id}`);
  }

  function tratarGuardar() {
    setLivroSelecionadoId(null);
  }

  function tratarEditarLombada() {
    if (!livroSelecionado) return;
    router.push(`/edicao-lombada/${livroSelecionado.id}`);
  }

  return (
    <View style={styles.container}>
      <CenaWebGL livros={livrosEstantePrincipal} onLivroSelecionado={setLivroSelecionadoId} />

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
});