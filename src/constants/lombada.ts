import { CorLivro, FonteLombada } from '@/types/livro';

export const CORES_LOMBADA: Record<CorLivro, string> = {
  bordo: '#7B2D3B',
  verde: '#3F5D3A',
  azul: '#2C4A6E',
  mostarda: '#C9962C',
  terracota: '#B5522E',
  grafite: '#3A3A3A',
};

// Limite de deslocamento (-1 a 1) em cada eixo do posicionamento livre.
export const LIMITE_POSICAO_TEXTO = 1;

export const PASSO_TAMANHO_FONTE = 0.15;
export const TAMANHO_FONTE_MINIMO = 0.4;
export const TAMANHO_FONTE_MAXIMO = 2;
export const TAMANHO_FONTE_PADRAO = 1;

export const MAXIMO_CAMADAS_TEXTO = 4;

export const PASSO_ROTACAO = 15; // graus por toque no botão de girar
export const ROTACAO_MINIMA = -180;
export const ROTACAO_MAXIMA = 180;
export const ROTACAO_PADRAO = -90; // vertical, lendo de baixo pra cima (comportamento original)

export const PASSO_ESPACAMENTO_LETRAS = 0.5;
export const ESPACAMENTO_LETRAS_MINIMO = 0;
export const ESPACAMENTO_LETRAS_MAXIMO = 4;

export const FONTES_LOMBADA: Record<FonteLombada, string> = {
  'sans-serif': 'Padrão',
  serif: 'Serifada',
  monospace: 'Monoespaçada',
  Georgia: 'Georgia',
  'Courier New': 'Datilografada',
  'Trebuchet MS': 'Arredondada',
};