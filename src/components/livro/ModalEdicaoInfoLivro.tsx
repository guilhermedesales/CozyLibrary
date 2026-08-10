import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, Modal } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Livro } from '@/types/livro';
import {
  GENEROS_PADRAO,
  NOTA_MINIMA,
  NOTA_MAXIMA,
  PASSO_NOTA,
  LIMITE_CARACTERES_TITULO,
  LIMITE_CARACTERES_AUTOR,
  LIMITE_CARACTERES_GENERO_CUSTOM,
} from '@/constants/painelLivro';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';

interface ModalEdicaoInfoLivroProps {
  livro: Livro;
  visivel: boolean;
  onFechar: () => void;
}

function clamp(valor: number, min: number, max: number) {
  return Math.min(Math.max(valor, min), max);
}

export function ModalEdicaoInfoLivro({ livro, visivel, onFechar }: ModalEdicaoInfoLivroProps) {
  const atualizarLivro = useBibliotecaStore((s) => s.atualizarLivro);

  const [rascunhoTitulo, setRascunhoTitulo] = useState(livro.titulo);
  const [rascunhoAutor, setRascunhoAutor] = useState(livro.autor);
  const [rascunhoNota, setRascunhoNota] = useState(livro.nota);
  const [rascunhoGenero, setRascunhoGenero] = useState(livro.genero);
  const [mostrandoGeneroCustom, setMostrandoGeneroCustom] = useState(false);
  const [rascunhoGeneroCustom, setRascunhoGeneroCustom] = useState('');

  // Reseta os rascunhos toda vez que o modal é reaberto, pra sempre
  // partir do estado atual salvo do livro (e não de uma edição anterior
  // cancelada que ficou pendurada no state local).
  useEffect(() => {
    if (visivel) {
      setRascunhoTitulo(livro.titulo);
      setRascunhoAutor(livro.autor);
      setRascunhoNota(livro.nota);
      setRascunhoGenero(livro.genero);
      setMostrandoGeneroCustom(false);
      setRascunhoGeneroCustom('');
    }
  }, [visivel, livro]);

  const generoCustomAtivo =
    !!rascunhoGenero && !(GENEROS_PADRAO as readonly string[]).includes(rascunhoGenero);

  function alterarNota(direcao: 1 | -1) {
    const notaAtual = rascunhoNota ?? NOTA_MINIMA;
    setRascunhoNota(clamp(notaAtual + direcao * PASSO_NOTA, NOTA_MINIMA, NOTA_MAXIMA));
  }

  function confirmarGeneroCustom() {
    const generoLimpo = rascunhoGeneroCustom.trim();
    if (generoLimpo) {
      setRascunhoGenero(generoLimpo);
    }
    setMostrandoGeneroCustom(false);
    setRascunhoGeneroCustom('');
  }

  function salvar() {
    const tituloLimpo = rascunhoTitulo.trim();
    const autorLimpo = rascunhoAutor.trim();
    atualizarLivro(livro.id, {
      titulo: tituloLimpo || livro.titulo,
      autor: autorLimpo || 'Autor desconhecido',
      genero: rascunhoGenero,
      nota: rascunhoNota,
    });
    onFechar();
  }

  return (
    <Modal visible={visivel} transparent animationType="slide" onRequestClose={onFechar}>
      <View style={styles.fundo}>
        <View style={styles.folha}>
          <View style={styles.alca} />

          <View style={styles.cabecalho}>
            <Text style={styles.titulo}>Editar informações</Text>
            <Pressable onPress={onFechar} hitSlop={8}>
              <Feather name="x" size={20} color="#EFE6D8" />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.conteudoScroll}>
            <Text style={styles.rotulo}>Título</Text>
            <TextInput
              style={styles.input}
              value={rascunhoTitulo}
              onChangeText={setRascunhoTitulo}
              maxLength={LIMITE_CARACTERES_TITULO}
              placeholderTextColor="rgba(239,230,216,0.4)"
            />

            <Text style={styles.rotulo}>Autor</Text>
            <TextInput
              style={styles.input}
              value={rascunhoAutor}
              onChangeText={setRascunhoAutor}
              maxLength={LIMITE_CARACTERES_AUTOR}
              placeholder="Nome do autor"
              placeholderTextColor="rgba(239,230,216,0.4)"
            />

            <Text style={styles.rotulo}>Nota</Text>
            <View style={styles.linhaNota}>
              <Pressable style={styles.botaoNota} onPress={() => alterarNota(-1)}>
                <Feather name="minus" size={16} color="#EFE6D8" />
              </Pressable>
              <Text style={styles.textoNotaAtual}>
                {rascunhoNota === undefined ? '—' : rascunhoNota.toFixed(1)}
              </Text>
              <Pressable style={styles.botaoNota} onPress={() => alterarNota(1)}>
                <Feather name="plus" size={16} color="#EFE6D8" />
              </Pressable>
            </View>

            <Text style={styles.rotulo}>Gênero</Text>
            <View style={styles.linhaGeneros}>
              {GENEROS_PADRAO.map((genero) => (
                <Pressable
                  key={genero}
                  style={[
                    styles.chipGenero,
                    rascunhoGenero === genero && styles.chipGeneroSelecionado,
                  ]}
                  onPress={() => setRascunhoGenero(genero)}
                >
                  <Text style={styles.textoChipGenero}>{genero}</Text>
                </Pressable>
              ))}
              <Pressable
                style={[styles.chipGenero, generoCustomAtivo && styles.chipGeneroSelecionado]}
                onPress={() => setMostrandoGeneroCustom(true)}
              >
                <Feather name="plus" size={11} color="#EFE6D8" />
                <Text style={styles.textoChipGenero}>
                  {generoCustomAtivo ? rascunhoGenero : 'Outro'}
                </Text>
              </Pressable>
            </View>

            {mostrandoGeneroCustom && (
              <TextInput
                style={styles.inputGeneroCustom}
                value={rascunhoGeneroCustom}
                onChangeText={setRascunhoGeneroCustom}
                onBlur={confirmarGeneroCustom}
                onSubmitEditing={confirmarGeneroCustom}
                maxLength={LIMITE_CARACTERES_GENERO_CUSTOM}
                autoFocus
                placeholder="Digite o gênero"
                placeholderTextColor="rgba(239,230,216,0.4)"
              />
            )}
          </ScrollView>

          <View style={styles.rodape}>
            <Pressable style={styles.botaoCancelar} onPress={onFechar}>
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
  fundo: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  folha: {
    backgroundColor: '#1a1310',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '80%',
    paddingTop: 10,
    paddingBottom: 24,
  },
  alca: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(239,230,216,0.25)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  titulo: {
    color: '#EFE6D8',
    fontSize: 17,
    fontWeight: '700',
  },
  conteudoScroll: {
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  rotulo: {
    color: 'rgba(239,230,216,0.6)',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 14,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#EFE6D8',
    fontSize: 15,
  },
  linhaNota: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  botaoNota: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoNotaAtual: {
    color: '#E3B23C',
    fontSize: 18,
    fontWeight: '700',
    minWidth: 40,
    textAlign: 'center',
  },
  linhaGeneros: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipGenero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  chipGeneroSelecionado: {
    borderColor: '#4A7C59',
    backgroundColor: 'rgba(74,124,89,0.25)',
  },
  textoChipGenero: {
    color: '#EFE6D8',
    fontSize: 12,
    fontWeight: '600',
  },
  inputGeneroCustom: {
    marginTop: 10,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#EFE6D8',
    fontSize: 13,
  },
  rodape: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  botaoCancelar: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 20,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  textoBotaoCancelar: {
    color: '#EFE6D8',
    fontWeight: '600',
    fontSize: 15,
  },
  botaoSalvar: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 20,
    alignItems: 'center',
    backgroundColor: '#4A7C59',
  },
  textoBotaoSalvar: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
});