import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Switch,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useConfiguracaoLeituraStore } from "@/stores/useConfiguracaoLeituraStore";
import { useEstatisticasLeituraStore } from "@/stores/useEstatisticasLeituraStore";
import { useCorPapelLeitura } from "@/hooks/useCorPapelLeitura";
import {
  TEMAS_LEITURA,
  VELOCIDADE_PULAR_MIN_SEGUNDOS,
  VELOCIDADE_PULAR_MAX_SEGUNDOS,
  VELOCIDADE_ROLAGEM_MIN_PX_SEGUNDO,
  VELOCIDADE_ROLAGEM_MAX_PX_SEGUNDO,
} from "@/constants/temasLeitura";
import {
  formatarDuracao,
  formatarTempoRestante,
} from "@/utils/formatarTempoLeitura";
import {
  proporcaoParaSegundosPular,
  segundosParaProporcaoPular,
  proporcaoParaVelocidadeRolar,
  velocidadeParaProporcaoRolar,
} from "@/utils/velocidadeLeituraAutomatica";
import {
  TemaLeitura,
  OrientacaoLeitura,
  ModoRolagemLeitura,
  TipoLeituraAutomatica,
} from "@/types/leitura";
import { Marcacao } from "@/types/marcacao";
import { SliderBrilho } from "./SliderBrilho";
import { SliderVelocidadeLeitura } from "./SliderVelocidadeLeitura";
import { BarraProgressoPaginas } from "./BarraProgressoPaginas";

export type VisaoPainelLeitura = "padrao" | "sumario" | "aparencia" | "leitura";
type SubVisaoLeitura = "ajustes" | "estatisticas";
// Sub-abas dentro de "Sumário" — capítulos (sumário navegável do PDF)
// e marcações (marcadores/destaques/notas), no mesmo padrão de
// "Ajustes"/"Estatísticas" dentro de "Leitura".
type SubVisaoSumario = "capitulos" | "marcacoes";
type CategoriaMarcacao = "todas" | "destaque" | "nota" | "marcador";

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
  livroId: string;
  marcacoes: Marcacao[];
  onNavegarMarcacao: (marcacao: Marcacao) => void;
  onExcluirMarcacao: (marcacao: Marcacao) => void;
}

const OPCOES_ORIENTACAO: {
  chave: OrientacaoLeitura;
  rotulo: string;
  icone: keyof typeof Feather.glyphMap;
}[] = [
  { chave: "auto", rotulo: "Auto", icone: "smartphone" },
  { chave: "retrato", rotulo: "Em pé", icone: "smartphone" },
  { chave: "paisagem", rotulo: "Deitado", icone: "tablet" },
];

const OPCOES_MODO_ROLAGEM: {
  chave: ModoRolagemLeitura;
  rotulo: string;
  icone: keyof typeof Feather.glyphMap;
}[] = [
  { chave: "continuo", rotulo: "Contínuo", icone: "arrow-down" },
  { chave: "paginado", rotulo: "Por página", icone: "arrow-right" },
];

const OPCOES_TIPO_LEITURA_AUTOMATICA: {
  chave: TipoLeituraAutomatica;
  rotulo: string;
}[] = [
  { chave: "pular", rotulo: "Pular página" },
  { chave: "rolar", rotulo: "Rolar suave" },
];

const ORDEM_TEMAS: TemaLeitura[] = [
  "papel",
  "algodao",
  "claro",
  "sepia",
  "noturno",
  "escuro",
];

const ABAS_MARCACOES: { chave: CategoriaMarcacao; rotulo: string }[] = [
  { chave: "todas", rotulo: "Todas" },
  { chave: "destaque", rotulo: "Destaques" },
  { chave: "nota", rotulo: "Notas" },
  { chave: "marcador", rotulo: "Marcadores" },
];

function iconePara(tipo: Marcacao["tipo"]): keyof typeof Feather.glyphMap {
  if (tipo === "destaque") return "edit-2";
  if (tipo === "nota") return "edit-3";
  return "bookmark";
}

