import { create } from 'zustand';

interface EstatisticasLivro {
  tempoLeituraSegundos: number;
  numeroSessoes: number;
}

interface EstatisticasLeituraState {
  // Chaveado por id do livro. Assim como o resto do app hoje (ver
  // CONTEXTO.md, item "Persistência local"), isso é só em memória —
  // perde tudo ao reiniciar o app até termos AsyncStorage/SQLite.
  porLivro: Record<string, EstatisticasLivro>;
  registrarSessao: (livroId: string, segundosNestaSessao: number) => void;
  obterEstatisticas: (livroId: string) => EstatisticasLivro;
}

const ESTATISTICAS_VAZIAS: EstatisticasLivro = { tempoLeituraSegundos: 0, numeroSessoes: 0 };

// Sessões mais curtas que isso são descartadas — evita contar uma
// abertura acidental (ex: toque errado, volta na hora) como sessão de
// leitura de verdade.
const DURACAO_MINIMA_SESSAO_SEGUNDOS = 10;

export const useEstatisticasLeituraStore = create<EstatisticasLeituraState>((set, get) => ({
  porLivro: {},

  registrarSessao: (livroId, segundosNestaSessao) => {
    if (segundosNestaSessao < DURACAO_MINIMA_SESSAO_SEGUNDOS) return;
    set((state) => {
      const atual = state.porLivro[livroId] ?? ESTATISTICAS_VAZIAS;
      return {
        porLivro: {
          ...state.porLivro,
          [livroId]: {
            tempoLeituraSegundos: atual.tempoLeituraSegundos + segundosNestaSessao,
            numeroSessoes: atual.numeroSessoes + 1,
          },
        },
      };
    });
  },

  // Retorna sempre uma referência estável (o objeto salvo, ou a
  // mesma constante ESTATISTICAS_VAZIAS) — importante pra poder ser
  // usado direto dentro de um seletor do Zustand sem cair na
  // armadilha de objeto novo a cada render (ver item 1 do
  // CONTEXTO.md).
  obterEstatisticas: (livroId) => get().porLivro[livroId] ?? ESTATISTICAS_VAZIAS,
}));