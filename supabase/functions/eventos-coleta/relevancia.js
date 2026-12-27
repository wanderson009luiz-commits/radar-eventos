// Peneira "isto é um evento de carro?". Puro: sem rede, sem data, sem estado.
// Só entra quem passa na barreira atual (filtros.js) E não cai num veto E tem sinal de CARRO E sinal de EVENTO.
// Os padrões são escritos sobre o texto já normalizado: sem acento, minúsculo, palavras separadas por um espaço.
import { conteudoProibido, normalizar } from './filtros.js';

/** Uma expressão que só casa palavra inteira. `alternativas` é uma lista de pedaços de regex. */
const re = (alternativas, flags = '') => new RegExp(`(?<![a-z0-9])(?:${alternativas.join('|')})(?![a-z0-9])`, flags);

// ---------------------------------------------------------------- 1. expressões que enganam: apagadas antes de tudo
const MARCA_CLUBE = '(?:fusca|fuscas|opala|chevette|kombi|antigos|gol)';
const ENGANAM = re([
  // "sexta-feira" não é feira
  '(?:segunda|terca|quarta|quinta|sexta) feira',
  // a barreira derruba "truck", "turma" e "ônibus" nestes usos inocentes
  'food (?:trucks?|kombis?|bikes?)',
  'kombis? de (?:comida|lanches?)',
  `turma d[oa]s?(?= ${MARCA_CLUBE})`,
  '(?:chame|chama|traga|traz|junte|reuna) (?:a )?(?:sua |tua |nossa )?turma',
  '(?:venha|vem|venham) com (?:a )?(?:sua |tua |toda a )?turma',
  'tod[ao] (?:a )?turma|turma toda',
  // usos inocentes de "aula", "formação", "moto", "workshop", "caminhoneiro" e de palavras de assunto alheio
  'aula de historia', 'formacao (?:do comboio|na praca|na orla)', 'sem motos?',
  'motos? nao (?:participam|entram|serao (?:permitidas|aceitas))', 'proibida (?:a )?(?:entrada|participacao) de motos?',
  'de carro (?:de )?moto ou a pe', 'palestras(?: e)? workshops', 'workshops(?: e)? palestras', 'posto d[oe] caminhoneiro',
  'museu do automobilismo', 'boa viagem', 'sorteios? de (?:brindes|premios)',
  'campanha (?:solidaria|natal sem fome|de (?:doacao|arrecadacao))', '(?:igreja|praca da) matriz', 'pecas(?: raras)? a venda',
  '(?:entrada|ingressos?) com desconto', 'promocao solidaria',
  '(?:ponto|terminal|parada|linhas?) (?:de |do )?onibus',
  '(?:chegar|ir|vir|acesso) (?:de )?(?:carro ou )?(?:de )?onibus',
  'estacionamento (?:gratis |gratuito )?(?:para|de) (?:carros?|motos?|veiculos?)(?: e (?:motos?|carros?))?',
  'arroz carreteiro|carreta furacao',
  // "carro" que não é carro, ou carro que é só prêmio, transporte ou modo de dizer
  'carros? (?:de boi|de som|de mao|de bombeiros?|alegoricos?|chefe|pipa|forte|funerari[oa]s?)',
  '(?:sorteio|sorteia|sorteado|rifa|concorra a|concorrer a) (?:de |a )?(?:um |uma |1 )?(?:novo )?(?:carros?|automovel|fusca|veiculo)(?: 0 ?km| zero ?km)?',
  '(?:chegar|chegue|viajar|ir) de carro',
  '(?:assista|assistir) (?:do|de dentro do) (?:seu )?carro',
  'chevrolet hall',
], 'g');

