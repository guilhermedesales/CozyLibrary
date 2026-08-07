import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Livro } from '@/types/livro';

interface PainelAcaoLivroProps {
  livro: Livro;
  onLer: () => void;
  onGuardar: () => void;
}

export function PainelAcaoLivro({ livro, onLer, onGuardar }: PainelAcaoLivroProps) {
  return (
    <View style={styles.container} pointerEvents="box-none">
      <View style={styles.painel}>
        <Text style={styles.titulo} numberOfLines={2}>
          {livro.titulo}
        </Text>
        <Text style={styles.paginas}>{livro.numeroPaginas} páginas</Text>

        <View style={styles.botoes}>
          <Pressable style={[styles.botao, styles.botaoLer]} onPress={onLer}>
            <Text style={styles.textoBotao}>Ler</Text>
          </Pressable>
          <Pressable style={[styles.botao, styles.botaoGuardar]} onPress={onGuardar}>
            <Text style={styles.textoBotao}>Guardar</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 110,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  painel: {
    backgroundColor: 'rgba(20,14,8,0.9)',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    width: '85%',
    alignItems: 'center',
  },
  titulo: {
    color: '#EFE6D8',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  paginas: {
    color: 'rgba(239,230,216,0.6)',
    fontSize: 12,
    marginTop: 4,
    marginBottom: 14,
  },
  botoes: {
    flexDirection: 'row',
    gap: 12,
  },
  botao: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
  },
  botaoLer: {
    backgroundColor: '#4A7C59',
  },
  botaoGuardar: {
    backgroundColor: '#6B4226',
  },
  textoBotao: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
});