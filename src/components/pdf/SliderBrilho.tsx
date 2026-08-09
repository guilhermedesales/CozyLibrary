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

  // Referência à trilha e sua posição ABSOLUTA na tela (medida via
  // `measure()`). Usamos isso em vez de `locationX` do evento de
  // toque porque `locationX` é relativo ao subview que efetivamente
  // capturou o toque — e como a alça (bolinha) é uma View absoluta
  // sobreposta à trilha, um toque que "aterrissa" nela dá um
  // `locationX` relativo À ALÇA, não à trilha inteira, causando um
  // teleporte ocasional no início do arrasto. `pageX` (posição
  // absoluta do toque na tela) menos a posição absoluta da trilha é
  // imune a isso, não importa qual subview recebeu o toque.
  const trilhaRef = useRef<View>(null);
  const posicaoAbsolutaXRef = useRef(0);

  // Enquanto o dedo está na tela, só isso muda — nada é enviado pro
  // store nem pra WebView (só no soltar, ver onPanResponderRelease).
  const [valorArrastando, setValorArrastando] = useState<number | null>(null);

  // Proporção (0–1) de onde o dedo tocou quando o gesto começou.
  // Nos eventos de "move" NÃO recalculamos a partir da posição do
  // toque de novo — usamos `gestureState.dx` (o delta acumulado desde
  // o início do gesto, calculado pelo próprio PanResponder de forma
  // estável) e somamos a este valor inicial.
  const proporcaoInicioGestoRef = useRef(0);

  function tratarLayout(evento: LayoutChangeEvent) {
    const novaLargura = evento.nativeEvent.layout.width;
    larguraRef.current = novaLargura;
    setLargura(novaLargura);
    // measure() dá a posição absoluta real da trilha na tela — sempre
    // atualizada de novo aqui porque a tela pode rotacionar/mudar de
    // layout (orientação retrato/paisagem) e a posição muda junto.
    trilhaRef.current?.measure((_x, _y, _largura, _altura, pageX) => {
      posicaoAbsolutaXRef.current = pageX;
    });
  }

  function proporcaoPelaPosicaoAbsolutaX(pageX: number) {
    return clamp((pageX - posicaoAbsolutaXRef.current) / larguraRef.current, 0, 1);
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
      // detecta um movimento vertical mínimo — e ao recuperar o
      // controle, o próximo evento reinicia a referência de posição,
      // parecendo um teleporte. Aqui garantimos que, uma vez que o
      // slider pegou o gesto, ele não solta.
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (evento) => {
        const proporcaoInicial = proporcaoPelaPosicaoAbsolutaX(evento.nativeEvent.pageX);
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
  const proporcaoAtual = clamp((valorExibido - BRILHO_MINIMO) / (BRILHO_MAXIMO - BRILHO_MINIMO), 0, 1);
  const posicaoAlcaX = proporcaoAtual * largura;

  return (
    <View style={styles.linha}>
      <Feather name="sun" size={13} color={corIcone} />
      <View
        ref={trilhaRef}
        style={styles.trilhaContainer}
        onLayout={tratarLayout}
        {...panResponder.panHandlers}
      >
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