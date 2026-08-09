import React from 'react';
import { View, Text, Pressable, StyleSheet, Switch, ScrollView, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useConfiguracaoLeituraStore } from '@/stores/useConfiguracaoLeituraStore';
import { useCorPapelLeitura } from '@/hooks/useCorPapelLeitura';
import { TEMAS_LEITURA } from '@/constants/temasLeitura';
import { TemaLeitura, OrientacaoLeitura, ModoRolagemLeitura } from '@/types/leitura';
import { SliderBrilho } from './SliderBrilho';
import { BarraProgressoPaginas } from './BarraProgressoPaginas';

export type VisaoPainelLeitura = 'padrao' | 'sumario' | 'aparencia' | 'leitura';

interface Capitulo {
  titulo: string;
  pagina: number;
}

interface PainelInferiorLeituraProps {
  visao: VisaoPainelLeitura;
  onMudarVisao: (visao: VisaoPainelLeitura) => void;
  paginaAtual: number;
  totalPaginas: number;
  onSelecionarPagina: (pagina: number) => void;
  onInicioArrasto: () => void;
  capitulos: Capitulo[];
}

const OPCOES_ORIENTACAO: { chave: OrientacaoLeitura; rotulo: string; icone: keyof typeof Feather.glyphMap }[] = [
  { chave: 'auto', rotulo: 'Auto', icone: 'smartphone' },
  { chave: 'retrato', rotulo: 'Em pé', icone: 'smartphone' },
  { chave: 'paisagem', rotulo: 'Deitado', icone: 'tablet' },
];

const OPCOES_MODO_ROLAGEM: { chave: ModoRolagemLeitura; rotulo: string; icone: keyof typeof Feather.glyphMap }[] = [
  { chave: 'continuo', rotulo: 'Contínuo', icone: 'arrow-down' },
  { chave: 'paginado', rotulo: 'Por página', icone: 'arrow-right' },
];

// Ordem de exibição dos temas na tela de Aparência (não precisa bater
// com a ordem das chaves do objeto TEMAS_LEITURA).
const ORDEM_TEMAS: TemaLeitura[] = ['papel', 'algodao', 'claro', 'sepia', 'noturno', 'escuro'];

