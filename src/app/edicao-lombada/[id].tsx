import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { EditorLombada } from '@/components/livro/EditorLombada';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';

export default function TelaEdicaoLombada() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const livro = useBibliotecaStore((state) => state.livros.find((l) => l.id === id));

  if (!livro) {
    return (
      <View style={styles.container}>
        <Text style={styles.textoErro}>Livro não encontrado</Text>
      </View>
    );
  }

  return (
    <EditorLombada
      livro={livro}
      onConcluido={() => router.back()}
      onCancelar={() => router.back()}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1310',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoErro: {
    color: '#fff',
  },
});