import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Canvas } from '@react-three/fiber/native';
import { GestureDetector } from 'react-native-gesture-handler';
import { Sala } from '@/components/cenario/Sala';
import { Estante } from '@/components/cenario/Estante';
import { Janela } from '@/components/cenario/Janela';
import { CameraControlada } from '@/components/cenario/CameraControlada';
import { useControleCamera } from '@/hooks/useControleCamera';

export default function TelaInicial() {
  const { yaw, pitch, gestoPan } = useControleCamera();

  return (
    <GestureDetector gesture={gestoPan}>
      <View style={styles.container}>
        <Canvas
          shadows
          camera={{ fov: 60 }}
          style={styles.canvas}
          pointerEvents="none"
        >
          <ambientLight intensity={1.4} color="#FFE8C2" />
          <pointLight position={[0, 3, 0]} intensity={1.2} color="#FFD9A0" />
          <pointLight position={[-1.5, 1.5, 1]} intensity={0.6} color="#FFF3DD" />

          <Sala />
          <Estante />
          <Janela />
          <CameraControlada yaw={yaw} pitch={pitch} />
        </Canvas>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1310',
  },
  canvas: {
    flex: 1,
  },
});