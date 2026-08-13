import React from 'react';
import { Pressable, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';

interface BotaoVoltarNavegacaoProps {
  paginaAncora: number;
  corFundo: string;
  corTexto: string;
  onVoltar: () => void;
  onFechar: () => void;
}

// Pill flutuante mostrado quando o usuário pulou pra outra página via
// uma marcação (ou, no futuro, um resultado de busca avançada) e
// ainda não voltou pro ponto de leitura original. Tocar no corpo do
// botão volta direto; o "x" só descarta o rollback sem mover a
// página (ex: usuário decidiu continuar lendo dali mesmo).
export function BotaoVoltarNavegacao({
  paginaAncora,
  corFundo,
  corTexto,
  onVoltar,
  onFechar,
}: BotaoVoltarNavegacaoProps) {
  return (
    <Pressable
      style={[styles.container, { backgroundColor: corFundo, borderColor: corTexto + '22' }]}
      onPress={onVoltar}
    >
      <Feather name="corner-up-left" size={15} color={corTexto} />
      <Text style={[styles.texto, { color: corTexto }]} numberOfLines={1}>
        Voltar à pág. {paginaAncora}
      </Text>
      <Pressable hitSlop={8} onPress={onFechar} style={styles.botaoFechar}>
        <Feather name="x" size={14} color={corTexto + 'B0'} />
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 50,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    zIndex: 15,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  texto: {
    fontSize: 12,
    fontWeight: '700',
  },
  botaoFechar: {
    marginLeft: 2,
    padding: 2,
  },
});