import { useState } from 'react';
import { useSharedValue, runOnJS } from 'react-native-reanimated';
import { Gesture } from 'react-native-gesture-handler';
import { LIMITES_CAMERA, ROTACAO_BASE_CAMERA } from '@/constants/dimensoesSala';

const SENSIBILIDADE = 0.0018;
const SENSIBILIDADE_ROTACAO_LIVRO = 0.008;
const LIMITE_INCLINACAO_LIVRO = Math.PI / 3;

export interface Toque {
  x: number;
  y: number;
  versao: number;
}

export function useControleCamera() {
  const yaw = useSharedValue(ROTACAO_BASE_CAMERA.yaw);
  const pitch = useSharedValue(ROTACAO_BASE_CAMERA.pitch);
  const yawInicial = useSharedValue(ROTACAO_BASE_CAMERA.yaw);
  const pitchInicial = useSharedValue(ROTACAO_BASE_CAMERA.pitch);

  // Rotação manual do livro selecionado (aplicada em cima da rotação
  // base que já o deixa de frente pra câmera, mostrando a capa).
  const rotacaoLivroY = useSharedValue(0);
  const rotacaoLivroX = useSharedValue(0);
  const rotacaoLivroYInicial = useSharedValue(0);
  const rotacaoLivroXInicial = useSharedValue(0);

  // 0 = arrastar controla a câmera da sala, 1 = arrastar gira o livro
  // selecionado. Precisa ser shared value (não state) pra ser lido
  // dentro do worklet do gesto sem atraso.
  const modoRotacionarLivro = useSharedValue(0);

  const [toque, setToque] = useState<Toque>({ x: 0, y: 0, versao: 0 });

  function clamp(valor: number, min: number, max: number) {
    'worklet';
    return Math.min(Math.max(valor, min), max);
  }

  function registrarToque(x: number, y: number) {
    setToque((anterior) => ({ x, y, versao: anterior.versao + 1 }));
  }

  // Chamado (fora de worklet, do lado JS) sempre que um livro é
  // selecionado/desselecionado, pra alternar o modo do gesto de pan e
  // resetar a rotação manual toda vez que um novo livro é escolhido.
  function definirModoRotacaoLivro(ativo: boolean) {
    modoRotacionarLivro.value = ativo ? 1 : 0;
    if (ativo) {
      rotacaoLivroY.value = 0;
      rotacaoLivroX.value = 0;
      rotacaoLivroYInicial.value = 0;
      rotacaoLivroXInicial.value = 0;
    }
  }

  const gestoPan = Gesture.Pan()
    .onUpdate((evento) => {
      'worklet';
      if (modoRotacionarLivro.value === 1) {
        rotacaoLivroY.value =
          rotacaoLivroYInicial.value + evento.translationX * SENSIBILIDADE_ROTACAO_LIVRO;
        rotacaoLivroX.value = clamp(
          rotacaoLivroXInicial.value + evento.translationY * SENSIBILIDADE_ROTACAO_LIVRO,
          -LIMITE_INCLINACAO_LIVRO,
          LIMITE_INCLINACAO_LIVRO
        );
        return;
      }

      yaw.value = clamp(
        yawInicial.value + evento.translationX * SENSIBILIDADE,
        LIMITES_CAMERA.yawMin,
        LIMITES_CAMERA.yawMax
      );
      pitch.value = clamp(
        pitchInicial.value + evento.translationY * SENSIBILIDADE,
        LIMITES_CAMERA.pitchMin,
        LIMITES_CAMERA.pitchMax
      );
    })
    .onEnd(() => {
      'worklet';
      if (modoRotacionarLivro.value === 1) {
        rotacaoLivroYInicial.value = rotacaoLivroY.value;
        rotacaoLivroXInicial.value = rotacaoLivroX.value;
        return;
      }
      yawInicial.value = yaw.value;
      pitchInicial.value = pitch.value;
    });

  const gestoToque = Gesture.Tap()
    .maxDuration(250)
    .onEnd((evento) => {
      'worklet';
      runOnJS(registrarToque)(evento.x, evento.y);
    });

  const gestoComposto = Gesture.Race(gestoPan, gestoToque);

  return {
    yaw,
    pitch,
    gestoComposto,
    toque,
    rotacaoLivroY,
    rotacaoLivroX,
    definirModoRotacaoLivro,
  };
}