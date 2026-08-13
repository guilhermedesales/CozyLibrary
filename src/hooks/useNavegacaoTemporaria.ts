import { useCallback, useRef, useState } from 'react';

// Hook genérico de "modo navegação temporária" — guarda a página em
// que o usuário estava ANTES de pular pra outro lugar do documento
// (via uma marcação, um resultado de busca, etc.) e permite voltar
// pra ela com um toque. Feito pra ser reaproveitado por qualquer
// feature que faça esse tipo de salto (Sumário hoje, Busca avançada
// no futuro) — não tem nada específico de marcação aqui dentro.
//
// Regra importante: se o usuário já está em modo navegação e pula
// pra uma SEGUNDA marcação sem voltar antes, a âncora original NÃO é
// sobrescrita — ele quer voltar pro lugar onde estava lendo de
// verdade, não pro meio de um pulo anterior.
interface NavegacaoTemporariaState {
  emNavegacao: boolean;
  paginaAncora: number | null;
}

export function useNavegacaoTemporaria() {
  const [estado, setEstado] = useState<NavegacaoTemporariaState>({
    emNavegacao: false,
    paginaAncora: null,
  });

  const iniciarNavegacao = useCallback((paginaAtual: number) => {
    setEstado((atual) => {
      if (atual.emNavegacao) return atual;
      return { emNavegacao: true, paginaAncora: paginaAtual };
    });
  }, []);

  const sairNavegacao = useCallback(() => {
    setEstado({ emNavegacao: false, paginaAncora: null });
  }, []);

  return {
    emNavegacao: estado.emNavegacao,
    paginaAncora: estado.paginaAncora,
    iniciarNavegacao,
    sairNavegacao,
  };
}