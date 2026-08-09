import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Livro } from '@/types/livro';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { ModalEdicaoInfoLivro } from './ModalEdicaoInfoLivro';

interface PainelAcaoLivroProps {
  livro: Livro;
  onLer: () => void;
  onGuardar: () => void;
  onEditarLombada: () => void;
}

// Espaço reservado embaixo pra navbar em pílula que ainda vai ser
// adicionada — o painel de ações termina antes desse ponto, não gruda
// no rodapé da tela.
const ESPACO_RESERVADO_NAVBAR = 78;

function clamp(valor: number, min: number, max: number) {
  return Math.min(Math.max(valor, min), max);
}

function formatarNota(nota?: number): string {
  if (nota === undefined) return '—';
  return Number.isInteger(nota) ? `${nota}` : nota.toFixed(1);
}

export function PainelAcaoLivro({ livro, onLer, onGuardar, onEditarLombada }: PainelAcaoLivroProps) {
  const atualizarLivro = useBibliotecaStore((s) => s.atualizarLivro);

  const [menuEdicaoAberto, setMenuEdicaoAberto] = useState(false);
  const [modalInfoAberto, setModalInfoAberto] = useState(false);

  const progresso = livro.numeroPaginas > 0
    ? clamp((livro.paginaAtual ?? 0) / livro.numeroPaginas, 0, 1)
    : 0;
  const percentualProgresso = Math.round(progresso * 100);
  const temProgresso = !!livro.paginaAtual;

  function alternarFavorito() {
    atualizarLivro(livro.id, { favorito: !livro.favorito });
  }

  function abrirEdicaoLombada() {
    setMenuEdicaoAberto(false);
    onEditarLombada();
  }

  function abrirEdicaoInfo() {
    setMenuEdicaoAberto(false);
    setModalInfoAberto(true);
  }

  return (
    <>
      {/* ---- Painel superior: título, autor, gênero, nota ---- */}
      <View style={styles.containerTopo} pointerEvents="box-none">
        <View style={styles.painelTopo}>
          <View style={styles.linhaTituloTopo}>
            <View style={styles.areaTextoTitulo}>
              <Text style={styles.rotuloSecaoTopo}>LENDO AGORA</Text>
              <Text style={styles.tituloTopo} numberOfLines={2}>
                {livro.titulo}
              </Text>
              <View style={styles.linhaAutorTopo}>
                <Feather name="user" size={11} color="rgba(239,230,216,0.5)" />
                <Text style={styles.autorTopo} numberOfLines={1}>
                  {livro.autor || 'Autor desconhecido'}
                </Text>
              </View>
            </View>

            <Pressable onPress={alternarFavorito} hitSlop={10} style={styles.botaoFavorito}>
              <Feather
                name="heart"
                size={19}
                color={livro.favorito ? '#C9576A' : 'rgba(239,230,216,0.5)'}
                style={livro.favorito ? styles.iconeFavoritoPreenchido : undefined}
              />
            </Pressable>
          </View>

          <View style={styles.separadorTopo} />

          <View style={styles.linhaBadgesTopo}>
            <View style={styles.badgeNotaTopo}>
              <Feather name="star" size={13} color="#E3B23C" />
              <Text style={styles.textoBadgeNotaTopo}>{formatarNota(livro.nota)}</Text>
              <Text style={styles.textoBadgeNotaMaxTopo}>/10</Text>
            </View>

            {livro.genero && (
              <View style={styles.badgeGeneroTopo}>
                <Text style={styles.textoBadgeGeneroTopo}>{livro.genero}</Text>
              </View>
            )}

            <View style={styles.badgePaginasTopo}>
              <Feather name="file-text" size={11} color="rgba(239,230,216,0.6)" />
              <Text style={styles.textoBadgePaginasTopo}>{livro.numeroPaginas} pág.</Text>
            </View>
          </View>
        </View>
      </View>

      {/* ---- Painel inferior: progresso + ações ---- */}
      <View style={styles.containerBase} pointerEvents="box-none">
        <View style={styles.painelBase}>
          <View style={styles.blocoProgresso}>
            <View style={styles.linhaCabecalhoProgresso}>
              <Text style={styles.rotuloCabecalhoProgresso}>
                {temProgresso ? `Página ${livro.paginaAtual} de ${livro.numeroPaginas}` : 'Ainda não iniciado'}
              </Text>
              <View style={styles.pillPercentual}>
                <Text style={styles.textoPillPercentual}>{percentualProgresso}%</Text>
              </View>
            </View>

            <View style={styles.trilhaBarraProgresso}>
              <View style={[styles.preenchimentoBarraProgresso, { width: `${Math.max(percentualProgresso, 3)}%` }]}>
                <View style={styles.pontaBarraProgresso} />
              </View>
            </View>
          </View>

          <View style={styles.linhaBotoes}>
            <Pressable style={styles.botaoIconeGrande} onPress={onGuardar}>
              <Feather name="archive" size={18} color="#EFE6D8" />
            </Pressable>

            <Pressable style={styles.botaoLerAgora} onPress={onLer}>
              <Feather name="book-open" size={16} color="#fff" />
              <Text style={styles.textoBotaoLerAgora}>Ler Agora</Text>
            </Pressable>

            <View style={styles.areaBotaoEditar}>
              <Pressable
                style={[styles.botaoIconeGrande, menuEdicaoAberto && styles.botaoIconeGrandeAtivo]}
                onPress={() => setMenuEdicaoAberto((atual) => !atual)}
              >
                <Feather name="edit-3" size={18} color="#EFE6D8" />
              </Pressable>

              {menuEdicaoAberto && (
                <View style={styles.menuEdicao}>
                  <Pressable style={styles.itemMenuEdicao} onPress={abrirEdicaoLombada}>
                    <Feather name="layout" size={15} color="#EFE6D8" />
                    <Text style={styles.textoItemMenuEdicao}>Editar lombada</Text>
                  </Pressable>
                  <View style={styles.separadorMenuEdicao} />
                  <Pressable style={styles.itemMenuEdicao} onPress={abrirEdicaoInfo}>
                    <Feather name="type" size={15} color="#EFE6D8" />
                    <Text style={styles.textoItemMenuEdicao}>Editar informações</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        </View>
      </View>

      <ModalEdicaoInfoLivro
        livro={livro}
        visivel={modalInfoAberto}
        onFechar={() => setModalInfoAberto(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  // ---- Topo ----
  containerTopo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'stretch',
  },
  painelTopo: {
    marginTop: 54,
    marginHorizontal: 16,
    backgroundColor: 'rgba(18,13,8,0.88)',
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  linhaTituloTopo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  areaTextoTitulo: {
    flex: 1,
  },
  rotuloSecaoTopo: {
    color: '#8FAF87',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 4,
  },
  tituloTopo: {
    color: '#EFE6D8',
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 25,
  },
  linhaAutorTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  autorTopo: {
    color: 'rgba(239,230,216,0.6)',
    fontSize: 13,
  },
  botaoFavorito: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  iconeFavoritoPreenchido: {
    opacity: 1,
  },
  separadorTopo: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginTop: 14,
    marginBottom: 12,
  },
  linhaBadgesTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  badgeNotaTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(227,178,60,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  textoBadgeNotaTopo: {
    color: '#E3B23C',
    fontSize: 12,
    fontWeight: '700',
  },
  textoBadgeNotaMaxTopo: {
    color: 'rgba(227,178,60,0.6)',
    fontSize: 10,
    fontWeight: '600',
  },
  badgeGeneroTopo: {
    backgroundColor: 'rgba(74,124,89,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  textoBadgeGeneroTopo: {
    color: '#9BC493',
    fontSize: 11,
    fontWeight: '700',
  },
  badgePaginasTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  textoBadgePaginasTopo: {
    color: 'rgba(239,230,216,0.6)',
    fontSize: 11,
    fontWeight: '600',
  },

  // ---- Base ----
  containerBase: {
    position: 'absolute',
    bottom: ESPACO_RESERVADO_NAVBAR,
    left: 0,
    right: 0,
    alignItems: 'stretch',
  },
  painelBase: {
    marginHorizontal: 16,
    backgroundColor: 'rgba(18,13,8,0.96)',
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  blocoProgresso: {
    marginBottom: 16,
  },
  linhaCabecalhoProgresso: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  rotuloCabecalhoProgresso: {
    color: 'rgba(239,230,216,0.65)',
    fontSize: 12,
    fontWeight: '600',
  },
  pillPercentual: {
    backgroundColor: 'rgba(74,124,89,0.25)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  textoPillPercentual: {
    color: '#8FB893',
    fontSize: 11,
    fontWeight: '700',
  },
  trilhaBarraProgresso: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'visible',
  },
  preenchimentoBarraProgresso: {
    height: '100%',
    backgroundColor: '#4A7C59',
    borderRadius: 4,
    justifyContent: 'center',
  },
  pontaBarraProgresso: {
    position: 'absolute',
    right: -4,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#8FB893',
    borderWidth: 2,
    borderColor: '#1a1310',
  },
  linhaBotoes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  botaoIconeGrande: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoIconeGrandeAtivo: {
    backgroundColor: '#4A7C59',
  },
  botaoLerAgora: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#4A7C59',
  },
  textoBotaoLerAgora: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  areaBotaoEditar: {
    position: 'relative',
  },
  menuEdicao: {
    position: 'absolute',
    bottom: 56,
    right: 0,
    backgroundColor: 'rgba(28,20,13,0.98)',
    borderRadius: 14,
    paddingVertical: 6,
    minWidth: 180,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  itemMenuEdicao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  textoItemMenuEdicao: {
    color: '#EFE6D8',
    fontSize: 13,
    fontWeight: '600',
  },
  separadorMenuEdicao: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginHorizontal: 8,
  },
});