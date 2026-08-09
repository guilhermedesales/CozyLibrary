import React, { useRef, useState } from 'react';
import { View, StyleSheet, PanResponder, LayoutChangeEvent } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

interface SliderVelocidadeLeituraProps {
  // Proporção 0 (🐢 mais devagar) a 1 (🐇 mais rápido). A conversão
  // pra segundos/px-por-segundo é responsabilidade de quem usa este
  // componente — ver PainelInferiorLeitura.
  valor: number;
  onAlterar: (valor: number) => void;
  corDestaque?: string;
  corIcone?: string;
}

const RAIO_ALCA = 11;

function clamp(v: number, min: number, max: number) {
  return Math.min(Math.max(v, min), max);
}

export function SliderVelocidadeLeitura({
  valor,
  onAlterar,
  corDestaque = '#E3B23C',
  corIcone = 'rgba(0,0,0,0.5)',
}: SliderVelocidadeLeituraProps) {
  const [largura, setLargura] = useState(0);
  const larguraRef = useRef(0);

  // Enquanto o dedo está na tela, só isso muda — nada é enviado pro
  // store até soltar (ver onPanResponderRelease).
  const [valorArrastando, setValorArrastando] = useState<number | null>(null);

  // IMPORTANTE: no início do gesto (onPanResponderGrant), a
  // proporção de partida vem do valor ATUAL já conhecido (a prop
  // `valor`) — NUNCA da posição absoluta do toque na tela. A
  // abordagem antiga (calcular a partir de `pageX` menos a posição
  // absoluta da trilha via `measure()`) é frágil: `measure()` é
  // assíncrono e, dentro de abas condicionais/ScrollView que acabam
  // de aparecer (como este painel), pode retornar uma posição
  // desatualizada — fazendo a proporção inicial vir cravada em 0 ou
  // 1 sem relação com o toque real. Isso causava o slider "só mudar
  // em certos pontos, com saltos grandes". Usando o valor já
  // conhecido como ponto de partida e só o delta do gesto
  // (`gestureState.dx`) pra mover a partir dali, o resultado é
  // sempre contínuo e nunca depende de medir a posição da tela.
  const proporcaoInicioGestoRef = useRef(0);

  function tratarLayout(evento: LayoutChangeEvent) {
    larguraRef.current = evento.nativeEvent.layout.width;
    setLargura(evento.nativeEvent.layout.width);
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        proporcaoInicioGestoRef.current = clamp(valor, 0, 1);
        setValorArrastando(clamp(valor, 0, 1));
      },
      onPanResponderMove: (_evento, gestureState) => {
        const deltaProporcao = gestureState.dx / (larguraRef.current || 1);
        setValorArrastando(clamp(proporcaoInicioGestoRef.current + deltaProporcao, 0, 1));
      },
      onPanResponderRelease: (_evento, gestureState) => {
        const deltaProporcao = gestureState.dx / (larguraRef.current || 1);
        const proporcaoFinal = clamp(proporcaoInicioGestoRef.current + deltaProporcao, 0, 1);
        setValorArrastando(null);
        onAlterar(proporcaoFinal);
      },
      onPanResponderTerminate: () => {
        setValorArrastando(null);
      },
    })
  ).current;

  const valorExibido = valorArrastando ?? valor;
  const posicaoAlcaX = clamp(valorExibido, 0, 1) * largura;

  return (
    <View style={styles.linha}>
      <MaterialCommunityIcons name="turtle" size={16} color={corIcone} />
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
      <MaterialCommunityIcons name="rabbit" size={20} color={corIcone} />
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