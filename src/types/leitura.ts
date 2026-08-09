export type TemaLeitura = 'papel' | 'claro' | 'algodao' | 'sepia' | 'noturno' | 'escuro';

export type OrientacaoLeitura = 'auto' | 'retrato' | 'paisagem';

export type ModoRolagemLeitura = 'continuo' | 'paginado';

// 'pular': avança pra próxima página de uma vez, de tempos em tempos
//          — funciona nos dois modos de rolagem.
// 'rolar': rola a tela suavemente, em velocidade constante — só faz
//          sentido (e só fica disponível) no modo de rolagem
//          'continuo', já que no 'paginado' não existe scroll.
export type TipoLeituraAutomatica = 'pular' | 'rolar';

export interface ConfiguracaoLeitura {
  tema: TemaLeitura;
  brilho: number;
  orientacao: OrientacaoLeitura;
  modoRolagem: ModoRolagemLeitura;
  leituraAutomaticaAtiva: boolean;
  tipoLeituraAutomatica: TipoLeituraAutomatica;
  // Usado quando tipoLeituraAutomatica === 'pular': segundos parado
  // em cada página antes de avançar.
  velocidadeLeituraAutomaticaSegundos: number;
  // Usado quando tipoLeituraAutomatica === 'rolar': pixels por
  // segundo de rolagem contínua.
  velocidadeRolagemAutomaticaPxSegundo: number;
  // Se true, a leitura automática já liga sozinha assim que o livro
  // é aberto (com o tipo/velocidade salvos da última vez).
  continuarAutomaticamenteAoAbrir: boolean;
}