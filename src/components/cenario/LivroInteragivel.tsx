import React, { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber/native';
import { useTexture } from '@react-three/drei/native';
import * as THREE from 'three';
import { Livro as LivroType } from '@/types/livro';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { POSICAO_DESTAQUE_LIVRO, ROTACAO_DESTAQUE_LIVRO } from '@/constants/dimensoesSala';

interface LivroInteragivelProps {
  livro: LivroType;
  posicaoX: number;
}

function CapaLivro({ livro }: { livro: LivroType }) {
  const textura = useTexture(livro.caminhoImagemCapa);
  return (
    <mesh position={[livro.espessura / 2 + 0.006, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
      <planeGeometry args={[0.32, livro.altura]} />
      <meshStandardMaterial map={textura} toneMapped={false} />
    </mesh>
  );
}

export function LivroInteragivel({ livro, posicaoX }: LivroInteragivelProps) {
  const grupoRef = useRef<THREE.Group>(null);

  const selecionado = useBibliotecaStore(
    (state) => state.livroSelecionadoId === livro.id
  );

  const posicaoRepousoVetor = useMemo(
    () => new THREE.Vector3(posicaoX, 0.78 + livro.altura / 2, 0.15),
    [posicaoX, livro.altura]
  );
  const posicaoDestaqueVetor = useMemo(
    () => new THREE.Vector3(...POSICAO_DESTAQUE_LIVRO),
    []
  );

  useFrame(() => {
    if (!grupoRef.current) return;
    const alvo = selecionado ? posicaoDestaqueVetor : posicaoRepousoVetor;
    const alvoRotacaoY = selecionado ? ROTACAO_DESTAQUE_LIVRO : 0;

    grupoRef.current.position.lerp(alvo, 0.12);
    grupoRef.current.rotation.y = THREE.MathUtils.lerp(
      grupoRef.current.rotation.y,
      alvoRotacaoY,
      0.12
    );
  });

  return (
    <group
      ref={grupoRef}
      position={[posicaoRepousoVetor.x, posicaoRepousoVetor.y, posicaoRepousoVetor.z]}
    >
      <mesh castShadow userData={{ livroId: livro.id }}>
        <boxGeometry args={[livro.espessura, livro.altura, 0.3]} />
        <meshStandardMaterial color={livro.corLombada} flatShading />
      </mesh>

      {selecionado && (
        <Suspense fallback={null}>
          <CapaLivro livro={livro} />
        </Suspense>
      )}
    </group>
  );
}