// ---------------------------------------------------------------- 2. vetos além da barreira
// SEMPRE completa a barreira (mesmos motivos): vale no título e no resumo.
const SEMPRE = [
  ['moto', re(['duas rodas', '2 rodas', 'role de grau', 'motociatas?', 'motoata', 'bikers?', 'motorcycles?', 'lambretta', 'mobilete',
    'triciclos?', 'drift trike', 'trikes?'])],
  ['curso', re([
    'imersao', 'bootcamp', 'mentoria', 'aprenda', 'capacita(?:r|ndo)?', 'qualificacao', 'aperfeicoamento', 'especializacao',
    'pos graduacao', 'mba', 'vestibular', 'aulao', 'abre (?:\\d+ )?vagas', 'vagas abertas', 'vagas de (?:emprego|estagio)',
    'oficina (?:de|sobre) (?:polimento|pintura|funilaria|mecanica|eletrica|injecao|vitrificacao|envelopamento|estetica|manutencao|restauracao|customizacao)',
    // curso com outro nome
    'oficina (?:gratuita|pratica|basica) (?:de|sobre)', 'certificac(?:ao|oes) em', 'carga horaria', 'modulo \\d',
    'capacitad[oa]s?', 'aprendiz(?:es|agem)?', 'aprendem', 'ensina(?:m)? (?:a )?(?:mecanica|manutencao|cuidar|consertar)',
    'tecnic[oa] em (?:manutencao|mecanica|eletromecanica)',
  ])],
  ['fora_de_escopo', re(['caminhoneiros?', 'carretas?', 'busologos?', 'tratorada', 'fenatran', 'transporte (?:de cargas?|rodoviario)',
    'motor ?homes?', 'kart(?:s|ing|odromo)?', 'linha pesada', 'veiculos pesados', 'scania', 'iveco'])],
];

// Estes valem sempre no título; no resumo só quando o título não é, sozinho, claramente um evento de carro.
const PELO_CONTEXTO = [
  ['corrida', re([
    'formula (?:1|um|e|indy)', 'f1', 'indycar', 'nascar', 'stock car', 'porsche cup', 'copa hb20', 'wec', 'endurance',
    '(?:500|mil) milhas', 'gp d[eoa]s?', 'grande premio', 'rally dos sertoes', 'sertoes rally', 'pole position', 'onde assistir',
  ])],
  ['venda', re(['leilao', 'leiloes', 'megaleilao', 'leiloa(?:r)?', 'feirao', 'feiroes', 'seminovos?', 'semi novos?', 'carros usados', 'veiculos usados'])],
  ['noticia', re([
    'acidentes?', 'colisao', 'colisoes', 'capota(?:mento|do|m)?', 'atropel[a-z]*', 'morre', 'morrem', 'morreu', 'mortes?', 'mortos?',
    'matou', 'ferid[oa]s?', 'fere', 'incendi[a-z]*', 'pega fogo', 'pegou fogo', 'roubos?', 'rouba[a-z]*', 'furtos?', 'furta', 'furtou',
    'ladrao', 'assaltos?', 'pres[oa]s?', 'prisao', 'prisoes', 'apreend[a-z]*', 'apreens[a-z]*', 'racha', 'rachas', 'rolezinho',
    'manobras perigosas', 'tiros?', 'tiroteio', 'disparos', 'balead[oa]s?', 'perseguicao', 'crimes?', 'suspeit[oa]s?', 'briga',
    'agressao', 'agredid[oa]', 'confusao', 'confronto', 'recall', 'ipva',
  ])],
  ['brinquedo_ou_jogo', re([
    'hot wheels', 'miniaturas?', 'diecast', 'automodelismo', 'autorama', 'controle remoto', 'gta', 'fivem', 'forza', 'roblox',
    'minecraft', 'videogames?', 'rolima', 'de brinquedo', 'drift rc', 'rc drift', 'sim ?racing', 'lego', 'carrinhos',
  ])],
];

const ATRACAO = new Set(['venda', 'brinquedo_ou_jogo']);
const TRILHA = re(['trilhao', 'trilheiros?', 'enduro']);
const TRILHA_DE_CARRO = re(['4x4', 'jeeps?', 'jipes?', 'jipeiros?', 'carros?']);

