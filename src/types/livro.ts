export type CorLivro =
  | 'bordo' | 'verde' | 'azul' | 'mostarda' | 'terracota' | 'grafite';

export type FonteLombada =
  | 'sans-serif' | 'serif' | 'monospace' | 'Georgia' | 'Courier New' | 'Trebuchet MS';

export interface CamadaTexto {
  id: string;
  texto: string;
  tamanho: number; // multiplicador de fonte: 0.5 (pequeno) a 2 (grande), 1 = padrão
  posicaoX: number; // -1 a 1, deslocamento horizontal (largura fina da lombada)
  posicaoY: number; // -1 a 1, deslocamento vertical (comprimento da lombada)
  rotacao: number; // graus, -180 a 180. -90 = texto na vertical (padrão), 0 = texto em pé/horizontal
  fonte: FonteLombada;
  espacamentoLetras: number; // px extra entre letras, 0 a 4
}

export interface ConfiguracaoLombada {
  camadasTexto: CamadaTexto[];
  corSolida?: string; // se definida, ignora a textura herdada da capa e pinta a lombada com essa cor sólida
}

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
  caminhoImagemLombada?: string; // caminho local da imagem da lombada gerada
  estanteId: string;
  configuracaoLombada?: ConfiguracaoLombada;

  // Metadados de organização/busca (preparação para a feature de busca futura)
  genero?: string;
  favorito?: boolean;

  // Base do futuro sistema "IMDB para livros" — por ora só uma nota
  // geral 0-10. Nota por capítulo/gráficos fica pra depois.
  nota?: number;

  // Progresso de leitura. paginaAtual é a última página que o
  // IntersectionObserver da tela de leitura detectou como mais visível.
  paginaAtual?: number;
}