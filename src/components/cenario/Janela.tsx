import React from 'react';
import { DIMENSOES_SALA } from '@/constants/dimensoesSala';

const LARGURA_JANELA = 1.4;
const ALTURA_JANELA = 1.8;
const ESPESSURA_CRUZ = 0.04;

export function Janela() {
  const { altura, largura } = DIMENSOES_SALA;
  const posicaoX = largura / 2 - 0.02;
  const posicaoY = altura / 2 + 0.3;

  return (
    <group position={[posicaoX, posicaoY, 0]}>
      {/* Vidro (fundo iluminado) */}
      <mesh rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[LARGURA_JANELA, ALTURA_JANELA]} />
        <meshStandardMaterial
          color="#DCEEFF"
          emissive="#FFD9A0"
          emissiveIntensity={0.6}
        />
      </mesh>

      {/* Moldura externa */}
      <mesh rotation={[0, -Math.PI / 2, 0]} position={[0.01, 0, 0]}>
        <ringGeometry args={[0, 0, 4]} />
      </mesh>

      {/* Barra vertical da cruz */}
      <mesh rotation={[0, -Math.PI / 2, 0]} position={[0.02, 0, 0]}>
        <boxGeometry args={[ESPESSURA_CRUZ, ALTURA_JANELA, 0.03]} />
        <meshStandardMaterial color="#2A1D12" flatShading />
      </mesh>

      {/* Barra horizontal da cruz */}
      <mesh rotation={[0, -Math.PI / 2, Math.PI / 2]} position={[0.02, 0, 0]}>
        <boxGeometry args={[ESPESSURA_CRUZ, LARGURA_JANELA, 0.03]} />
        <meshStandardMaterial color="#2A1D12" flatShading />
      </mesh>

      {/* Moldura ao redor (quatro barras) */}
      <mesh rotation={[0, -Math.PI / 2, 0]} position={[0.01, ALTURA_JANELA / 2, 0]}>
        <boxGeometry args={[LARGURA_JANELA + 0.08, 0.06, 0.04]} />
        <meshStandardMaterial color="#2A1D12" flatShading />
      </mesh>
      <mesh rotation={[0, -Math.PI / 2, 0]} position={[0.01, -ALTURA_JANELA / 2, 0]}>
        <boxGeometry args={[LARGURA_JANELA + 0.08, 0.06, 0.04]} />
        <meshStandardMaterial color="#2A1D12" flatShading />
      </mesh>
      <mesh
        rotation={[0, -Math.PI / 2, Math.PI / 2]}
        position={[0.01, 0, LARGURA_JANELA / 2]}
      >
        <boxGeometry args={[ALTURA_JANELA + 0.08, 0.06, 0.04]} />
        <meshStandardMaterial color="#2A1D12" flatShading />
      </mesh>
      <mesh
        rotation={[0, -Math.PI / 2, Math.PI / 2]}
        position={[0.01, 0, -LARGURA_JANELA / 2]}
      >
        <boxGeometry args={[ALTURA_JANELA + 0.08, 0.06, 0.04]} />
        <meshStandardMaterial color="#2A1D12" flatShading />
      </mesh>

      {/* Luz forte simulando o sol entrando */}
      <directionalLight
        position={[1.5, 0, 0]}
        intensity={2.5}
        color="#FFD9A0"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
    </group>
  );
}