// Só no título: num resumo estas palavras são corriqueiras ("preço do ingresso", "a polícia estará no local").
const SO_TITULO = [
  ['corrida', re(['corridas?', 'tcr', 'grid de largada', 'podio'])],
  ['venda', re([
    'feira do (?:automovel|carro)(?! (?:antigo|classico))', 'saldao', 'condicoes (?:especiais|imperdiveis)', 'na troca', 'repasse',
    'concessionaria(?: [a-z0-9]+){0,5} (?:promove|realiza|oferece)', 'inaugura (?:nova )?loja',
    'usados', 'revenda', 'taxa zero', 'financiamento', 'consorcio', 'test drive', 'compra e venda', 'a venda', 'vende se',
    'venda de (?:carros|veiculos|automoveis)', 'descontos?', 'ofertas?', 'promocao', 'zero km', '0 km',
    'feira de (?:carros|veiculos|automoveis)(?! (?:antigos|classicos|customizados|eletricos|hibridos|modificados|rebaixados|raros|esportivos|exoticos|de colecao))',
  ])],
  ['noticia', re([
    'atingem?', 'tomba', 'cai (?:em|num|no) (?:canal|rio|buraco)', 'proibem?', 'suspender', 'clandestin[oa]s?', 'zerinhos?',
    'fiscaliza(?:cao)?', 'candidat[oa]s?', 'polici[a-z]*', 'blitz', 'detid[oa]s?', 'flagrad[oa]s?', 'prende(?:m|u)?', 'batem', 'batida', 'engavetamento', 'tombou',
    'reclama[a-z]*', 'denunci[a-z]*', 'barulho', 'licenciamento', 'multas?', 'cnh', 'emplacamentos?', 'fipe', 'reajuste',
    'mais vendidos', 'projeto de lei', 'decreto', 'aprova(?:do|da)?', 'isencao', 'imposto', 'investimento', 'teste', 'testa',
    'testamos', 'avalia', 'comparativo', 'ficha tecnica', 'investiga[a-z]*', 'confira \\d+',
    '\\d+ (?:exposicoes|encontros|eventos|feiras|festivais) imperdiveis',
    '(?:carros?|modelos?|veiculos?) (?:lancad[oa]s?|apresentad[oa]s?|revelad[oa]s?)',
  ])],
];

// Palavras de artigo. Num título que já é claramente um encontro de carro ("...: saiba o preço") não derrubam.
const ARTIGO = re([
  'precos?', '^como', '(?:saiba|veja) como(?! (?:participar|se inscrever|chegar|visitar))', 'dicas', 'guia', 'roteiro',
  'gasolina', 'etanol', 'combustivel', 'vendas', 'lei', 'montadora',
]);

// Notícia de produto ("Fulana lança novo X"). "Lança o 3º encontro" e "apresenta a exposição" não caem aqui.
const VERBO_PRODUTO = '(?:lanca|lancam|lancou|lancado|lancada|lancamento|apresenta|apresentam|apresentado|apresentada|revela|revelado|revelada|chega|chegam|estreia)';
const EVENTO_LOGO_DEPOIS = new RegExp(
  `${VERBO_PRODUTO}(?: (?:o|a|os|as|do|da|um|uma|de|seu|sua|novo|nova|primeiro|primeira|segundo|segunda|[ivx]+|\\d+[oa]?))* ` +
  '(?:encontro|exposicao|evento|feira|festival|salao|mostra|congresso|palestra|forum|edicao|local|endereco|espaco)(?![a-z0-9])');
const TEM_VERBO = re([VERBO_PRODUTO]);
const PRODUTO_NOVO = re(['novo', 'nova', 'modelo', 'suv', 'sedan', 'hatch', 'picape', 'versao', 'linha 20\\d\\d', 'serie especial', 'edicao limitada']);
const MARCA_ANTES = new RegExp('(?<![a-z0-9])(?:toyota|fiat|ford|chevrolet|volkswagen|honda|hyundai|renault|nissan|peugeot|citroen|bmw|audi|byd|gwm|jeep|mitsubishi|porsche|ferrari)' +
  '(?![a-z0-9]).*(?<![a-z0-9])(?:lanca|lancado|apresenta|apresentado|revela|revelado)(?![a-z0-9])');
const noticiaDeProduto = (t) => TEM_VERBO.test(t) && !EVENTO_LOGO_DEPOIS.test(t) && (PRODUTO_NOVO.test(t) || MARCA_ANTES.test(t));

