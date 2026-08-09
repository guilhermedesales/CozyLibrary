import React, { useState } from "react";
import { View, Text, StyleSheet, LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  SharedValue,
  useSharedValue,
  useAnimatedStyle,
  useAnimatedReaction,
  runOnJS,
} from "react-native-reanimated";
import { Feather } from "@expo/vector-icons";

interface SliderVelocidadeLeituraProps {
  // Proporção 0 ( mais devagar) a 1 ( mais rápido). A conversão pra
  // segundos/px-por-segundo é responsabilidade de quem usa este
  // componente — ver PainelInferiorLeitura.
  valor: number;
  onAlterar: (valor: number) => void;
  corDestaque?: string;
  corIcone?: string;
  // Quantos níveis mostrar na trilha (marcadores + número na bolinha).
  // O valor enviado pra `onAlterar` continua sendo uma proporção 0-1
  // "fatiada" nesses níveis — quem usa o componente não precisa saber
  // quantos níveis existem.
  niveis?: number;
  // Opcional: recebe o NÍVEL (1..niveis) e devolve um texto pra
  // mostrar embaixo da trilha (ex: "63 px/s"). Serve tanto pra dar
  // contexto real ao usuário quanto pra confirmar visualmente que os
  // níveis realmente correspondem a valores diferentes.
  formatarRotulo?: (nivel: number) => string;
}

const RAIO_ALCA = 15;
const ALTURA_TRILHA_TOCAVEL = 40;
const TAMANHO_MARCADOR = 5;

function clamp(v: number, min: number, max: number) {
  "worklet";
  return Math.min(Math.max(v, min), max);
}

// Fatia uma proporção contínua (0-1) no nível discreto mais próximo e
// devolve a proporção EXATA daquele nível (0, 1/(niveis-1), 2/(niveis-1)...).
// Roda dentro de worklets (gesto), por isso é uma função "worklet" —
// não pode depender de nada do lado React/JS.
function fatiarEmNivel(proporcao: number, niveis: number) {
  "worklet";
  const indice = Math.round(proporcao * (niveis - 1));
  return indice / (niveis - 1);
}

