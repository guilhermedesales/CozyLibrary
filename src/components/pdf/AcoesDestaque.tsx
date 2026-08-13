import React from 'react';
import { View, Text, Pressable, StyleSheet, Modal } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { CORES_DESTAQUE, Destaque, Nota } from '@/types/marcacao';

interface AcoesDestaqueProps {
  visivel: boolean;
  destaque: Destaque | null;
  notaVinculada: Nota | null;
  onAlterarCor: (cor: string) => void;
  onNota: () => void;
  onExcluir: () => void;
  onFechar: () => void;
}

export function AcoesDestaque({
  visivel,
  destaque,
  notaVinculada,
  onAlterarCor,
  onNota,
  onExcluir,
  onFechar,
}: AcoesDestaqueProps) {
  if (!destaque) return null;

  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={onFechar}>
      <Pressable style={styles.fundo} onPress={onFechar}>
        <Pressable style={styles.folha} onPress={() => {}}>
          <View style={styles.alca} />
          <Text style={styles.trecho} numberOfLines={3}>
            "{destaque.texto}"
          </Text>

          {notaVinculada && (
            <View style={styles.blocoNota}>
              <Feather name="edit-3" size={13} color="rgba(239,230,216,0.6)" />
              <Text style={styles.textoNota} numberOfLines={2}>
                {notaVinculada.conteudo}
              </Text>
            </View>
          )}

          <Text style={styles.rotulo}>Cor</Text>
          <View style={styles.linhaCores}>
            {CORES_DESTAQUE.map((cor) => (
              <Pressable
                key={cor}
                style={[
                  styles.swatch,
                  { backgroundColor: cor },
                  destaque.cor === cor && styles.swatchSelecionado,
                ]}
                onPress={() => onAlterarCor(cor)}
              />
            ))}
          </View>

          <View style={styles.linhaAcoes}>
            <Pressable style={styles.botaoAcao} onPress={onNota}>
              <Feather name="edit-3" size={16} color="#EFE6D8" />
              <Text style={styles.textoBotaoAcao}>
                {notaVinculada ? 'Editar nota' : 'Adicionar nota'}
              </Text>
            </Pressable>
            <Pressable style={[styles.botaoAcao, styles.botaoExcluir]} onPress={onExcluir}>
              <Feather name="trash-2" size={16} color="#EB5757" />
              <Text style={[styles.textoBotaoAcao, styles.textoExcluir]}>Excluir</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  folha: {
    backgroundColor: '#1a1310',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
  },
  alca: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(239,230,216,0.25)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  trecho: {
    color: 'rgba(239,230,216,0.85)',
    fontSize: 13,
    fontStyle: 'italic',
    marginBottom: 12,
    textAlign: 'center',
  },
  blocoNota: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  textoNota: {
    flex: 1,
    color: 'rgba(239,230,216,0.75)',
    fontSize: 12,
  },
  rotulo: {
    color: 'rgba(239,230,216,0.5)',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  linhaCores: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
    marginBottom: 18,
  },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: 'transparent' },
  swatchSelecionado: { borderColor: '#EFE6D8' },
  linhaAcoes: { flexDirection: 'row', justifyContent: 'space-around' },
  botaoAcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  botaoExcluir: { backgroundColor: 'rgba(235,87,87,0.12)' },
  textoBotaoAcao: { color: '#EFE6D8', fontSize: 12, fontWeight: '600' },
  textoExcluir: { color: '#EB5757' },
});