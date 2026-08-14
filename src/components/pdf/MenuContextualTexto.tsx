import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { CORES_DESTAQUE, COR_DESTAQUE_PADRAO } from '@/types/marcacao';

interface MenuContextualTextoProps {
  visivel: boolean;
  texto: string;
  onDestacar: (cor: string) => void;
  onAdicionarNota: () => void;
  onCopiar: () => void;
  // ALTERADO: nova ação de dicionário
  onDicionario: () => void;
  onFechar: () => void;
}

// Antes este componente era um <Modal> com um Pressable de tela cheia
// como fundo — isso bloqueava fisicamente qualquer toque na WebView
// por baixo, incluindo os puxadores NATIVOS de início/fim que o
// próprio navegador desenha ao selecionar texto (o equivalente aos
// "puxadores" do WhatsApp). Resultado: parecia que não dava pra
// ajustar a seleção depois de feita.
//
// Agora é uma View absoluta comum: o container externo usa
// `pointerEvents="box-none"` (não captura toque em si, só deixa os
// filhos capturarem), e só a barrinha em si (`pointerEvents="auto"`)
// intercepta toques. Todo o resto da tela — inclusive os puxadores
// nativos por trás da barra — continua tocável normalmente.
export function MenuContextualTexto({
  visivel,
  texto,
  onDestacar,
  onAdicionarNota,
  onCopiar,
  onDicionario,
  onFechar,
}: MenuContextualTextoProps) {
  const [corSelecionada, setCorSelecionada] = useState<string>(COR_DESTAQUE_PADRAO);

  // Sempre volta pra cor padrão a cada nova seleção — evita que uma
  // escolha de cor de uma seleção anterior "vaze" pra próxima.
  useEffect(() => {
    if (visivel) setCorSelecionada(COR_DESTAQUE_PADRAO);
  }, [visivel]);

  if (!visivel) return null;

  return (
    <View style={styles.containerExterno} pointerEvents="box-none">
      <View style={styles.barra}>
        <Text style={styles.trecho} numberOfLines={1}>
          "{texto}"
        </Text>

        <View style={styles.linhaCores}>
          {CORES_DESTAQUE.map((cor) => (
            <Pressable
              key={cor}
              style={[
                styles.swatch,
                { backgroundColor: cor },
                corSelecionada === cor && styles.swatchSelecionado,
              ]}
              onPress={() => setCorSelecionada(cor)}
            />
          ))}
        </View>

        <View style={styles.linhaAcoes}>
          {/* 1 toque já destaca com a cor selecionada acima — sem
              precisar de um segundo passo de "confirmar". */}
          <Pressable
            style={styles.botaoAcao}
            onPress={() => onDestacar(corSelecionada)}
          >
            <Feather name="edit-2" size={15} color="#EFE6D8" />
            <Text style={styles.textoBotaoAcao}>Destacar</Text>
          </Pressable>
          <Pressable style={styles.botaoAcao} onPress={onAdicionarNota}>
            <Feather name="edit-3" size={15} color="#EFE6D8" />
            <Text style={styles.textoBotaoAcao}>Nota</Text>
          </Pressable>
          <Pressable style={styles.botaoAcao} onPress={onCopiar}>
            <Feather name="copy" size={15} color="#EFE6D8" />
            <Text style={styles.textoBotaoAcao}>Copiar</Text>
          </Pressable>
          {/* ALTERADO: novo botão de dicionário */}
          <Pressable style={styles.botaoAcao} onPress={onDicionario}>
            <Feather name="book-open" size={15} color="#EFE6D8" />
            <Text style={styles.textoBotaoAcao}>Dicionário</Text>
          </Pressable>
          <Pressable style={styles.botaoFechar} onPress={onFechar} hitSlop={8}>
            <Feather name="x" size={16} color="rgba(239,230,216,0.6)" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  containerExterno: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    // Ficamos um pouco acima do painel inferior de leitura pra não
    // brigar com ele visualmente — como a WebView não expõe a
    // posição real da seleção na tela, uma posição fixa perto do
    // rodapé é o compromisso mais simples e previsível.
    paddingBottom: 210,
    zIndex: 30,
  },
  barra: {
    pointerEvents: 'auto',
    backgroundColor: 'rgba(24,17,11,0.97)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    maxWidth: 340,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  trecho: {
    color: 'rgba(239,230,216,0.7)',
    fontSize: 12,
    fontStyle: 'italic',
    textAlign: 'center',
    marginBottom: 10,
  },
  linhaCores: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 10,
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchSelecionado: {
    borderColor: '#EFE6D8',
  },
  linhaAcoes: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  botaoAcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  textoBotaoAcao: {
    color: '#EFE6D8',
    fontSize: 11,
    fontWeight: '600',
  },
  botaoFechar: {
    marginLeft: 4,
    padding: 4,
  },
});