// ---------------------------------------------------------------- 3. sinal de carro (3 cultura/tema, 2 genérico, 1 fraco)
const ANTIGO = '(?:antig[oa]s?|classic[oa]s?|customizad[oa]s?|modificad[oa]s?|rebaixad[oa]s?|esportiv[oa]s?|raros|de colecao)';
const CARRO_3 = re([
  `(?:carros?|veiculos?|automoveis|automovel|autos?|carangas?) ${ANTIGO}`,
  'antig[oa]s? (?:automoveis|veiculos|carros)', 'antigomobil[a-z]*',
  '(?:encontro|exposicao|passeio|desfile|mostra|rali|rally)(?: de| dos| da)?(?: regularidade de)? antigos(?! (?:alunos|colegas|funcionarios|moradores|amigos))',
  'fuscas?', 'fusqueata', 'fuscaria', 'opalas?', 'opaleiros', 'kombis?', 'kombeiros', 'chevettes?', 'maverick', 'mustangs?', 'camaro', 'puma clube',
  'jipeir[oa]s?', 'jipeata', 'jipes?', 'oficina brasil', 'drift', 'drifting', 'tuning', 'hot rods?', 'muscle cars?', 'lowriders?', 'kustom',
  'som automotivo', 'auto ?show', 'motor ?show', 'motor ?fest', 'salao do automovel', 'volksfriends', 'revolks', 'caape', 'ebaa',
  'cars (?:and )?coffee', 'car meet', 'gearheads?', 'autoentusiastas',
  // tema: assunto técnico e setor
  'automotiv[oa]s?', 'automovel', 'automoveis', 'automobilistic[oa]s?', 'autopecas', 'automec', 'autonor', 'autop', 'rioparts', 'autopar', 'expocar', 'exporcar', 'eletrificacao (?:veicular|automotiva)',
  '(?:carros?|veiculos?) (?:eletric[oa]s?|hibrid[oa]s?|eletrificad[oa]s?)', 'hibridos e eletricos', 'eletricos e hibridos',
  'caixa de direcao', 'direcao (?:eletrica|hidraulica|eletro ?hidraulica|assistida)', 'injecao eletronica', 'cambio automatico',
  'motor a combustao', 'funilaria', 'oficinas? mecanicas?', 'centro automotivo', 'mecanicos? automotiv[oa]s?',
  '(?:congresso|dia|feira|encontro)(?: brasileiro| nacional)? d[oe]s? mecanicos?',
  // "encontro de carros" é o sinal mais claro que existe; e os clubes por modelo
  '(?:encontro|exposicao)(?: mensal| anual| semanal| solidario)? de (?:carros|carangos)', 'veteran car',
  '(?:encontro|clube)(?: do clube)?(?: d[eo]s?)? (?:classicos|dodges?|monzas?|pumas?|miuras?|picapes?|pick ups?|gols|saveiros|honda civic|civics?|corollas?|golfs?)',
]);
const CARRO_2 = re([
  'carros?', 'carangos?', 'carangas?', 'cars', 'rebaixados', 'carreata', 'ral(?:i|ly) de regularidade', 'mobilidade eletrica',
  'porsche', 'lamborghini', 'volkswagen', 'volks', 'vw', 'chevrolet', 'fiat', 'toyota', 'hyundai', 'renault', 'nissan', 'peugeot',
  'citroen', 'bmw', 'audi', 'mitsubishi', 'subaru', 'byd', 'gwm', 'jeep', 'troller', 'land rover', 'kia', 'mercedes benz',
  // sobrenome que também é marca: só vale colado em "encontro" ou "clube"
  '(?:encontro|clube)(?: regional| nacional)?(?: d[oe]s?)? (?:gurgel|ford|mercedes)',
]);
const CARRO_1 = re([
  'veiculos?', 'motor(?:es)?', 'ford', 'ferrari', 'honda', 'suzuki', 'gurgel', 'mercedes', 'volvo', 'classicos', '4x4', 'off ?road',
  'customs?', 'baixos', 'v8', 'turbo',
], 'g');

// Opala também é a pedra de Pedro II (PI).
const PEDRA = re(['pedro ii', 'joias?', 'gemas?', 'pedras? preciosas?', 'lapida[a-z]*']);

