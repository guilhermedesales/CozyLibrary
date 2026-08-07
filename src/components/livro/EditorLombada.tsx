import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Image,
  GestureResponderEvent,
} from 'react-native';
import { Livro, ConfiguracaoLombada, CamadaTexto } from '@/types/livro';
import {
  CORES_LOMBADA,
  LIMITE_POSICAO_TEXTO,
  PASSO_TAMANHO_FONTE,
  TAMANHO_FONTE_MINIMO,
  TAMANHO_FONTE_MAXIMO,
  TAMANHO_FONTE_PADRAO,
  MAXIMO_CAMADAS_TEXTO,
  PASSO_ROTACAO,
  ROTACAO_MINIMA,
  ROTACAO_MAXIMA,
  ROTACAO_PADRAO,
  PASSO_ESPACAMENTO_LETRAS,
  ESPACAMENTO_LETRAS_MINIMO,
  ESPACAMENTO_LETRAS_MAXIMO,
  FONTES_LOMBADA,
} from '@/constants/lombada';
import { GeradorLombada } from '@/components/pdf/GeradorLombada';
import { salvarImagemLombadaVersionada } from '@/utils/armazenamentoLivros';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';

interface EditorLombadaProps {
  livro: Livro;
  onConcluido: () => void;
  onCancelar: () => void;
}

// Proporção da prévia: replica a mesma proporção largura(fina) x altura
// que o GeradorLombada usa internamente (LARGURA_LOMBADA_PX=46 x altura
// da capa), pra que o toque na prévia mapeie 1:1 com a posição real.
const LARGURA_PREVIEW = 130;
const ALTURA_PREVIEW = 380;
const RAIO_MARCADOR = 9;
const DESLOCAMENTO_CLONE = 0.08;

