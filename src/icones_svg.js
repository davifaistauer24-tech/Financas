// Conjunto de ícones de traço único (24x24, traço 1,8, pontas redondas, cor = currentColor) e o gesto de cada um ao toque.
// Uso: IconesSvg.svg('mercado') devolve o <svg>; IconesSvg.mexe(elSvg, 'mercado') faz o gesto (nada com movimento reduzido).
// PARA_EMOJI liga as chaves do icones.js (caixinhas) ao ícone; PARA_CAT faz o mesmo com as categorias das assinaturas.
(function (root) {
  'use strict';
  const calmo = () => root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
// ===================== ícones =====================
const IC = {
  hoje: '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
  extrato: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-3-2-3 2-3-2-3 2V5a1 1 0 0 1 1-1z"/><path d="M9 9h6M9 13h4"/>',
  planejar: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>',
  futuro: '<path d="M4 18 9.5 12l3.5 3 7-8"/><path d="M15 7h5v5"/>',
  menu: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  novo: '<path d="M12 5v14M5 12h14"/>',
  cartao: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>',
  pix: '<path d="M12 3.5l3 3-3 3-3-3zM12 14.5l3 3-3 3-3-3zM3.5 12l3-3 3 3-3 3zM14.5 12l3-3 3 3-3 3z"/>',
  dinheiro: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9v.01M17.5 15v.01"/>',
  caixinha: '<path d="M4.5 11.5A6 5.2 0 0 1 10.5 6.3h3.2a6 5 0 0 1 5.4 3.1l1.9.5v3.4l-1.7.6a6 5 0 0 1-2.3 2.7V19h-2.6v-1.7h-4V19H7.8v-2.8a5 5 0 0 1-3.3-4.7z"/><path d="M10.5 6.3 9.6 3.8h2.6M15.8 10.4v.01"/>',
  invest: '<ellipse cx="12" cy="6" rx="7" ry="2.5"/><path d="M5 6v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 10v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4M5 14v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4"/>',
  assin: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  parcela: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M8.5 6v13M14 6v13" stroke-dasharray="2.2 2.2"/>',
  renda: '<path d="M12 3v10M8 9l4 4 4-4"/><path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  reembolso: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  pessoas: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0M16 4.5a3.2 3.2 0 0 1 0 6.2M18 14.5a6 6 0 0 1 3 5.5"/>',
  mercado: '<path d="M3 4h2l2.2 10.2a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.5L20.5 8H6"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  delivery: '<circle cx="6.5" cy="17" r="2.5"/><circle cx="17.5" cy="17" r="2.5"/><path d="M9 17h6M15 17l-2-7h-2.5M13 10h3l2.5 4.6"/><path d="M3 8.5h5V13H3z"/>',
  gasolina: '<path d="M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M3 20h13M5 10h9"/><path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
  carro: '<path d="M5.5 16v2.5M18.5 16v2.5M3.5 16h17v-4a2 2 0 0 0-.6-1.4L18 8.5l-1.4-2.9a1.5 1.5 0 0 0-1.3-.6H8.7a1.5 1.5 0 0 0-1.3.6L6 8.5l-1.9 2.1a2 2 0 0 0-.6 1.4z"/><path d="M6 8.5h12M7 12.5h1.5M15.5 12.5H17"/>',
  casa: '<path d="M4 20V10l8-6 8 6v10z"/><path d="M9 20v-6h6v6"/>',
  saude: '<path d="M3 12h4l2-4.5 4 9 2-4.5h6"/>',
  farmacia: '<path d="M7.6 16.4a3.4 3.4 0 0 1 0-4.8l4-4a3.4 3.4 0 0 1 4.8 4.8l-4 4a3.4 3.4 0 0 1-4.8 0z"/><path d="M9.6 9.6l4.8 4.8"/>',
  academia: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  lazer: '<path d="M7 8h10a4 4 0 0 1 3.9 4.9l-.8 3.4a2 2 0 0 1-3.5.8L15 15H9l-1.6 2.1a2 2 0 0 1-3.5-.8l-.8-3.4A4 4 0 0 1 7 8z"/><path d="M8 10.5v3M6.5 12h3M15.5 11.5h.01M17.5 13h.01"/>',
  estudo: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z"/>',
  presente: '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9c-1.5-3.5-5-3.5-5-1.5S10 9 12 9zM12 9c1.5-3.5 5-3.5 5-1.5S14 9 12 9z"/>',
  viagem: '<path d="M3 17h18M5 13.5l3.2-.8L12 6l2 .4-1.6 5.2 4.6-1.2 1.6-2 1.4.4-1 3.6-12.6 3.4z"/>',
  pet: '<path d="M5 20v-8L4 5l4 3.5h8L20 5l-1 7v8z"/><path d="M9.5 13v.01M14.5 13v.01M11 16h2"/>',
  cafe: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c-.6 1 .6 1.6 0 2.6M12 3.5c-.6 1 .6 1.6 0 2.6"/>',
  roupa: '<path d="M8 4 4 6.5l1.5 4L8 9.5V20h8V9.5l2.5 1 1.5-4L16 4c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4z"/>',
  contas: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  prato: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10"/><path d="M17 21V3c-2.2 1.2-3.3 3.6-3.3 7v3H17"/>',
  celular: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  musica: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  ok: '<circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.3 2.5 2.5 5-5.2"/>',
  alerta: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17v.01"/>',
  passou: '<path d="M4 16h16" stroke-dasharray="2 2.5"/><path d="M12 20V6M7.5 10.5 12 6l4.5 4.5"/>',
  pendente: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  cadeado: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  nuvem: '<path d="M7 18a4.5 4.5 0 1 1 .8-8.9A6 6 0 0 1 19 11a3.5 3.5 0 0 1-.5 7z"/><path d="m9.5 13.5 2 2 3.5-3.5"/>',
  sino: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  meta: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  calendario: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  lupa: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  fluxo: '<path d="M3 6h5c4 0 4 12 8 12h5M3 18h5c1.6 0 2.5-1.8 3.3-4M13 10c.8-2.2 1.6-4 3-4h5"/>',
  calor: '<rect x="4" y="4" width="4.5" height="4.5" rx="1"/><rect x="9.8" y="4" width="4.5" height="4.5" rx="1"/><rect x="15.5" y="4" width="4.5" height="4.5" rx="1"/><rect x="4" y="9.8" width="4.5" height="4.5" rx="1"/><rect x="9.8" y="9.8" width="4.5" height="4.5" rx="1"/><rect x="4" y="15.5" width="4.5" height="4.5" rx="1"/>',
  camadas: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  barras: '<path d="M5 20V11M10 20V5M15 20v-7M20 20v-4"/>',
  anel: '<path d="M12 3.5a8.5 8.5 0 1 1-8.5 8.5"/><path d="M12 7a5 5 0 1 1-5 5" opacity=".5"/>',
  pontos: '<circle cx="6" cy="16" r="1.6"/><circle cx="10" cy="9" r="1.6"/><circle cx="15" cy="13" r="1.6"/><circle cx="18" cy="6" r="1.6"/><path d="M3 3v18h18"/>',
  brilho: '<path d="M4 13c3-1 5-4 6-8 1 4 3 7 6 8-3 1-5 4-6 8-1-4-3-7-6-8z"/><path d="M18 3v4M16 5h4"/>',
  coracao: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
  globo: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.4 5.3 3.4 8.5s-1 6.1-3.4 8.5c-2.4-2.4-3.4-5.3-3.4-8.5s1-6.1 3.4-8.5z"/>',
  escudo: '<path d="M12 3 5 6v5.5c0 4.4 3 8 7 9.5 4-1.5 7-5.1 7-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  familia: '<circle cx="8" cy="7" r="2.6"/><circle cx="16" cy="7" r="2.6"/><circle cx="12" cy="13.2" r="1.9"/><path d="M3.5 19a4.5 4.5 0 0 1 7-3.7M20.5 19a4.5 4.5 0 0 0-7-3.7M9.5 20a2.5 2.5 0 0 1 5 0"/>',
  trabalho: '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5M3.5 12.5h17M11 12.5v1.5h2v-1.5"/>',
  camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2h5.6l1.5 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.8" r="3.3"/>',
  loja: '<path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12v8h13v-8M10 20v-4.5h4V20"/>',
  raio: '<path d="M13 2.5 5 13.5h6L10 21.5l8-11h-6z"/>',
  etiqueta: '<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.7 6.7a1.4 1.4 0 0 1-2 0z"/><circle cx="8" cy="8" r="1.3"/>',
  banco: '<path d="M3.5 9.5 12 4l8.5 5.5M5 9.5h14M6 12v5.5M10 12v5.5M14 12v5.5M18 12v5.5M3.5 20.5h17"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10.5 5-3v9l-5-3"/>',
  ia: '<rect x="5" y="7.5" width="14" height="11" rx="3"/><path d="M12 7.5V4.5M12 4.5h.01M9.5 12.5v1M14.5 12.5v1M3 13h2M19 13h2"/>',
  internet: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.3a9.5 9.5 0 0 1 13 0M8.6 15.5a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19" r="1" fill="currentColor"/>',
  transporte: '<rect x="5" y="3.5" width="14" height="14" rx="3"/><path d="M5 11h14M8 20.5l1.5-3M16 20.5l-1.5-3M8.5 14.3h.01M15.5 14.3h.01"/>',
  compras: '<path d="M5.5 8h13l-1 12.5h-11z"/><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5"/>',
  editar: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  apagar: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  filtro: '<path d="M4 5h16l-6 7.5V19l-4 1.5v-8z"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
  menos: '<path d="M5 12h14"/>',
  antes: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
  depois: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  copiar: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15H9"/>',
  recarregar: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.5H15"/>',
  ampliar: '<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>',
  engrenagem: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  conferido: '<path d="m3.5 12.5 3.5 3.5 7-8M10.5 15.5l1 1 9-10"/>',
  atrasado: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4.5M12 16.6h.01M9.5 3.5h5"/>',
  pago: '<circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.3 2.6 2.6 5-5.6"/>',
  grafico: '<path d="M4 4v16h16"/><path d="m7.5 15 4-4.5 3 3L20 7"/>',
  ajuste: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  voltar: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  olho: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  ampulheta: '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>',
};
const svg = (n, cls = 'ic', sw = 1.8) => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;
// como cada ícone se mexe ao toque (Web Animations; nada com menos movimento)
const MEXE = {
  pulo: [{ transform: 'translateY(0)' }, { transform: 'translateY(-7px) scale(1.06,.94)' }, { transform: 'translateY(0) scale(.96,1.04)' }, { transform: 'translateY(0)' }],
  giro: [{ transform: 'rotate(0)' }, { transform: 'rotate(380deg)' }, { transform: 'rotate(360deg)' }],
  sino: [{ transform: 'rotate(0)' }, { transform: 'rotate(18deg)' }, { transform: 'rotate(-14deg)' }, { transform: 'rotate(9deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(0)' }],
  bate: [{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(.95)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }],
  treme: [{ transform: 'translateX(0)' }, { transform: 'translateX(-3px) rotate(-6deg)' }, { transform: 'translateX(3px) rotate(6deg)' }, { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' }],
  voa: [{ transform: 'translate(0,0)' }, { transform: 'translate(10px,-10px) rotate(-10deg)', opacity: 0 }, { transform: 'translate(-10px,8px)', opacity: 0 }, { transform: 'translate(0,0)', opacity: 1 }],
  anda: [{ transform: 'translateX(0)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }],
  vira: [{ transform: 'perspective(80px) rotateY(0)' }, { transform: 'perspective(80px) rotateY(180deg)' }, { transform: 'perspective(80px) rotateY(360deg)' }],
  estica: [{ transform: 'scaleY(1)' }, { transform: 'scaleY(1.3)' }, { transform: 'scaleY(.9)' }, { transform: 'scaleY(1)' }],
};
const MEXE_DE = { editar: 'treme', apagar: 'treme', filtro: 'estica', mais: 'giro', fechar: 'giro', play: 'anda', conferido: 'bate', atrasado: 'sino', pago: 'bate', grafico: 'estica', ajuste: 'anda', seta: 'anda', voltar: 'giro', olho: 'pulo', hoje: 'pulo', extrato: 'estica', planejar: 'giro', futuro: 'voa', menu: 'pulo', novo: 'giro', cartao: 'vira', pix: 'giro', dinheiro: 'vira', caixinha: 'treme', invest: 'estica', assin: 'giro', parcela: 'anda', renda: 'pulo', reembolso: 'anda', pessoas: 'pulo', mercado: 'anda', delivery: 'anda', prato: 'treme', gasolina: 'treme', carro: 'anda', casa: 'pulo', saude: 'bate', farmacia: 'giro', academia: 'estica', lazer: 'treme', estudo: 'vira', presente: 'pulo', viagem: 'voa', pet: 'pulo', cafe: 'treme', roupa: 'treme', contas: 'bate', celular: 'treme', musica: 'bate', ok: 'bate', alerta: 'treme', passou: 'pulo', pendente: 'giro', cadeado: 'treme', nuvem: 'pulo', sino: 'sino', meta: 'treme', coracao: 'bate', ampulheta: 'giro', sol: 'giro', globo: 'giro', escudo: 'bate', familia: 'pulo', trabalho: 'treme', camera: 'bate', loja: 'pulo', raio: 'treme', etiqueta: 'treme', banco: 'pulo', video: 'bate', ia: 'pulo', internet: 'bate', transporte: 'anda', compras: 'pulo' };
function mexe(el, n) { if (calmo() || !el || !el.animate) return; el.animate(MEXE[MEXE_DE[n] || 'pulo'], { duration: 620, easing: 'cubic-bezier(.3,.7,.3,1)' }); }


  // v0.97 · ícone pelo nome de um grupo, categoria, forma de pagamento ou caixinha (palavras-chave, sem acento)
  const PALAVRAS = [
    ['compras', 'mercado livre'], ['mercado', 'mercado|supermerc|atacad|feira|hortifr|acougue|padaria'], ['delivery', 'delivery|ifood|rappi'], ['prato', 'restaur|lanche|comida|almoco|janta|pizza|hamburg|refeic|alimenta'],
    ['gasolina', 'gasolin|combust|posto|etanol|diesel'], ['transporte', 'transporte|uber|99|onibus|metro|trem|passagem|pedagio|estacion'],
    ['carro', 'carro|veicul|oficina|mecanic|ipva|licenc|seguro auto|pneu'], ['casa', 'casa|aluguel|condomin|moradia|reforma|moveis|imovel'],
    ['contas', 'conta|luz|energia|agua|gas |boleto|iptu|imposto|taxa'], ['celular', 'celular|smartphone|iphone|telefon'], ['internet', 'internet|wifi|fibra'],
    ['farmacia', 'farmac|remed|drogar'], ['saude', 'saude|medic|consulta|exame|dentist|hospital|plano de saude|terapia'],
    ['academia', 'academ|treino|esporte|suplement|crossfit'], ['lazer', 'lazer|cinema|bar|show|ingresso|jogo|game|festa|passeio'],
    ['estudo', 'estud|curso|faculdade|livro|escola|feevale|material'], ['presente', 'presente|doacao|gift'],
    ['viagem', 'viagem|hotel|aviao|voo|hosped|turismo|maceio'], ['pet', 'pet|gato|cachorro|racao|veterin'],
    ['cafe', 'cafe|cafeteria|starbucks'], ['roupa', 'roupa|vestu|calcad|tenis|moda'],
    ['video', 'netflix|youtube|prime video|disney|hbo|max|streaming|video'], ['musica', 'spotify|musica|deezer'],
    ['ia', 'chatgpt|claude|openai|ia '], ['nuvem', 'icloud|drive|dropbox|nuvem'],
    ['compras', 'compras|amazon|shopee|mercado livre|magalu|loja|eletron'], ['assin', 'assinatura|assin'],
    ['parcela', 'parcela'], ['cartao', 'cartao|credito|nubank|btg|inter|itau|fatura|visa|master'],
    ['pix', 'pix'], ['dinheiro', 'dinheiro|especie|debito'], ['invest', 'invest|aporte|acoes|fii|tesouro|renda fixa|cdb|carteira'],
    ['caixinha', 'caixinha|reserva|emergenc'], ['renda', 'renda|salario|receita|ticket|vale'], ['reembolso', 'reembolso|estorno|devolu'],
    ['pessoas', 'pessoa|familia|mae|pai|alice|namorad'], ['trabalho', 'trabalho|verallia|empresa'],
  ].map(([k, re]) => [k, new RegExp('(^|[^a-z])(' + re + ')')]);
  const semAcento = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function porNome(nome, padrao) { const t = ' ' + semAcento(nome) + ' '; const a = PALAVRAS.find(([, re]) => re.test(t)); return a ? a[0] : (padrao || 'etiqueta'); }
  const PARA_EMOJI = { casa: 'casa', carro: 'carro', aviao: 'viagem', sol: 'sol', globo: 'globo', escudo: 'escudo', coracao: 'coracao', familia: 'familia', pessoas: 'pessoas', saude: 'saude', estudo: 'estudo', trabalho: 'trabalho', celular: 'celular', jogo: 'lazer', camera: 'camera', musica: 'musica', cafe: 'cafe', carrinho: 'mercado', loja: 'loja', etiqueta: 'etiqueta', banco: 'banco', cartao: 'cartao', raio: 'raio', bandeira: 'meta' };
  // categorias das assinaturas (icones.js CAT) → ícone
  const PARA_CAT = { 'Vídeo': 'video', 'Música': 'musica', Academia: 'academia', Nuvem: 'nuvem', Trabalho: 'trabalho', IA: 'ia', Jogos: 'lazer', Leitura: 'estudo', 'Internet e celular': 'internet', Seguro: 'escudo', Comida: 'prato', Compras: 'compras', Transporte: 'transporte', Estudo: 'estudo', 'Saúde': 'saude', Assinatura: 'etiqueta' };
  const api = { IC, svg, MEXE, MEXE_DE, mexe, PARA_EMOJI, PARA_CAT, porNome };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.IconesSvg = api;
})(typeof window !== 'undefined' ? window : globalThis);
