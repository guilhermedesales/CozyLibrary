import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, ActivityIndicator, ScrollView, useWindowDimensions } from 'react-native';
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
//
// ESTRUTURA IMPORTANTE: o fundo escurecido (Pressable, fecha ao
// tocar) e a folha (View comum, sem Pressable) são IRMÃOS dentro de
// um container comum — a folha NÃO é filha do Pressable de fundo.
// Como a folha é renderizada por cima (depois, na ordem do JSX) e
// cobre fisicamente sua própria área, qualquer toque dentro dela é
// capturado por ela mesma e nunca chega ao Pressable de fundo por
// baixo — isso é hit-testing padrão do React Native, não depende de
// nenhum responder do sistema de gestos.
//
// Isso é o que permite o ScrollView interno funcionar sem nenhuma
// disputa: como a folha não é um Pressable/Touchable, não existe
// nenhum "Pressability" competindo pelo responder com o ScrollView —
// o scroll negocia o gesto livremente, sem ancestral algum tentando
// segurar o toque pra si.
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

  const { height: alturaTela } = useWindowDimensions();
  const alturaMaximaFolha = alturaTela * 0.7;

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
      <View style={styles.container}>
        {/* Fundo escurecido: SÓ ele é Pressable. Cobre a tela toda,
            mas fica ATRÁS da folha na ordem de toque, já que a folha
            é renderizada depois dele e sobrepõe fisicamente sua
            própria área. */}
        <Pressable style={styles.overlay} onPress={onFechar} />

        {/* Folha: View comum, SEM Pressable/onPress. Não precisa
            "bloquear" toque nenhum — ela já bloqueia naturalmente por
            estar visualmente em cima do overlay. */}
        <View
          style={[
            styles.folha,
            { backgroundColor: corFundo, height: alturaMaximaFolha },
          ]}
        >
          <View style={[styles.alca, { backgroundColor: corTexto + '25' }]} />

          <View style={styles.cabecalho}>
            <Text style={[styles.tituloPalavra, { color: corTexto }]} numberOfLines={2}>
              {normalizarSelecao(textoSelecionado)}
            </Text>
            <Pressable hitSlop={10} onPress={onFechar}>
              <Feather name="x" size={20} color={corTextoSecundario} />
            </Pressable>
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
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  folha: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    overflow: 'hidden',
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
    flex: 1,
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