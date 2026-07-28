import React from 'react';
import { DIMENSOES_SALA } from '@/constants/dimensoesSala';

export function Sala() {
  const { largura, altura, profundidade } = DIMENSOES_SALA;

  return (
    <group>
      {/* Chão */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[largura, profundidade]} />
        <meshStandardMaterial color="#6B4A32" flatShading />
      </mesh>

      {/* Teto */}
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, altura, 0]}
        receiveShadow
      >
        <planeGeometry args={[largura, profundidade]} />
        <meshStandardMaterial color="#3A2A1E" flatShading />
      </mesh>

      {/* Parede de fundo */}
      <mesh position={[0, altura / 2, -profundidade / 2]} receiveShadow>
        <planeGeometry args={[largura, altura]} />
        <meshStandardMaterial color="#4A3428" flatShading />
      </mesh>

      {/* Parede esquerda */}
      <mesh
        rotation={[0, Math.PI / 2, 0]}
        position={[-largura / 2, altura / 2, 0]}
        receiveShadow
      >
        <planeGeometry args={[profundidade, altura]} />
        <meshStandardMaterial color="#43301F" flatShading />
      </mesh>

      {/* Parede direita */}
      <mesh
        rotation={[0, -Math.PI / 2, 0]}
        position={[largura / 2, altura / 2, 0]}
        receiveShadow
      >
        <planeGeometry args={[profundidade, altura]} />
        <meshStandardMaterial color="#43301F" flatShading />
      </mesh>
    </group>
  );
}