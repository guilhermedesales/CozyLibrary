export type CorLivro =
  | 'bordo' | 'verde' | 'azul' | 'mostarda' | 'terracota' | 'grafite';

export interface Livro {
  id: string;
  titulo: string;
  autor: string;
  corLombada: string; // cor média extraída da capa, ex: "#8B5E34"
  numeroPaginas: number;
  espessura: number; // calculada a partir do número de páginas
  altura: number;
  caminhoArquivoPdf: string; // caminho local do PDF copiado
  caminhoImagemCapa: string; // caminho local da imagem da capa gerada
  caminhoImagemLombada?: string; // caminho local da imagem da lombada gerada (fatia da capa + título). Opcional para compatibilidade com livros importados antes dessa feature.
  estanteId: string;
}