export function PainelInferiorLeitura({
  visao,
  onMudarVisao,
  paginaAtual,
  totalPaginas,
  onSelecionarPagina,
  onInicioArrasto,
  capitulos,
}: PainelInferiorLeituraProps) {
  const { height: alturaTela, width: larguraTela } = useWindowDimensions();
  const paisagem = larguraTela > alturaTela;

  // MESMA fonte de cor que a página do PDF. `corPapelComBrilho` já
  // vem escurecida na mesma proporção que o overlay de brilho aplica
  // dentro da WebView — sem isso, o painel ficava sempre na cor
  // "cheia" enquanto a página escurecia com o slider de brilho.
  const { corPapelComBrilho, corTexto } = useCorPapelLeitura();
  const corTextoFraco = corTexto + 'A0';

  const tema = useConfiguracaoLeituraStore((s) => s.tema);
  const brilho = useConfiguracaoLeituraStore((s) => s.brilho);
  const orientacao = useConfiguracaoLeituraStore((s) => s.orientacao);
  const modoRolagem = useConfiguracaoLeituraStore((s) => s.modoRolagem);
  const leituraAutomaticaAtiva = useConfiguracaoLeituraStore((s) => s.leituraAutomaticaAtiva);
  const definirTema = useConfiguracaoLeituraStore((s) => s.definirTema);
  const definirBrilho = useConfiguracaoLeituraStore((s) => s.definirBrilho);
  const definirOrientacao = useConfiguracaoLeituraStore((s) => s.definirOrientacao);

  const alturaMaximaExpandido = paisagem ? alturaTela * 0.55 : alturaTela * 0.62;

  function irParaPagina(pagina: number) {
    onSelecionarPagina(pagina);
  }

  function abrirCapitulo(pagina: number) {
    onSelecionarPagina(pagina);
    onMudarVisao('padrao');
  }

  return (
    <View style={[styles.container, { backgroundColor: corPapelComBrilho }]}>
      {visao === 'padrao' && (
        <>
          <BarraProgressoPaginas
            paginaAtual={paginaAtual}
            totalPaginas={totalPaginas}
            onSelecionarPagina={irParaPagina}
            onInicioArrasto={onInicioArrasto}
            corDestaque={corTexto}
            corTexto={corTexto}
            capitulos={capitulos}
          />

          <View style={[styles.separador, { backgroundColor: corTexto + '20' }]} />

          <View style={styles.linhaNavegacao}>
            <Pressable style={styles.botaoNav} onPress={() => onMudarVisao('sumario')}>
              <Feather name="list" size={19} color={corTexto} />
              <Text style={[styles.rotuloNav, { color: corTexto }]}>Sumário</Text>
            </Pressable>
            <Pressable style={styles.botaoNav} onPress={() => onMudarVisao('aparencia')}>
              <Feather name="sun" size={19} color={corTexto} />
              <Text style={[styles.rotuloNav, { color: corTexto }]}>Aparência</Text>
            </Pressable>
            <Pressable style={styles.botaoNav} onPress={() => onMudarVisao('leitura')}>
              <Feather name="sliders" size={19} color={corTexto} />
              <Text style={[styles.rotuloNav, { color: corTexto }]}>Leitura</Text>
            </Pressable>
          </View>
        </>
      )}

      {visao !== 'padrao' && (
        <View style={{ maxHeight: alturaMaximaExpandido }}>
          <View style={styles.cabecalhoExpandido}>
            <Pressable onPress={() => onMudarVisao('padrao')} hitSlop={8} style={styles.botaoVoltarExpandido}>
              <Feather name="chevron-down" size={20} color={corTexto} />
            </Pressable>
            <Text style={[styles.tituloExpandido, { color: corTexto }]}>
              {visao === 'sumario' ? 'Sumário' : visao === 'aparencia' ? 'Aparência' : 'Leitura'}
            </Text>
            <View style={{ width: 28 }} />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollExpandido}>
            {visao === 'sumario' && (
              <>
                {capitulos.length === 0 ? (
                  <View style={styles.conteudoVazio}>
                    <Feather name="list" size={26} color={corTexto + '50'} />
                    <Text style={[styles.textoVazio, { color: corTextoFraco }]}>
                      Este PDF não possui um sumário navegável.
                    </Text>
                  </View>
                ) : (
                  capitulos.map((capitulo, i) => (
                    <Pressable
                      key={i}
                      style={styles.itemCapitulo}
                      onPress={() => abrirCapitulo(capitulo.pagina)}
                    >
                      <Text style={[styles.textoItemCapitulo, { color: corTexto }]} numberOfLines={1}>
                        {capitulo.titulo}
                      </Text>
                      <Text style={[styles.paginaItemCapitulo, { color: corTextoFraco }]}>
                        {capitulo.pagina}
                      </Text>
                    </Pressable>
                  ))
                )}
              </>
            )}

            {visao === 'aparencia' && (
              <>
                <Text style={[styles.rotuloSecao, { color: corTextoFraco }]}>Tema</Text>
                <View style={styles.gradeTemas}>
                  {ORDEM_TEMAS.map((chave) => {
                    const definicao = TEMAS_LEITURA[chave];
                    const ativo = tema === chave;
                    return (
                      <Pressable key={chave} style={styles.opcaoTema} onPress={() => definirTema(chave)}>
                        <View
                          style={[
                            styles.amostraTema,
                            { backgroundColor: definicao.corAmostra },
                            ativo && { borderColor: corTexto },
                          ]}
                        >
                          <Feather name={definicao.icone} size={18} color={definicao.corIconeAmostra} />
                          {ativo && (
                            <View style={[styles.badgeCheck, { backgroundColor: corTexto }]}>
                              <Feather name="check" size={9} color={definicao.corFundo} />
                            </View>
                          )}
                        </View>
                        <Text
                          style={[styles.rotuloTema, { color: ativo ? corTexto : corTextoFraco }]}
                          numberOfLines={1}
                        >
                          {definicao.rotulo}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.rotuloSecao, { color: corTextoFraco }]}>Brilho</Text>
                <SliderBrilho
                  valor={brilho}
                  onAlterar={definirBrilho}
                  corDestaque={corTexto}
                  corIcone={corTextoFraco}
                />
                <View style={{ height: 20 }} />
              </>
            )}

            {visao === 'leitura' && (
              <>
                <Text style={[styles.rotuloSecao, { color: corTextoFraco }]}>Orientação da tela</Text>
                <View style={styles.linhaOpcoes}>
                  {OPCOES_ORIENTACAO.map((opcao) => {
                    const ativo = orientacao === opcao.chave;
                    return (
                      <Pressable
                        key={opcao.chave}
                        style={[styles.opcao, { backgroundColor: ativo ? corTexto : corTexto + '15' }]}
                        onPress={() => definirOrientacao(opcao.chave)}
                      >
                        <Feather
                          name={opcao.icone}
                          size={15}
                          color={ativo ? corPapelComBrilho : corTexto}
                          style={opcao.chave === 'paisagem' ? styles.iconeRotacionado : undefined}
                        />
                        <Text style={[styles.textoOpcao, { color: ativo ? corPapelComBrilho : corTexto }]}>
                          {opcao.rotulo}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.linhaRotuloComBadge}>
                  <Text style={[styles.rotuloSecao, { color: corTextoFraco, marginBottom: 0 }]}>
                    Modo de rolagem
                  </Text>
                  <View style={[styles.badgeEmBreve, { borderColor: corTextoFraco }]}>
                    <Text style={[styles.textoBadgeEmBreve, { color: corTextoFraco }]}>Em breve</Text>
                  </View>
                </View>
                <View style={[styles.linhaOpcoes, styles.blocoDesabilitado]}>
                  {OPCOES_MODO_ROLAGEM.map((opcao) => {
                    const ativo = modoRolagem === opcao.chave;
                    return (
                      <View
                        key={opcao.chave}
                        style={[styles.opcao, { backgroundColor: ativo ? corTexto + '30' : corTexto + '10' }]}
                      >
                        <Feather name={opcao.icone} size={15} color={corTextoFraco} />
                        <Text style={[styles.textoOpcao, { color: corTextoFraco }]}>{opcao.rotulo}</Text>
                      </View>
                    );
                  })}
                </View>

                <View style={[styles.linhaLeituraAutomatica, styles.blocoDesabilitado]}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.linhaRotuloComBadge}>
                      <Text style={[styles.rotuloOpcaoSimples, { color: corTexto }]}>Leitura automática</Text>
                      <View style={[styles.badgeEmBreve, { borderColor: corTextoFraco }]}>
                        <Text style={[styles.textoBadgeEmBreve, { color: corTextoFraco }]}>Em breve</Text>
                      </View>
                    </View>
                    <Text style={[styles.descricaoOpcaoSimples, { color: corTextoFraco }]}>
                      Avança ou rola as páginas sozinho, num ritmo ajustável
                    </Text>
                  </View>
                  <Switch value={leituraAutomaticaAtiva} disabled trackColor={{ true: corTexto }} />
                </View>
                <View style={{ height: 20 }} />
              </>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 30,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  separador: {
    height: 1,
    marginBottom: 8,
  },
  linhaNavegacao: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  botaoNav: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  rotuloNav: {
    fontSize: 10,
    fontWeight: '600',
  },
  cabecalhoExpandido: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  botaoVoltarExpandido: {
    width: 28,
    alignItems: 'flex-start',
  },
  tituloExpandido: {
    fontSize: 15,
    fontWeight: '700',
  },
  scrollExpandido: {},
  rotuloSecao: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 12,
    marginTop: 6,
  },
  gradeTemas: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 24,
    marginHorizontal: -8,
  },
  opcaoTema: {
    width: '33.33%',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 8,
    marginBottom: 16,
  },
  amostraTema: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  badgeCheck: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rotuloTema: {
    fontSize: 11,
    fontWeight: '600',
  },
  linhaRotuloComBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  badgeEmBreve: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginBottom: 12,
  },
  textoBadgeEmBreve: {
    fontSize: 9,
    fontWeight: '700',
  },
  linhaOpcoes: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  opcao: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 14,
  },
  iconeRotacionado: {
    transform: [{ rotate: '90deg' }],
  },
  textoOpcao: {
    fontSize: 12,
    fontWeight: '600',
  },
  blocoDesabilitado: {
    opacity: 0.75,
  },
  linhaLeituraAutomatica: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rotuloOpcaoSimples: {
    fontSize: 14,
    fontWeight: '700',
  },
  descricaoOpcaoSimples: {
    fontSize: 11,
    marginTop: 3,
  },
  conteudoVazio: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 20,
  },
  textoVazio: {
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  itemCapitulo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  textoItemCapitulo: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    marginRight: 10,
  },
  paginaItemCapitulo: {
    fontSize: 12,
    fontWeight: '600',
  },
});