import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber/native';
import * as THREE from 'three';
import { SharedValue } from 'react-native-reanimated';
import { POSICAO_CAMERA } from '@/constants/dimensoesSala';

interface CameraControladaProps {
  yaw: SharedValue<number>;
  pitch: SharedValue<number>;
}

export function CameraControlada({ yaw, pitch }: CameraControladaProps) {
  const ordemDefinida = useRef(false);

  useFrame(({ camera }) => {
    if (!ordemDefinida.current) {
      camera.rotation.order = 'YXZ';
      camera.position.set(POSICAO_CAMERA[0], POSICAO_CAMERA[1], POSICAO_CAMERA[2]);
      ordemDefinida.current = true;
    }
    camera.rotation.y = yaw.value;
    camera.rotation.x = pitch.value;
  });

  return null;
}