function gerarIdCamada() {
  return `camada-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function criarCamadaPadrao(texto: string): CamadaTexto {
  return {
    id: gerarIdCamada(),
    texto,
    tamanho: TAMANHO_FONTE_PADRAO,
    posicaoX: 0,
    posicaoY: 0,
    rotacao: ROTACAO_PADRAO,
    fonte: 'sans-serif',
    espacamentoLetras: 0,
  };
}

// Preenche campos que podem faltar em configurações salvas antes dessa
// versão do editor (rotacao/fonte/espacamentoLetras não existiam).
// Espalha `c` primeiro e só cai no valor padrão via `??` quando o campo
// realmente não veio nos dados salvos — assim o TS não acha que é um
// bug de sobrescrita acidental.
function normalizarCamada(c: CamadaTexto): CamadaTexto {
  return {
    ...c,
    rotacao: c.rotacao ?? ROTACAO_PADRAO,
    fonte: c.fonte ?? 'sans-serif',
    espacamentoLetras: c.espacamentoLetras ?? 0,
  };
}

function clamp(valor: number, min: number, max: number) {
  return Math.min(Math.max(valor, min), max);
}

function normalizarAngulo(graus: number) {
  let normalizado = graus;
  while (normalizado > 180) normalizado -= 360;
  while (normalizado < -180) normalizado += 360;
  return normalizado;
}

export function EditorLombada({ livro, onConcluido, onCancelar }: EditorLombadaProps) {
  const salvarEdicaoLombada = useBibliotecaStore((s) => s.salvarEdicaoLombada);

  const [camadas, setCamadas] = useState<CamadaTexto[]>(
    livro.configuracaoLombada?.camadasTexto && livro.configuracaoLombada.camadasTexto.length > 0
      ? livro.configuracaoLombada.camadasTexto.map(normalizarCamada)
      : [criarCamadaPadrao(livro.titulo)]
  );
  const [corSolida, setCorSolida] = useState<string | undefined>(
    livro.configuracaoLombada?.corSolida
  );
  const [camadaAtivaId, setCamadaAtivaId] = useState<string | null>(camadas[0]?.id ?? null);
  const [salvando, setSalvando] = useState(false);

  // Preview ao vivo: gera de novo (debounced) toda vez que algo muda.
  const [versaoPreview, setVersaoPreview] = useState(0);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [gerandoPreview, setGerandoPreview] = useState(true);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setGerandoPreview(true);
      setVersaoPreview((v) => v + 1);
    }, 350);
    return () => clearTimeout(timeout);
  }, [camadas, corSolida]);

  function tratarPreviewConcluido(base64: string) {
    setPreviewUri(base64);
    setGerandoPreview(false);
  }

  function tratarPreviewErro(mensagem: string) {
    console.warn('Erro ao gerar preview da lombada:', mensagem);
    setGerandoPreview(false);
  }

  function adicionarCamada() {
    if (camadas.length >= MAXIMO_CAMADAS_TEXTO) return;
    const nova = criarCamadaPadrao('Novo texto');
    setCamadas((atual) => [...atual, nova]);
    setCamadaAtivaId(nova.id);
  }

  function duplicarCamada(id: string) {
    if (camadas.length >= MAXIMO_CAMADAS_TEXTO) return;
    const original = camadas.find((c) => c.id === id);
    if (!original) return;

    const copia: CamadaTexto = {
      ...original,
      id: gerarIdCamada(),
      // Desloca um pouco a cópia pra ela não ficar exatamente em cima
      // do original, escondida atrás dele.
      posicaoX: clamp(original.posicaoX + DESLOCAMENTO_CLONE, -LIMITE_POSICAO_TEXTO, LIMITE_POSICAO_TEXTO),
      posicaoY: clamp(original.posicaoY + DESLOCAMENTO_CLONE, -LIMITE_POSICAO_TEXTO, LIMITE_POSICAO_TEXTO),
    };

    setCamadas((atual) => {
      const indiceOriginal = atual.findIndex((c) => c.id === id);
      const novaLista = [...atual];
      novaLista.splice(indiceOriginal + 1, 0, copia);
      return novaLista;
    });
    setCamadaAtivaId(copia.id);
  }

  function removerCamada(id: string) {
    setCamadas((atual) => {
      const restante = atual.filter((c) => c.id !== id);
      if (camadaAtivaId === id) {
        setCamadaAtivaId(restante[0]?.id ?? null);
      }
      return restante;
    });
  }

  function atualizarCamada(id: string, alteracoes: Partial<CamadaTexto>) {
    setCamadas((atual) =>
      atual.map((c) => (c.id === id ? { ...c, ...alteracoes } : c))
    );
  }

  function alterarTamanho(id: string, direcao: 1 | -1) {
    const camada = camadas.find((c) => c.id === id);
    if (!camada) return;
    const novoTamanho = clamp(
      camada.tamanho + direcao * PASSO_TAMANHO_FONTE,
      TAMANHO_FONTE_MINIMO,
      TAMANHO_FONTE_MAXIMO
    );
    atualizarCamada(id, { tamanho: novoTamanho });
  }

  function girarCamada(id: string, direcao: 1 | -1) {
    const camada = camadas.find((c) => c.id === id);
    if (!camada) return;
    const novaRotacao = normalizarAngulo(
      clamp(camada.rotacao + direcao * PASSO_ROTACAO, ROTACAO_MINIMA, ROTACAO_MAXIMA)
    );
    atualizarCamada(id, { rotacao: novaRotacao });
  }

  function definirRotacaoPreset(id: string, graus: number) {
    atualizarCamada(id, { rotacao: graus });
  }

  function alterarEspacamento(id: string, direcao: 1 | -1) {
    const camada = camadas.find((c) => c.id === id);
    if (!camada) return;
    const novoEspacamento = clamp(
      camada.espacamentoLetras + direcao * PASSO_ESPACAMENTO_LETRAS,
      ESPACAMENTO_LETRAS_MINIMO,
      ESPACAMENTO_LETRAS_MAXIMO
    );
    atualizarCamada(id, { espacamentoLetras: novoEspacamento });
  }

  // Arrastar na prévia: converte a posição do toque (em pixels da caixa
  // de prévia) para coordenadas normalizadas -1..1, e move a camada
  // ativa. Precisa de uma camada selecionada; se nenhuma estiver
  // ativa, o toque na prévia não faz nada.
  function tratarToquePreview(evento: GestureResponderEvent) {
    if (!camadaAtivaId) return;
    const { locationX, locationY } = evento.nativeEvent;
    const xNorm = clamp((locationX / LARGURA_PREVIEW) * 2 - 1, -LIMITE_POSICAO_TEXTO, LIMITE_POSICAO_TEXTO);
    const yNorm = clamp((locationY / ALTURA_PREVIEW) * 2 - 1, -LIMITE_POSICAO_TEXTO, LIMITE_POSICAO_TEXTO);
    atualizarCamada(camadaAtivaId, { posicaoX: xNorm, posicaoY: yNorm });
  }

  function tratarSalvar() {
    setSalvando(true);
  }

  function tratarSalvamentoConcluido(base64Lombada: string) {
    (async () => {
      const novoCaminho = await salvarImagemLombadaVersionada(
        base64Lombada,
        livro.id,
        livro.caminhoImagemLombada
      );

      const configuracaoFinal: ConfiguracaoLombada = {
        camadasTexto: camadas,
        corSolida,
      };

      salvarEdicaoLombada(livro.id, configuracaoFinal, novoCaminho);
      setSalvando(false);
      onConcluido();
    })();
  }

  function tratarErroSalvamento(mensagem: string) {
    console.warn('Erro ao salvar lombada:', mensagem);
    setSalvando(false);
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.conteudoScroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.tituloTela}>Editar lombada</Text>

        <Text style={styles.rotuloPreview}>
          Prévia — toque na camada abaixo e depois arraste na imagem para posicionar
        </Text>
        <View
          style={styles.molduraPreview}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={tratarToquePreview}
          onResponderMove={tratarToquePreview}
        >
          {previewUri && (
            <Image source={{ uri: previewUri }} style={styles.imagemPreview} resizeMode="stretch" />
          )}
          {gerandoPreview && (
            <View style={styles.overlayCarregandoPreview}>
              <ActivityIndicator color="#EFE6D8" />
            </View>
          )}
          {camadas.map((camada) => {
            const esquerda = ((camada.posicaoX + 1) / 2) * LARGURA_PREVIEW - RAIO_MARCADOR;
            const topo = ((camada.posicaoY + 1) / 2) * ALTURA_PREVIEW - RAIO_MARCADOR;
            const ativa = camada.id === camadaAtivaId;
            return (
              <View
                key={camada.id}
                pointerEvents="none"
                style={[
                  styles.marcador,
                  ativa && styles.marcadorAtivo,
                  { left: esquerda, top: topo },
                ]}
              />
            );
          })}
        </View>

        {camadas.map((camada, index) => {
          const ativa = camada.id === camadaAtivaId;
          const limiteAtingido = camadas.length >= MAXIMO_CAMADAS_TEXTO;
          return (
            <Pressable
              key={camada.id}
              onPress={() => setCamadaAtivaId(camada.id)}
              style={[styles.blocoCamada, ativa && styles.blocoCamadaAtivo]}
            >
              <View style={styles.cabecalhoCamada}>
                <Text style={styles.rotuloCamada}>
                  {ativa ? '● ' : ''}Texto {index + 1}
                </Text>
                <View style={styles.linhaAcoesCabecalho}>
                  <Pressable
                    onPress={() => duplicarCamada(camada.id)}
                    disabled={limiteAtingido}
                    hitSlop={8}
                  >
                    <Text
                      style={[
                        styles.botaoDuplicar,
                        limiteAtingido && styles.botaoDesabilitado,
                      ]}
                    >
                      Duplicar
                    </Text>
                  </Pressable>
                  {camadas.length > 1 && (
                    <Pressable onPress={() => removerCamada(camada.id)} hitSlop={8}>
                      <Text style={styles.botaoRemover}>Remover</Text>
                    </Pressable>
                  )}
                </View>
              </View>

              <TextInput
                style={styles.input}
                value={camada.texto}
                onChangeText={(texto) => atualizarCamada(camada.id, { texto })}
                onFocus={() => setCamadaAtivaId(camada.id)}
                placeholder="Digite o texto"
                placeholderTextColor="rgba(239,230,216,0.4)"
                maxLength={40}
              />

              <View style={styles.linhaBotoesDuplos}>
                <View style={styles.grupoBotoes}>
                  <Text style={styles.rotuloPequeno}>Tamanho</Text>
                  <View style={styles.linhaBotoes}>
                    <Pressable style={styles.botaoAjuste} onPress={() => alterarTamanho(camada.id, -1)}>
                      <Text style={styles.textoBotaoAjuste}>A-</Text>
                    </Pressable>
                    <Pressable style={styles.botaoAjuste} onPress={() => alterarTamanho(camada.id, 1)}>
                      <Text style={styles.textoBotaoAjuste}>A+</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.grupoBotoes}>
                  <Text style={styles.rotuloPequeno}>Espaçamento</Text>
                  <View style={styles.linhaBotoes}>
                    <Pressable style={styles.botaoAjuste} onPress={() => alterarEspacamento(camada.id, -1)}>
                      <Text style={styles.textoBotaoAjuste}>−</Text>
                    </Pressable>
                    <Pressable style={styles.botaoAjuste} onPress={() => alterarEspacamento(camada.id, 1)}>
                      <Text style={styles.textoBotaoAjuste}>+</Text>
                    </Pressable>
                  </View>
                </View>
              </View>

              <Text style={styles.rotuloPequeno}>Rotação ({Math.round(camada.rotacao)}°)</Text>
              <View style={styles.linhaBotoesDuplos}>
                <View style={styles.linhaBotoes}>
                  <Pressable style={styles.botaoAjuste} onPress={() => girarCamada(camada.id, -1)}>
                    <Text style={styles.textoBotaoAjuste}>↺</Text>
                  </Pressable>
                  <Pressable style={styles.botaoAjuste} onPress={() => girarCamada(camada.id, 1)}>
                    <Text style={styles.textoBotaoAjuste}>↻</Text>
                  </Pressable>
                </View>
                <View style={styles.linhaBotoes}>
                  <Pressable
                    style={styles.botaoAjuste}
                    onPress={() => definirRotacaoPreset(camada.id, -90)}
                  >
                    <Text style={styles.textoBotaoAjusteMini}>Vertical</Text>
                  </Pressable>
                  <Pressable
                    style={styles.botaoAjuste}
                    onPress={() => definirRotacaoPreset(camada.id, 0)}
                  >
                    <Text style={styles.textoBotaoAjusteMini}>Em pé</Text>
                  </Pressable>
                </View>
              </View>

              <Text style={styles.rotuloPequeno}>Fonte</Text>
              <View style={styles.linhaFontes}>
                {Object.entries(FONTES_LOMBADA).map(([chave, rotulo]) => (
                  <Pressable
                    key={chave}
                    style={[
                      styles.botaoFonte,
                      camada.fonte === chave && styles.botaoFonteSelecionado,
                    ]}
                    onPress={() => atualizarCamada(camada.id, { fonte: chave as CamadaTexto['fonte'] })}
                  >
                    <Text style={[styles.textoBotaoFonte, { fontFamily: chave }]}>{rotulo}</Text>
                  </Pressable>
                ))}
              </View>

              <Pressable
                style={styles.botaoCentralizar}
                onPress={() => atualizarCamada(camada.id, { posicaoX: 0, posicaoY: 0 })}
              >
                <Text style={styles.textoBotaoAjusteMini}>Centralizar posição</Text>
              </Pressable>
            </Pressable>
          );
        })}

        {camadas.length < MAXIMO_CAMADAS_TEXTO && (
          <Pressable style={styles.botaoAdicionarTexto} onPress={adicionarCamada}>
            <Text style={styles.textoBotaoAdicionarTexto}>+ Adicionar texto</Text>
          </Pressable>
        )}

        <Text style={styles.rotulo}>Cor da lombada</Text>
        <View style={styles.linhaCores}>
          <Pressable
            style={[styles.opcaoCapa, !corSolida && styles.opcaoCapaSelecionada]}
            onPress={() => setCorSolida(undefined)}
          >
            <Text style={styles.textoOpcaoCapa}>Cor da capa</Text>
          </Pressable>
          {Object.entries(CORES_LOMBADA).map(([nome, hex]) => (
            <Pressable
              key={nome}
              style={[
                styles.swatch,
                { backgroundColor: hex },
                corSolida === hex && styles.swatchSelecionado,
              ]}
              onPress={() => setCorSolida(hex)}
            />
          ))}
        </View>
      </ScrollView>

      <View style={styles.rodape}>
        <Pressable style={styles.botaoCancelar} onPress={onCancelar} disabled={salvando}>
          <Text style={styles.textoBotaoCancelar}>Cancelar</Text>
        </Pressable>
        <Pressable style={styles.botaoSalvar} onPress={tratarSalvar} disabled={salvando}>
          {salvando ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.textoBotaoSalvar}>Salvar</Text>
          )}
        </Pressable>
      </View>

      {/* Gerador "invisível" para o preview ao vivo — roda a cada mudança */}
      <GeradorLombada
        key={`preview-${versaoPreview}`}
        caminhoImagemCapa={livro.caminhoImagemCapa}
        camadasTexto={camadas}
        corSolida={corSolida}
        onConcluido={tratarPreviewConcluido}
        onErro={tratarPreviewErro}
      />

      {/* Gerador para o salvamento final — só monta quando "Salvar" é clicado */}
      {salvando && (
        <GeradorLombada
          key="salvar"
          caminhoImagemCapa={livro.caminhoImagemCapa}
          camadasTexto={camadas}
          corSolida={corSolida}
          onConcluido={tratarSalvamentoConcluido}
          onErro={tratarErroSalvamento}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1310',
  },
  conteudoScroll: {
    padding: 20,
    paddingTop: 50,
    paddingBottom: 20,
  },
  tituloTela: {
    color: '#EFE6D8',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 16,
  },
  rotuloPreview: {
    color: 'rgba(239,230,216,0.6)',
    fontSize: 12,
    marginBottom: 10,
  },
  molduraPreview: {
    width: LARGURA_PREVIEW,
    height: ALTURA_PREVIEW,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
    alignSelf: 'center',
    marginBottom: 24,
  },
  imagemPreview: {
    width: '100%',
    height: '100%',
  },
  overlayCarregandoPreview: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  marcador: {
    position: 'absolute',
    width: RAIO_MARCADOR * 2,
    height: RAIO_MARCADOR * 2,
    borderRadius: RAIO_MARCADOR,
    borderWidth: 2,
    borderColor: 'rgba(239,230,216,0.5)',
    backgroundColor: 'rgba(239,230,216,0.15)',
  },
  marcadorAtivo: {
    borderColor: '#4A7C59',
    backgroundColor: 'rgba(74,124,89,0.35)',
  },
  blocoCamada: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  blocoCamadaAtivo: {
    borderColor: '#4A7C59',
  },
  cabecalhoCamada: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  rotuloCamada: {
    color: 'rgba(239,230,216,0.7)',
    fontSize: 12,
    fontWeight: '700',
  },
  linhaAcoesCabecalho: {
    flexDirection: 'row',
    gap: 14,
  },
  botaoDuplicar: {
    color: '#8FB4D9',
    fontSize: 12,
    fontWeight: '600',
  },
  botaoDesabilitado: {
    opacity: 0.35,
  },
  botaoRemover: {
    color: '#C97B6A',
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#EFE6D8',
    fontSize: 15,
    marginBottom: 10,
  },
  linhaBotoesDuplos: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 10,
  },
  grupoBotoes: {
    flex: 1,
  },
  rotuloPequeno: {
    color: 'rgba(239,230,216,0.5)',
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
  },
  linhaBotoes: {
    flexDirection: 'row',
    gap: 8,
    flex: 1,
  },
  botaoAjuste: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  textoBotaoAjuste: {
    color: '#EFE6D8',
    fontSize: 13,
    fontWeight: '700',
  },
  textoBotaoAjusteMini: {
    color: '#EFE6D8',
    fontSize: 11,
    fontWeight: '600',
  },
  botaoCentralizar: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    marginTop: 2,
  },
  linhaFontes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  botaoFonte: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  botaoFonteSelecionado: {
    borderColor: '#4A7C59',
    backgroundColor: 'rgba(74,124,89,0.2)',
  },
  textoBotaoFonte: {
    color: '#EFE6D8',
    fontSize: 12,
  },
  botaoAdicionarTexto: {
    borderWidth: 1,
    borderColor: 'rgba(239,230,216,0.3)',
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 20,
  },
  textoBotaoAdicionarTexto: {
    color: 'rgba(239,230,216,0.8)',
    fontSize: 13,
    fontWeight: '600',
  },
  rotulo: {
    color: 'rgba(239,230,216,0.7)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 8,
  },
  linhaCores: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center',
  },
  opcaoCapa: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  opcaoCapaSelecionada: {
    borderColor: '#EFE6D8',
  },
  textoOpcaoCapa: {
    color: '#EFE6D8',
    fontSize: 13,
    fontWeight: '600',
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchSelecionado: {
    borderColor: '#EFE6D8',
  },
  rodape: {
    flexDirection: 'row',
    gap: 12,
    padding: 20,
    paddingBottom: 30,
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