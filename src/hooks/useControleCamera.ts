import { useSharedValue } from 'react-native-reanimated';
import { Gesture } from 'react-native-gesture-handler';
import { LIMITES_CAMERA, ROTACAO_BASE_CAMERA } from '@/constants/dimensoesSala';

const SENSIBILIDADE = 0.0018;

export function useControleCamera() {
  const yaw = useSharedValue(ROTACAO_BASE_CAMERA.yaw);
  const pitch = useSharedValue(ROTACAO_BASE_CAMERA.pitch);
  const yawInicial = useSharedValue(ROTACAO_BASE_CAMERA.yaw);
  const pitchInicial = useSharedValue(ROTACAO_BASE_CAMERA.pitch);

  function clamp(valor: number, min: number, max: number) {
    'worklet';
    return Math.min(Math.max(valor, min), max);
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

  return { yaw, pitch, gestoPan };
}