const CARRO_OPALA = re(['carros?', 'opaleiros', '(?:encontro|clube|passeio|desfile|carreata) d(?:e|o|os) opalas?']);

function nivelCarro(t) {
  if (CARRO_3.test(t)) return 3;
  if (CARRO_2.test(t)) return 2;
  const fracos = new Set(t.match(CARRO_1) ?? []);
  return Math.min(fracos.size, 2);
}

// ---------------------------------------------------------------- 4. sinal de evento
const PALESTRA = re(['palestras?', 'congresso', 'forum', 'seminario', 'simposio', 'bate papo', 'talks?', 'roda de conversa',
  'conferencia', 'semana automotiva', 'encontro tecnico']);
// Assunto de mecânico: numa palestra, basta para ser sobre carro.
const TECNICO = re(['freios?', 'suspensao e alinhamento', 'transmissao automatica', 'cambio cvt', 'arrefecimento',
  'motor(?:es)? (?:flex|turbo|diesel)', 'diagnostico com scanner', 'reparadores? de veiculos', 'combustivel adulterado']);
const EVENTO = re([
  'exposicao', 'exposicoes', 'expo', 'feira', 'festival', 'salao', 'mostra (?:de|do|da|dos|das|automotiva)', 'concurso de elegancia',
  'track day', 'auto ?show', 'motor ?show', 'motor ?fest', 'automec', 'autonor', 'autop', 'rioparts', 'autopar', 'expocar', 'exporcar',
  // nomes mais fracos
  'eventos?', 'show', 'fest', 'festa', 'day', 'campeonato', 'arrancada',
]);
const ENCONTRO = re([
  'encontros?', 'encontrinho', 'car meet', 'meet', 'carreata', 'fusqueata', 'jipeata', 'passeio', 'desfile', 'confraternizacao',
  'cars (?:and )?coffee', 'role', 'ral(?:i|ly)', 'reuniao', 'aniversario', 'volksfriends', 'revolks', 'ebaa',
  'dia (?:nacional |mundial |internacional )?d[oa]s? (?:fusca|opala|kombi|carro antigo|antigomobilismo|jipeiro|automovel|mecanico|mustang)',
]);
const EVENTO_FRACO = re(['eventos?', 'show', 'fest', 'festa', 'day', 'campeonato', 'arrancada', 'role', 'ral(?:i|ly)', 'reuniao', 'aniversario']);
const EVENTO_FORTE = re([
  'exposicao', 'exposicoes', 'expo', 'feira', 'festival', 'salao', 'mostra (?:de|do|da|dos|das|automotiva)', 'concurso de elegancia',
  'track day', 'auto ?show', 'motor ?show', 'motor ?fest', 'automec', 'autonor', 'autop', 'rioparts', 'autopar', 'expocar', 'exporcar',
  'encontros?', 'encontrinho', 'car meet', 'meet', 'carreata', 'fusqueata', 'jipeata', 'passeio', 'desfile', 'confraternizacao',
  'cars (?:and )?coffee', 'oficina brasil conecta', 'volksfriends', 'revolks', 'ebaa',
  'dia (?:nacional |mundial |internacional )?d[oa]s? (?:fusca|opala|kombi|carro antigo|antigomobilismo|jipeiro|automovel|mecanico|mustang)',
]);

// Manchete sem a palavra "encontro": "carros antigos tomam conta do centro". Só vale com carro de nível 3.
const VERBO_REUNIAO = re(['invadem?', 'tomam? conta', '(?:vao|vai) tomar conta', 'ocupam?', 'reunem?', 'reunir', 'se encontram', 'movimentam?', 'agitam?', '(?:vira|viram|sao) atracao']);

// "festa/show/evento" solto só vira reunião de carro quando vem colado em carro ou numa marca.
const MARCA_DE_EVENTO = '(?:porsche|bmw|mercedes benz|volkswagen|volks|vw|chevrolet|fiat|toyota|jeep|troller|mitsubishi|audi)';
const REUNIAO_DE_CARRO = re([
  `${MARCA_DE_EVENTO} (?:day|fest|show|meeting)`,
  '(?:evento|show|festa|fest|campeonato|arrancada|ral(?:i|ly)|aniversario)(?: de| do| dos| dos donos de)? (?:carros?|carro antigo)',
]);

