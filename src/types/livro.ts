export type CorLivro =
  | 'bordo' | 'verde' | 'azul' | 'mostarda' | 'terracota' | 'grafite';

export interface Livro {
  id: string;
  titulo: string;
  autor: string;
  cor: CorLivro;
  espessura: number;
  altura: number;
}