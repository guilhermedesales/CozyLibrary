import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView } from 'react-native';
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

interface PainelAcaoLivroProps {
  livro: Livro;
  onLer: () => void;
  onGuardar: () => void;
  onEditarLombada: () => void;
}

function clamp(valor: number, min: number, max: number) {
  return Math.min(Math.max(valor, min), max);
}

function formatarNota(nota?: number): string {
  if (nota === undefined) return '—';
  return Number.isInteger(nota) ? `${nota}` : nota.toFixed(1);
}

export function PainelAcaoLivro({ livro, onLer, onGuardar, onEditarLombada }: PainelAcaoLivroProps) {
  const atualizarLivro = useBibliotecaStore((s) => s.atualizarLivro);

  const [modoEdicao, setModoEdicao] = useState(false);
  const [rascunhoTitulo, setRascunhoTitulo] = useState(livro.titulo);
  const [rascunhoAutor, setRascunhoAutor] = useState(livro.autor);
  const [mostrandoGeneroCustom, setMostrandoGeneroCustom] = useState(false);
  const [rascunhoGeneroCustom, setRascunhoGeneroCustom] = useState('');

  const progresso = livro.numeroPaginas > 0
    ? clamp((livro.paginaAtual ?? 0) / livro.numeroPaginas, 0, 1)
    : 0;
  const percentualProgresso = Math.round(progresso * 100);
  const generoCustomAtivo =
    !!livro.genero && !(GENEROS_PADRAO as readonly string[]).includes(livro.genero);

  function entrarModoEdicao() {
    setRascunhoTitulo(livro.titulo);
    setRascunhoAutor(livro.autor);
    setModoEdicao(true);
  }

  function concluirEdicao() {
    const tituloLimpo = rascunhoTitulo.trim();
    const autorLimpo = rascunhoAutor.trim();
    atualizarLivro(livro.id, {
      titulo: tituloLimpo || livro.titulo,
      autor: autorLimpo || 'Autor desconhecido',
    });
    setMostrandoGeneroCustom(false);
    setModoEdicao(false);
  }

  function selecionarGenero(genero: string) {
    setMostrandoGeneroCustom(false);
    atualizarLivro(livro.id, { genero });
  }

  function confirmarGeneroCustom() {
    const generoLimpo = rascunhoGeneroCustom.trim();
    if (generoLimpo) {
      atualizarLivro(livro.id, { genero: generoLimpo });
    }
    setMostrandoGeneroCustom(false);
    setRascunhoGeneroCustom('');
  }

  function alterarNota(direcao: 1 | -1) {
    const notaAtual = livro.nota ?? NOTA_MINIMA;
    const novaNota = clamp(notaAtual + direcao * PASSO_NOTA, NOTA_MINIMA, NOTA_MAXIMA);
    atualizarLivro(livro.id, { nota: novaNota });
  }

  function alternarFavorito() {
    atualizarLivro(livro.id, { favorito: !livro.favorito });
  }

  return (
    <View style={styles.container} pointerEvents="box-none">
      <View style={styles.painel}>
        {/* Alça visual do "bottom sheet" */}
        <View style={styles.alca} />

        <View style={styles.linhaCabecalho}>
          <View style={styles.areaTitulo}>
            {modoEdicao ? (
              <TextInput
                style={styles.inputTitulo}
                value={rascunhoTitulo}
                onChangeText={setRascunhoTitulo}
                maxLength={LIMITE_CARACTERES_TITULO}
                autoFocus
                placeholderTextColor="rgba(239,230,216,0.4)"
              />
            ) : (
              <Text style={styles.titulo} numberOfLines={1}>
                {livro.titulo}
              </Text>
            )}

            {modoEdicao ? (
              <TextInput
                style={styles.inputAutor}
                value={rascunhoAutor}
                onChangeText={setRascunhoAutor}
                maxLength={LIMITE_CARACTERES_AUTOR}
                placeholder="Nome do autor"
                placeholderTextColor="rgba(239,230,216,0.4)"
              />
            ) : (
              <Text style={styles.autor} numberOfLines={1}>
                {livro.autor || 'Autor desconhecido'} · {livro.numeroPaginas} pág.
              </Text>
            )}
          </View>

          <View style={styles.acoesCabecalho}>
            <Pressable onPress={alternarFavorito} hitSlop={8} style={styles.botaoIcone}>
              <Feather
                name="star"
                size={18}
                color={livro.favorito ? '#E3B23C' : 'rgba(239,230,216,0.45)'}
                style={livro.favorito ? styles.iconePreenchido : undefined}
              />
            </Pressable>
            <Pressable
              onPress={modoEdicao ? concluirEdicao : entrarModoEdicao}
              hitSlop={8}
              style={[styles.botaoIcone, modoEdicao && styles.botaoIconeAtivo]}
            >
              <Feather name={modoEdicao ? 'check' : 'edit-2'} size={16} color="#EFE6D8" />
            </Pressable>
          </View>
        </View>

        {/* Progresso de leitura */}
        <View style={styles.blocoProgresso}>
          <View style={styles.trilhaBarraProgresso}>
            <View style={[styles.preenchimentoBarraProgresso, { width: `${percentualProgresso}%` }]} />
          </View>
          <Text style={styles.rotuloProgresso}>
            {livro.paginaAtual
              ? `Pág. ${livro.paginaAtual}/${livro.numeroPaginas} · ${percentualProgresso}%`
              : 'Ainda não iniciado'}
          </Text>
        </View>

        {/* Nota — só mostra os controles +/- em modo edição, senão exibe compacto */}
        <View style={styles.linhaNotaCompacta}>
          <View style={styles.badgeNota}>
            <Feather name="star" size={12} color="#E3B23C" />
            <Text style={styles.textoBadgeNota}>{formatarNota(livro.nota)}</Text>
          </View>

          {modoEdicao && (
            <View style={styles.controleNota}>
              <Pressable style={styles.botaoNota} onPress={() => alterarNota(-1)}>
                <Feather name="minus" size={14} color="#EFE6D8" />
              </Pressable>
              <Pressable style={styles.botaoNota} onPress={() => alterarNota(1)}>
                <Feather name="plus" size={14} color="#EFE6D8" />
              </Pressable>
            </View>
          )}

          {!modoEdicao && livro.genero && (
            <View style={styles.badgeGenero}>
              <Text style={styles.textoBadgeGenero}>{livro.genero}</Text>
            </View>
          )}
        </View>

        {/* Gênero — só em modo edição */}
        {modoEdicao && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.scrollGeneros}
            contentContainerStyle={styles.linhaGeneros}
          >
            {GENEROS_PADRAO.map((genero) => (
              <Pressable
                key={genero}
                style={[
                  styles.chipGenero,
                  livro.genero === genero && styles.chipGeneroSelecionado,
                ]}
                onPress={() => selecionarGenero(genero)}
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
                {generoCustomAtivo ? livro.genero : 'Outro'}
              </Text>
            </Pressable>
          </ScrollView>
        )}

        {modoEdicao && mostrandoGeneroCustom && (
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

        {/* Ações principais */}
        <View style={styles.botoes}>
          <Pressable style={[styles.botao, styles.botaoLer]} onPress={onLer}>
            <Feather name="book-open" size={15} color="#fff" />
            <Text style={styles.textoBotao}>Ler</Text>
          </Pressable>
          <Pressable style={[styles.botao, styles.botaoGuardar]} onPress={onGuardar}>
            <Feather name="corner-down-left" size={15} color="#fff" />
            <Text style={styles.textoBotao}>Guardar</Text>
          </Pressable>
          <Pressable style={[styles.botao, styles.botaoLombada]} onPress={onEditarLombada}>
            <Feather name="layout" size={15} color="#EFE6D8" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'stretch',
  },
  painel: {
    backgroundColor: 'rgba(18,13,8,0.96)',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 26,
  },
  alca: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(239,230,216,0.25)',
    alignSelf: 'center',
    marginBottom: 10,
  },
  linhaCabecalho: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  areaTitulo: {
    flex: 1,
  },
  titulo: {
    color: '#EFE6D8',
    fontSize: 16,
    fontWeight: '700',
  },
  inputTitulo: {
    color: '#EFE6D8',
    fontSize: 16,
    fontWeight: '700',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(239,230,216,0.4)',
    paddingBottom: 2,
    marginBottom: 4,
  },
  autor: {
    color: 'rgba(239,230,216,0.55)',
    fontSize: 12,
    marginTop: 2,
  },
  inputAutor: {
    color: 'rgba(239,230,216,0.8)',
    fontSize: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(239,230,216,0.25)',
    paddingBottom: 2,
  },
  acoesCabecalho: {
    flexDirection: 'row',
    gap: 8,
  },
  botaoIcone: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoIconeAtivo: {
    backgroundColor: '#4A7C59',
  },
  iconePreenchido: {
    opacity: 1,
  },
  blocoProgresso: {
    marginTop: 12,
  },
  trilhaBarraProgresso: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  preenchimentoBarraProgresso: {
    height: '100%',
    backgroundColor: '#4A7C59',
    borderRadius: 2,
  },
  rotuloProgresso: {
    color: 'rgba(239,230,216,0.5)',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 5,
  },
  linhaNotaCompacta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  badgeNota: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(227,178,60,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  textoBadgeNota: {
    color: '#E3B23C',
    fontSize: 12,
    fontWeight: '700',
  },
  controleNota: {
    flexDirection: 'row',
    gap: 6,
  },
  botaoNota: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeGenero: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  textoBadgeGenero: {
    color: 'rgba(239,230,216,0.6)',
    fontSize: 11,
    fontWeight: '600',
  },
  scrollGeneros: {
    marginTop: 10,
  },
  linhaGeneros: {
    flexDirection: 'row',
    gap: 6,
  },
  chipGenero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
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
    fontSize: 11,
    fontWeight: '600',
  },
  inputGeneroCustom: {
    marginTop: 8,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    color: '#EFE6D8',
    fontSize: 12,
  },
  botoes: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  botao: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 14,
  },
  botaoLer: {
    flex: 2,
    backgroundColor: '#4A7C59',
  },
  botaoGuardar: {
    flex: 2,
    backgroundColor: '#6B4226',
  },
  botaoLombada: {
    width: 42,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  textoBotao: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 13,
  },
});