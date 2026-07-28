import React from 'react';
import { Livro as LivroType, CorLivro } from '@/types/livro';

const MAPA_COR: Record<CorLivro, string> = {
  bordo: '#8B2635',
  verde: '#3E6B54',
  azul: '#33507A',
  mostarda: '#D6A24A',
  terracota: '#B5613F',
  grafite: '#3A3A3A',
};

interface LivroProps {
  livro: LivroType;
  posicaoX: number;
}

export function Livro({ livro, posicaoX }: LivroProps) {
  return (
    <mesh position={[posicaoX, livro.altura / 2, 0.15]} castShadow>
      <boxGeometry args={[livro.espessura, livro.altura, 0.3]} />
      <meshStandardMaterial color={MAPA_COR[livro.cor]} flatShading />
    </mesh>
  );
}