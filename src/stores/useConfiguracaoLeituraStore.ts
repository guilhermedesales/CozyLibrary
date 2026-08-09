import { create } from 'zustand';
import { ConfiguracaoLeitura } from '@/types/leitura';
import { CONFIGURACAO_LEITURA_PADRAO } from '@/constants/temasLeitura';

interface ConfiguracaoLeituraState extends ConfiguracaoLeitura {
  definirTema: (tema: ConfiguracaoLeitura['tema']) => void;
  definirBrilho: (brilho: number) => void;
  definirOrientacao: (orientacao: ConfiguracaoLeitura['orientacao']) => void;
  definirModoRolagem: (modo: ConfiguracaoLeitura['modoRolagem']) => void;
  alternarLeituraAutomatica: () => void;
  definirTipoLeituraAutomatica: (tipo: ConfiguracaoLeitura['tipoLeituraAutomatica']) => void;
  definirVelocidadeLeituraAutomatica: (segundos: number) => void;
  definirVelocidadeRolagemAutomatica: (pxPorSegundo: number) => void;
}

export const useConfiguracaoLeituraStore = create<ConfiguracaoLeituraState>((set) => ({
  ...CONFIGURACAO_LEITURA_PADRAO,

  definirTema: (tema) => set({ tema }),
  definirBrilho: (brilho) => set({ brilho }),
  definirOrientacao: (orientacao) => set({ orientacao }),
  definirModoRolagem: (modoRolagem) => set({ modoRolagem }),
  alternarLeituraAutomatica: () =>
    set((state) => ({ leituraAutomaticaAtiva: !state.leituraAutomaticaAtiva })),
  definirTipoLeituraAutomatica: (tipoLeituraAutomatica) => set({ tipoLeituraAutomatica }),
  definirVelocidadeLeituraAutomatica: (velocidadeLeituraAutomaticaSegundos) =>
    set({ velocidadeLeituraAutomaticaSegundos }),
  definirVelocidadeRolagemAutomatica: (velocidadeRolagemAutomaticaPxSegundo) =>
    set({ velocidadeRolagemAutomaticaPxSegundo }),
}));