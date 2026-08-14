import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, ActivityIndicator, ScrollView, PanResponder, Animated } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  consultarDicionario,
  normalizarSelecao,
  ehPalavraUnica,
  PalavraNaoEncontradaError,
  ErroConsultaDicionarioError,
} from '@/services/dictionary/dictionaryService';
import { EstadoConsultaDicionario } from '@/services/dictionary/dictionaryTypes';

interface DicionarioSheetProps {
  visivel: boolean;
  // Texto bruto selecionado no PDF — a normalização e a decisão de
  // "é palavra única?" acontecem AQUI dentro, o chamador não precisa
  // se preocupar com isso.
  textoSelecionado: string;
  corFundo: string;
  corTexto: string;
  corTextoSecundario: string;
  corDestaque: string;
  onFechar: () => void;
}

// Painel de consulta ao dicionário. Reaproveita a MESMA seleção de
// texto que já alimenta destaque/nota (textoSelecionado vem de
// `selecaoAtual` na tela de leitura) — não existe um segundo sistema
// de captura de seleção aqui.
export function DicionarioSheet({
  visivel,
  textoSelecionado,
  corFundo,
  corTexto,
  corTextoSecundario,
  corDestaque,
  onFechar,
}: DicionarioSheetProps) {
  const [estado, setEstado] = useState<EstadoConsultaDicionario>({ tipo: 'idle' });
  const abortControllerRef = useRef<AbortController | null>(null);

  // Posição vertical da folha, usada só pro gesto de arrastar pra
  // fechar. Sempre volta a 0 quando o sheet reabre.
  const posicaoY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visivel) posicaoY.setValue(0);
  }, [visivel]);

  // PanResponder aplicado SÓ na alça e no cabeçalho (não no
  // ScrollView do meio, pra não brigar com o scroll do conteúdo).
  // Arrasta pra baixo acompanha o dedo; solta com pouco arraste volta
  // pro lugar; solta com arraste suficiente (ou velocidade alta)
  // fecha o sheet.
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_evento, gesto) => Math.abs(gesto.dy) > 4,
      onPanResponderMove: (_evento, gesto) => {
        if (gesto.dy > 0) posicaoY.setValue(gesto.dy);
      },
      onPanResponderRelease: (_evento, gesto) => {
        const ULTRAPASSOU_LIMIAR = gesto.dy > 100 || gesto.vy > 0.8;
        if (ULTRAPASSOU_LIMIAR) {
          Animated.timing(posicaoY, {
            toValue: 600,
            duration: 180,
            useNativeDriver: true,
          }).start(() => {
            posicaoY.setValue(0);
            onFechar();
          });
        } else {
          Animated.spring(posicaoY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
        }
      },
    })
  ).current;

  // Dispara a consulta sempre que o sheet abre com um texto novo.
  // Cancela qualquer consulta anterior ainda em voo antes de começar
  // uma nova — evita a race condition da seção 25 (resultado antigo
  // sobrescrevendo o novo).
  useEffect(() => {
    if (!visivel) return;

    const palavraNormalizada = normalizarSelecao(textoSelecionado);

    if (!ehPalavraUnica(palavraNormalizada)) {
      setEstado({ tipo: 'naoSuportado' });
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setEstado({ tipo: 'carregando' });

    consultarDicionario(palavraNormalizada, 'pt-BR', controller.signal)
      .then((resultado) => {
        if (controller.signal.aborted) return;
        setEstado({ tipo: 'sucesso', resultado });
      })
      .catch((erro) => {
        if (controller.signal.aborted) return;
        if (erro instanceof PalavraNaoEncontradaError) {
          setEstado({ tipo: 'naoEncontrado', palavra: palavraNormalizada });
        } else if (erro instanceof ErroConsultaDicionarioError) {
          setEstado({ tipo: 'erro', mensagem: erro.message });
        } else {
          setEstado({ tipo: 'erro', mensagem: 'Não foi possível consultar o dicionário.' });
        }
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visivel, textoSelecionado]);

  function tentarNovamente() {
    const palavraNormalizada = normalizarSelecao(textoSelecionado);
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setEstado({ tipo: 'carregando' });
    consultarDicionario(palavraNormalizada, 'pt-BR', controller.signal)
      .then((resultado) => {
        if (controller.signal.aborted) return;
        setEstado({ tipo: 'sucesso', resultado });
      })
      .catch((erro) => {
        if (controller.signal.aborted) return;
        if (erro instanceof PalavraNaoEncontradaError) {
          setEstado({ tipo: 'naoEncontrado', palavra: palavraNormalizada });
        } else {
          setEstado({ tipo: 'erro', mensagem: 'Não foi possível consultar o dicionário.' });
        }
      });
  }

  return (
    <Modal visible={visivel} transparent animationType="slide" onRequestClose={onFechar}>
      <Pressable style={styles.fundo} onPress={onFechar}>
        <Animated.View
          style={[
            styles.folha,
            { backgroundColor: corFundo, transform: [{ translateY: posicaoY }] },
          ]}
          onStartShouldSetResponder={() => true}
          onTouchEnd={(e) => e.stopPropagation()}
        >
          <View {...panResponder.panHandlers}>
            <View style={[styles.alca, { backgroundColor: corTexto + '25' }]} />

            <View style={styles.cabecalho}>
              <Text style={[styles.tituloPalavra, { color: corTexto }]} numberOfLines={2}>
                {normalizarSelecao(textoSelecionado)}
              </Text>
              <Pressable hitSlop={10} onPress={onFechar}>
                <Feather name="x" size={20} color={corTextoSecundario} />
              </Pressable>
            </View>
          </View>

          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
            {estado.tipo === 'carregando' && (
              <View style={styles.estadoCentralizado}>
                <ActivityIndicator color={corDestaque} />
                <Text style={[styles.textoEstado, { color: corTextoSecundario }]}>
                  Consultando...
                </Text>
              </View>
            )}

            {estado.tipo === 'naoSuportado' && (
              <View style={styles.estadoCentralizado}>
                <Feather name="type" size={22} color={corTextoSecundario} />
                <Text style={[styles.textoEstado, { color: corTextoSecundario }]}>
                  Selecione uma palavra para consultar no dicionário.
                </Text>
              </View>
            )}

            {estado.tipo === 'naoEncontrado' && (
              <View style={styles.estadoCentralizado}>
                <Feather name="search" size={22} color={corTextoSecundario} />
                <Text style={[styles.textoEstadoTitulo, { color: corTexto }]}>
                  Palavra não encontrada
                </Text>
                <Text style={[styles.textoEstado, { color: corTextoSecundario }]}>
                  Não encontramos uma definição para "{estado.palavra}".
                </Text>
              </View>
            )}

            {estado.tipo === 'erro' && (
              <View style={styles.estadoCentralizado}>
                <Feather name="wifi-off" size={22} color={corTextoSecundario} />
                <Text style={[styles.textoEstadoTitulo, { color: corTexto }]}>
                  Não foi possível consultar o dicionário
                </Text>
                <Text style={[styles.textoEstado, { color: corTextoSecundario }]}>
                  {estado.mensagem}
                </Text>
                <Pressable
                  style={[styles.botaoTentarNovamente, { backgroundColor: corDestaque }]}
                  onPress={tentarNovamente}
                >
                  <Text style={styles.textoBotaoTentarNovamente}>Tentar novamente</Text>
                </Pressable>
              </View>
            )}

            {estado.tipo === 'sucesso' && (
              <>
                {estado.resultado.fonetica && (
                  <Text style={[styles.fonetica, { color: corTextoSecundario }]}>
                    {estado.resultado.fonetica}
                  </Text>
                )}

                {estado.resultado.significados.map((significado, i) => (
                  <View key={i} style={styles.blocoSignificado}>
                    {significado.classeGramatical && (
                      <Text style={[styles.classeGramatical, { color: corDestaque }]}>
                        {significado.classeGramatical}
                      </Text>
                    )}

                    {significado.definicoes.map((def, j) => (
                      <View key={j} style={styles.blocoDefinicao}>
                        <Text style={[styles.textoDefinicao, { color: corTexto }]}>
                          {significado.definicoes.length > 1 ? `${j + 1}. ` : ''}
                          {def.definicao}
                        </Text>

                        {def.exemplo && (
                          <View style={styles.blocoExemplo}>
                            <Text style={[styles.rotuloSecundario, { color: corTextoSecundario }]}>
                              Exemplo
                            </Text>
                            <Text style={[styles.textoExemplo, { color: corTexto }]}>
                              "{def.exemplo}"
                            </Text>
                          </View>
                        )}

                        {def.sinonimos && def.sinonimos.length > 0 && (
                          <View style={styles.blocoExemplo}>
                            <Text style={[styles.rotuloSecundario, { color: corTextoSecundario }]}>
                              Sinônimos
                            </Text>
                            <Text style={[styles.textoSinonimos, { color: corTexto }]}>
                              {def.sinonimos.join(' · ')}
                            </Text>
                          </View>
                        )}
                      </View>
                    ))}
                  </View>
                ))}
                <View style={{ height: 12 }} />
              </>
            )}
          </ScrollView>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  folha: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '70%',
  },
  alca: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  tituloPalavra: {
    fontSize: 22,
    fontWeight: '800',
    flex: 1,
    marginRight: 12,
  },
  scroll: {
    marginTop: 8,
  },
  fonetica: {
    fontSize: 13,
    marginBottom: 14,
    fontStyle: 'italic',
  },
  blocoSignificado: {
    marginBottom: 16,
  },
  classeGramatical: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'lowercase',
    marginBottom: 8,
  },
  blocoDefinicao: {
    marginBottom: 12,
  },
  textoDefinicao: {
    fontSize: 15,
    lineHeight: 21,
  },
  blocoExemplo: {
    marginTop: 6,
  },
  rotuloSecundario: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  textoExemplo: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  textoSinonimos: {
    fontSize: 13,
  },
  estadoCentralizado: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 30,
    paddingHorizontal: 10,
  },
  textoEstadoTitulo: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 4,
  },
  textoEstado: {
    fontSize: 13,
    textAlign: 'center',
  },
  botaoTentarNovamente: {
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 16,
  },
  textoBotaoTentarNovamente: {
    color: '#1a1310',
    fontWeight: '700',
    fontSize: 13,
  },
});