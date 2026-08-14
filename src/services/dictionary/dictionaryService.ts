import { ResultadoDicionario, SignificadoDicionario, IdiomaDicionario } from './dictionaryTypes';

// ---- Fonte: Wikcionário em português (pt.wiktionary.org) ----
//
// Usa a API REST do MediaWiki. O fluxo é:
//
//   GET /page/{palavra} → JSON com campo `source` em Wikitexto
//     → isolar a seção do idioma "pt" (a página pode ter várias
//       línguas com a mesma grafia, ex: "casa" existe em pt/es/it/...)
//     → dentro da seção pt, cada header de nível 2 (==Substantivo==,
//       ==Verbo==, ==Forma verbal== etc.) vira um SignificadoDicionario
//     → dentro de cada bloco, linhas "#" viram definições e "#*" viram
//       exemplos
//     → ResultadoDicionario
//
// Se a página não existir (404), tentamos o endpoint de busca
// (/search/page) como fallback, mas SÓ aceitamos um resultado cuja
// `key` bata exatamente com a palavra normalizada — nunca escolhemos
// uma página só porque ela "contém" a palavra.
//
// Só este arquivo conhece Wikitexto, templates do Wikcionário,
// headers, etc. dictionaryTypes.ts e DicionarioSheet continuam
// recebendo somente ResultadoDicionario.
const URL_BASE_API = 'https://pt.wiktionary.org/w/rest.php/v1';

// Cabeçalho exigido pela Wikimedia — troque o e-mail/contato por
// algo real seu (ou o repo do app), é só pra eles poderem rastrear
// abuso, não precisa ser um contato "de verdade" monitorado.
const CABECALHOS_PADRAO = {
  'User-Agent': 'CozyLibrary/1.0 (contato@seudominio.com)',
  'Api-User-Agent': 'CozyLibrary/1.0 (contato@seudominio.com)',
};

// Chave de cache considera idioma + palavra (seção 15 do pedido
// original do Dicionário Aberto, mantida aqui) — nunca compartilha
// resultado entre idiomas diferentes.
function chaveCache(idioma: IdiomaDicionario, palavra: string) {
  return `${idioma}:${palavra}`;
}

const cacheResultados = new Map<string, ResultadoDicionario>();

