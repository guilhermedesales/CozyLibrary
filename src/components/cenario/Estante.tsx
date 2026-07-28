import React from 'react';
import { Livro } from './Livro';
import { Livro as LivroType } from '@/types/livro';

const LIVROS_TESTE: LivroType[] = [
  { id: '1', titulo: 'Livro 1', autor: 'Autor A', cor: 'bordo', espessura: 0.18, altura: 0.6 },
  { id: '2', titulo: 'Livro 2', autor: 'Autor B', cor: 'verde', espessura: 0.14, altura: 0.55 },
  { id: '3', titulo: 'Livro 3', autor: 'Autor C', cor: 'azul', espessura: 0.2, altura: 0.62 },
  { id: '4', titulo: 'Livro 4', autor: 'Autor D', cor: 'mostarda', espessura: 0.16, altura: 0.58 },
];

export function Estante() {
  let posicaoAtual = -0.6;
  const posicoesLivros = LIVROS_TESTE.map((livro) => {
    const x = posicaoAtual;
    posicaoAtual += livro.espessura + 0.02;
    return x;
  });

  return (
    <group position={[0, 0, -2.6]}>
      {/* Corpo da estante */}
      <mesh position={[0, 1, 0]} castShadow receiveShadow>
        <boxGeometry args={[2, 2, 0.4]} />
        <meshStandardMaterial color="#5C3A1E" flatShading />
      </mesh>

      {/* Prateleira interna */}
      <mesh position={[0, 0.75, 0.05]} castShadow>
        <boxGeometry args={[1.85, 0.05, 0.35]} />
        <meshStandardMaterial color="#3E2612" flatShading />
      </mesh>

      {/* Livros em cima da prateleira */}
      <group position={[0, 0.78, 0]}>
        {LIVROS_TESTE.map((livro, i) => (
          <Livro key={livro.id} livro={livro} posicaoX={posicoesLivros[i]} />
        ))}
      </group>
    </group>
  );
}