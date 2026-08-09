import React, { useRef, useState } from 'react';
import { View, StyleSheet, PanResponder, LayoutChangeEvent } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { BRILHO_MINIMO, BRILHO_MAXIMO } from '@/constants/temasLeitura';

interface SliderBrilhoProps {
  valor: number;
  onAlterar: (valor: number) => void;
  corDestaque?: string;
  corIcone?: string;
}

const RAIO_ALCA = 11;

function clamp(v: number, min: number, max: number) {
  return Math.min(Math.max(v, min), max);
}

export function SliderBrilho({
  valor,
  onAlterar,
  corDestaque = '#E3B23C',
  corIcone = 'rgba(0,0,0,0.5)',
}: SliderBrilhoProps) {
  const [largura, setLargura] = useState(0);
  const larguraRef = useRef(0);

  // Enquanto o dedo está na tela, só isso muda — nada é enviado pro
  // store nem pra WebView (só no soltar, ver onPanResponderRelease).
  const [valorArrastando, setValorArrastando] = useState<number | null>(null);

  // IMPORTANTE: no início do gesto (onPanResponderGrant), a
  // proporção de partida vem do valor ATUAL já conhecido (a prop
  // `valor`) — NUNCA da posição absoluta do toque na tela via
  // `measure()`/`pageX`. `measure()` é assíncrono e pode retornar uma
  // posição desatualizada (especialmente logo depois que a view
  // aparece, como dentro de uma aba recém-trocada), fazendo a
  // proporção inicial vir cravada em 0 ou 1 sem relação com o toque
  // real — o slider parecia só "pular" em certos pontos. Usando o
  // valor já conhecido como ponto de partida e só o delta do gesto
  // (`gestureState.dx`) pra mover a partir dali, o resultado é
  // sempre contínuo e nunca depende de medir a posição na tela.
  const proporcaoInicioGestoRef = useRef(0);

  function tratarLayout(evento: LayoutChangeEvent) {
    const novaLargura = evento.nativeEvent.layout.width;
    larguraRef.current = novaLargura;
    setLargura(novaLargura);
  }

  function proporcaoDoValor(v: number) {
    return clamp((v - BRILHO_MINIMO) / (BRILHO_MAXIMO - BRILHO_MINIMO), 0, 1);
  }

  function valorPelaProporcao(proporcao: number) {
    return BRILHO_MINIMO + proporcao * (BRILHO_MAXIMO - BRILHO_MINIMO);
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Crítico: sem isso, o ScrollView pai (a tela de Aparência é
      // rolável) pode "roubar" o gesto no meio do arrasto assim que
      // detecta um movimento vertical mínimo.
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        const proporcaoInicial = proporcaoDoValor(valor);
        proporcaoInicioGestoRef.current = proporcaoInicial;
        setValorArrastando(valorPelaProporcao(proporcaoInicial));
      },
      onPanResponderMove: (_evento, gestureState) => {
        const deltaProporcao = gestureState.dx / (larguraRef.current || 1);
        const proporcao = clamp(proporcaoInicioGestoRef.current + deltaProporcao, 0, 1);
        setValorArrastando(valorPelaProporcao(proporcao));
      },
      onPanResponderRelease: (_evento, gestureState) => {
        const deltaProporcao = gestureState.dx / (larguraRef.current || 1);
        const proporcaoFinal = clamp(proporcaoInicioGestoRef.current + deltaProporcao, 0, 1);
        setValorArrastando(null);
        onAlterar(valorPelaProporcao(proporcaoFinal));
      },
      onPanResponderTerminate: () => {
        setValorArrastando(null);
      },
    })
  ).current;

  const valorExibido = valorArrastando ?? valor;
  const proporcaoAtual = proporcaoDoValor(valorExibido);
  const posicaoAlcaX = proporcaoAtual * largura;

  return (
    <View style={styles.linha}>
      <Feather name="sun" size={13} color={corIcone} />
      <View style={styles.trilhaContainer} onLayout={tratarLayout} {...panResponder.panHandlers}>
        <View style={styles.trilha}>
          <View style={[styles.preenchimento, { width: posicaoAlcaX, backgroundColor: corDestaque }]} />
        </View>
        <View
          style={[
            styles.alca,
            { borderColor: corDestaque },
            { left: clamp(posicaoAlcaX - RAIO_ALCA, -RAIO_ALCA, largura - RAIO_ALCA) },
          ]}
        />
      </View>
      <Feather name="sun" size={18} color={corIcone} />
    </View>
  );
}

const styles = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  trilhaContainer: {
    flex: 1,
    height: 30,
    justifyContent: 'center',
  },
  trilha: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(128,128,128,0.25)',
    overflow: 'hidden',
  },
  preenchimento: {
    height: '100%',
    borderRadius: 3,
  },
  alca: {
    position: 'absolute',
    width: RAIO_ALCA * 2,
    height: RAIO_ALCA * 2,
    borderRadius: RAIO_ALCA,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
  },
});