export function PainelInferiorLeitura({
  visao,
  onMudarVisao,
  paginaAtual,
  totalPaginas,
  onSelecionarPagina,
  onInicioArrasto,
  capitulos,
  livroId,
  marcacoes,
  onNavegarMarcacao,
  onExcluirMarcacao,
}: PainelInferiorLeituraProps) {
  const { height: alturaTela, width: larguraTela } = useWindowDimensions();
  const paisagem = larguraTela > alturaTela;

  const { corPapelComBrilho, corTexto } = useCorPapelLeitura();
  const corTextoFraco = corTexto + "A0";

  const [subVisaoLeitura, setSubVisaoLeitura] =
    useState<SubVisaoLeitura>("ajustes");
  const [subVisaoSumario, setSubVisaoSumario] =
    useState<SubVisaoSumario>("capitulos");
  const [categoriaMarcacao, setCategoriaMarcacao] =
    useState<CategoriaMarcacao>("todas");

  const tema = useConfiguracaoLeituraStore((s) => s.tema);
  const brilho = useConfiguracaoLeituraStore((s) => s.brilho);
  const orientacao = useConfiguracaoLeituraStore((s) => s.orientacao);
  const modoRolagem = useConfiguracaoLeituraStore((s) => s.modoRolagem);
  const leituraAutomaticaAtiva = useConfiguracaoLeituraStore(
    (s) => s.leituraAutomaticaAtiva,
  );
  const tipoLeituraAutomatica = useConfiguracaoLeituraStore(
    (s) => s.tipoLeituraAutomatica,
  );
  const velocidadeLeituraAutomaticaSegundos = useConfiguracaoLeituraStore(
    (s) => s.velocidadeLeituraAutomaticaSegundos,
  );
  const velocidadeRolagemAutomaticaPxSegundo = useConfiguracaoLeituraStore(
    (s) => s.velocidadeRolagemAutomaticaPxSegundo,
  );
  const continuarAutomaticamenteAoAbrir = useConfiguracaoLeituraStore(
    (s) => s.continuarAutomaticamenteAoAbrir,
  );
  const definirTema = useConfiguracaoLeituraStore((s) => s.definirTema);
  const definirBrilho = useConfiguracaoLeituraStore((s) => s.definirBrilho);
  const definirOrientacao = useConfiguracaoLeituraStore(
    (s) => s.definirOrientacao,
  );
  const definirModoRolagem = useConfiguracaoLeituraStore(
    (s) => s.definirModoRolagem,
  );
  const definirLeituraAutomaticaAtiva = useConfiguracaoLeituraStore(
    (s) => s.definirLeituraAutomaticaAtiva,
  );
  const definirTipoLeituraAutomatica = useConfiguracaoLeituraStore(
    (s) => s.definirTipoLeituraAutomatica,
  );
  const definirVelocidadeLeituraAutomatica = useConfiguracaoLeituraStore(
    (s) => s.definirVelocidadeLeituraAutomatica,
  );
  const definirVelocidadeRolagemAutomatica = useConfiguracaoLeituraStore(
    (s) => s.definirVelocidadeRolagemAutomatica,
  );
  const definirContinuarAutomaticamenteAoAbrir = useConfiguracaoLeituraStore(
    (s) => s.definirContinuarAutomaticamenteAoAbrir,
  );
  const reiniciarLeituraAutomatica = useConfiguracaoLeituraStore(
    (s) => s.reiniciarLeituraAutomatica,
  );

  const estatisticas = useEstatisticasLeituraStore((s) =>
    s.obterEstatisticas(livroId),
  );

  const alturaMaximaExpandido = paisagem
    ? alturaTela * 0.55
    : alturaTela * 0.62;

  const tipoEfetivo: TipoLeituraAutomatica =
    modoRolagem === "continuo" ? tipoLeituraAutomatica : "pular";

  const proporcaoVelocidadeAtual =
    tipoEfetivo === "rolar"
      ? velocidadeParaProporcaoRolar(velocidadeRolagemAutomaticaPxSegundo)
      : segundosParaProporcaoPular(velocidadeLeituraAutomaticaSegundos);

  function tratarMudancaVelocidade(proporcao: number) {
    if (tipoEfetivo === "rolar") {
      const valor = Math.round(proporcaoParaVelocidadeRolar(proporcao));
      definirVelocidadeRolagemAutomatica(valor);
    } else {
      const valor = Math.round(proporcaoParaSegundosPular(proporcao) * 10) / 10;
      definirVelocidadeLeituraAutomatica(valor);
    }
  }

  const dadosSuficientesParaEstimativa =
    estatisticas.tempoLeituraSegundos >= 60 && paginaAtual > 1;
  const velocidadeMediaPaginasPorHora = dadosSuficientesParaEstimativa
    ? paginaAtual / (estatisticas.tempoLeituraSegundos / 3600)
    : 0;
  const horasRestantesEstimadas =
    velocidadeMediaPaginasPorHora > 0
      ? (totalPaginas - paginaAtual) / velocidadeMediaPaginasPorHora
      : Infinity;
  const progressoPercentual =
    totalPaginas > 0 ? Math.round((paginaAtual / totalPaginas) * 100) : 0;

  // ---- Marcações: ordenação e filtro por categoria ----
  const marcacoesOrdenadas = useMemo(
    () =>
      [...marcacoes].sort((a, b) => {
        if (a.pagina !== b.pagina) return a.pagina - b.pagina;
        const ya = a.tipo !== "marcador" ? a.retangulos[0]?.yProporcional ?? 0 : 0;
        const yb = b.tipo !== "marcador" ? b.retangulos[0]?.yProporcional ?? 0 : 0;
        return ya - yb;
      }),
    [marcacoes],
  );

  const contagensMarcacao = useMemo(
    () => ({
      todas: marcacoesOrdenadas.length,
      destaque: marcacoesOrdenadas.filter((m) => m.tipo === "destaque").length,
      nota: marcacoesOrdenadas.filter((m) => m.tipo === "nota").length,
      marcador: marcacoesOrdenadas.filter((m) => m.tipo === "marcador").length,
    }),
    [marcacoesOrdenadas],
  );

  const marcacoesFiltradas = useMemo(
    () =>
      categoriaMarcacao === "todas"
        ? marcacoesOrdenadas
        : marcacoesOrdenadas.filter((m) => m.tipo === categoriaMarcacao),
    [marcacoesOrdenadas, categoriaMarcacao],
  );

  function irParaPagina(pagina: number) {
    onSelecionarPagina(pagina);
  }

  function abrirCapitulo(pagina: number) {
    onSelecionarPagina(pagina);
    onMudarVisao("padrao");
  }

  return (
    <View style={[styles.container, { backgroundColor: corPapelComBrilho }]}>
      {visao === "padrao" && (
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

          <View
            style={[styles.separador, { backgroundColor: corTexto + "20" }]}
          />

          <View style={styles.linhaNavegacao}>
            <Pressable
              style={styles.botaoNav}
              onPress={() => onMudarVisao("sumario")}
            >
              <Feather name="list" size={19} color={corTexto} />
              <Text style={[styles.rotuloNav, { color: corTexto }]}>
                Sumário
              </Text>
            </Pressable>
            <Pressable
              style={styles.botaoNav}
              onPress={() => onMudarVisao("aparencia")}
            >
              <Feather name="sun" size={19} color={corTexto} />
              <Text style={[styles.rotuloNav, { color: corTexto }]}>
                Aparência
              </Text>
            </Pressable>
            <Pressable
              style={styles.botaoNav}
              onPress={() => onMudarVisao("leitura")}
            >
              <Feather name="sliders" size={19} color={corTexto} />
              <Text style={[styles.rotuloNav, { color: corTexto }]}>
                Leitura
              </Text>
            </Pressable>
          </View>
        </>
      )}

      {visao !== "padrao" && (
        <View style={{ maxHeight: alturaMaximaExpandido }}>
          <View style={styles.cabecalhoExpandido}>
            <Pressable
              onPress={() => onMudarVisao("padrao")}
              hitSlop={8}
              style={styles.botaoVoltarExpandido}
            >
              <Feather name="chevron-down" size={20} color={corTexto} />
            </Pressable>
            <Text style={[styles.tituloExpandido, { color: corTexto }]}>
              {visao === "sumario"
                ? "Sumário"
                : visao === "aparencia"
                  ? "Aparência"
                  : "Leitura"}
            </Text>
            <View style={{ width: 28 }} />
          </View>

          {visao === "sumario" && (
            <View style={styles.subTabsLeitura}>
              <Pressable
                style={[
                  styles.subTabLeitura,
                  {
                    backgroundColor:
                      subVisaoSumario === "capitulos"
                        ? corTexto
                        : corTexto + "15",
                  },
                ]}
                onPress={() => setSubVisaoSumario("capitulos")}
              >
                <Text
                  style={[
                    styles.textoOpcao,
                    {
                      color:
                        subVisaoSumario === "capitulos"
                          ? corPapelComBrilho
                          : corTexto,
                    },
                  ]}
                >
                  Capítulos
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.subTabLeitura,
                  {
                    backgroundColor:
                      subVisaoSumario === "marcacoes"
                        ? corTexto
                        : corTexto + "15",
                  },
                ]}
                onPress={() => setSubVisaoSumario("marcacoes")}
              >
                <Text
                  style={[
                    styles.textoOpcao,
                    {
                      color:
                        subVisaoSumario === "marcacoes"
                          ? corPapelComBrilho
                          : corTexto,
                    },
                  ]}
                >
                  Marcações ({contagensMarcacao.todas})
                </Text>
              </Pressable>
            </View>
          )}

          {visao === "leitura" && (
            <View style={styles.subTabsLeitura}>
              <Pressable
                style={[
                  styles.subTabLeitura,
                  {
                    backgroundColor:
                      subVisaoLeitura === "ajustes"
                        ? corTexto
                        : corTexto + "15",
                  },
                ]}
                onPress={() => setSubVisaoLeitura("ajustes")}
              >
                <Text
                  style={[
                    styles.textoOpcao,
                    {
                      color:
                        subVisaoLeitura === "ajustes"
                          ? corPapelComBrilho
                          : corTexto,
                    },
                  ]}
                >
                  Ajustes
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.subTabLeitura,
                  {
                    backgroundColor:
                      subVisaoLeitura === "estatisticas"
                        ? corTexto
                        : corTexto + "15",
                  },
                ]}
                onPress={() => setSubVisaoLeitura("estatisticas")}
              >
                <Text
                  style={[
                    styles.textoOpcao,
                    {
                      color:
                        subVisaoLeitura === "estatisticas"
                          ? corPapelComBrilho
                          : corTexto,
                    },
                  ]}
                >
                  Estatísticas
                </Text>
              </Pressable>
            </View>
          )}

          <ScrollView
            showsVerticalScrollIndicator={false}
            style={styles.scrollExpandido}
          >
            {visao === "sumario" && subVisaoSumario === "capitulos" && (
              <>
                {capitulos.length === 0 ? (
                  <View style={styles.conteudoVazio}>
                    <Feather name="list" size={26} color={corTexto + "50"} />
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
                      <Text
                        style={[styles.textoItemCapitulo, { color: corTexto }]}
                        numberOfLines={1}
                      >
                        {capitulo.titulo}
                      </Text>
                      <Text
                        style={[
                          styles.paginaItemCapitulo,
                          { color: corTextoFraco },
                        ]}
                      >
                        {capitulo.pagina}
                      </Text>
                    </Pressable>
                  ))
                )}
                <View style={{ height: 12 }} />
              </>
            )}

            {visao === "sumario" && subVisaoSumario === "marcacoes" && (
              <>
                <View style={styles.linhaAbasMarcacoes}>
                  {ABAS_MARCACOES.map((aba) => {
                    const ativa = categoriaMarcacao === aba.chave;
                    return (
                      <Pressable
                        key={aba.chave}
                        style={[
                          styles.chipAbaMarcacao,
                          {
                            backgroundColor: ativa
                              ? corTexto
                              : corTexto + "15",
                          },
                        ]}
                        onPress={() => setCategoriaMarcacao(aba.chave)}
                      >
                        <Text
                          style={[
                            styles.textoChipAbaMarcacao,
                            { color: ativa ? corPapelComBrilho : corTexto },
                          ]}
                        >
                          {aba.rotulo} ({contagensMarcacao[aba.chave]})
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {marcacoesFiltradas.length === 0 ? (
                  <View style={styles.conteudoVazio}>
                    <Feather
                      name="bookmark"
                      size={26}
                      color={corTexto + "50"}
                    />
                    <Text
                      style={[styles.textoVazio, { color: corTextoFraco }]}
                    >
                      Nenhuma marcação ainda.
                    </Text>
                  </View>
                ) : (
                  marcacoesFiltradas.map((item) => (
                    <Pressable
                      key={item.id}
                      style={styles.itemMarcacao}
                      onPress={() => onNavegarMarcacao(item)}
                    >
                      <View
                        style={[
                          styles.iconeItemMarcacao,
                          { backgroundColor: corTexto + "12" },
                          item.tipo === "destaque" && {
                            backgroundColor: item.cor + "55",
                          },
                        ]}
                      >
                        <Feather
                          name={iconePara(item.tipo)}
                          size={14}
                          color={item.tipo === "destaque" ? "#2A1D12" : corTexto}
                        />
                      </View>
                      <View style={styles.conteudoItemMarcacao}>
                        <Text
                          style={[
                            styles.paginaItemMarcacao,
                            { color: corTextoFraco },
                          ]}
                        >
                          Página {item.pagina}
                        </Text>
                        {item.tipo !== "marcador" && (
                          <Text
                            style={[
                              styles.textoItemMarcacao,
                              { color: corTexto },
                            ]}
                            numberOfLines={2}
                          >
                            {item.tipo === "nota" ? item.conteudo : item.texto}
                          </Text>
                        )}
                      </View>
                      <Pressable
                        hitSlop={8}
                        onPress={() => onExcluirMarcacao(item)}
                      >
                        <Feather
                          name="trash-2"
                          size={16}
                          color={corTextoFraco}
                        />
                      </Pressable>
                    </Pressable>
                  ))
                )}
                <View style={{ height: 12 }} />
              </>
            )}

            {visao === "aparencia" && (
              <>
                <Text style={[styles.rotuloSecao, { color: corTextoFraco }]}>
                  Tema
                </Text>
                <View style={styles.gradeTemas}>
                  {ORDEM_TEMAS.map((chave) => {
                    const definicao = TEMAS_LEITURA[chave];
                    const ativo = tema === chave;
                    return (
                      <Pressable
                        key={chave}
                        style={styles.opcaoTema}
                        onPress={() => definirTema(chave)}
                      >
                        <View
                          style={[
                            styles.amostraTema,
                            { backgroundColor: definicao.corAmostra },
                            ativo && { borderColor: corTexto },
                          ]}
                        >
                          <Feather
                            name={definicao.icone}
                            size={18}
                            color={definicao.corIconeAmostra}
                          />
                          {ativo && (
                            <View
                              style={[
                                styles.badgeCheck,
                                { backgroundColor: corTexto },
                              ]}
                            >
                              <Feather
                                name="check"
                                size={9}
                                color={definicao.corFundo}
                              />
                            </View>
                          )}
                        </View>
                        <Text
                          style={[
                            styles.rotuloTema,
                            { color: ativo ? corTexto : corTextoFraco },
                          ]}
                          numberOfLines={1}
                        >
                          {definicao.rotulo}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.rotuloSecao, { color: corTextoFraco }]}>
                  Brilho
                </Text>
                <SliderBrilho
                  valor={brilho}
                  onAlterar={definirBrilho}
                  corDestaque={corTexto}
                  corIcone={corTextoFraco}
                />
                <View style={{ height: 20 }} />
              </>
            )}

            {visao === "leitura" && subVisaoLeitura === "ajustes" && (
              <>
                <Text style={[styles.rotuloSecao, { color: corTextoFraco }]}>
                  Orientação da tela
                </Text>
                <View style={styles.linhaOpcoes}>
                  {OPCOES_ORIENTACAO.map((opcao) => {
                    const ativo = orientacao === opcao.chave;
                    return (
                      <Pressable
                        key={opcao.chave}
                        style={[
                          styles.opcao,
                          {
                            backgroundColor: ativo ? corTexto : corTexto + "15",
                          },
                        ]}
                        onPress={() => definirOrientacao(opcao.chave)}
                      >
                        <Feather
                          name={opcao.icone}
                          size={15}
                          color={ativo ? corPapelComBrilho : corTexto}
                          style={
                            opcao.chave === "paisagem"
                              ? styles.iconeRotacionado
                              : undefined
                          }
                        />
                        <Text
                          style={[
                            styles.textoOpcao,
                            { color: ativo ? corPapelComBrilho : corTexto },
                          ]}
                        >
                          {opcao.rotulo}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.rotuloSecao, { color: corTextoFraco }]}>
                  Modo de rolagem
                </Text>
                <View style={styles.linhaOpcoes}>
                  {OPCOES_MODO_ROLAGEM.map((opcao) => {
                    const ativo = modoRolagem === opcao.chave;
                    return (
                      <Pressable
                        key={opcao.chave}
                        style={[
                          styles.opcao,
                          {
                            backgroundColor: ativo ? corTexto : corTexto + "15",
                          },
                        ]}
                        onPress={() => definirModoRolagem(opcao.chave)}
                      >
                        <Feather
                          name={opcao.icone}
                          size={15}
                          color={ativo ? corPapelComBrilho : corTexto}
                        />
                        <Text
                          style={[
                            styles.textoOpcao,
                            { color: ativo ? corPapelComBrilho : corTexto },
                          ]}
                        >
                          {opcao.rotulo}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {modoRolagem === "paginado" && (
                  <Text
                    style={[styles.dicaModoPaginado, { color: corTextoFraco }]}
                  >
                    Toque na borda esquerda ou direita da página (ou arraste)
                    pra virar.
                  </Text>
                )}

                <Text style={[styles.rotuloSecao, { color: corTextoFraco }]}>
                  Leitura automática
                </Text>

                <View style={styles.linhaControlesAutoLeitura}>
                  <Pressable
                    style={[
                      styles.botaoPlayPause,
                      { backgroundColor: corTexto },
                    ]}
                    onPress={() =>
                      definirLeituraAutomaticaAtiva(!leituraAutomaticaAtiva)
                    }
                  >
                    <Feather
                      name={leituraAutomaticaAtiva ? "pause" : "play"}
                      size={20}
                      color={corPapelComBrilho}
                    />
                  </Pressable>
                  <Pressable
                    style={[
                      styles.botaoReiniciar,
                      { borderColor: corTexto },
                      !leituraAutomaticaAtiva &&
                        styles.botaoReiniciarDesabilitado,
                    ]}
                    disabled={!leituraAutomaticaAtiva}
                    onPress={() => reiniciarLeituraAutomatica()}
                  >
                    <Feather name="rotate-ccw" size={16} color={corTexto} />
                  </Pressable>
                  <Text
                    style={[
                      styles.rotuloEstadoAutoLeitura,
                      { color: corTextoFraco },
                    ]}
                  >
                    {leituraAutomaticaAtiva ? "Lendo sozinho…" : "Pausado"}
                  </Text>
                </View>

                {modoRolagem === "continuo" && (
                  <View style={styles.linhaOpcoes}>
                    {OPCOES_TIPO_LEITURA_AUTOMATICA.map((opcao) => {
                      const ativo = tipoEfetivo === opcao.chave;
                      return (
                        <Pressable
                          key={opcao.chave}
                          style={[
                            styles.opcao,
                            {
                              backgroundColor: ativo
                                ? corTexto
                                : corTexto + "15",
                            },
                          ]}
                          onPress={() =>
                            definirTipoLeituraAutomatica(opcao.chave)
                          }
                        >
                          <Text
                            style={[
                              styles.textoOpcao,
                              { color: ativo ? corPapelComBrilho : corTexto },
                            ]}
                          >
                            {opcao.rotulo}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                <Text
                  style={[styles.rotuloVelocidade, { color: corTextoFraco }]}
                >
                  Velocidade
                </Text>

                <View style={styles.containerSliderVelocidade}>
                  <SliderVelocidadeLeitura
                    valor={proporcaoVelocidadeAtual}
                    onAlterar={tratarMudancaVelocidade}
                    corDestaque={corTexto}
                    corIcone={corTextoFraco}
                    formatarRotulo={(nivel) => {
                      const proporcaoDoNivel = (nivel - 1) / 9;
                      if (tipoEfetivo === "rolar") {
                        const pxPorSegundo = Math.round(
                          proporcaoParaVelocidadeRolar(proporcaoDoNivel),
                        );
                        return `${pxPorSegundo} px/s`;
                      }
                      const segundos = proporcaoParaSegundosPular(proporcaoDoNivel);
                      return `${segundos.toFixed(1)}s por página`;
                    }}
                  />
                </View>

                <View style={styles.linhaLeituraAutomatica}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.rotuloOpcaoSimples, { color: corTexto }]}
                    >
                      Continuar automaticamente ao abrir
                    </Text>
                    <Text
                      style={[
                        styles.descricaoOpcaoSimples,
                        { color: corTextoFraco },
                      ]}
                    >
                      Já liga a leitura automática assim que você abrir o livro
                    </Text>
                  </View>
                  <Switch
                    value={continuarAutomaticamenteAoAbrir}
                    onValueChange={definirContinuarAutomaticamenteAoAbrir}
                    trackColor={{ true: corTexto }}
                  />
                </View>
                <View style={{ height: 20 }} />
              </>
            )}

            {visao === "leitura" && subVisaoLeitura === "estatisticas" && (
              <>
                <View style={styles.gradeEstatisticas}>
                  <View style={styles.cardEstatistica}>
                    <Text
                      style={[styles.valorEstatistica, { color: corTexto }]}
                    >
                      {progressoPercentual}%
                    </Text>
                    <Text
                      style={[
                        styles.rotuloEstatistica,
                        { color: corTextoFraco },
                      ]}
                    >
                      Progresso
                    </Text>
                  </View>
                  <View style={styles.cardEstatistica}>
                    <Text
                      style={[styles.valorEstatistica, { color: corTexto }]}
                    >
                      {estatisticas.tempoLeituraSegundos > 0
                        ? formatarDuracao(estatisticas.tempoLeituraSegundos)
                        : "—"}
                    </Text>
                    <Text
                      style={[
                        styles.rotuloEstatistica,
                        { color: corTextoFraco },
                      ]}
                    >
                      Tempo de leitura
                    </Text>
                  </View>
                  <View style={styles.cardEstatistica}>
                    <Text
                      style={[styles.valorEstatistica, { color: corTexto }]}
                    >
                      {paginaAtual} / {totalPaginas}
                    </Text>
                    <Text
                      style={[
                        styles.rotuloEstatistica,
                        { color: corTextoFraco },
                      ]}
                    >
                      Páginas
                    </Text>
                  </View>
                  <View style={styles.cardEstatistica}>
                    <Text
                      style={[styles.valorEstatistica, { color: corTexto }]}
                    >
                      {dadosSuficientesParaEstimativa
                        ? `${Math.round(velocidadeMediaPaginasPorHora)} pág/h`
                        : "Calculando…"}
                    </Text>
                    <Text
                      style={[
                        styles.rotuloEstatistica,
                        { color: corTextoFraco },
                      ]}
                    >
                      Velocidade média
                    </Text>
                  </View>
                  <View style={styles.cardEstatistica}>
                    <Text
                      style={[styles.valorEstatistica, { color: corTexto }]}
                    >
                      {estatisticas.numeroSessoes}
                    </Text>
                    <Text
                      style={[
                        styles.rotuloEstatistica,
                        { color: corTextoFraco },
                      ]}
                    >
                      Sessões
                    </Text>
                  </View>
                  <View style={styles.cardEstatistica}>
                    <Text
                      style={[styles.valorEstatistica, { color: corTexto }]}
                      numberOfLines={1}
                    >
                      {dadosSuficientesParaEstimativa
                        ? formatarTempoRestante(horasRestantesEstimadas)
                        : "—"}
                    </Text>
                    <Text
                      style={[
                        styles.rotuloEstatistica,
                        { color: corTextoFraco },
                      ]}
                    >
                      Tempo restante
                    </Text>
                  </View>
                </View>
                {!dadosSuficientesParaEstimativa && (
                  <Text
                    style={[styles.dicaModoPaginado, { color: corTextoFraco }]}
                  >
                    Continue lendo — a velocidade e o tempo restante aparecem
                    depois de um pouco mais de progresso.
                  </Text>
                )}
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
    position: "absolute",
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
    flexDirection: "row",
    justifyContent: "space-around",
  },
  botaoNav: {
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  rotuloNav: {
    fontSize: 10,
    fontWeight: "600",
  },
  cabecalhoExpandido: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  botaoVoltarExpandido: {
    width: 28,
    alignItems: "flex-start",
  },
  tituloExpandido: {
    fontSize: 15,
    fontWeight: "700",
  },
  subTabsLeitura: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  subTabLeitura: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 14,
  },
  scrollExpandido: {},
  rotuloSecao: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
    marginBottom: 12,
    marginTop: 6,
  },
  gradeTemas: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 24,
    marginHorizontal: -8,
  },
  opcaoTema: {
    width: "33.33%",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 8,
    marginBottom: 16,
  },
  amostraTema: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "transparent",
  },
  badgeCheck: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  rotuloTema: {
    fontSize: 11,
    fontWeight: "600",
  },
  linhaOpcoes: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  opcao: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 14,
  },
  iconeRotacionado: {
    transform: [{ rotate: "90deg" }],
  },
  textoOpcao: {
    fontSize: 12,
    fontWeight: "600",
  },
  dicaModoPaginado: {
    fontSize: 11,
    marginTop: -8,
    marginBottom: 20,
  },
  linhaControlesAutoLeitura: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  botaoPlayPause: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  botaoReiniciar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  botaoReiniciarDesabilitado: {
    opacity: 0.35,
  },
  rotuloEstadoAutoLeitura: {
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 2,
  },
  rotuloVelocidade: {
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 6,
  },
  containerSliderVelocidade: {
    marginBottom: 18,
  },
  linhaLeituraAutomatica: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  rotuloOpcaoSimples: {
    fontSize: 14,
    fontWeight: "700",
  },
  descricaoOpcaoSimples: {
    fontSize: 11,
    marginTop: 3,
  },
  conteudoVazio: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 20,
  },
  textoVazio: {
    fontSize: 13,
    textAlign: "center",
    paddingHorizontal: 20,
  },
  itemCapitulo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.06)",
  },
  textoItemCapitulo: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    marginRight: 10,
  },
  paginaItemCapitulo: {
    fontSize: 12,
    fontWeight: "600",
  },
  linhaAbasMarcacoes: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  chipAbaMarcacao: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
  },
  textoChipAbaMarcacao: {
    fontSize: 11,
    fontWeight: "600",
  },
  itemMarcacao: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.06)",
  },
  iconeItemMarcacao: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  conteudoItemMarcacao: {
    flex: 1,
  },
  paginaItemMarcacao: {
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 2,
  },
  textoItemMarcacao: {
    fontSize: 13,
  },
  gradeEstatisticas: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -6,
  },
  cardEstatistica: {
    width: "50%",
    paddingHorizontal: 6,
    marginBottom: 16,
  },
  valorEstatistica: {
    fontSize: 20,
    fontWeight: "800",
  },
  rotuloEstatistica: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
  },
});