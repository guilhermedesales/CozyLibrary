// Espessura mínima e máxima da lombada (em unidades 3D)
const ESPESSURA_MINIMA = 0.035;
const ESPESSURA_MAXIMA = 0.14;

// Referência: livros costumam variar de ~20 a ~800 páginas
const PAGINAS_MINIMAS_REFERENCIA = 20;
const PAGINAS_MAXIMAS_REFERENCIA = 800;

export function calcularEspessura(numeroPaginas: number): number {
  const paginasClampadas = Math.min(
    Math.max(numeroPaginas, PAGINAS_MINIMAS_REFERENCIA),
    PAGINAS_MAXIMAS_REFERENCIA
  );

  const proporcao =
    (paginasClampadas - PAGINAS_MINIMAS_REFERENCIA) /
    (PAGINAS_MAXIMAS_REFERENCIA - PAGINAS_MINIMAS_REFERENCIA);

  return ESPESSURA_MINIMA + proporcao * (ESPESSURA_MAXIMA - ESPESSURA_MINIMA);
}

export const ALTURA_PADRAO_LIVRO = 0.5;