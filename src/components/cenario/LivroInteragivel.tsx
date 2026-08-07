import React, { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber/native';
import { useTexture } from '@react-three/drei/native';
import * as THREE from 'three';
import { SharedValue } from 'react-native-reanimated';
import { Livro as LivroType } from '@/types/livro';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';
import { DISTANCIA_DESTAQUE_LIVRO } from '@/constants/dimensoesSala';
import { criarTexturaRelevoUnica, NORMAL_SCALE_CAPA_DURA } from '@/utils/texturaRelevo';
import {
  criarTexturasPapelUnicas,
  calcularNumeroBlocos,
  NORMAL_SCALE_PAPEL,
} from '@/utils/texturaPapel';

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
const ESPESSURA_CAPA = 0.005;
const ESPESSURA_LOMBADA = 0.010;
const RECUO_PAPEL_BORDA = 0.012;

const normalScaleCapaVetor = new THREE.Vector2(NORMAL_SCALE_CAPA_DURA, NORMAL_SCALE_CAPA_DURA);
const normalScalePapelVetor = new THREE.Vector2(NORMAL_SCALE_PAPEL, NORMAL_SCALE_PAPEL);

function LombadaTexturizada({
  livro,
  zCentroLombada,
}: {
  livro: LivroType;
  zCentroLombada: number;
}) {
  const textura = useTexture(livro.caminhoImagemLombada!);
  const texturaRelevo = useMemo(
    () => criarTexturaRelevoUnica(`${livro.id}-lombada`),
    [livro.id]
  );

  return (
    <mesh castShadow position={[0, 0, zCentroLombada]} userData={{ livroId: livro.id }}>
      <boxGeometry args={[livro.espessura, livro.altura, ESPESSURA_LOMBADA]} />
      <meshStandardMaterial attach="material-0" color={livro.corLombada} flatShading />
      <meshStandardMaterial attach="material-1" color={livro.corLombada} flatShading />
      <meshStandardMaterial attach="material-2" color={livro.corLombada} flatShading />
      <meshStandardMaterial attach="material-3" color={livro.corLombada} flatShading />
      <meshStandardMaterial
        attach="material-4"
        map={textura}
        normalMap={texturaRelevo}
        normalScale={normalScaleCapaVetor}
        toneMapped={false}
      />
      <meshStandardMaterial attach="material-5" color={livro.corLombada} flatShading />
    </mesh>
  );
}

function LombadaSolida({
  livro,
  zCentroLombada,
}: {
  livro: LivroType;
  zCentroLombada: number;
}) {
  const texturaRelevo = useMemo(
    () => criarTexturaRelevoUnica(`${livro.id}-lombada`),
    [livro.id]
  );

  return (
    <mesh castShadow position={[0, 0, zCentroLombada]} userData={{ livroId: livro.id }}>
      <boxGeometry args={[livro.espessura, livro.altura, ESPESSURA_LOMBADA]} />
      <meshStandardMaterial attach="material-0" color={livro.corLombada} flatShading />
      <meshStandardMaterial attach="material-1" color={livro.corLombada} flatShading />
      <meshStandardMaterial attach="material-2" color={livro.corLombada} flatShading />
      <meshStandardMaterial attach="material-3" color={livro.corLombada} flatShading />
      <meshStandardMaterial
        attach="material-4"
        color={livro.corLombada}
        normalMap={texturaRelevo}
        normalScale={normalScaleCapaVetor}
      />
      <meshStandardMaterial attach="material-5" color={livro.corLombada} flatShading />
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

// Capa frontal/traseira com amassados sutis únicos por livro (seed
// diferente por face, então frente e verso não ficam idênticos).
function FaceCapa({
  livro,
  x,
  zCentro,
  profundidade,
  nomeface,
}: {
  livro: LivroType;
  x: number;
  zCentro: number;
  profundidade: number;
  nomeface: string;
}) {
  const texturaRelevo = useMemo(
    () => criarTexturaRelevoUnica(`${livro.id}-${nomeface}`),
    [livro.id, nomeface]
  );

  return (
    <mesh castShadow position={[x, 0, zCentro]} userData={{ livroId: livro.id }}>
      <boxGeometry args={[ESPESSURA_CAPA, livro.altura, profundidade]} />
      <meshStandardMaterial
        color={livro.corLombada}
        normalMap={texturaRelevo}
        normalScale={normalScaleCapaVetor}
        flatShading={false}
      />
    </mesh>
  );
}

// Bloco de papel com textura de "blocos de páginas" (poucos grupos, com
// juntas irregulares) nas 3 faces onde ele fica exposto: topo (+Y),
// base (-Y) e borda das páginas (-Z). As faces escondidas pelas
// capas/lombada continuam com cor sólida simples.
function BlocoPapel({
  livro,
  espessuraPapel,
  profundidadePapel,
  zCentroPapel,
}: {
  livro: LivroType;
  espessuraPapel: number;
  profundidadePapel: number;
  zCentroPapel: number;
}) {
  const numeroBlocos = calcularNumeroBlocos(espessuraPapel);

  const texturasTopo = useMemo(
    () => criarTexturasPapelUnicas(`${livro.id}-papel-topo`, numeroBlocos),
    [livro.id, numeroBlocos]
  );
  const texturasBase = useMemo(
    () => criarTexturasPapelUnicas(`${livro.id}-papel-base`, numeroBlocos),
    [livro.id, numeroBlocos]
  );
  const texturasBorda = useMemo(
    () => criarTexturasPapelUnicas(`${livro.id}-papel-borda`, numeroBlocos),
    [livro.id, numeroBlocos]
  );

  return (
    <mesh position={[0, 0, zCentroPapel]} userData={{ livroId: livro.id }}>
      <boxGeometry args={[espessuraPapel, livro.altura - 0.006, profundidadePapel]} />
      <meshStandardMaterial attach="material-0" color="#EDE3CC" flatShading />
      <meshStandardMaterial attach="material-1" color="#EDE3CC" flatShading />
      <meshStandardMaterial
        attach="material-2"
        map={texturasTopo.cor}
        normalMap={texturasTopo.relevo}
        normalScale={normalScalePapelVetor}
      />
      <meshStandardMaterial
        attach="material-3"
        map={texturasBase.cor}
        normalMap={texturasBase.relevo}
        normalScale={normalScalePapelVetor}
      />
      <meshStandardMaterial attach="material-4" color="#EDE3CC" flatShading />
      <meshStandardMaterial
        attach="material-5"
        map={texturasBorda.cor}
        normalMap={texturasBorda.relevo}
        normalScale={normalScalePapelVetor}
      />
    </mesh>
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

      <FaceCapa
        livro={livro}
        x={medidas.xCapaFrontal}
        zCentro={medidas.zCentroCapas}
        profundidade={medidas.profundidadeCapas}
        nomeface="frontal"
      />
      <FaceCapa
        livro={livro}
        x={-medidas.xCapaFrontal}
        zCentro={medidas.zCentroCapas}
        profundidade={medidas.profundidadeCapas}
        nomeface="traseira"
      />

      <BlocoPapel
        livro={livro}
        espessuraPapel={medidas.espessuraPapel}
        profundidadePapel={medidas.profundidadePapel}
        zCentroPapel={medidas.zCentroPapel}
      />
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