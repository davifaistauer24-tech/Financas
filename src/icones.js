// Ícone e cor de caixinhas e assinaturas (porte de ModuloIconesCx e ModuloIconesAss): mesma escolha automática por
// palavras do nome, paleta fixa de 8 cores e escolha manual (caixinha.icone/cor; assinatura.categoria/cor).
// Desenho: ícones de traço do icones_svg.js (v0.78); as chaves e cores são as da planilha.
(function (root) {
  'use strict';
  const PALETA = [['Azul', '#2F6FD0'], ['Rosa', '#C93A64'], ['Roxo', '#6A4CB8'], ['Verde', '#2E8B57'], ['Laranja', '#C77C12'], ['Vermelho', '#C0392B'], ['Turquesa', '#1C8C93'], ['Ardósia', '#4B6170']];
  const ICONES = { casa: ['🏠', 'Casa'], carro: ['🚗', 'Carro'], aviao: ['✈️', 'Viagem'], sol: ['☀️', 'Praia / verão'], globo: ['🌎', 'Mundo'], escudo: ['🛡️', 'Proteção / emergência'], coracao: ['❤️', 'Coração / casal'], familia: ['👨‍👩‍👧', 'Família'],
    pessoas: ['👥', 'Pessoas / amigos'], saude: ['🩺', 'Saúde'], estudo: ['📚', 'Estudo'], trabalho: ['💼', 'Trabalho'], celular: ['📱', 'Celular / eletrônicos'], jogo: ['🎮', 'Jogos / lazer'], camera: ['📷', 'Fotos'], musica: ['🎵', 'Música / shows'],
    cafe: ['☕', 'Café / saídas'], carrinho: ['🛒', 'Compras'], loja: ['🏬', 'Loja'], etiqueta: ['🏷️', 'Presentes'], banco: ['🏦', 'Banco / guardar'], cartao: ['💳', 'Cartão'], raio: ['⚡', 'Turbo'], bandeira: ['🚩', 'Meta'] };
  // v0.78 · ícones de traço (icones_svg.js) no lugar dos emojis; o emoji fica só nas listas de escolha (select não mostra SVG)
  const SV = () => root.IconesSvg || (typeof require === 'function' ? require('./icones_svg.js') : null);
  const desenho = (n) => { const I = SV(); return I && I.IC[n] ? I.svg(n, 'ic ic-vi') : ''; };
  const semAc = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const cor = (n) => PALETA[(n >= 1 && n <= 8 ? n : 8) - 1][1];
  function corDoNome(nome) { let s = 0; for (let k = 1; k <= nome.length; k++) s = (s + nome.charCodeAt(k - 1) * k) % 9973; return (s % 8) + 1; }
  const REGRAS = [['emerg', 'escudo', 6], ['turbo', 'raio', 5], ['viag|ferias|intercamb|passage|mochil', 'aviao', 1], ['praia|verao|litoral', 'sol', 7], ['carro|moto|veicul|ipva|combust|gasolina|auto ', 'carro', 3],
    ['casa|apto|apart|imovel|reforma|mudanca|aluguel|lar ', 'casa', 4], ['+|&|casal|namor|casament|alice', 'coracao', 2], ['familia|filho|bebe', 'familia', 4], ['saude|medic|dentist|academia|terapia|remedio', 'saude', 7],
    ['estud|curso|facul|livro|conhec|educ|concurso|idioma|ingles|frances', 'estudo', 3], ['celular|computador|notebook| pc |eletron|tecnolog|setup', 'celular', 8], ['jogo|game|steam|console|lazer|diversao', 'jogo', 1],
    ['presente|natal|aniver', 'etiqueta', 2], ['mercado|compra|feira', 'carrinho', 5], ['pet|gato|cachorro|veterin', 'coracao', 5], ['music|show|festival|instrument', 'musica', 3], ['foto|camera', 'camera', 8],
    ['trabalho|empresa|negocio|empreend', 'trabalho', 8], ['cafe|restaurante|saida|role', 'cafe', 5]];
  // CxVisualAuto + escolha manual
  function caixinha(cx) {
    const s = ' ' + semAc(cx.nome) + ' '; let chave = '', n = 0;
    for (const [p, c, k] of REGRAS) if (p.split('|').some((w) => w && s.includes(w))) { chave = c; n = k; break; }
    if (!chave) {
      if (/^sim/i.test(cx.emerg || '')) { chave = 'escudo'; n = 6; }
      else { const t = semAc(cx.tipo); chave = t === 'consumo' ? 'carrinho' : t === 'saldo' ? 'banco' : (+cx.meta > 0 ? 'bandeira' : 'banco'); n = corDoNome(cx.nome || ''); }
    }
    if (cx.icone && ICONES[cx.icone]) chave = cx.icone;
    if (cx.cor >= 1 && cx.cor <= 8) n = cx.cor;
    const I = SV(), nomeSvg = I ? I.PARA_EMOJI[chave] : '';
    return { chave, icone: ICONES[chave][0], nomeIcone: ICONES[chave][1], nCor: n, cor: cor(n), svg: desenho(nomeSvg) || ICONES[chave][0], nomeSvg };
  }
  const CAT = { 'Vídeo': ['🎬', 2], 'Música': ['🎵', 7], Academia: ['🏋️', 5], Nuvem: ['☁️', 1], Trabalho: ['💼', 8], IA: ['🤖', 3], Jogos: ['🎮', 4], Leitura: ['📖', 6], 'Internet e celular': ['📶', 1], Seguro: ['🛡️', 8], Comida: ['🍔', 5], Compras: ['🛍️', 1], Transporte: ['🚌', 8], Estudo: ['🎓', 4], 'Saúde': ['🩺', 6] };
  const BASE = ('netflix=Vídeo;prime video=Vídeo;disney=Vídeo;hbo=Vídeo; max =Vídeo;globoplay=Vídeo;paramount=Vídeo;apple tv=Vídeo;star+=Vídeo;crunchyroll=Vídeo;youtube=Vídeo;mubi=Vídeo;telecine=Vídeo;pluto=Vídeo;claro tv=Vídeo;sky=Vídeo;dazn=Vídeo;premiere=Vídeo;' +
    'spotify=Música;deezer=Música;apple music=Música;youtube music=Música;amazon music=Música;tidal=Música;soundcloud=Música;gympass=Academia;wellhub=Academia;totalpass=Academia;smart fit=Academia;smartfit=Academia;academia=Academia;bluefit=Academia;bodytech=Academia;crossfit=Academia;' +
    'icloud=Nuvem;google one=Nuvem;dropbox=Nuvem;onedrive=Nuvem;google drive=Nuvem;mega =Nuvem;microsoft 365=Trabalho;office=Trabalho;notion=Trabalho;canva=Trabalho;adobe=Trabalho;linkedin=Trabalho;zoom=Trabalho;' +
    'chatgpt=IA;openai=IA;claude=IA;anthropic=IA;copilot=IA;gemini=IA;midjourney=IA;perplexity=IA;game pass=Jogos;xbox=Jogos;playstation=Jogos;ps plus=Jogos;psn=Jogos;nintendo=Jogos;steam=Jogos;ea play=Jogos;ubisoft=Jogos;geforce=Jogos;' +
    'kindle=Leitura;audible=Leitura;skeelo=Leitura;ubook=Leitura;scribd=Leitura;leiturinha=Leitura;jornal=Leitura;revista=Leitura;internet=Internet e celular;fibra=Internet e celular;vivo=Internet e celular;claro=Internet e celular; tim =Internet e celular;oi fibra=Internet e celular;celular=Internet e celular;plano de dados=Internet e celular;' +
    'seguro=Seguro;porto=Seguro;ifood=Comida;rappi=Comida;ze delivery=Comida;amazon prime=Compras;prime=Compras;mercado livre=Compras;meli=Compras;shopee=Compras;uber=Transporte;99 =Transporte;sem parar=Transporte;veloe=Transporte;conectcar=Transporte;' +
    'duolingo=Estudo;alura=Estudo;udemy=Estudo;coursera=Estudo;babbel=Estudo;curso=Estudo;plano de saude=Saúde;unimed=Saúde;odonto=Saúde;dentista=Saúde;terapia=Saúde').split(';').map((x) => x.split('='));
  function corDoNomeAss(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return Math.abs(h); }
  // AssVisualFinal: categoria pela palavra mais longa do nome; escolha manual (categoria/cor) por cima
  function assinatura(nome, a) {
    const t = ' ' + semAc(nome) + ' '; let cat = '', melhor = 0;
    BASE.forEach(([k, c]) => { if (t.includes(k) && k.length > melhor) { melhor = k.length; cat = c; } });
    let ic = '🏷️', n = 1 + (corDoNomeAss(nome) % 8);
    if (cat) { ic = CAT[cat][0]; n = CAT[cat][1]; } else cat = 'Assinatura';
    if (a && a.categoria) { cat = a.categoria; const c = CAT[cat]; ic = c ? c[0] : '🏷️'; n = c ? c[1] : 8; }
    if (a && a.cor >= 1 && a.cor <= 8) n = a.cor;
    const I = SV(), nomeSvg = I ? (I.PARA_CAT[cat] || 'etiqueta') : '';
    return { categoria: cat, icone: ic, nCor: n, cor: cor(n), svg: desenho(nomeSvg) || ic, nomeSvg };
  }
  const CATEGORIAS = Object.keys(CAT).concat(['Assinatura']);
  const api = { caixinha, assinatura, PALETA, ICONES, CATEGORIAS, cor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Icones = api;
})(typeof window !== 'undefined' ? window : globalThis);