export function SliderVelocidadeLeitura({
  valor,
  onAlterar,
  corDestaque = "#E3B23C",
  corIcone = "rgba(0,0,0,0.5)",
  niveis = 10,
  formatarRotulo,
}: SliderVelocidadeLeituraProps) {
  const [largura, setLargura] = useState(0);

  // Largura da trilha como SharedValue: as worklets do gesto (que
  // rodam na UI thread) precisam ler um valor sempre atualizado
  // durante o arrasto. Um `useRef`/`useState` normal fica "congelado"
  // no valor de quando a worklet foi criada.
  const larguraSV = useSharedValue(0);

  // Proporção (0-1) REALMENTE exibida agora na tela — fonte da
  // verdade pra bolinha, preenchimento e marcadores.
  const proporcaoExibidaSV = useSharedValue(
    fatiarEmNivel(clamp(valor, 0, 1), niveis),
  );

  // Marca se o usuário está com o dedo na tela agora. Enquanto true,
  // ignoramos atualizações vindas da prop `valor` (que podem chegar
  // atrasadas, numa viagem assíncrona até o store) pra não "puxar" a
  // bolinha de volta no meio do gesto.
  const arrastandoSV = useSharedValue(false);

  // Ponto de partida do gesto atual — sempre o valor JÁ EXIBIDO na
  // tela no instante do toque, nunca a posição absoluta do dedo.
  const proporcaoInicioGestoSV = useSharedValue(0);

  const [nivelExibido, setNivelExibido] = useState(
    Math.round(fatiarEmNivel(clamp(valor, 0, 1), niveis) * (niveis - 1)) + 1,
  );

  useAnimatedReaction(
    () => valor,
    (valorAtual) => {
      if (arrastandoSV.value) return;
      const fatiado = fatiarEmNivel(clamp(valorAtual, 0, 1), niveis);
      proporcaoExibidaSV.value = fatiado;
      const nivel = Math.round(fatiado * (niveis - 1)) + 1;
      runOnJS(setNivelExibido)(nivel);
    },
    [valor, niveis],
  );

  function tratarLayout(evento: LayoutChangeEvent) {
    const novaLargura = evento.nativeEvent.layout.width;
    setLargura(novaLargura);
    larguraSV.value = novaLargura;
  }

  // IMPORTANTE: agora chamamos `onAlterar` toda vez que o NÍVEL muda
  // durante o arrasto (não só ao soltar o dedo, como antes). Antes
  // disso, o usuário só sentia a velocidade mudar de fato (ex: a
  // rolagem automática acelerando/desacelerando ao vivo) quando
  // soltava o dedo — então testar vários níveis exigia soltar, ver o
  // efeito, arrastar de novo, soltar de novo. Isso reforçava a
  // sensação de "só uns poucos níveis fazem diferença", porque na
  // prática só um punhado de pontos era realmente testado por sessão
  // de arrasto. Como só disparamos isso quando o NÍVEL muda (não a
  // cada pixel), no máximo `niveis` chamadas acontecem num arrasto de
  // ponta a ponta — sem custo de performance.
  const gestoPan = Gesture.Pan()
    .minDistance(1)
    .onStart(() => {
      arrastandoSV.value = true;
      proporcaoInicioGestoSV.value = proporcaoExibidaSV.value;
    })
    .onUpdate((evento) => {
      if (larguraSV.value <= 0) return;
      const deltaProporcao = evento.translationX / larguraSV.value;
      const bruta = clamp(proporcaoInicioGestoSV.value + deltaProporcao, 0, 1);
      const fatiada = fatiarEmNivel(bruta, niveis);
      if (fatiada !== proporcaoExibidaSV.value) {
        proporcaoExibidaSV.value = fatiada;
        const nivel = Math.round(fatiada * (niveis - 1)) + 1;
        runOnJS(setNivelExibido)(nivel);
        runOnJS(onAlterar)(fatiada);
      }
    })
    .onEnd(() => {
      arrastandoSV.value = false;
      runOnJS(onAlterar)(proporcaoExibidaSV.value);
    })
    .onFinalize(() => {
      arrastandoSV.value = false;
    });

  // Toque direto na trilha (sem arrastar) pula pro ponto tocado.
  const gestoTap = Gesture.Tap().onEnd((evento) => {
    if (larguraSV.value <= 0) return;
    const bruta = clamp(evento.x / larguraSV.value, 0, 1);
    const fatiada = fatiarEmNivel(bruta, niveis);
    proporcaoExibidaSV.value = fatiada;
    const nivel = Math.round(fatiada * (niveis - 1)) + 1;
    runOnJS(setNivelExibido)(nivel);
    runOnJS(onAlterar)(fatiada);
  });

  const gestoCombinado = Gesture.Race(gestoPan, gestoTap);

  const estiloPreenchimento = useAnimatedStyle(() => ({
    width: proporcaoExibidaSV.value * larguraSV.value,
  }));

  const estiloAlca = useAnimatedStyle(() => ({
    left: clamp(
      proporcaoExibidaSV.value * larguraSV.value - RAIO_ALCA,
      -RAIO_ALCA,
      larguraSV.value - RAIO_ALCA,
    ),
  }));

  return (
    <View style={styles.container}>
      <View style={styles.linha}>
        <Feather name="chevron-left" size={14} color={corIcone} />

        <GestureDetector gesture={gestoCombinado}>
          <View style={styles.trilhaContainer} onLayout={tratarLayout}>
            <View style={styles.trilha}>
              <Animated.View
                style={[
                  styles.preenchimento,
                  { backgroundColor: corDestaque },
                  estiloPreenchimento,
                ]}
              />
            </View>

            {largura > 0 &&
              Array.from({ length: niveis }).map((_, i) => (
                <Marcador
                  key={i}
                  indice={i}
                  niveis={niveis}
                  largura={largura}
                  proporcaoExibidaSV={proporcaoExibidaSV}
                  corDestaque={corDestaque}
                  corIcone={corIcone}
                />
              ))}

            <Animated.View
              pointerEvents="none"
              style={[styles.alca, { backgroundColor: corDestaque }, estiloAlca]}
            >
              <Text style={styles.textoAlca}>{nivelExibido}</Text>
            </Animated.View>
          </View>
        </GestureDetector>

        <Feather name="chevrons-right" size={16} color={corIcone} />
      </View>

      {formatarRotulo && (
        <Text style={[styles.rotuloValor, { color: corIcone }]}>
          {formatarRotulo(nivelExibido)}
        </Text>
      )}
    </View>
  );
}

// Componente isolado só pra poder usar `useAnimatedStyle` por
// marcador sem violar a regra de hooks — o número de marcadores é
// fixo durante a vida do componente pai (vem de `niveis`), então
// criar um hook por item aqui dentro é seguro.
function Marcador({
  indice,
  niveis,
  largura,
  proporcaoExibidaSV,
  corDestaque,
  corIcone,
}: {
  indice: number;
  niveis: number;
  largura: number;
  proporcaoExibidaSV: SharedValue<number>;
  corDestaque: string;
  corIcone: string;
}) {
  const proporcaoMarcador = indice / (niveis - 1);

  const estiloMarcador = useAnimatedStyle(() => ({
    backgroundColor:
      proporcaoMarcador <= proporcaoExibidaSV.value + 0.001 ? corDestaque : corIcone,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.marcador,
        { left: proporcaoMarcador * largura - TAMANHO_MARCADOR / 2 },
        estiloMarcador,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 4,
  },
  linha: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  trilhaContainer: {
    flex: 1,
    height: ALTURA_TRILHA_TOCAVEL,
    justifyContent: "center",
  },
  trilha: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(128,128,128,0.25)",
    overflow: "hidden",
  },
  preenchimento: {
    height: "100%",
    borderRadius: 3,
  },
  marcador: {
    position: "absolute",
    width: TAMANHO_MARCADOR,
    height: TAMANHO_MARCADOR,
    borderRadius: TAMANHO_MARCADOR / 2,
    top: ALTURA_TRILHA_TOCAVEL / 2 - TAMANHO_MARCADOR / 2,
  },
  alca: {
    position: "absolute",
    width: RAIO_ALCA * 2,
    height: RAIO_ALCA * 2,
    borderRadius: RAIO_ALCA,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  textoAlca: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  rotuloValor: {
    fontSize: 11,
    fontWeight: "600",
    textAlign: "center",
  },
});