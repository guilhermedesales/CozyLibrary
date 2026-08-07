import React, { useMemo } from 'react';
import { SharedValue } from 'react-native-reanimated';
import { LivroInteragivel } from './LivroInteragivel';
import { useBibliotecaStore } from '@/stores/useBibliotecaStore';

const LARGURA_UTIL_PRATELEIRA = 1.7;
const OFFSET_Z_ESTANTE = -2.6; // mesma posição que o grupo da estante tinha

interface EstanteProps {
  rotacaoLivroY: SharedValue<number>;
  rotacaoLivroX: SharedValue<number>;
}

export function Estante({ rotacaoLivroY, rotacaoLivroX }: EstanteProps) {
  const todosLivros = useBibliotecaStore((state) => state.livros);

  const livros = useMemo(
    () => todosLivros.filter((l) => l.estanteId === 'estante-principal'),
    [todosLivros]
  );

  const posicoesLivros = useMemo(() => {
    const espacamento = 0.015;
    const larguraTotal = livros.reduce(
      (soma, livro) => soma + livro.espessura + espacamento,
      -espacamento
    );
    const inicioX = -Math.min(larguraTotal, LARGURA_UTIL_PRATELEIRA) / 2;

    let posicaoAtual = inicioX;
    return livros.map((livro) => {
      const x = posicaoAtual + livro.espessura / 2;
      posicaoAtual += livro.espessura + espacamento;
      return x;
    });
  }, [livros]);

  return (
    <>
      <group position={[0, 0, OFFSET_Z_ESTANTE]}>
        <mesh position={[0, 1, 0]} castShadow receiveShadow>
          <boxGeometry args={[2, 2, 0.4]} />
          <meshStandardMaterial color="#5C3A1E" flatShading />
        </mesh>

        <mesh position={[0, 0.75, 0.05]} castShadow>
          <boxGeometry args={[1.85, 0.05, 0.35]} />
          <meshStandardMaterial color="#3E2612" flatShading />
        </mesh>
      </group>

      {livros.map((livro, i) => (
        <LivroInteragivel
          key={livro.id}
          livro={livro}
          posicaoXMundo={posicoesLivros[i]}
          offsetZMundo={OFFSET_Z_ESTANTE}
          rotacaoLivroY={rotacaoLivroY}
          rotacaoLivroX={rotacaoLivroX}
        />
      ))}
    </>
  );
}