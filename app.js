'use strict';
/* Finanças da Amanda: app de uma página que conversa com o banco (Supabase) por funções protegidas com PIN. */
const API = 'https://jmgcqdbyioplnlaerqvb.supabase.co/rest/v1/rpc/';
const CHAVE_PUBLICA = 'sb_publishable_WJjySI4u_y08sRiQxIMWmg_72Msc8_s'; // chave pública: sozinha não dá acesso a nada
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MESES_CURTOS = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const DIAS = ['DOMINGO','SEGUNDA','TERÇA','QUARTA','QUINTA','SEXTA','SÁBADO'];
const COR_CAT = {
  'Alimentação':['#ffd1e3','#3b0a35'],'Transporte':['#e9dcff','#3b0a35'],'Cuidados Pessoais':['#ffe3ee','#d6006f'],
  'Lazer':['#ffd400','#3b0a35'],'Roupas & Acessórios':['#ffd1e3','#d6006f'],'Saúde e Fitness':['#ff8a5b','#3b0a35'],
  'Personal':['#ff8a5b','#3b0a35'],'Educação':['#ffd400','#3b0a35'],'Moradia / Trabalho':['#e9dcff','#3b0a35'],
  'Dízimo/Espiritual':['#3b0a35','#ffffff'],'Presentes & Doações':['#ffd1e3','#3b0a35'],'Outros':['#f6d3e2','#3b0a35']
};