const nivelEvento = (t) => (PALESTRA.test(t) || EVENTO_FORTE.test(t) || REUNIAO_DE_CARRO.test(t) ? 3 : EVENTO_FRACO.test(t) ? 2 : 0);

/** Palestra manda; senão vale a primeira palavra de encontro ou de evento que aparecer (título, depois resumo). */
function categoriaDe(titulo, resumo) {
  for (const t of [titulo, resumo]) {
    if (PALESTRA.test(t)) return 'palestra';
    const enc = ENCONTRO.exec(t)?.index ?? Infinity;
    const evt = EVENTO.exec(t)?.index ?? Infinity;
    if (enc !== Infinity || evt !== Infinity) return enc <= evt ? 'encontro' : 'evento';
  }
  return 'encontro';
}

// ---------------------------------------------------------------- 5. assunto alheio
// Derruba quando o carro é só genérico ("carro", uma marca): com cultura ou tema de carro no texto, não derruba.
const ALHEIO = re([
  'transito', 'interditad[oa]', 'interdicao', 'desvio', 'vereador(?:es)?', 'deputad[oa]s?', 'senador(?:es)?', 'prefeit[oa]s?',
  'candidat[oa]s?', 'eleitor(?:es|al)?', 'comicio', 'partido', 'politic[oa]s?', 'militantes', 'igreja', 'paroquia', 'pastoral',
  'casais', 'catolic[oa]s?', 'evangelic[oa]s?', 'missa', 'culto', 'oracao', 'bencao', 'procissao', 'romaria', 'padroeir[oa]',
  'sao cristovao', 'motoristas? de aplicativo', 'aplicativo', 'taxistas?', 'uber', 'ciclis[a-z]*', 'bicicletas?', 'sem carro',
  'gestao', 'lideranca', 'empreendedor[a-z]*', 'carreira', 'motivacional', 'marketing', 'lean', 'sistema toyota', 'alunos',
  'fornecedores', 'acionistas', 'investidores', 'colaboradores', 'funcionarios', 'concessionaria', 'loja', 'inauguracao',
  'inaugura', 'filme', 'cinema', 'teatro', 'turismo', 'viagem', 'viajar', 'sorteio', 'campanha',
]);
// Título com tema de outra festa: "carro" citado só no resumo é atração secundária ou detalhe, não o evento.
const OUTRA_FESTA = re([
  'inverno', 'verao', 'sao joao', 'forro', 'musica', 'musical', 'rock', 'jazz', 'blues', 'samba', 'pagode', 'sertanejo',
  'gastronomic[oa]', 'gastronomia', 'cerveja', 'vinho', 'cachaca', 'literari[oa]', 'literatura', 'livro', 'cinema', 'teatro',
  'danca', 'moda', 'agropecuari[oa]', 'agro', 'vaquejada', 'padroeir[oa]', 'religios[oa]', 'saude', 'games?', 'geek', 'anime',
  'artesanato', 'pets?', 'adocao', 'ano novo', 'virada', 'futebol', 'emprego', 'carreira', 'educacao', 'imoveis', 'casamento', 'noivas', 'negocios', 'startups',
]);
const PASSADO = re(['foi realizad[oa]', 'aconteceu', 'reuniu', 'veja fotos', 'veja como foi', 'saiba como foi', 'retrospectiva', 'relembre']);

const limpar = (texto) => normalizar(texto).replace(ENGANAM, ' ').replace(/ +/g, ' ').trim();
const nao = (motivo, pontos = 0) => ({ aceito: false, pontos, motivo, categoria: null });

// Na descrição, "automobilismo" é só assunto ("a história do automobilismo"); no título continua vetando.
const descricaoLimpa = (texto) => limpar(texto).replace(/(?<![a-z])automobilismo(?![a-z])/g, ' ');

/** A barreira atual, sem os falsos positivos ("food truck", "Turma do Fusca", "terminal de ônibus"). */
export const barreira = (titulo, resumo = '') => conteudoProibido(`${limpar(titulo)} ${descricaoLimpa(resumo)}`);

