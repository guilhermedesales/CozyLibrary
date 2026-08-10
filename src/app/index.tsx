import React, { useEffect, useMemo } from 'react';
import { View, StyleSheet, Pressable, Text, ActivityIndicator } from 'react-native';
import { Canvas } from '@react-three/fiber/native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useRouter } from 'expo-router';
import { Sala } from '@/components/cenario/Sala';
import { Estante } from '@/components/cenario/Estante';
import { Janela } from '@/components/cenario/Janela';
import { CameraControlada } from '@/components/cenario/CameraControlada';
import { DetectorToque } from '@/components/cenario/DetectorToque';
import { PainelAcaoLivro } from '@/components/livro/PainelAcaoLivro';
import { useControleCamera } from '@/hooks/useControleCamera';
import { useImportarPdf } from '@/hooks/useImportarPdf';
import { ProcessadorPdf } from '@/components/pdf/ProcessadorPdf';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { NavbarPilula } from '@/components/navegacao/NavbarPilula';

export default function TelaInicial() {
  const router = useRouter();
  const {
    yaw,
    pitch,
    gestoComposto,
    toque,
    rotacaoLivroY,
    rotacaoLivroX,
    definirModoRotacaoLivro,
  } = useControleCamera();

  const livroSelecionadoId = useBibliotecaStore((state) => state.livroSelecionadoId);
  const todosLivros = useBibliotecaStore((state) => state.livros);
  const selecionarLivro = useBibliotecaStore((state) => state.selecionarLivro);

  const livroSelecionado = useMemo(
    () => todosLivros.find((l) => l.id === livroSelecionadoId) ?? null,
    [todosLivros, livroSelecionadoId]
  );

  useEffect(() => {
    definirModoRotacaoLivro(!!livroSelecionado);
  }, [livroSelecionado]);

  const {
    processando,
    arquivoPendente,
    selecionarArquivo,
    finalizarImportacao,
    cancelarImportacao,
  } = useImportarPdf();

  function tratarLivroTocado(livroId: string) {
    selecionarLivro(livroId);
  }

  function tratarLer() {
    if (!livroSelecionado) return;
    router.push(`/leitura/${livroSelecionado.id}`);
  }

  function tratarGuardar() {
    selecionarLivro(null);
  }

  function tratarEditarLombada() {
    if (!livroSelecionado) return;
    router.push(`/edicao-lombada/${livroSelecionado.id}`);
  }

  return (
    <GestureDetector gesture={gestoComposto}>
      <View style={styles.container}>
        <Canvas shadows camera={{ fov: 60 }} style={styles.canvas}>
          <ambientLight intensity={1.4} color="#FFE8C2" />
          <pointLight position={[0, 3, 0]} intensity={1.2} color="#FFD9A0" />
          <pointLight position={[-1.5, 1.5, 1]} intensity={0.6} color="#FFF3DD" />

          <Sala />
          <Estante rotacaoLivroY={rotacaoLivroY} rotacaoLivroX={rotacaoLivroX} />
          <Janela />
          <CameraControlada yaw={yaw} pitch={pitch} />
          <DetectorToque toque={toque} onLivroTocado={tratarLivroTocado} />
        </Canvas>

        {!livroSelecionado && (
          <Pressable
            style={styles.botaoAdicionar}
            onPress={selecionarArquivo}
            disabled={processando}
          >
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
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1310',
  },
  canvas: {
    flex: 1,
  },
  botaoAdicionar: {
    position: 'absolute',
    top: 54,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
  },
  textoBotao: {
    color: '#EFE6D8',
    fontSize: 14,
    fontWeight: '600',
  },
});