const ICONES = {
  mais: '<path d="M12 5v14M5 12h14"/>',
  extrato: '<path d="M7 4h10v16l-2.5-1.5L12 20l-2.5-1.5L7 20zM10 9h4M10 13h4"/>',
  cofre: '<path d="M5 12a7 6 0 0 1 12-3h2v4l-2 1v3h-3v-2h-4v2H7v-3a6 6 0 0 1-2-2zM15 10h.01M9 7.5c1-.6 2-.8 3-.8"/>',
  pergunta: '<circle cx="12" cy="12" r="8"/><path d="M9.8 9.6a2.3 2.3 0 0 1 4.4.9c0 1.6-2.2 1.9-2.2 3.3M12 16.6h.01"/>',
  graficos: '<path d="M5 19V11M10 19V6M15 19v-5M20 19V9"/>',
  casa: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z"/>',
  lancar: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
  metas: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  olhoFechado: '<path d="M3 10c3 4 15 4 18 0M6 13l-1.5 2M10 14.3 9.5 16.7M14 14.3l.5 2.4M18 13l1.5 2"/>',
  olhoAberto: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'
};
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n]}</svg>`;

const S = {
  token: localStorage.getItem('fin_token'),
  tela: 'inicio', mes: null, dados: null, resumo: null, lancs: [], historico: null,
  folha: null, carregando: true, ocultar: localStorage.getItem('fin_ocultar') === '1', pin: null, posso: null, orcamento: JSON.parse(localStorage.getItem('fin_orcamento') || '[]')
};

/* ---------- utilitários ---------- */
const $app = document.getElementById('app');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl = (v) => S.ocultar ? 'R$ ••••' : 'R$ ' + Number(v || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const num = (v) => S.ocultar ? '••••' : Number(v || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const iso = (d) => d.toISOString().slice(0, 10);
const dataLocal = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const primeiroDoMes = (s) => s.slice(0, 8) + '01';
const somaMes = (s, n) => { const d = dataLocal(primeiroDoMes(s)); d.setUTCMonth(d.getUTCMonth() + n); return iso(d); };
const nomeMes = (s) => { const d = dataLocal(s); return MESES[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const mesCurto = (s) => { const d = dataLocal(s); return MESES_CURTOS[d.getUTCMonth()] + '/' + String(d.getUTCFullYear()).slice(2); };
const hoje = () => (S.dados && S.dados.hoje) || iso(new Date());
const inicioApp = () => (S.dados && S.dados.inicio_app) || '2027-01-01';

function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

async function rpc(fn, args) {
  const r = await fetch(API + fn, {
    method: 'POST',
    headers: { apikey: CHAVE_PUBLICA, 'Content-Type': 'application/json' },
    body: JSON.stringify(args || {})
  });
  const texto = await r.text();
  let corpo = null; try { corpo = texto ? JSON.parse(texto) : null; } catch (e) { corpo = texto; }
  if (!r.ok) {
    const msg = (corpo && corpo.message) || 'Erro ao falar com o banco';
    if (/acesso negado/i.test(msg)) { sair(); }
    throw new Error(msg);
  }
  return corpo;
}
const comToken = (fn, args) => rpc(fn, Object.assign({ p_token: S.token }, args || {}));

function sair() { localStorage.removeItem('fin_token'); S.token = null; S.pin = null; render(); }

/* ---------- carregar dados ---------- */
async function carregar(semHistorico) {
  try {
    if (!S.dados) S.dados = await comToken('app_dados');
    if (!S.mes) S.mes = primeiroDoMes(hoje() < inicioApp() ? inicioApp() : hoje());
    const [res, lancs] = await Promise.all([
      comToken('app_resumo', { p_mes: S.mes }),
      comToken('app_lancamentos', { p_mes: S.mes })
    ]);
    S.resumo = res; S.lancs = lancs || [];
    if (!semHistorico) S.historico = null;
    S.carregando = false;
    render();
    if (S.tela === 'graficos') carregarHistorico();
  } catch (e) {
    S.carregando = false; render(); if (S.token) toast(e.message);
  }
}
async function recarregarTudo() { S.dados = null; await carregar(); }

async function carregarHistorico() {
  if (S.historico) return;
  const meses = [];
  for (let i = 3; i >= 0; i--) { const m = somaMes(S.mes, -i); if (m >= inicioApp()) meses.push(m); }
  const lista = await Promise.all(meses.map((m) => comToken('app_resumo', { p_mes: m }).then((r) => ({ mes: m, livre: Number(r.livre) }))));
  S.historico = lista; render();
}

/* ---------- PIN ---------- */
async function iniciarPin() {
  S.pin = { digitos: '', etapa: 'carregando', primeiro: null, erro: '' };
  render();
  try {
    const existe = await rpc('app_pin_existe');
    S.pin.etapa = existe ? 'entrar' : 'criar';
  } catch (e) { S.pin.etapa = 'entrar'; S.pin.erro = 'Sem conexão. Tente de novo.'; }
  render();
}
async function teclaPin(k) {
  const p = S.pin; if (!p || p.ocupado) return;
  if (k === 'apagar') { p.digitos = p.digitos.slice(0, -1); render(); return; }
  if (p.digitos.length >= 4) return;
  p.digitos += k; p.erro = ''; render();
  if (p.digitos.length < 4) return;
  p.ocupado = true;
  try {
    if (p.etapa === 'criar') { p.primeiro = p.digitos; p.digitos = ''; p.etapa = 'confirmar'; }
    else if (p.etapa === 'confirmar') {
      if (p.digitos !== p.primeiro) { p.etapa = 'criar'; p.digitos = ''; p.erro = 'Os PINs não bateram. Comece de novo.'; }
      else { const t = await rpc('app_definir_pin', { p_pin: p.digitos, p_nome: navigator.userAgent.slice(0, 60) }); salvarToken(t); return; }
    } else {
      const t = await rpc('app_entrar', { p_pin: p.digitos, p_nome: navigator.userAgent.slice(0, 60) });
      if (!t) { p.digitos = ''; p.erro = 'PIN errado. Tente de novo.'; }
      else { salvarToken(t); return; }
    }
  } catch (e) { p.digitos = ''; p.erro = e.message; }
  p.ocupado = false; render();
}
function salvarToken(t) {
  localStorage.setItem('fin_token', t); S.token = t; S.pin = null; S.carregando = true; render(); carregar().then(abrirPeloEndereco);
}

/* ---------- telas ---------- */
function topo(titulo, lado) {
  return `<header class="topo"><button class="btn-topo" data-a="tela" data-t="inicio" aria-label="Voltar ao início">‹</button><h1>${titulo}</h1>${lado || ''}</header>`;
}
function navMes(titulo) {
  return `<header class="topo centro"><button class="btn-topo" data-a="mes" data-n="-1" aria-label="Mês anterior">‹</button>
    <h1>${titulo ? titulo + ' · ' : ''}${nomeMes(S.mes)}</h1>
    <button class="btn-topo" data-a="mes" data-n="1" aria-label="Próximo mês">›</button></header>`;
}
function nav() {
  const b = (t, i, n) => `<button data-a="tela" data-t="${t}" class="${S.tela === t ? 'ativo' : ''}" aria-label="${n}">${ic(i)}${n}</button>`;
  return `<nav class="nav">${b('inicio', 'casa', 'Início')}${b('extrato', 'extrato', 'Extrato')}<button data-a="lancar" aria-label="Lançar">${ic('lancar')}Lançar</button>${b('metas', 'metas', 'Metas')}${b('graficos', 'graficos', 'Gráficos')}</nav>`;
}

function telaInicio() {
  const r = S.resumo; const ent = Number(r.entradas) || 0;
  const prox = S.lancs.filter((l) => l.status === 'previsto' && l.data >= hoje()).sort((a, b) => a.data.localeCompare(b.data)).slice(0, 4);
  const cofres = r.cofres || [];
  const tile = (acao, alvo, i, n) => `<button class="tile" data-a="${acao}" data-t="${alvo}"><span class="q">${ic(i)}</span>${n}</button>`;
  return `<header class="topo heroi">
      <div class="linha"><div class="avatar">A</div><h1>Oi, Amanda</h1><button class="pilula-topo" data-a="tela" data-t="extrato">${nomeMes(S.mes).replace(/^./, (c) => c.toUpperCase())}</button></div>
      <div class="saldo">
        <div class="cab"><span>Livre para gastar no mês</span><button data-a="tela" data-t="extrato">Ver extrato ›</button></div>
        <div style="display:flex;justify-content:space-between;align-items:center"><div class="valor">${brl(r.livre)}</div>
          <button class="olho" data-a="olho" aria-label="${S.ocultar ? 'Mostrar valores' : 'Esconder valores'}">${ic(S.ocultar ? 'olhoAberto' : 'olhoFechado')}</button></div>
        <div class="info">Já gastei ${brl(r.gastos_realizados)} · entra ${brl(ent)}</div>
        <div class="pilulas"><button data-a="lancar">Lançar gasto</button><button data-a="guardar" data-c="" data-v="0">Guardar</button></div>
      </div>
    </header>
  <main class="conteudo">
    <div class="secao">Pro dia a dia</div>
    <div class="tiles">${tile('lancar', '', 'mais', 'Lançar')}${tile('tela', 'extrato', 'extrato', 'Extrato')}${tile('tela', 'metas', 'cofre', 'Cofrinhos')}${tile('tela', 'planejar', 'pergunta', 'Posso gastar?')}${tile('tela', 'graficos', 'graficos', 'Gráficos')}</div>
    <div class="secao">Cofrinhos <button data-a="tela" data-t="metas" aria-label="Ver cofrinhos">›</button></div>
    <div class="carrossel">${cofres.map((c, i) => { const falta = Math.max(0, Number(c.aporte_mes) - Number(c.aportado_mes));
      return `<button class="cartao ${i % 2 ? 'escuro' : ''}" data-a="guardar" data-c="${esc(c.nome)}" data-v="${falta}">
        <div class="t">${esc(c.nome)}${c.prazo ? ' · até ' + mesCurto(c.prazo) : ''}</div>
        <div class="v">${brl(c.saldo)}</div>
        <div class="b"><div style="width:${Math.min(100, c.progresso_pct || 0)}%"></div></div>
        <div class="rodape"><span>${falta > 0 ? 'Falta guardar ' + brl(falta) : Math.round(c.progresso_pct || 0) + '% da meta'}</span><span class="acao">Guardar</span></div></button>`; }).join('')}</div>
    <div class="secao">Próximos dias <button data-a="tela" data-t="extrato" aria-label="Ver extrato">›</button></div>
    <div class="lista-simples">${prox.length ? prox.map((l) => `<div class="item"><span><span style="color:var(--texto2);font-weight:600">${String(dataLocal(l.data).getUTCDate()).padStart(2, '0')} ${MESES_CURTOS[dataLocal(l.data).getUTCMonth()]}</span>&nbsp; ${esc(l.descricao || l.categoria || l.tipo)}</span><b style="color:${l.tipo === 'entrada' ? 'var(--verde)' : 'inherit'}">${l.tipo === 'entrada' ? '+' : '−'} ${num(l.valor)}</b></div>`).join('') : '<div class="vazio">Nada previsto para os próximos dias.</div>'}</div>
  </main>`;
}

function estiloLanc(l) {
  if (l.tipo === 'aporte') return { ic: ['#fbefd0', '#9a6a12'], cor: 'var(--dourado)', sinal: '→' };
  if (l.tipo === 'rendimento') return { ic: ['#fbefd0', '#9a6a12'], cor: 'var(--dourado)', sinal: '+' };
  if (l.tipo === 'resgate') return { ic: ['#fbefd0', '#9a6a12'], cor: 'var(--dourado)', sinal: '←' };
  if (l.tipo === 'entrada') return { ic: ['#e9dcff', '#3b0a35'], cor: 'var(--verde)', sinal: '+' };
  return { ic: COR_CAT[l.categoria] || ['#f6d3e2', '#3b0a35'], cor: 'var(--ameixa)', sinal: '−' };
}
function nomeLanc(l) {
  if (l.tipo === 'aporte') return 'Guardado · ' + (l.cofre || 'cofre');
  if (l.tipo === 'rendimento') return 'Rendimento · ' + (l.cofre || 'cofre');
  if (l.tipo === 'resgate') return 'Retirado · ' + (l.cofre || 'cofre');
  return l.descricao || l.categoria || 'Sem descrição';
}
function detalheLanc(l) {
  const p = [];
  if (l.categoria && l.tipo === 'saida') p.push(l.categoria);
  if (l.forma) p.push(l.forma === 'credito' ? 'crédito' : l.forma === 'debito' ? 'débito' : l.forma.toUpperCase());
  if (l.parcela) p.push(l.parcela);
  if (l.pago_por_cofre) p.push('pago pelo cofre');
  if (l.fixo) p.push('fixo');
  if (l.status === 'previsto') p.push('previsto');
  return p.join(' · ');
}
function telaExtrato() {
  const f = S.filtro || 'Tudo';
  const filtros = { Tudo: () => true, Previstos: (l) => l.status === 'previsto', Crédito: (l) => l.forma === 'credito',
    Entradas: (l) => l.tipo === 'entrada', Cofres: (l) => ['aporte', 'rendimento', 'resgate'].includes(l.tipo) };
  const lista = S.lancs.filter(filtros[f]);
  const grupos = {}; lista.forEach((l) => { (grupos[l.data] = grupos[l.data] || []).push(l); });
  const datas = Object.keys(grupos).sort().reverse();
  return `${navMes('Extrato')}<main class="conteudo">
    <div class="chips">${Object.keys(filtros).map((n) => `<button class="chip ${n === f ? 'on' : ''}" data-a="filtro" data-f="${n}">${n}</button>`).join('')}</div>
    <div class="legenda" style="font-size:11px"><span><i class="ponto" style="background:var(--verde)"></i>entrou</span><span><i class="ponto" style="background:var(--ameixa)"></i>saiu</span><span><i class="ponto" style="background:var(--dourado)"></i>guardado no cofrinho</span></div>
    ${datas.length ? datas.map((d) => { const dt = dataLocal(d); return `<div class="dia">${String(dt.getUTCDate()).padStart(2, '0')} ${MESES_CURTOS[dt.getUTCMonth()].toUpperCase()} · ${DIAS[dt.getUTCDay()]}</div>` +
      grupos[d].map((l) => { const e = estiloLanc(l); return `<button class="lanc" data-a="detalhe" data-id="${l.id}" style="${l.status === 'previsto' ? 'opacity:.88' : ''}">
        <div class="ic" style="background:${e.ic[0]};color:${e.ic[1]}">${esc(nomeLanc(l)[0].toUpperCase())}</div>
        <div class="meio"><div class="nome">${esc(nomeLanc(l))}</div><div class="det">${esc(detalheLanc(l))}</div></div>
        <div class="dir"><div class="valor" style="color:${e.cor}">${e.sinal} ${num(l.valor)}</div>${l.status === 'previsto' ? '<span class="tag-prev">Aconteceu?</span>' : ''}</div></button>`; }).join(''); }).join('')
      : '<div class="card"><div class="vazio">Nenhum lançamento aqui ainda.</div></div>'}
  </main>`;
}

function projecaoSvg(c) {
  if (!c.prazo || !c.alvo) return '';
  const ini = primeiroDoMes(hoje() < inicioApp() ? inicioApp() : hoje());
  const n = Math.max(1, (dataLocal(c.prazo).getUTCFullYear() - dataLocal(ini).getUTCFullYear()) * 12 + dataLocal(c.prazo).getUTCMonth() - dataLocal(ini).getUTCMonth());
  const ap = Number(c.aporte_mes) || 0, alvo = Number(c.alvo), s0 = Number(c.saldo);
  const W = 300, H = 70, y = (v) => H - 6 - Math.min(1, v / alvo) * (H - 18);
  const pts = []; for (let i = 0; i <= n; i++) pts.push([8 + i * (W - 16) / n, y(s0 + ap * i)]);
  return `<svg viewBox="0 0 ${W} ${H + 14}" width="100%" role="img" aria-label="Projeção do cofre até o prazo">
    <line x1="0" y1="${y(alvo)}" x2="${W}" y2="${y(alvo)}" stroke="#ffd1e3" stroke-dasharray="4 4"></line>
    <polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#ff8fbd" stroke-width="3" stroke-dasharray="6 5" stroke-linecap="round"></polyline>
    <circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="5" fill="#d6006f"></circle>
    <text x="${W - 4}" y="${y(alvo) - 4}" text-anchor="end" font-size="11" font-weight="800" fill="#7a4a72">meta</text>
    <text x="4" y="${H + 12}" font-size="10" font-weight="700" fill="#7a4a72">hoje</text>
    <text x="${W - 4}" y="${H + 12}" text-anchor="end" font-size="10" font-weight="700" fill="#7a4a72">${mesCurto(c.prazo)}</text></svg>`;
}
function telaMetas() {
  const cofres = S.resumo.cofres || [];
  const ext = (S.dados.contas || []).filter((c) => c.tipo === 'exterior');
  return `${topo('Cofrinhos e metas', '<div class="lado">102% do CDI</div>')}<main class="conteudo">
    ${cofres.map((c, i) => { const escuro = i % 2 === 1; const falta = Math.max(0, Number(c.aporte_mes) - Number(c.aportado_mes));
      return `<section class="card ${escuro ? 'cofre-escuro' : 'cofre-rosa'}">
        <div class="cofre-topo"><div style="display:flex;flex-direction:column;gap:2px">
          <div class="rotulo">${esc(c.nome)}${c.prazo ? ' · até ' + mesCurto(c.prazo) : ''}</div>
          <div class="grande" style="color:#fff">${brl(c.saldo)}</div>
          <div class="sub2">${c.alvo ? 'de ' + brl(c.alvo) + ' · faltam ' + brl(c.falta) : 'sem alvo definido'}</div></div>
          <div class="circulo" style="background:var(--amarelo);color:var(--ameixa)">${Math.round(c.progresso_pct || 0)}%</div></div>
        <div class="barra" style="background:rgba(255,255,255,0.25)"><div style="width:${Math.min(100, c.progresso_pct || 0)}%;background:var(--amarelo)"></div></div>${c.prazo && c.alvo ? `<div style="background:#fff;border-radius:16px;padding:8px">${projecaoSvg(c)}</div>` : ''}
        <div class="caixa-suave" style="background:rgba(0,0,0,0.12);color:#fff"><span>${falta > 0 ? 'Falta guardar este mês' : 'Guardado este mês'}</span><span class="medio" style="font-size:18px">${brl(falta > 0 ? falta : c.aportado_mes)}</span></div>
        <div class="grid2"><button class="btn-rosa" style="background:${escuro ? 'var(--rosa)' : 'var(--ameixa)'}" data-a="guardar" data-c="${esc(c.nome)}" data-v="${falta}">Guardar</button><button class="btn-rosa-borda" style="background:rgba(255,255,255,0.2);color:#fff;border:0" data-a="ajustar" data-c="${esc(c.nome)}" data-v="${c.saldo}">Ajustar saldo</button></div>
      </section>`; }).join('')}
    ${ext.map((c) => `<section class="card" style="flex-direction:row;justify-content:space-between;align-items:center"><div><div class="rotulo">Dólares · ${esc(c.nome)}</div><div class="sub2">fora das metas</div></div><div class="medio">US$ ${num(c.saldo_inicial)}</div></section>`).join('')}
  </main>`;
}

function telaGraficos() {
  const saidas = S.lancs.filter((l) => l.tipo === 'saida');
  const por = {}; saidas.forEach((l) => { const k = l.categoria || 'Outros'; por[k] = por[k] || { v: 0, fixo: false }; por[k].v += Number(l.valor); if (l.fixo) por[k].fixo = true; });
  const cats = Object.entries(por).sort((a, b) => b[1].v - a[1].v); const max = cats.length ? cats[0][1].v : 1;
  const rendeu = S.lancs.filter((l) => l.tipo === 'rendimento').reduce((s, l) => s + Number(l.valor), 0);
  const h = S.historico; const maxH = h ? Math.max(1, ...h.map((x) => Math.abs(x.livre))) : 1;
  return `${navMes('Gráficos')}<main class="conteudo">
    <div class="grid2"><div class="mini ameixa"><div class="rotulo">Gastei no mês</div><div class="medio">${brl(S.resumo.gastos_realizados)}</div></div>
      <div class="mini amarelo"><div class="rotulo">Rendeu nos cofres</div><div class="medio">${brl(rendeu)}</div></div></div>
    <section class="card" style="gap:6px"><div class="titulo-card">Onde foi o dinheiro</div>
      ${cats.length ? cats.map(([n, x]) => `<div style="display:flex;flex-direction:column;gap:3px"><div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700"><span>${esc(n)}</span><span>${brl(x.v)}</span></div><div class="barra fina"><div style="width:${Math.round(x.v / max * 100)}%;background:${x.fixo ? 'var(--ameixa)' : 'var(--rosa)'}"></div></div></div>`).join('')
        + '<div class="legenda" style="font-size:11px"><span><i class="ponto" style="background:var(--ameixa)"></i>fixos</span><span><i class="ponto" style="background:var(--rosa)"></i>do dia a dia</span></div>'
        : '<div class="vazio">Ainda sem gastos neste mês.</div>'}
    </section>
    <section class="card"><div class="titulo-card">Livre em cada mês</div>
      ${!h ? '<div class="vazio">Carregando…</div>' : h.length < 2 ? '<div class="vazio">A comparação aparece quando houver pelo menos dois meses.</div>' : ''}
      ${h && h.length ? `<div style="display:flex;align-items:flex-end;gap:10px;height:70px">${h.map((x) => `<div style="flex:1;height:${Math.max(6, Math.abs(x.livre) / maxH * 100)}%;border-radius:8px 8px 0 0;background:${x.livre >= 0 ? 'var(--rosa)' : 'var(--coral)'}" title="${brl(x.livre)}"></div>`).join('')}</div>
        <div style="display:flex;gap:10px;font-size:11px;font-weight:800;color:var(--texto2);text-align:center">${h.map((x) => `<span style="flex:1">${MESES_CURTOS[dataLocal(x.mes).getUTCMonth()]}<br>${num(x.livre)}</span>`).join('')}</div>` : ''}
    </section>
  </main>`;
}

function telaPlanejar() {
  const p = S.posso; const livre = Number(S.resumo.livre);
  let resp = '';
  if (p && p.res) {
    const v = p.valor; const r = p.res;
    let t, x, bg, cor;
    if (r.resposta === 'aprovado' && v <= Number(r.livre_agora) * 0.5) { t = 'Aprovado!'; x = `Cabe tranquilo. Depois dessa compra ainda sobram ${brl(Number(r.livre_agora) - v)} livres no mês.`; bg = 'var(--amarelo)'; cor = 'var(--ameixa)'; }
    else if (r.resposta === 'aprovado') { t = 'Cabe, mas aperta'; x = `Sobrariam só ${brl(Number(r.livre_agora) - v)} para o resto do mês. Se puder, espere o próximo.`; bg = 'var(--coral)'; cor = 'var(--ameixa)'; }
    else if (r.resposta === 'melhor esperar') { t = 'Melhor esperar'; x = `Em ${nomeMes(r.mes + '-01')} cabe: o livre lá é ${brl(r.livre_no_mes)}. Dá para agendar para lá.`; bg = 'var(--ameixa)'; cor = '#fff'; }
    else { const n = Math.max(2, Math.ceil(v / Math.max(1, Number(r.livre_agora) * 0.3))); t = 'Não cabe agora'; x = `Não cabe nos próximos meses sem mexer nas metas. Parcelado em ${n}x de ${brl(v / n)} pesaria menos.`; bg = 'var(--ameixa)'; cor = '#fff'; }
    resp = `<section class="resposta" style="background:${bg};color:${cor}"><div class="t">${t}</div><div class="x">${x}</div></section>`;
  }
  const tot = S.orcamento.reduce((s, i) => s + Number(i.v), 0);
  return `${topo('Posso gastar?')}<main class="conteudo">
    <section class="card"><div class="rotulo">Quanto você quer gastar?</div>
      <label class="campo" style="padding:0;background:none"><input id="posso-valor" inputmode="decimal" placeholder="0,00" value="${p ? esc(p.texto) : ''}" style="font-size:34px;font-weight:800;letter-spacing:-1px;color:var(--rosa)"></label>
      <div class="chips">${[50, 120, 300, 1500].map((v) => `<button class="chip" data-a="posso-rapido" data-v="${v}">R$ ${v}</button>`).join('')}</div>
      <button class="btn-rosa" data-a="posso">Perguntar</button></section>
    ${resp}
    <section class="card"><div class="linha-titulo"><div class="titulo-card">Orçamento rápido</div></div>
      ${S.orcamento.map((i, k) => `<div class="lista-simples"><div class="item"><span>${esc(i.n)}</span><span><b>${brl(i.v)}</b> <button class="link" data-a="orc-tirar" data-k="${k}" aria-label="Tirar ${esc(i.n)}">tirar</button></span></div></div>`).join('')}
      <div class="linha-campo"><label class="campo">Item<input id="orc-n" placeholder="ex: presente"></label><label class="campo" style="flex:0 0 110px">Valor<input id="orc-v" inputmode="decimal" placeholder="0,00"></label><button class="btn-borda" data-a="orc-add">+</button></div>
      ${S.orcamento.length ? `<div style="height:1px;background:var(--linha)"></div><div class="item" style="display:flex;justify-content:space-between;font-weight:800"><span>Total · ${livre > 0 ? Math.round(tot / livre * 100) : 0}% do livre</span><span class="medio" style="font-size:18px;color:var(--rosa)">${brl(tot)}</span></div>
      <div class="linha-campo"><label class="campo">Data<input id="orc-data" type="date" value="${somaMes(hoje(), 0) > hoje() ? hoje() : hoje()}"></label><button class="btn-rosa" style="flex:1" data-a="orc-agendar">Agendar como previsto</button></div>` : '<div class="vazio">Monte uma lista para ver quanto do livre ela usa.</div>'}
    </section>
  </main>`;
}

/* ---------- folhas (lançar, detalhe, ajustar) ---------- */
function abrirLancar(extra) {
  S.folha = Object.assign({ tipo: 'lancar', modo: 'gasto', centavos: 0, credito: false, parcelas: 1, agendar: false, data: hoje() < inicioApp() ? inicioApp() : hoje(), categoria: '', cofre: '', descricao: '' }, extra || {});
  if (S.folha.modo === 'guardar' && !S.folha.cofre) S.folha.cofre = ((S.resumo && S.resumo.cofres) || [])[0]?.nome || '';
  render();
}
function folhaLancar() {
  const f = S.folha; const cats = (S.dados.categorias || []).filter((c) => c.tipo === (f.modo === 'entrada' ? 'entrada' : 'gasto'));
  const cofres = (S.resumo.cofres || []);
  const titulo = { gasto: 'Novo gasto', entrada: 'Nova entrada', guardar: 'Guardar no cofrinho' }[f.modo];
  const seg = (m, n) => `<button class="${f.modo === m ? 'on' : ''}" data-a="f-modo" data-m="${m}">${n}</button>`;
  const teclas = ['1','2','3','4','5','6','7','8','9','00','0','⌫'];
  return `<div class="folha-fundo" data-a="f-fechar-fundo"><div class="folha" role="dialog" aria-label="${titulo}">
    <div class="folha-topo"><div class="barra-topo"><button class="btn-txt" data-a="f-fechar">Cancelar</button><div class="titulo">${titulo}</div><div style="min-width:64px"></div></div>
      <div class="rotulo" style="color:var(--rosa-claro)">${f.modo === 'guardar' ? 'Quanto guardou?' : f.modo === 'entrada' ? 'Quanto entrou?' : 'Quanto foi?'}</div>
      <div class="valor">R$ ${num(f.centavos / 100)}</div>
      ${f.modo === 'guardar'
        ? `<div class="cat">no cofre <select id="f-cofre" aria-label="Cofre">${cofres.map((c) => `<option ${c.nome === f.cofre ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></div>`
        : `<div class="cat">Categoria <select id="f-cat" aria-label="Categoria"><option value="">${f.modo === 'gasto' ? 'automática' : 'escolher'}</option>${cats.map((c) => `<option ${c.nome === f.categoria ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></div>`}
    </div>
    <div class="folha-corpo">
      <div class="segmento">${seg('gasto', 'Gasto')}${seg('entrada', 'Entrada')}${seg('guardar', 'Guardar')}</div>
      ${f.modo === 'gasto' ? `<div class="segmento"><button class="${!f.credito ? 'on' : ''}" data-a="f-credito" data-v="0">Débito / PIX</button><button class="${f.credito ? 'on' : ''}" data-a="f-credito" data-v="1">Crédito</button></div>` : ''}
      ${f.modo === 'gasto' && f.credito ? `<div class="passos"><b>Parcelas</b><div class="ctrl"><button data-a="f-parc" data-n="-1" aria-label="Menos parcelas">−</button><span class="medio" style="min-width:36px;text-align:center">${f.parcelas}x</span><button class="cheio" data-a="f-parc" data-n="1" aria-label="Mais parcelas">+</button></div></div>` : ''}
      ${f.modo !== 'guardar' ? `<div class="linha-campo"><label class="campo">${f.modo === 'gasto' ? 'O que foi? (opcional)' : 'De onde veio? (opcional)'}<input id="f-desc" value="${esc(f.descricao)}" placeholder="${f.modo === 'gasto' ? 'ex: iFood, pedicure' : 'ex: freela, reembolso'}" autocomplete="off"></label><button class="btn-borda ${f.agendar ? 'on' : ''}" data-a="f-agendar">${f.agendar ? 'Agendado' : 'Agendar'}</button></div>` : ''}
      ${f.agendar ? `<label class="campo">Para quando?<input id="f-data" type="date" value="${f.data}"></label>` : ''}
      <div class="teclado">${teclas.map((k) => `<button data-a="f-tecla" data-k="${k}" aria-label="${k === '⌫' ? 'Apagar' : k}">${k}</button>`).join('')}</div>
      <button class="btn-principal" data-a="f-salvar" ${f.centavos > 0 && !f.salvando ? '' : 'disabled'}>${f.salvando ? 'Salvando…' : 'Salvar'}</button>
    </div></div></div>`;
}
function folhaDetalhe() {
  const l = S.lancs.find((x) => String(x.id) === String(S.folha.id)); if (!l) return '';
  const e = estiloLanc(l); const cats = (S.dados.categorias || []).filter((c) => c.tipo === (l.tipo === 'entrada' ? 'entrada' : 'gasto'));
  return `<div class="folha-fundo" data-a="f-fechar-fundo"><div class="folha" role="dialog" aria-label="Lançamento">
    <div class="folha-topo"><div class="barra-topo"><button class="btn-txt" data-a="f-fechar">Fechar</button><div class="titulo">${esc(nomeLanc(l))}</div><div style="min-width:64px"></div></div>
      <div class="valor">${e.sinal} ${num(l.valor)}</div><div class="cat">${esc(detalheLanc(l)) || '&nbsp;'}</div></div>
    <div class="folha-corpo">
      ${l.status === 'previsto' ? `<button class="btn-principal" style="background:var(--amarelo);color:var(--ameixa)" data-a="d-confirmar">Aconteceu</button>` : ''}
      <div class="linha-campo"><label class="campo">Valor<input id="d-valor" inputmode="decimal" value="${num(l.valor)}"></label><label class="campo">Data<input id="d-data" type="date" value="${l.data}"></label></div>
      ${['saida', 'entrada'].includes(l.tipo) ? `<label class="campo">Descrição<input id="d-desc" value="${esc(l.descricao || '')}"></label>
      <label class="campo">Categoria<select id="d-cat">${cats.map((c) => `<option ${c.nome === l.categoria ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>` : ''}
      <button class="btn-rosa" data-a="d-salvar">Salvar mudanças</button>
      <button class="btn-rosa-borda" data-a="d-excluir" data-todas="0">Excluir</button>
      ${l.parcela ? `<button class="btn-rosa-borda" data-a="d-excluir" data-todas="1">Excluir a compra inteira (todas as parcelas)</button>` : ''}
      <div class="vazio">Lançado em ${new Date(l.criado_em).toLocaleString('pt-BR')}</div>
    </div></div></div>`;
}
function folhaAjustar() {
  const f = S.folha;
  return `<div class="folha-fundo" data-a="f-fechar-fundo"><div class="folha" role="dialog" aria-label="Ajustar saldo">
    <div class="folha-topo"><div class="barra-topo"><button class="btn-txt" data-a="f-fechar">Cancelar</button><div class="titulo">Ajustar saldo</div><div style="min-width:64px"></div></div>
      <div class="cat">${esc(f.cofre)} · hoje no app: ${brl(f.atual)}</div></div>
    <div class="folha-corpo">
      <div class="vazio">Olhe o saldo do cofrinho no PicPay e digite aqui. A diferença entra como rendimento.</div>
      <label class="campo">Saldo real no banco<input id="a-valor" inputmode="decimal" value="${num(f.atual)}"></label>
      <button class="btn-principal" data-a="a-salvar">Salvar saldo</button>
    </div></div></div>`;
}

const lerNumero = (t) => { const v = Number(String(t || '').replace(/\s|R\$/g, '').replace(/\./g, '').replace(',', '.')); return isFinite(v) ? v : NaN; };

/* ---------- render ---------- */
function render() {
  const foco = document.activeElement && document.activeElement.id; const pos = foco && document.activeElement.selectionStart;
  if (!S.token) {
    if (!S.pin) { iniciarPin(); return; }
    const p = S.pin; const tit = { carregando: 'Um instante…', criar: 'Crie seu PIN', confirmar: 'Confirme o PIN', entrar: 'Digite seu PIN' }[p.etapa];
    const sub = { criar: '4 números. Ele protege suas finanças e só é pedido uma vez neste iPhone.', confirmar: 'Digite os mesmos 4 números de novo.', entrar: 'Para liberar o app neste aparelho.', carregando: '' }[p.etapa];
    $app.innerHTML = `<div class="pin-tela"><h1>${tit}</h1><p>${sub}</p>${p.erro ? `<p class="pin-erro">${esc(p.erro)}</p>` : ''}
      <div class="pin-pontos">${[0, 1, 2, 3].map((i) => `<span class="${i < p.digitos.length ? 'on' : ''}"></span>`).join('')}</div>
      <div class="pin-teclado">${['1','2','3','4','5','6','7','8','9','','0','apagar'].map((k) => k ? `<button data-a="pin" data-k="${k}" aria-label="${k}">${k === 'apagar' ? '⌫' : k}</button>` : '<span></span>').join('')}</div></div>`;
    return;
  }
  if (S.carregando || !S.resumo) { $app.innerHTML = '<div class="carregando">Carregando suas finanças…</div>'; return; }
  const telas = { inicio: telaInicio, extrato: telaExtrato, metas: telaMetas, graficos: telaGraficos, planejar: telaPlanejar };
  let html = telas[S.tela]() + nav();
  if (S.folha) html += S.folha.tipo === 'lancar' ? folhaLancar() : S.folha.tipo === 'detalhe' ? folhaDetalhe() : folhaAjustar();
  $app.innerHTML = html;
  if (foco) { const el = document.getElementById(foco); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} } }
}

/* ---------- ações ---------- */
function lerCamposFolha() {
  const f = S.folha; if (!f || f.tipo !== 'lancar') return;
  const g = (id) => document.getElementById(id);
  if (g('f-desc')) f.descricao = g('f-desc').value;
  if (g('f-cat')) f.categoria = g('f-cat').value;
  if (g('f-cofre')) f.cofre = g('f-cofre').value;
  if (g('f-data')) f.data = g('f-data').value;
}
const acoes = {
  pin: (d) => teclaPin(d.k),
  tela: (d) => { S.tela = d.t; S.folha = null; window.scrollTo(0, 0); render(); if (d.t === 'graficos') carregarHistorico(); },
  mes: (d) => { const novo = somaMes(S.mes, Number(d.n)); if (novo < inicioApp()) return toast('O app começa em ' + nomeMes(inicioApp()) + '.'); S.mes = novo; S.carregando = true; render(); carregar(); },
  filtro: (d) => { S.filtro = d.f; render(); },
  lancar: () => abrirLancar(),
  olho: () => { S.ocultar = !S.ocultar; localStorage.setItem('fin_ocultar', S.ocultar ? '1' : '0'); render(); },
  guardar: (d) => abrirLancar({ modo: 'guardar', cofre: d.c, centavos: Math.round(Number(d.v || 0) * 100) }),
  ajustar: (d) => { S.folha = { tipo: 'ajustar', cofre: d.c, atual: Number(d.v) }; render(); },
  detalhe: (d) => { S.folha = { tipo: 'detalhe', id: d.id }; render(); },
  'f-fechar': () => { S.folha = null; render(); },
  'f-fechar-fundo': (d, ev) => { if (ev.target.classList.contains('folha-fundo')) { S.folha = null; render(); } },
  'f-modo': (d) => { lerCamposFolha(); Object.assign(S.folha, { modo: d.m, categoria: '', credito: false, parcelas: 1 }); if (d.m === 'guardar' && !S.folha.cofre) S.folha.cofre = (S.resumo.cofres || [])[0]?.nome || ''; render(); },
  'f-credito': (d) => { lerCamposFolha(); S.folha.credito = d.v === '1'; if (!S.folha.credito) S.folha.parcelas = 1; render(); },
  'f-parc': (d) => { lerCamposFolha(); S.folha.parcelas = Math.min(24, Math.max(1, S.folha.parcelas + Number(d.n))); render(); },
  'f-agendar': () => { lerCamposFolha(); S.folha.agendar = !S.folha.agendar; render(); },
  'f-tecla': (d) => { lerCamposFolha(); let c = S.folha.centavos; if (d.k === '⌫') c = Math.floor(c / 10); else if (d.k === '00') c *= 100; else c = c * 10 + Number(d.k); if (c <= 99999999) S.folha.centavos = c; render(); },
  'f-salvar': async () => {
    lerCamposFolha(); const f = S.folha; if (f.centavos <= 0 || f.salvando) return;
    f.salvando = true; render();
    try {
      const args = { p_valor: f.centavos / 100, p_data: f.agendar ? f.data : null, p_origem: 'app' };
      if (f.modo === 'gasto') Object.assign(args, { p_tipo: 'saida', p_forma: f.credito ? 'credito' : 'debito', p_parcelas: f.parcelas, p_descricao: f.descricao || null, p_categoria: f.categoria || null });
      if (f.modo === 'entrada') Object.assign(args, { p_tipo: 'entrada', p_forma: 'pix', p_descricao: f.descricao || null, p_categoria: f.categoria || null });
      if (f.modo === 'guardar') Object.assign(args, { p_tipo: 'aporte', p_forma: 'pix', p_cofre: f.cofre });
      const r = await comToken('app_lancar', args);
      S.folha = null;
      toast(f.modo === 'guardar' ? 'Guardado no cofre ' + f.cofre + '!' : 'Lançado!' + (r && r.categoria ? ' Categoria: ' + r.categoria : '') + (r && r.status === 'previsto' ? ' (agendado)' : ''));
      await carregar();
    } catch (e) { f.salvando = false; render(); toast(e.message); }
  },
  'd-confirmar': async () => { try { await comToken('app_confirmar', { p_id: Number(S.folha.id), p_valor: lerNumero(document.getElementById('d-valor').value) || null }); S.folha = null; toast('Confirmado!'); await carregar(); } catch (e) { toast(e.message); } },
  'd-salvar': async () => {
    const g = (id) => document.getElementById(id); const dados = {};
    const v = lerNumero(g('d-valor').value); if (!(v > 0)) return toast('Valor inválido');
    dados.valor = v; if (g('d-data').value) dados.data = g('d-data').value;
    if (g('d-desc')) dados.descricao = g('d-desc').value; if (g('d-cat')) dados.categoria = g('d-cat').value;
    try { await comToken('app_editar', { p_id: Number(S.folha.id), p_dados: dados }); S.folha = null; toast('Salvo!'); await carregar(); } catch (e) { toast(e.message); }
  },
  'd-excluir': async (d) => {
    const todas = d.todas === '1';
    if (!confirm(todas ? 'Excluir a compra inteira, com todas as parcelas?' : 'Excluir este lançamento?')) return;
    try { await comToken('app_excluir', { p_id: Number(S.folha.id), p_compra_inteira: todas }); S.folha = null; toast('Excluído.'); await carregar(); } catch (e) { toast(e.message); }
  },
  'a-salvar': async () => {
    const v = lerNumero(document.getElementById('a-valor').value); if (!(v >= 0)) return toast('Valor inválido');
    try { const r = await comToken('app_ajustar_cofre', { p_cofre: S.folha.cofre, p_saldo_real: v }); S.folha = null; toast('Saldo ajustado. Diferença: ' + brl(r.diferenca)); await carregar(); } catch (e) { toast(e.message); }
  },
  'posso-rapido': (d) => { S.posso = { texto: d.v + ',00' }; render(); acoes.posso(); },
  posso: async () => {
    const el = document.getElementById('posso-valor'); const texto = el ? el.value : (S.posso && S.posso.texto); const v = lerNumero(texto);
    if (!(v > 0)) return toast('Digite um valor');
    S.posso = { texto, valor: v, res: null }; render();
    try { S.posso.res = await comToken('app_posso_gastar', { p_valor: v }); render(); } catch (e) { toast(e.message); }
  },
  'orc-add': () => {
    const n = document.getElementById('orc-n').value.trim(); const v = lerNumero(document.getElementById('orc-v').value);
    if (!n || !(v > 0)) return toast('Preencha item e valor');
    S.orcamento.push({ n, v }); localStorage.setItem('fin_orcamento', JSON.stringify(S.orcamento)); render();
  },
  'orc-tirar': (d) => { S.orcamento.splice(Number(d.k), 1); localStorage.setItem('fin_orcamento', JSON.stringify(S.orcamento)); render(); },
  'orc-agendar': async () => {
    const data = document.getElementById('orc-data').value || hoje();
    try {
      for (const i of S.orcamento) await comToken('app_lancar', { p_valor: i.v, p_tipo: 'saida', p_forma: 'debito', p_descricao: i.n, p_data: data, p_origem: 'app' });
      S.orcamento = []; localStorage.setItem('fin_orcamento', '[]'); toast('Agendado como previsto!'); await carregar();
    } catch (e) { toast(e.message); }
  }
};
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]'); if (!el) return;
  const fn = acoes[el.dataset.a]; if (!fn) return;
  if (el.dataset.a !== 'f-fechar-fundo') ev.stopPropagation();
  fn(el.dataset, ev);
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && ev.target.id === 'posso-valor') acoes.posso();
  if (!S.token && S.pin && /^[0-9]$/.test(ev.key)) teclaPin(ev.key);
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.token && !S.folha) carregar(true); });

function abrirPeloEndereco() {
  const h = location.hash.replace('#', '');
  if (h === 'lancar' || /lancar\.html$/.test(location.pathname)) abrirLancar();
  else if (['extrato', 'metas', 'graficos', 'planejar'].includes(h)) { S.tela = h; render(); if (h === 'graficos') carregarHistorico(); }
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
if (S.token) carregar().then(abrirPeloEndereco);
