import { create } from 'zustand';
import { Marcacao, Destaque, Nota, RetanguloRelativo, COR_DESTAQUE_PADRAO } from '@/types/marcacao';

function gerarId(prefixo: string) {
  return `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// IMPORTANTE (regra do projeto, Zustand + React 19): o store expõe só
// o array bruto `marcacoes`. Qualquer filtragem/derivação (por
// livroId, por página, por tipo) deve ser feita com `useMemo` no
// componente que consome — nunca dentro de um seletor aqui.
interface MarcacoesState {
  marcacoes: Marcacao[];

  // ---- Marcador de página (1 por página) ----
  adicionarMarcador: (livroId: string, pagina: number) => void;
  removerMarcadorDaPagina: (livroId: string, pagina: number) => void;

  // ---- Destaque ----
  adicionarDestaque: (
    livroId: string,
    pagina: number,
    texto: string,
    retangulos: RetanguloRelativo[],
    cor?: string
  ) => Destaque;
  atualizarDestaque: (id: string, alteracoes: Partial<Pick<Destaque, 'cor'>>) => void;
  removerDestaque: (id: string) => void;

  // ---- Nota ----
  adicionarNota: (
    livroId: string,
    pagina: number,
    texto: string,
    retangulos: RetanguloRelativo[],
    conteudo: string,
    destaqueId?: string
  ) => Nota;
  atualizarNota: (id: string, conteudo: string) => void;
  removerNota: (id: string) => void;
}

export const useMarcacoesStore = create<MarcacoesState>((set) => ({
  marcacoes: [],

  adicionarMarcador: (livroId, pagina) =>
    set((state) => {
      // Nunca criar dois marcadores iguais para a mesma página.
      const jaExiste = state.marcacoes.some(
        (m) => m.tipo === 'marcador' && m.livroId === livroId && m.pagina === pagina
      );
      if (jaExiste) return state;
      return {
        marcacoes: [
          ...state.marcacoes,
          { id: gerarId('marcador'), livroId, tipo: 'marcador', pagina, criadoEm: Date.now() },
        ],
      };
    }),

  removerMarcadorDaPagina: (livroId, pagina) =>
    set((state) => ({
      marcacoes: state.marcacoes.filter(
        (m) => !(m.tipo === 'marcador' && m.livroId === livroId && m.pagina === pagina)
      ),
    })),

  adicionarDestaque: (livroId, pagina, texto, retangulos, cor = COR_DESTAQUE_PADRAO) => {
    const novo: Destaque = {
      id: gerarId('destaque'),
      livroId,
      tipo: 'destaque',
      pagina,
      texto,
      cor,
      retangulos,
      criadoEm: Date.now(),
    };
    set((state) => ({ marcacoes: [...state.marcacoes, novo] }));
    return novo;
  },

  atualizarDestaque: (id, alteracoes) =>
    set((state) => ({
      marcacoes: state.marcacoes.map((m) =>
        m.id === id && m.tipo === 'destaque' ? { ...m, ...alteracoes } : m
      ),
    })),

  // Excluir destaque NUNCA exclui uma nota vinculada — a nota
  // continua existindo como nota independente (só perde o vínculo
  // visual de "está sobre um trecho destacado").
  removerDestaque: (id) =>
    set((state) => ({
      marcacoes: state.marcacoes.filter((m) => m.id !== id),
    })),

  adicionarNota: (livroId, pagina, texto, retangulos, conteudo, destaqueId) => {
    const agora = Date.now();
    const nova: Nota = {
      id: gerarId('nota'),
      livroId,
      tipo: 'nota',
      pagina,
      texto,
      conteudo,
      retangulos,
      destaqueId,
      criadoEm: agora,
      atualizadoEm: agora,
    };
    set((state) => ({ marcacoes: [...state.marcacoes, nova] }));
    return nova;
  },

  atualizarNota: (id, conteudo) =>
    set((state) => ({
      marcacoes: state.marcacoes.map((m) =>
        m.id === id && m.tipo === 'nota' ? { ...m, conteudo, atualizadoEm: Date.now() } : m
      ),
    })),

  // Excluir nota NUNCA exclui um destaque relacionado.
  removerNota: (id) =>
    set((state) => ({
      marcacoes: state.marcacoes.filter((m) => m.id !== id),
    })),
}));