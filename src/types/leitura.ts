export type TemaLeitura = 'papel' | 'claro' | 'algodao' | 'sepia' | 'noturno' | 'escuro';

export type OrientacaoLeitura = 'auto' | 'retrato' | 'paisagem';

// Ainda não implementados de verdade (ver observação na tela de
// leitura) — só guardados aqui pra já existir o tipo quando entrarem.
export type ModoRolagemLeitura = 'continuo' | 'paginado';

export interface ConfiguracaoLeitura {
  tema: TemaLeitura;
  brilho: number;
  orientacao: OrientacaoLeitura;
  modoRolagem: ModoRolagemLeitura;
  leituraAutomaticaAtiva: boolean;
}