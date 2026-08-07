import React, { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber/native';
import { useTexture } from '@react-three/drei/native';
import * as THREE from 'three';
import { Livro as LivroType } from '@/types/livro';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { DISTANCIA_DESTAQUE_LIVRO } from '@/constants/dimensoesSala';

interface LivroInteragivelProps {
  livro: LivroType;
  posicaoXMundo: number;
  offsetZMundo: number;
}

// Eixos locais do livro (sem rotação, como ele fica na estante):
// X = espessura (fina, lombada visível de frente, Z+)
// Y = altura
// Z = profundidade (da lombada até a borda das páginas). Z+ = lombada (visível na sala). Z- = borda das páginas (voltada pra dentro da estante).
// Quando selecionado, o grupo gira para que o eixo X+ fique de frente para a câmera —
// nesse momento, a face X+ mostra a capa (imagem real do PDF).

const PROFUNDIDADE_LIVRO = 0.3;
const ESPESSURA_ACABAMENTO_PAGINAS = 0.02;

function CorpoLivro({ livro }: { livro: LivroType }) {
  return (
    <group userData={{ livroId: livro.id }}>
      {/* Corpo principal do livro: lombada + capas (tudo em uma peça só) */}
      <mesh castShadow userData={{ livroId: livro.id }}>
        <boxGeometry args={[livro.espessura, livro.altura, PROFUNDIDADE_LIVRO]} />
        <meshStandardMaterial color={livro.corLombada} flatShading />
      </mesh>

      {/* Pequeno acabamento de cor de papel na borda das páginas (lado oposto à lombada) */}
      <mesh
        position={[0, 0, -(PROFUNDIDADE_LIVRO / 2 - ESPESSURA_ACABAMENTO_PAGINAS / 2 + 0.001)]}
        userData={{ livroId: livro.id }}
      >
        <boxGeometry
          args={[
            livro.espessura - 0.006,
            livro.altura - 0.01,
            ESPESSURA_ACABAMENTO_PAGINAS,
          ]}
        />
        <meshStandardMaterial color="#EDE3CC" flatShading />
      </mesh>
    </group>
  );
}

function CapaLivroImagem({ livro }: { livro: LivroType }) {
  const textura = useTexture(livro.caminhoImagemCapa);

  return (
    <mesh
      position={[livro.espessura / 2 + 0.008, 0, 0]}
      // Corrigido: antes a normal do plano ficava apontando para DENTRO do
      // livro (-X), então a face com a textura nunca era vista de frente.
      // Com +Math.PI/2 a normal aponta para fora (+X), na mesma direção
      // que o grupo gira para encarar a câmera.
      rotation={[0, Math.PI / 2, 0]}
    >
      <planeGeometry args={[PROFUNDIDADE_LIVRO, livro.altura]} />
      {/* DoubleSide como segurança: mesmo que o sentido da rotação do
          grupo mude de novo no futuro, a capa continua visível dos dois
          lados em vez de "sumir" silenciosamente. */}
      <meshStandardMaterial map={textura} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

const vetorFrente = new THREE.Vector3();
const vetorAlvo = new THREE.Vector3();

export function LivroInteragivel({
  livro,
  posicaoXMundo,
  offsetZMundo,
}: LivroInteragivelProps) {
  const grupoRef = useRef<THREE.Group>(null);

  const selecionado = useBibliotecaStore(
    (state) => state.livroSelecionadoId === livro.id
  );

  const posicaoRepousoVetor = useMemo(
    () => new THREE.Vector3(posicaoXMundo, 0.78 + livro.altura / 2, 0.15 + offsetZMundo),
    [posicaoXMundo, livro.altura, offsetZMundo]
  );

  useFrame(({ camera }) => {
    if (!grupoRef.current) return;

    if (selecionado) {
      camera.getWorldDirection(vetorFrente);
      vetorAlvo
        .copy(camera.position)
        .addScaledVector(vetorFrente, DISTANCIA_DESTAQUE_LIVRO);

      grupoRef.current.position.lerp(vetorAlvo, 0.15);

      const rotacaoAlvo = camera.rotation.y - Math.PI / 2;
      grupoRef.current.rotation.y = THREE.MathUtils.lerp(
        grupoRef.current.rotation.y,
        rotacaoAlvo,
        0.15
      );
    } else {
      grupoRef.current.position.lerp(posicaoRepousoVetor, 0.12);
      grupoRef.current.rotation.y = THREE.MathUtils.lerp(
        grupoRef.current.rotation.y,
        0,
        0.12
      );
    }
  });

  return (
    <group
      ref={grupoRef}
      position={[posicaoRepousoVetor.x, posicaoRepousoVetor.y, posicaoRepousoVetor.z]}
    >
      <CorpoLivro livro={livro} />
      {selecionado && (
        <Suspense fallback={null}>
          <CapaLivroImagem livro={livro} />
        </Suspense>
      )}
    </group>
  );
}