/**
 * `fonteDeCarro`: a fonte só publica evento de carro (calendário de antigos, clube). O nome pode não dizer "carro"
 * nem "encontro" ("Caruaru Retrô"): aí só os vetos valem.
 */
export function avaliar(titulo, resumo = '', { fonteDeCarro = false } = {}) {
  let t = limpar(titulo);
  let r = descricaoLimpa(resumo);
  if (!t && !r) return nao('vazio');

  const barrado = conteudoProibido(`${t} ${r}`);
  if (barrado.proibido) return nao(barrado.motivo);
  t = t.slice(0, 500);

  if (PEDRA.test(`${t} ${r}`) && !CARRO_OPALA.test(`${t} ${r}`)) {
    [t, r] = [t, r].map((x) => x.replace(/(?<![a-z])opalas?(?![a-z])/g, ' '));
  }

  for (const [motivo, expr] of SEMPRE) if (expr.test(t) || expr.test(r)) return nao(motivo);
  // "Trilhão" sem dizer que é de jipe ou carro costuma ser de moto.
  if (TRILHA.test(`${t} ${r}`) && !TRILHA_DE_CARRO.test(`${t} ${r}`)) return nao('moto');

  const carroT = nivelCarro(t);
  const carroR = nivelCarro(r);
  const eventoT = nivelEvento(t);
  const eventoR = nivelEvento(r);
  const tituloClaro = carroT === 3 && eventoT > 0;
  // "Encontro de carros antigos com leilão/miniaturas": o que vem depois do "com" é atração, não o assunto.
  const antesDoCom = t.split(' com ')[0];
  const principal = nivelCarro(antesDoCom) === 3 && nivelEvento(antesDoCom) === 3 ? antesDoCom : t;

  for (const [motivo, expr] of PELO_CONTEXTO) {
    const noTitulo = ATRACAO.has(motivo) ? principal : t;
    // Em calendário só de carro, o que a descrição conta ("leilão beneficente") não derruba o evento.
    if (expr.test(noTitulo) || (!tituloClaro && !fonteDeCarro && expr.test(r))) return nao(motivo);
  }
  for (const [motivo, expr] of SO_TITULO) if (expr.test(t)) return nao(motivo);
  if (!(carroT === 3 && eventoT === 3) && !PALESTRA.test(t) && ARTIGO.test(t)) return nao('noticia');
  if (noticiaDeProduto(t)) return nao('noticia');

  let carro = 0;
  if (carroT >= 2) carro = Math.max(carroT, carroR);
  else if (carroR === 3 && !OUTRA_FESTA.test(t)) carro = 3;
  else if (carroT === 1 && carroR >= 2) carro = 2;
  if (PALESTRA.test(t) && TECNICO.test(t)) carro = 3;
  const evento = eventoT || eventoR || (carroT === 3 && VERBO_REUNIAO.test(t) ? 2 : 0);
  const passado = PASSADO.test(t) || PASSADO.test(r);
  const aceitar = (pontos) => ({ aceito: true, pontos, motivo: passado ? 'ok, mas parece edição que já passou' : 'ok', categoria: categoriaDe(t, r) });
  const pontos = Math.max(0, carro + evento + (carroT >= 2) + (eventoT > 0) - (passado ? 2 : 0));
  if (fonteDeCarro) return aceitar(Math.max(pontos, 5));

  if (carro < 2) return nao('sem_carro', pontos);
  // Evento citado só no resumo exige carro inequívoco ("Marca X apresenta carro... em evento" não basta).
  if (!evento || (evento < 3 && carro < 3) || (!eventoT && carro < 3)) return nao('sem_evento', pontos);
  // Carro genérico em assunto alheio (política, igreja, outra festa) não conta; carreata genérica também não.
  if (carro < 3 && (ALHEIO.test(t) || OUTRA_FESTA.test(t) || (!tituloClaro && ALHEIO.test(r)) || /(?<![a-z])carreata(?![a-z])/.test(t))) {
    return nao('outro_assunto', pontos);
  }

  return aceitar(pontos);
}
