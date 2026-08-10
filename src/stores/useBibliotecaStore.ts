import { create } from 'zustand';
import { ConfiguracaoLombada, Livro } from '@/types/livro';

interface Estante {
  id: string;
  nome: string;
  livroIds: string[];
}

interface BibliotecaState {
  estantes: Estante[];
  livros: Livro[];
  livroSelecionadoId: string | null;
  adicionarLivro: (livro: Livro) => void;
  removerLivro: (livroId: string) => void;
  selecionarLivro: (livroId: string | null) => void;
  salvarEdicaoLombada: (
    livroId: string,
    configuracao: ConfiguracaoLombada,
    novoCaminhoImagemLombada: string
  ) => void;
  atualizarLivro: (livroId: string, alteracoes: Partial<Livro>) => void;
  atualizarProgressoLeitura: (livroId: string, paginaAtual: number) => void;
}

export const useBibliotecaStore = create<BibliotecaState>((set) => ({
  estantes: [
    { id: 'estante-principal', nome: 'Estante Principal', livroIds: [] },
  ],
  livros: [],
  livroSelecionadoId: null,

  adicionarLivro: (livro) =>
    set((state) => ({
      livros: [...state.livros, livro],
      estantes: state.estantes.map((estante) =>
        estante.id === livro.estanteId
          ? { ...estante, livroIds: [...estante.livroIds, livro.id] }
          : estante
      ),
    })),

  removerLivro: (livroId) =>
    set((state) => ({
      livros: state.livros.filter((l) => l.id !== livroId),
      estantes: state.estantes.map((estante) => ({
        ...estante,
        livroIds: estante.livroIds.filter((id) => id !== livroId),
      })),
    })),

  selecionarLivro: (livroId) => set({ livroSelecionadoId: livroId }),

  salvarEdicaoLombada: (livroId, configuracao, novoCaminhoImagemLombada) =>
    set((state) => ({
      livros: state.livros.map((livro) =>
        livro.id === livroId
          ? {
              ...livro,
              configuracaoLombada: configuracao,
              caminhoImagemLombada: novoCaminhoImagemLombada,
            }
          : livro
      ),
    })),

  // Atualização genérica de campos do livro — usada pelo painel de ações
  // para nome, autor, gênero, nota e favorito (edição direta, sem passar
  // por uma tela separada).
  atualizarLivro: (livroId, alteracoes) =>
    set((state) => ({
      livros: state.livros.map((livro) =>
        livro.id === livroId ? { ...livro, ...alteracoes } : livro
      ),
    })),

  // Separada da atualizarLivro genérica porque é chamada com muito mais
  // frequência (a cada troca de página detectada na leitura) — deixa a
  // intenção clara e facilita adicionar throttling específico aqui no
  // futuro, se necessário, sem afetar as outras atualizações.
  atualizarProgressoLeitura: (livroId, paginaAtual) =>
    set((state) => ({
      livros: state.livros.map((livro) =>
        livro.id === livroId ? { ...livro, paginaAtual } : livro
      ),
    })),
}));