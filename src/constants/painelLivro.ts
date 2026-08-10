// Constantes usadas pelo painel de ações do livro (PainelAcaoLivro).
// Ficam num arquivo separado de constants/livro.ts para não mexer em
// nada relacionado a cálculo de espessura/dimensões físicas do livro.

export const GENEROS_PADRAO = [
  'Ficção',
  'Não-ficção',
  'Fantasia',
  'Romance',
  'Terror',
  'Suspense',
  'Biografia',
  'Autoajuda',
] as const;

export const NOTA_MINIMA = 0;
export const NOTA_MAXIMA = 10;
export const PASSO_NOTA = 0.5;

export const LIMITE_CARACTERES_TITULO = 60;
export const LIMITE_CARACTERES_AUTOR = 60;
export const LIMITE_CARACTERES_GENERO_CUSTOM = 24;