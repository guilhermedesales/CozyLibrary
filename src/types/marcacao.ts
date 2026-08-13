export interface RetanguloRelativo {
  xProporcional: number;
  yProporcional: number;
  larguraProporcional: number;
  alturaProporcional: number;
}

export type CorDestaque = '#F5D547' | '#6FCF97' | '#56A8E0' | '#EB5757' | '#B57EDC';

export const CORES_DESTAQUE: CorDestaque[] = [
  '#F5D547',
  '#6FCF97',
  '#56A8E0',
  '#EB5757',
  '#B57EDC',
];

export const COR_DESTAQUE_PADRAO: CorDestaque = '#F5D547';

export interface Marcador {
  id: string;
  livroId: string;
  tipo: 'marcador';
  pagina: number;
  criadoEm: number;
}

export interface Destaque {
  id: string;
  livroId: string;
  tipo: 'destaque';
  pagina: number;
  texto: string;
  cor: string;
  // Localização robusta do trecho — relativa à página (0-1), não em
  // px absolutos, para sobreviver a resize/orientação/escala futura.
  // Um trecho pode ocupar várias linhas -> vários retângulos.
  retangulos: RetanguloRelativo[];
  criadoEm: number;
}

export interface Nota {
  id: string;
  livroId: string;
  tipo: 'nota';
  pagina: number;
  // Trecho de texto ao qual a nota está vinculada (contexto,
  // read-only — a nota não edita o PDF).
  texto: string;
  // Conteúdo escrito pelo usuário.
  conteudo: string;
  retangulos: RetanguloRelativo[];
  // Vínculo opcional com um destaque já existente. Nota pode existir
  // sem destaque, e destaque pode existir sem nota — a relação nunca
  // é obrigatória nos dois sentidos.
  destaqueId?: string;
  criadoEm: number;
  atualizadoEm: number;
}

export type Marcacao = Marcador | Destaque | Nota;