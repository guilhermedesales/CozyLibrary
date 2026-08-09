import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, PanResponder, LayoutChangeEvent, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';

interface Capitulo {
  titulo: string;
  pagina: number;
}

interface BarraProgressoPaginasProps {
  paginaAtual: number;
  totalPaginas: number;
  onSelecionarPagina: (pagina: number) => void;
  onInicioArrasto: () => void;
  corDestaque: string;
  corTexto: string;
  capitulos?: Capitulo[];
}

const RAIO_ALCA = 10;

function clamp(v: number, min: number, max: number) {
  return Math.min(Math.max(v, min), max);
}

export function BarraProgressoPaginas({
  paginaAtual,
  totalPaginas,
  onSelecionarPagina,
  onInicioArrasto,
  corDestaque,
  corTexto,
  capitulos = [],
}: BarraProgressoPaginasProps) {
  const [largura, setLargura] = useState(0);
  const larguraRef = useRef(0);
  const [proporcaoArrastando, setProporcaoArrastando] = useState<number | null>(null);

  // IMPORTANTE: no início do gesto (onPanResponderGrant), a
  // proporção de partida vem da PÁGINA ATUAL já conhecida — NUNCA da
  // posição absoluta do toque na tela via `measure()`/`pageX`.
  // `measure()` é assíncrono e pode voltar desatualizado (ex: logo
  // depois que o painel aparece), fazendo a proporção inicial vir
  // errada e o slider "teleportar". Usando a página atual como ponto
  // de partida e só o delta do gesto (`gestureState.dx`) a partir
  // dali, o resultado nunca depende de medir a posição na tela.
  const proporcaoInicioGestoRef = useRef(0);

  // Depois que o dedo solta, a página escolhida ainda não chegou de
  // volta via prop `paginaAtual` (isso depende de uma viagem
  // assíncrona até a WebView e volta). `paginaOtimista` guarda a
  // escolha do usuário e continua sendo exibida até `paginaAtual`
  // realmente alcançá-la — sem isso, o slider "pisca" de volta pro
  // valor antigo por um instante.
  const [paginaOtimista, setPaginaOtimista] = useState<number | null>(null);

  useEffect(() => {
    if (paginaOtimista !== null && paginaAtual === paginaOtimista) {
      setPaginaOtimista(null);
    }
  }, [paginaAtual, paginaOtimista]);

  function tratarLayout(evento: LayoutChangeEvent) {
    larguraRef.current = evento.nativeEvent.layout.width;
    setLargura(evento.nativeEvent.layout.width);
  }

  function proporcaoDaPagina(pagina: number) {
    return totalPaginas > 1 ? clamp((pagina - 1) / (totalPaginas - 1), 0, 1) : 0;
  }

  function paginaPelaProporcao(proporcao: number) {
    return clamp(Math.round(proporcao * (totalPaginas - 1)) + 1, 1, totalPaginas);
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Impede que outro componente "roube" o gesto no meio do
      // arrasto.
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        onInicioArrasto();
        const proporcaoInicial = proporcaoDaPagina(paginaOtimista ?? paginaAtual);
        proporcaoInicioGestoRef.current = proporcaoInicial;
        setProporcaoArrastando(proporcaoInicial);
      },
      onPanResponderMove: (_evento, gestureState) => {
        const deltaProporcao = gestureState.dx / (larguraRef.current || 1);
        setProporcaoArrastando(clamp(proporcaoInicioGestoRef.current + deltaProporcao, 0, 1));
      },
      onPanResponderRelease: (_evento, gestureState) => {
        const deltaProporcao = gestureState.dx / (larguraRef.current || 1);
        const proporcaoFinal = clamp(proporcaoInicioGestoRef.current + deltaProporcao, 0, 1);
        const paginaFinal = paginaPelaProporcao(proporcaoFinal);
        setPaginaOtimista(paginaFinal);
        onSelecionarPagina(paginaFinal);
        setProporcaoArrastando(null);
      },
      onPanResponderTerminate: () => {
        setProporcaoArrastando(null);
      },
    })
  ).current;

  const paginaBase = paginaOtimista ?? paginaAtual;
  const proporcaoExibida = proporcaoArrastando ?? proporcaoDaPagina(paginaBase);
  const posicaoAlcaX = proporcaoExibida * largura;
  const paginaExibida = proporcaoArrastando !== null ? paginaPelaProporcao(proporcaoArrastando) : paginaBase;

  const proximoCapitulo = capitulos.find((c) => c.pagina > paginaExibida);
  const paginasAteProximo = proximoCapitulo ? proximoCapitulo.pagina - paginaExibida : null;

  return (
    <View style={styles.container}>
      <Text style={[styles.rotuloPagina, { color: corTexto }]}>
        Página {paginaExibida} de {totalPaginas}
      </Text>

      {proximoCapitulo && paginasAteProximo !== null && (
        <Text style={[styles.rotuloProximoCapitulo, { color: corTexto + '90' }]} numberOfLines={1}>
          {paginasAteProximo} pág. até "{proximoCapitulo.titulo}"
        </Text>
      )}

      <View style={styles.linhaSlider}>
        <Pressable
          hitSlop={8}
          onPress={() => {
            const alvo = clamp(paginaBase - 1, 1, totalPaginas);
            setPaginaOtimista(alvo);
            onSelecionarPagina(alvo);
          }}
        >
          <Feather name="chevron-left" size={18} color={corTexto} />
        </Pressable>

        <View style={styles.trilhaContainer} onLayout={tratarLayout} {...panResponder.panHandlers}>
          <View style={[styles.trilha, { backgroundColor: corTexto + '25' }]}>
            <View style={[styles.preenchimento, { width: posicaoAlcaX, backgroundColor: corDestaque }]} />
          </View>

          {totalPaginas > 1 &&
            capitulos.map((capitulo, i) => {
              const proporcaoMarcador = (capitulo.pagina - 1) / (totalPaginas - 1);
              return (
                <View
                  key={i}
                  pointerEvents="none"
                  style={[
                    styles.marcadorCapitulo,
                    { left: proporcaoMarcador * largura - 1, backgroundColor: corTexto + '60' },
                  ]}
                />
              );
            })}

          <View
            style={[
              styles.alca,
              { borderColor: corDestaque },
              { left: clamp(posicaoAlcaX - RAIO_ALCA, -RAIO_ALCA, largura - RAIO_ALCA) },
            ]}
          />
        </View>

        <Pressable
          hitSlop={8}
          onPress={() => {
            const alvo = clamp(paginaBase + 1, 1, totalPaginas);
            setPaginaOtimista(alvo);
            onSelecionarPagina(alvo);
          }}
        >
          <Feather name="chevron-right" size={18} color={corTexto} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  rotuloPagina: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  rotuloProximoCapitulo: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 4,
  },
  linhaSlider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  trilhaContainer: {
    flex: 1,
    height: 30,
    justifyContent: 'center',
  },
  trilha: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  preenchimento: {
    height: '100%',
    borderRadius: 3,
  },
  marcadorCapitulo: {
    position: 'absolute',
    width: 2,
    height: 10,
    borderRadius: 1,
    top: 10,
  },
  alca: {
    position: 'absolute',
    width: RAIO_ALCA * 2,
    height: RAIO_ALCA * 2,
    borderRadius: RAIO_ALCA,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    transform: [{ rotate: '45deg' }],
  },
});