// ---- Normalização da seleção de texto ----
//
// Remove espaços/quebras de linha nas pontas e pontuação solta nas
// bordas da palavra. NÃO remove acentos (pôr ≠ por) e NÃO mexe em
// hífens internos (bem-estar continua intacto).
const REGEX_PONTUACAO_BORDA = /^[.,!?;:()"'«»""'']+|[.,!?;:()"'«»""'']+$/g;

export function normalizarSelecao(textoBruto: string): string {
  return textoBruto
    .trim()
    .replace(/\s+/g, ' ')
    .replace(REGEX_PONTUACAO_BORDA, '')
    .trim()
    .toLowerCase();
}

// Uma "palavra única" pro propósito do dicionário: sem espaços depois
// de normalizada. Hífen não conta como separador.
export function ehPalavraUnica(textoNormalizado: string): boolean {
  return textoNormalizado.length > 0 && !textoNormalizado.includes(' ');
}

// Erros específicos pra a UI distinguir "não encontrado" (esperado,
// não é bug) de "erro de rede/parsing" (pode tentar de novo).
export class PalavraNaoEncontradaError extends Error {}
export class ErroConsultaDicionarioError extends Error {}

// ============================================================
// Parsing de Wikitexto
// ============================================================

interface HeaderWikitexto {
  level: number; // quantidade de "=" de cada lado
  text: string; // conteúdo entre os "="
  start: number; // índice de início do header (inclui os "=")
  end: number; // índice logo após o header (início do corpo)
}

// Encontra todos os headers ("=X=", "==X==", "===X===" ...) de um
// texto, com posição. Usado tanto pra achar as seções de idioma
// (nível 1: ={{-pt-}}=) quanto os blocos de classe gramatical
// (nível 2: ==Substantivo==) e subseções internas (nível 3:
// ===Tradução===).
function extrairHeaders(texto: string): HeaderWikitexto[] {
  const regex = /^(=+)\s*(.+?)\s*\1\s*$/gm;
  const headers: HeaderWikitexto[] = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(texto))) {
    headers.push({
      level: m[1].length,
      text: m[2].trim(),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return headers;
}

// "{{-pt-}}" -> "pt" ; "{{Substantivo|pt}}" -> "substantivo" (usado
// só pros headers de idioma, nível 1).
function extrairCodigoIdioma(headerText: string): string {
  const m = headerText.match(/\{\{-([a-zA-Z]+)-\}\}/);
  return (m ? m[1] : headerText).toLowerCase();
}

// "{{Substantivo|pt}}" -> "substantivo" ; "Forma verbal" -> "forma
// verbal" ; "{{etimologia|pt}}" -> "etimologia". Usado pros headers
// de nível 2 (classe gramatical e seções especiais).
function normalizarHeaderTexto(headerText: string): string {
  return headerText
    .replace(/\{\{|\}\}/g, '')
    .split('|')[0]
    .trim()
    .toLowerCase();
}

// Headers de nível 2 que existem mas NÃO representam uma classe
// gramatical (não devem virar um SignificadoDicionario).
const HEADERS_NAO_GRAMATICAIS = new Set([
  'pronúncia',
  'etimologia',
  'ver também',
  'ligações externas',
  'anagrama',
  'anagramas',
  'tradução',
  'sinônimos',
  'verbetes derivados',
  'expressões',
  'aumentativos',
  'diminutivos',
]);

// ---- Limpeza de Wikitexto (definições, exemplos, etimologia) ----
//
// Converte marcação do Wikcionário em texto simples, sem inventar
// nem descartar conteúdo (seção 8/9 da spec original, reaproveitada
// aqui pro Wikitexto):
// - {{escopo|pt|Popular}} / {{escopo2|Regionalismo}} viram "(Popular)"
// - [[link|texto]] -> texto ; [[link]] -> link
// - '''negrito''' -> negrito ; ''itálico'' -> itálico
// - outros templates não mapeados são removidos (não sabemos a
//   semântica de todos os templates do Wikcionário)
// - tags HTML soltas e entidades comuns são removidas/convertidas
function limparWikitexto(textoBruto: string): string {
  let texto = textoBruto;

  // {{escopo|pt|Gramática}} -> "(Gramática) "
  // {{escopo|es|Regionalismo|América Central|México}} -> "(Regionalismo, América Central, México) "
  texto = texto.replace(/\{\{escopo2?\|([^}]*)\}\}/gi, (_match, args: string) => {
    const partes = args
      .split('|')
      .map((p: string) => p.trim())
      .filter(Boolean);
    // remove o código de idioma (2-3 letras) se for a primeira parte
    const filtradas = partes.filter((p: string, i: number) => !(i === 0 && /^[a-z]{2,3}$/i.test(p)));
    return filtradas.length > 0 ? `(${filtradas.join(', ')}) ` : '';
  });

  // [[link|texto exibido]] -> texto exibido
  texto = texto.replace(/\[\[[^\]|]*\|([^\]]+)\]\]/g, '$1');
  // [[link]] -> link
  texto = texto.replace(/\[\[([^\]]+)\]\]/g, '$1');

  // '''negrito''' -> negrito
  texto = texto.replace(/'''([^']*)'''/g, '$1');
  // ''itálico'' -> itálico
  texto = texto.replace(/''([^']*)''/g, '$1');

  // Quaisquer templates restantes não tratados especificamente —
  // removidos (duas passadas cobrem o caso raro de aninhamento simples).
  texto = texto.replace(/\{\{[^{}]*\}\}/g, '');
  texto = texto.replace(/\{\{[^{}]*\}\}/g, '');

  // Tags HTML soltas (<sup>, </sup> etc.) e entidades HTML comuns
  texto = texto.replace(/<[^>]+>/g, '');
  texto = texto
    .replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"')
    .replace(/&mdash;/g, '—')
    .replace(/&nbsp;/g, ' ');

  // Espaços/pontuação de sobra
  texto = texto.replace(/\s+/g, ' ').trim();
  texto = texto.replace(/^[,:;]\s*/, '');

  return texto;
}

// Isola o conteúdo da seção "-pt-" dentro do `source` completo da
// página (que pode ter várias línguas, ex: "casa" tem pt/es/it/gl/...).
// Retorna null se a página não tiver seção em português.
function extrairSecaoPt(source: string): string | null {
  const headers = extrairHeaders(source);
  const nivel1 = headers.filter((h) => h.level === 1);

  for (let i = 0; i < nivel1.length; i++) {
    if (extrairCodigoIdioma(nivel1[i].text) === 'pt') {
      const inicio = nivel1[i].end;
      const fim = i + 1 < nivel1.length ? nivel1[i + 1].start : source.length;
      return source.slice(inicio, fim);
    }
  }
  return null;
}

// Extrai definições (linhas "#") e exemplos (linhas "#*") de dentro
// de um bloco de classe gramatical já isolado. Ignora citações
// bibliográficas ("#:" e "#*:", vistas no exemplo de "casa" com
// datação de obra). Retorna também o texto BRUTO (com Wikitexto
// intacto) da primeira definição, usado depois pra resolução de lema
// em formas flexionadas.
function extrairDefinicoes(corpo: string): {
  definicoes: { definicao: string; exemplo?: string }[];
  primeiraDefinicaoRaw?: string;
} {
  const definicoes: { definicao: string; exemplo?: string }[] = [];
  let primeiraDefinicaoRaw: string | undefined;

  for (const linhaBruta of corpo.split('\n')) {
    const linha = linhaBruta.trim();
    if (!linha.startsWith('#')) continue;

    // "#:" ou "#*:" -> citação bibliográfica, não é exemplo de uso
    // corrido. Ignoramos sem descartar a definição.
    if (/^#\*?:/.test(linha)) continue;

    // "#*" -> exemplo da definição anterior
    if (/^#\*/.test(linha)) {
      const textoExemplo = limparWikitexto(linha.replace(/^#\*+\s*/, ''));
      if (textoExemplo && definicoes.length > 0) {
        definicoes[definicoes.length - 1].exemplo = textoExemplo;
      }
      continue;
    }

    // "#" (não seguido de "*" nem ":") -> nova definição
    const bruta = linha.replace(/^#+\s*/, '');
    const texto = limparWikitexto(bruta);
    if (!texto) continue;

    if (!primeiraDefinicaoRaw) primeiraDefinicaoRaw = bruta;
    definicoes.push({ definicao: texto });
  }

  return { definicoes, primeiraDefinicaoRaw };
}

interface SignificadoBruto {
  classeGramatical: string;
  definicoes: { definicao: string; exemplo?: string }[];
  primeiraDefinicaoRaw?: string;
}

// Percorre a seção "-pt-" e extrai um SignificadoBruto por header de
// nível 2 que representa classe gramatical (Substantivo, Verbo,
// Forma verbal etc. — mas não Pronúncia, Etimologia, Ver também...).
//
// Dentro de cada bloco, a coleta de definições para no primeiro
// header de nível >= 3 (===Tradução===, ===Sinônimos===,
// ===Aumentativos=== etc.), que não fazem parte da lista de sentidos.
function extrairSignificadosBrutos(secaoPt: string): SignificadoBruto[] {
  const headers = extrairHeaders(secaoPt);
  const resultado: SignificadoBruto[] = [];

  for (let i = 0; i < headers.length; i++) {
    const h = headers[i];
    if (h.level !== 2) continue;

    const classeGramatical = normalizarHeaderTexto(h.text);
    if (HEADERS_NAO_GRAMATICAIS.has(classeGramatical)) continue;

    // fim do bloco: próximo header de nível <= 2 (ou fim da seção)
    let fimBloco = secaoPt.length;
    for (let j = i + 1; j < headers.length; j++) {
      if (headers[j].level <= 2) {
        fimBloco = headers[j].start;
        break;
      }
    }

    // dentro do bloco, corta antes do primeiro header de nível >= 3
    let fimDefinicoes = fimBloco;
    for (let j = i + 1; j < headers.length; j++) {
      if (headers[j].start >= fimBloco) break;
      if (headers[j].level >= 3) {
        fimDefinicoes = headers[j].start;
        break;
      }
    }

    const corpo = secaoPt.slice(h.end, fimDefinicoes);
    const { definicoes, primeiraDefinicaoRaw } = extrairDefinicoes(corpo);
    if (definicoes.length === 0) continue;

    resultado.push({ classeGramatical, definicoes, primeiraDefinicaoRaw });
  }

  return resultado;
}

// Procura a fonética (AFI) em qualquer lugar da seção "-pt-". Cobre
// as duas variações vistas nos exemplos reais:
//   {{AFI|/kɐ.zɐ.ˈmẽ.tu/}}
//   [[AFI]]: /ˈka.zɐ/   ou   AFI: /diʃ.ku.ˈsɐ̃w̃/
function extrairFonetica(secaoPt: string): string | undefined {
  const padroes = [/\{\{AFI\|([^}]+)\}\}/, /\[?\[?AFI\]?\]?:\s*(\/[^\s]+\/)/];
  for (const padrao of padroes) {
    const m = secaoPt.match(padrao);
    if (m) return m[1].trim();
  }
  return undefined;
}

// Extrai o texto de =={{etimologia|pt}}==. Templates de etimologia
// (ex: {{etimo2|la|casa|pt}}) são removidos como qualquer template
// não mapeado — isso pode perder a palavra de origem em outro
// idioma em alguns casos, mas evita inventar uma tradução daquele
// template que não temos como validar.
function extrairEtimologia(secaoPt: string): string | undefined {
  const headers = extrairHeaders(secaoPt);
  for (let i = 0; i < headers.length; i++) {
    if (headers[i].level === 2 && normalizarHeaderTexto(headers[i].text) === 'etimologia') {
      const fim = i + 1 < headers.length ? headers[i + 1].start : secaoPt.length;
      const corpo = secaoPt.slice(headers[i].end, fim).replace(/^:\s*/gm, '');
      const texto = limparWikitexto(corpo);
      return texto || undefined;
    }
  }
  return undefined;
}

// Formas flexionadas (ex: "juntos" -> "plural de [[junto]]") trazem
// o lema como um link explícito na própria definição. Para formas
// verbais, a definição costuma listar várias características
// gramaticais como links antes do verbo (ex: "[[terceira pessoa]] do
// [[plural]] do [[pretérito imperfeito]] ... do verbo '''[[brilhar]]'''")
// — o lema real é sempre o ÚLTIMO link da frase, nunca o primeiro.
function extrairLemaDeFormaFlexionada(definicaoRaw: string): string | null {
  const links = [...definicaoRaw.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)];
  if (links.length === 0) return null;
  return links[links.length - 1][1].trim();
}

// ============================================================
// Chamadas HTTP
// ============================================================

// Busca uma página pela chave exata. Retorna null em 404 (não é
// erro, é "não existe essa página" — quem chama decide se tenta o
// fallback de busca).
async function buscarPaginaPorChave(chave: string, signal?: AbortSignal): Promise<any | null> {
  let resposta: Response;
  try {
    resposta = await fetch(`${URL_BASE_API}/page/${encodeURIComponent(chave)}`, {
      signal,
      headers: CABECALHOS_PADRAO,
    });
  } catch (erro) {
    if ((erro as any)?.name === 'AbortError') throw erro;
    throw new ErroConsultaDicionarioError('Falha de rede ao consultar o Wikcionário.');
  }

  if (resposta.status === 404) return null;

  if (!resposta.ok) {
    throw new ErroConsultaDicionarioError(`Erro HTTP ${resposta.status} ao consultar o Wikcionário.`);
  }

  try {
    return await resposta.json();
  } catch {
    throw new ErroConsultaDicionarioError('Resposta inválida do Wikcionário.');
  }
}

// Fallback de busca (usado só quando a página exata não existe).
// SÓ aceita um resultado cuja `key` normalizada bata exatamente com
// a palavra pesquisada — nunca escolhe uma página só porque ela
// "contém" a palavra buscada. Falhas aqui são silenciosas (retorna
// null) porque é só um fallback, não a consulta principal.
async function buscarChaveViaPesquisa(palavra: string, signal?: AbortSignal): Promise<string | null> {
  const url = `${URL_BASE_API}/search/page?q=${encodeURIComponent(palavra)}&limit=10`;

  let resposta: Response;
  try {
    resposta = await fetch(url, { signal, headers: CABECALHOS_PADRAO });
  } catch (erro) {
    if ((erro as any)?.name === 'AbortError') throw erro;
    return null;
  }

  if (!resposta.ok) return null;

  let dados: any;
  try {
    dados = await resposta.json();
  } catch {
    return null;
  }

  const paginas: any[] = Array.isArray(dados?.pages) ? dados.pages : [];
  const alvo = palavra.toLowerCase();
  const encontrada = paginas.find((p) => typeof p?.key === 'string' && p.key.toLowerCase() === alvo);
  return encontrada ? encontrada.key : null;
}

// Busca a página pela chave exata; se 404, tenta o fallback de busca
// com correspondência exata. Se nada funcionar, lança
// PalavraNaoEncontradaError.
async function obterPaginaResolvida(chave: string, signal?: AbortSignal): Promise<any> {
  let pagina = await buscarPaginaPorChave(chave, signal);

  if (!pagina) {
    const chaveEncontrada = await buscarChaveViaPesquisa(chave, signal);
    if (chaveEncontrada) {
      pagina = await buscarPaginaPorChave(chaveEncontrada, signal);
    }
  }

  if (!pagina) throw new PalavraNaoEncontradaError(chave);
  return pagina;
}

// ============================================================
// Montagem do ResultadoDicionario
// ============================================================

// `permitirResolverLema`: controla a resolução de forma flexionada
// -> lema (seção "a" da spec). Limitada a 1 nível: quando resolvemos
// um lema, chamamos esta função de novo pra ele com
// permitirResolverLema=false, pra nunca encadear ("juntos" -> "junto"
// -> possível outra forma -> ...).
async function parsearPagina(
  pagina: any,
  palavraOriginalExibida: string,
  permitirResolverLema: boolean,
  signal?: AbortSignal
): Promise<ResultadoDicionario> {
  const source: string = pagina?.source || '';
  const secaoPt = extrairSecaoPt(source);

  if (!secaoPt) {
    throw new PalavraNaoEncontradaError(palavraOriginalExibida);
  }

  const significadosBrutos = extrairSignificadosBrutos(secaoPt);
  if (significadosBrutos.length === 0) {
    throw new PalavraNaoEncontradaError(palavraOriginalExibida);
  }

  const significados: SignificadoDicionario[] = [];

  for (const bruto of significadosBrutos) {
    const ehFormaFlexionada = bruto.classeGramatical.startsWith('forma');

    if (ehFormaFlexionada && permitirResolverLema && bruto.primeiraDefinicaoRaw) {
      const lema = extrairLemaDeFormaFlexionada(bruto.primeiraDefinicaoRaw);
      const lemaNormalizado = lema ? normalizarSelecao(lema) : null;

      if (lemaNormalizado && lemaNormalizado !== normalizarSelecao(palavraOriginalExibida)) {
        try {
          const paginaLema = await obterPaginaResolvida(lemaNormalizado, signal);
          // permitirResolverLema=false aqui: nunca encadeia pro nível 2
          const resultadoLema = await parsearPagina(paginaLema, lema as string, false, signal);
          significados.push(...resultadoLema.significados);
          continue;
        } catch (erroLema) {
          if ((erroLema as any)?.name === 'AbortError') throw erroLema;
          // Resolução do lema falhou por qualquer motivo (rede, lema
          // sem página, etc.) — cai pro fallback abaixo e mantém a
          // definição original ("plural de junto") em vez de quebrar
          // a consulta inteira.
        }
      }
    }

    significados.push({
      classeGramatical: bruto.classeGramatical,
      definicoes: bruto.definicoes,
    });
  }

  return {
    // `palavra` é sempre a palavra ORIGINALMENTE consultada, mesmo
    // quando as definições vieram de um lema resolvido (seção "a").
    palavra: palavraOriginalExibida,
    fonetica: extrairFonetica(secaoPt),
    etimologia: extrairEtimologia(secaoPt),
    significados,
  };
}

// ============================================================
// API pública (mesma assinatura de antes — DicionarioSheet não muda)
// ============================================================

// `signal` permite cancelar uma consulta em andamento; quem chama
// passa um AbortController.signal. Se a resposta chegar depois de já
// ter sido cancelada, o fetch rejeita e quem chama ignora (nunca
// sobrescreve um resultado mais novo).
export async function consultarDicionario(
  palavraBruta: string,
  idioma: IdiomaDicionario = 'pt-BR',
  signal?: AbortSignal
): Promise<ResultadoDicionario> {
  if (idioma !== 'pt-BR') {
    throw new ErroConsultaDicionarioError(`Idioma não suportado: ${idioma}`);
  }

  const palavra = normalizarSelecao(palavraBruta);
  const chave = chaveCache(idioma, palavra);

  const cacheado = cacheResultados.get(chave);
  if (cacheado) return cacheado;

  const pagina = await obterPaginaResolvida(palavra, signal);
  const resultado = await parsearPagina(pagina, palavra, true, signal);

  cacheResultados.set(chave, resultado);
  return resultado;
}