import { create } from 'zustand';
import { ConfiguracaoLeitura } from '@/types/leitura';
import { CONFIGURACAO_LEITURA_PADRAO } from '@/constants/temasLeitura';

interface ConfiguracaoLeituraState extends ConfiguracaoLeitura {
  // Nonce incrementado pelo botão "reiniciar" da leitura automática.
  // Não representa nenhum dado de configuração em si — só serve pra
  // telas de leitura reagirem (via useEffect com essa dependência) e
  // reiniciarem o ciclo de avanço/rolagem do zero, mesmo que nenhum
  // outro valor tenha mudado.
  cicloReinicioLeituraAutomatica: number;

  definirTema: (tema: ConfiguracaoLeitura['tema']) => void;
  definirBrilho: (brilho: number) => void;
  definirOrientacao: (orientacao: ConfiguracaoLeitura['orientacao']) => void;
  definirModoRolagem: (modo: ConfiguracaoLeitura['modoRolagem']) => void;
  alternarLeituraAutomatica: () => void;
  definirLeituraAutomaticaAtiva: (ativa: boolean) => void;
  definirTipoLeituraAutomatica: (tipo: ConfiguracaoLeitura['tipoLeituraAutomatica']) => void;
  definirVelocidadeLeituraAutomatica: (segundos: number) => void;
  definirVelocidadeRolagemAutomatica: (pxPorSegundo: number) => void;
  definirContinuarAutomaticamenteAoAbrir: (valor: boolean) => void;
  reiniciarLeituraAutomatica: () => void;
}

export const useConfiguracaoLeituraStore = create<ConfiguracaoLeituraState>((set) => ({
  ...CONFIGURACAO_LEITURA_PADRAO,
  cicloReinicioLeituraAutomatica: 0,

  definirTema: (tema) => set({ tema }),
  definirBrilho: (brilho) => set({ brilho }),
  definirOrientacao: (orientacao) => set({ orientacao }),
  definirModoRolagem: (modoRolagem) => set({ modoRolagem }),
  alternarLeituraAutomatica: () =>
    set((state) => ({ leituraAutomaticaAtiva: !state.leituraAutomaticaAtiva })),
  definirLeituraAutomaticaAtiva: (leituraAutomaticaAtiva) => set({ leituraAutomaticaAtiva }),
  definirTipoLeituraAutomatica: (tipoLeituraAutomatica) => set({ tipoLeituraAutomatica }),
  definirVelocidadeLeituraAutomatica: (velocidadeLeituraAutomaticaSegundos) =>
    set({ velocidadeLeituraAutomaticaSegundos }),
  definirVelocidadeRolagemAutomatica: (velocidadeRolagemAutomaticaPxSegundo) =>
    set({ velocidadeRolagemAutomaticaPxSegundo }),
  definirContinuarAutomaticamenteAoAbrir: (continuarAutomaticamenteAoAbrir) =>
    set({ continuarAutomaticamenteAoAbrir }),
  reiniciarLeituraAutomatica: () =>
    set((state) => ({ cicloReinicioLeituraAutomatica: state.cicloReinicioLeituraAutomatica + 1 })),
}));