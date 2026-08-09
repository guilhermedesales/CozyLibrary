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

  function tratarLayout(evento: LayoutChangeEvent) {
    const novaLargura = evento.nativeEvent.layout.width;
    larguraRef.current = novaLargura;
    setLargura(novaLargura);
  }

  function valorPelaPosicaoX(x: number) {
    const proporcao = clamp(x / larguraRef.current, 0, 1);
    return BRILHO_MINIMO + proporcao * (BRILHO_MAXIMO - BRILHO_MINIMO);
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evento) => {
        onAlterar(valorPelaPosicaoX(evento.nativeEvent.locationX));
      },
      onPanResponderMove: (evento) => {
        onAlterar(valorPelaPosicaoX(evento.nativeEvent.locationX));
      },
    })
  ).current;

  const proporcaoAtual = clamp((valor - BRILHO_MINIMO) / (BRILHO_MAXIMO - BRILHO_MINIMO), 0, 1);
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