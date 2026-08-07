import React, { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber/native';
import { useTexture } from '@react-three/drei/native';
import * as THREE from 'three';
import { SharedValue } from 'react-native-reanimated';
import { Livro as LivroType } from '@/types/livro';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { DISTANCIA_DESTAQUE_LIVRO } from '@/constants/dimensoesSala';

interface LivroInteragivelProps {
  livro: LivroType;
  posicaoXMundo: number;
  offsetZMundo: number;
  rotacaoLivroY: SharedValue<number>;
  rotacaoLivroX: SharedValue<number>;
}

// Eixos locais do livro (sem rotação, como ele fica na estante):
// X = espessura (fina, lombada visível de frente, Z+)
// Y = altura
// Z = profundidade (da lombada até a borda das páginas). Z+ = lombada (visível na sala). Z- = borda das páginas (voltada pra dentro da estante).
// Quando selecionado, o grupo gira para que o eixo X+ fique de frente para a câmera —
// nesse momento, a face X+ mostra a capa (imagem real do PDF). A partir
// daí, rotacaoLivroY/rotacaoLivroX (controladas por arrasto) somam uma
// rotação extra, permitindo girar o livro livremente como um objeto 3D.

const PROFUNDIDADE_LIVRO = 0.3;
const ESPESSURA_CAPA = 0.01;
const ESPESSURA_LOMBADA = 0.025;
const RECUO_PAPEL_BORDA = 0.012;

// Lombada com textura real (fatia da capa esticada + título), carregada
// sob demanda. A textura só é aplicada na face externa da caixa
// (material-4 = face +Z, a única visível na estante); as outras 5 faces
// continuam com a cor sólida, já que nunca aparecem.
function LombadaTexturizada({
  livro,
  zCentroLombada,
}: {
  livro: LivroType;
  zCentroLombada: number;
}) {
  const textura = useTexture(livro.caminhoImagemLombada!);

  return (
    <mesh castShadow position={[0, 0, zCentroLombada]} userData={{ livroId: livro.id }}>
      <boxGeometry args={[livro.espessura, livro.altura, ESPESSURA_LOMBADA]} />
      <meshStandardMaterial attach="material-0" color={livro.corLombada} flatShading />
      <meshStandardMaterial attach="material-1" color={livro.corLombada} flatShading />
      <meshStandardMaterial attach="material-2" color={livro.corLombada} flatShading />
      <meshStandardMaterial attach="material-3" color={livro.corLombada} flatShading />
      <meshStandardMaterial attach="material-4" map={textura} toneMapped={false} />
      <meshStandardMaterial attach="material-5" color={livro.corLombada} flatShading />
    </mesh>
  );
}

// Fallback: cor sólida (comportamento antigo). Usado enquanto a textura
// carrega, e também como caso definitivo para livros importados antes
// dessa feature (sem caminhoImagemLombada).
function LombadaSolida({
  livro,
  zCentroLombada,
}: {
  livro: LivroType;
  zCentroLombada: number;
}) {
  return (
    <mesh castShadow position={[0, 0, zCentroLombada]} userData={{ livroId: livro.id }}>
      <boxGeometry args={[livro.espessura, livro.altura, ESPESSURA_LOMBADA]} />
      <meshStandardMaterial color={livro.corLombada} flatShading />
    </mesh>
  );
}

function Lombada({ livro, zCentroLombada }: { livro: LivroType; zCentroLombada: number }) {
  if (!livro.caminhoImagemLombada) {
    return <LombadaSolida livro={livro} zCentroLombada={zCentroLombada} />;
  }
  return (
    <Suspense fallback={<LombadaSolida livro={livro} zCentroLombada={zCentroLombada} />}>
      <LombadaTexturizada livro={livro} zCentroLombada={zCentroLombada} />
    </Suspense>
  );
}

function CorpoLivro({ livro }: { livro: LivroType }) {
  const medidas = useMemo(() => {
    const espessuraPapel = Math.max(livro.espessura - 2 * ESPESSURA_CAPA, 0.006);
    const profundidadeCapas = PROFUNDIDADE_LIVRO - ESPESSURA_LOMBADA;
    const profundidadePapel = profundidadeCapas - RECUO_PAPEL_BORDA;

    const zCentroLombada = PROFUNDIDADE_LIVRO / 2 - ESPESSURA_LOMBADA / 2;
    const zCentroCapas = -ESPESSURA_LOMBADA / 2;
    const zCentroPapel = zCentroCapas + RECUO_PAPEL_BORDA / 2;
    const xCapaFrontal = livro.espessura / 2 - ESPESSURA_CAPA / 2;

    return {
      espessuraPapel,
      profundidadeCapas,
      profundidadePapel,
      zCentroLombada,
      zCentroCapas,
      zCentroPapel,
      xCapaFrontal,
    };
  }, [livro.espessura]);

  return (
    <group userData={{ livroId: livro.id }}>
      <Lombada livro={livro} zCentroLombada={medidas.zCentroLombada} />

      {/* Capa frontal (face X+, onde a imagem da capa é colada por cima) */}
      <mesh
        castShadow
        position={[medidas.xCapaFrontal, 0, medidas.zCentroCapas]}
        userData={{ livroId: livro.id }}
      >
        <boxGeometry args={[ESPESSURA_CAPA, livro.altura, medidas.profundidadeCapas]} />
        <meshStandardMaterial color={livro.corLombada} flatShading />
      </mesh>

      {/* Capa traseira (face X-) */}
      <mesh
        castShadow
        position={[-medidas.xCapaFrontal, 0, medidas.zCentroCapas]}
        userData={{ livroId: livro.id }}
      >
        <boxGeometry args={[ESPESSURA_CAPA, livro.altura, medidas.profundidadeCapas]} />
        <meshStandardMaterial color={livro.corLombada} flatShading />
      </mesh>

      {/* Bloco de papel: mais estreito que a distância entre as capas e
          recuado na borda das páginas (Z-), por isso fica "exposto" e
          visível quando o livro é visto de cima, de baixo ou pela
          borda das páginas — exatamente como um livro real. */}
      <mesh position={[0, 0, medidas.zCentroPapel]} userData={{ livroId: livro.id }}>
        <boxGeometry
          args={[medidas.espessuraPapel, livro.altura - 0.006, medidas.profundidadePapel]}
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
      position={[livro.espessura / 2 + 0.001, 0, 0]}
      rotation={[0, Math.PI / 2, 0]}
    >
      <planeGeometry args={[PROFUNDIDADE_LIVRO, livro.altura]} />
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
  rotacaoLivroY,
  rotacaoLivroX,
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

      const rotacaoYAlvo = camera.rotation.y - Math.PI / 2 + rotacaoLivroY.value;
      grupoRef.current.rotation.y = THREE.MathUtils.lerp(
        grupoRef.current.rotation.y,
        rotacaoYAlvo,
        0.35
      );
      grupoRef.current.rotation.x = THREE.MathUtils.lerp(
        grupoRef.current.rotation.x,
        rotacaoLivroX.value,
        0.35
      );
    } else {
      grupoRef.current.position.lerp(posicaoRepousoVetor, 0.12);
      grupoRef.current.rotation.y = THREE.MathUtils.lerp(
        grupoRef.current.rotation.y,
        0,
        0.12
      );
      grupoRef.current.rotation.x = THREE.MathUtils.lerp(
        grupoRef.current.rotation.x,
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