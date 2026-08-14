// Formato interno do CozyLibrary para resultados de dicionário — a UI
// (DicionarioSheet) só conhece ESTE formato, nunca a resposta bruta
// da fonte. Se a fonte mudar no futuro, só o dictionaryService.ts
// precisa mudar.

export interface ResultadoDicionario {
  palavra: string;
  fonetica?: string;
  // Vem de {{etimologia|pt}} no Wikitexto do Wikcionário. A UI pode
  // ignorar esse campo por enquanto — ele existe pra não perder a
  // informação.
  etimologia?: string;
  significados: SignificadoDicionario[];
}

export interface SignificadoDicionario {
  classeGramatical?: string;
  definicoes: DefinicaoDicionario[];
}

export interface DefinicaoDicionario {
  definicao: string;
  exemplo?: string;
  // Não preenchido na v1 (ver seção "Sinônimos" do pedido original —
  // a associação "De 4:" com o índice da definição é frágil demais
  // pra extrair com confiança agora). O campo continua aqui pra não
  // exigir mudança de tipo quando isso for implementado depois.
  sinonimos?: string[];
}

// Idiomas suportados hoje — union literal em vez de string solta pra
// já deixar o compilador reclamar se alguém tentar usar um idioma
// não mapeado no serviço.
export type IdiomaDicionario = 'pt-BR';

export type EstadoConsultaDicionario =
  | { tipo: 'idle' }
  | { tipo: 'carregando' }
  | { tipo: 'sucesso'; resultado: ResultadoDicionario }
  | { tipo: 'naoEncontrado'; palavra: string }
  | { tipo: 'erro'; mensagem: string }
  // Seleção não é uma única palavra e a fonte atual não suporta
  // expressões/locuções (ver seção 4 do pedido original).
  | { tipo: 'naoSuportado' };