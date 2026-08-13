import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, Modal } from 'react-native';

interface EditorNotaProps {
  visivel: boolean;
  trecho: string;
  conteudoInicial?: string;
  onSalvar: (conteudo: string) => void;
  onCancelar: () => void;
  onExcluir?: () => void;
}

export function EditorNota({
  visivel,
  trecho,
  conteudoInicial = '',
  onSalvar,
  onCancelar,
  onExcluir,
}: EditorNotaProps) {
  const [conteudo, setConteudo] = useState(conteudoInicial);

  // Reseta o rascunho sempre que o editor reabre — tanto pra criação
  // (vazio) quanto pra edição (parte do conteúdo salvo).
  useEffect(() => {
    if (visivel) setConteudo(conteudoInicial);
  }, [visivel, conteudoInicial]);

  function salvar() {
    const limpo = conteudo.trim();
    if (!limpo) return;
    onSalvar(limpo);
  }

  return (
    <Modal visible={visivel} transparent animationType="slide" onRequestClose={onCancelar}>
      <View style={styles.fundo}>
        <View style={styles.folha}>
          <View style={styles.alca} />
          <Text style={styles.titulo}>{conteudoInicial ? 'Editar nota' : 'Nova nota'}</Text>

          <Text style={styles.rotuloTrecho}>Trecho</Text>
          <Text style={styles.trecho} numberOfLines={4}>
            "{trecho}"
          </Text>

          <Text style={styles.rotuloTrecho}>Nota</Text>
          <TextInput
            style={styles.input}
            value={conteudo}
            onChangeText={setConteudo}
            placeholder="Digite sua nota..."
            placeholderTextColor="rgba(239,230,216,0.4)"
            multiline
            autoFocus
          />

          <View style={styles.rodape}>
            {onExcluir && (
              <Pressable style={styles.botaoExcluir} onPress={onExcluir}>
                <Text style={styles.textoBotaoExcluir}>Excluir</Text>
              </Pressable>
            )}
            <View style={styles.espacador} />
            <Pressable style={styles.botaoCancelar} onPress={onCancelar}>
              <Text style={styles.textoBotaoCancelar}>Cancelar</Text>
            </Pressable>
            <Pressable style={styles.botaoSalvar} onPress={salvar}>
              <Text style={styles.textoBotaoSalvar}>Salvar</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  folha: {
    backgroundColor: '#1a1310',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
  },
  alca: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(239,230,216,0.25)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  titulo: { color: '#EFE6D8', fontSize: 17, fontWeight: '700', marginBottom: 16 },
  rotuloTrecho: {
    color: 'rgba(239,230,216,0.5)',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 6,
  },
  trecho: {
    color: 'rgba(239,230,216,0.8)',
    fontSize: 13,
    fontStyle: 'italic',
    marginBottom: 16,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#EFE6D8',
    fontSize: 14,
    minHeight: 100,
    textAlignVertical: 'top',
    marginBottom: 18,
  },
  rodape: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  espacador: { flex: 1 },
  botaoExcluir: { paddingVertical: 12, paddingHorizontal: 14 },
  textoBotaoExcluir: { color: '#EB5757', fontWeight: '600', fontSize: 13 },
  botaoCancelar: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  textoBotaoCancelar: { color: '#EFE6D8', fontWeight: '600', fontSize: 13 },
  botaoSalvar: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 18,
    backgroundColor: '#4A7C59',
  },
  textoBotaoSalvar: { color: '#fff', fontWeight: '700', fontSize: 13 },
});