import { useState } from 'react';
import { useSharedValue, runOnJS } from 'react-native-reanimated';
import { Gesture } from 'react-native-gesture-handler';
import { LIMITES_CAMERA, ROTACAO_BASE_CAMERA } from '@/constants/dimensoesSala';

const SENSIBILIDADE = 0.0018;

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

  const [toque, setToque] = useState<Toque>({ x: 0, y: 0, versao: 0 });

  function clamp(valor: number, min: number, max: number) {
    'worklet';
    return Math.min(Math.max(valor, min), max);
  }

  function registrarToque(x: number, y: number) {
    setToque((anterior) => ({ x, y, versao: anterior.versao + 1 }));
  }

  const gestoPan = Gesture.Pan()
    .onUpdate((evento) => {
      'worklet';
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

  return { yaw, pitch, gestoComposto, toque };
}