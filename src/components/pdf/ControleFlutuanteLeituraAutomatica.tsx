import React, { useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, PanResponder, LayoutChangeEvent, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';

interface ControleFlutuanteLeituraAutomaticaProps {
  ativo: boolean;
  nivelVelocidade: number; // 1..totalNiveis
  totalNiveis: number;
  corFundo: string;
  corTexto: string;
  corDestaque: string;
  // Última posição commitada, guardada no componente PAI (TelaLeitura)
  // — esse componente é desmontado toda vez que o widget é escondido,
  // então qualquer posição que morasse só AQUI seria perdida a cada
  // esconde/mostra. `null` = ainda não há posição salva; o próprio
  // componente calcula um canto padrão nesse caso e avisa o pai via
  // `onMudarPosicao`.
  posicaoInicial: { x: number; y: number } | null;
  onMudarPosicao: (posicao: { x: number; y: number }) => void;
  onTogglePlayPause: () => void;
  onDiminuirVelocidade: () => void;
  onAumentarVelocidade: () => void;
  onFechar: () => void;
}

const MARGEM_BORDA_TELA = 12;
const TOPO_INICIAL_PADRAO = 110; // logo abaixo do botão de voltar

function clamp(v: number, min: number, max: number) {
  return Math.min(Math.max(v, min), max);
}

export function ControleFlutuanteLeituraAutomatica({
  ativo,
  nivelVelocidade,
  totalNiveis,
  corFundo,
  corTexto,
  corDestaque,
  posicaoInicial,
  onMudarPosicao,
  onTogglePlayPause,
  onDiminuirVelocidade,
  onAumentarVelocidade,
  onFechar,
}: ControleFlutuanteLeituraAutomaticaProps) {
  const { width: larguraTela, height: alturaTela } = useWindowDimensions();

  const tamanhoRef = useRef({ largura: 0, altura: 0 });
  const [tamanhoMedido, setTamanhoMedido] = useState(false);

  const [posicao, setPosicao] = useState(() => posicaoInicial);
  const posicaoRef = useRef(posicao ?? { x: 0, y: 0 });
  const posicaoInicioGestoRef = useRef({ x: 0, y: 0 });

  function tratarLayout(evento: LayoutChangeEvent) {
    const { width, height } = evento.nativeEvent.layout;
    tamanhoRef.current = { largura: width, altura: height };
    if (!tamanhoMedido) {
      setTamanhoMedido(true);
      if (posicao === null) {
        const xPadrao = clamp(
          larguraTela - width - MARGEM_BORDA_TELA,
          MARGEM_BORDA_TELA,
          larguraTela - width - MARGEM_BORDA_TELA,
        );
        const yPadrao = clamp(
          TOPO_INICIAL_PADRAO,
          MARGEM_BORDA_TELA,
          alturaTela - height - MARGEM_BORDA_TELA,
        );
        const padrao = { x: xPadrao, y: yPadrao };
        posicaoRef.current = padrao;
        setPosicao(padrao);
        onMudarPosicao(padrao);
      }
    }
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: (_evento, gestureState) =>
        Math.abs(gestureState.dx) > 2 || Math.abs(gestureState.dy) > 2,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        posicaoInicioGestoRef.current = posicaoRef.current;
      },
      onPanResponderMove: (_evento, gestureState) => {
        const { largura, altura } = tamanhoRef.current;
        const novaX = clamp(
          posicaoInicioGestoRef.current.x + gestureState.dx,
          MARGEM_BORDA_TELA,
          Math.max(MARGEM_BORDA_TELA, larguraTela - largura - MARGEM_BORDA_TELA),
        );
        const novaY = clamp(
          posicaoInicioGestoRef.current.y + gestureState.dy,
          MARGEM_BORDA_TELA,
          Math.max(MARGEM_BORDA_TELA, alturaTela - altura - MARGEM_BORDA_TELA),
        );
        posicaoRef.current = { x: novaX, y: novaY };
        setPosicao({ x: novaX, y: novaY });
      },
      onPanResponderRelease: () => {
        onMudarPosicao(posicaoRef.current);
      },
    })
  ).current;

  const podeDiminuir = nivelVelocidade > 1;
  const podeAumentar = nivelVelocidade < totalNiveis;

  return (
    <View
      onLayout={tratarLayout}
      style={[
        styles.container,
        { backgroundColor: corFundo, borderColor: corTexto + '22' },
        posicao
          ? { top: posicao.y, left: posicao.x }
          : { top: -9999, left: -9999 },
      ]}
    >
      <View style={styles.linhaTopo}>
        <View {...panResponder.panHandlers} style={styles.alcaArrasto} hitSlop={8}>
          <Feather name="move" size={13} color={corTexto + 'B0'} />
        </View>
        <Pressable style={styles.botaoFechar} onPress={onFechar} hitSlop={8}>
          <Feather name="x" size={13} color={corTexto + 'B0'} />
        </Pressable>
      </View>

      <Pressable
        style={[styles.botaoPlayPause, { backgroundColor: corDestaque }]}
        onPress={onTogglePlayPause}
        hitSlop={4}
      >
        <Feather name={ativo ? 'pause' : 'play'} size={20} color={corFundo} />
      </Pressable>

      <View style={styles.linhaVelocidade}>
        <Pressable
          style={[
            styles.botaoVelocidade,
            { borderColor: corTexto + '30' },
            !podeDiminuir && styles.botaoVelocidadeDesabilitado,
          ]}
          onPress={onDiminuirVelocidade}
          disabled={!podeDiminuir}
          hitSlop={6}
        >
          <Feather name="minus" size={14} color={corTexto} />
        </Pressable>

        <Text style={[styles.textoNivel, { color: corTexto }]}>{nivelVelocidade}</Text>

        <Pressable
          style={[
            styles.botaoVelocidade,
            { borderColor: corTexto + '30' },
            !podeAumentar && styles.botaoVelocidadeDesabilitado,
          ]}
          onPress={onAumentarVelocidade}
          disabled={!podeAumentar}
          hitSlop={6}
        >
          <Feather name="plus" size={14} color={corTexto} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    alignItems: 'center',
    width: 106,
    paddingTop: 6,
    paddingBottom: 10,
    paddingHorizontal: 10,
    borderRadius: 26,
    borderWidth: 1,
    zIndex: 20,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  linhaTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 4,
  },
  alcaArrasto: {
    padding: 4,
  },
  botaoFechar: {
    padding: 4,
  },
  botaoPlayPause: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  linhaVelocidade: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  botaoVelocidade: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  botaoVelocidadeDesabilitado: {
    opacity: 0.3,
  },
  textoNivel: {
    fontSize: 14,
    fontWeight: '800',
    minWidth: 16,
    textAlign: 'center',
  },
});