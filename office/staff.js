// The people at the desks, wired to real work.
//
// Each worker is a scheduled task in Claude Code ("B7 · Gus …"). Giving an order fires that task
// with the order as an extra message: a fresh cloud session starts, checks out the project's
// branch, does the work and pushes. A second task per worker ("B7 · Gus · night shift") runs on a
// schedule, so the project keeps improving while you are away.
//
// The page reaches those tasks through the Claude Code Remote connector, and talks to the worker
// through Claude itself. Both only exist when the office is opened inside Claude; anywhere else
// the phone lines are down and the office still works as a place to read your projects.

const SERVER = 'Claude Code Remote';
const ENV = 'env_01A21JkvKFA8SGkoFGLnh1xi';
const NIGHT_CRON = (i) => `${(13 + i * 11) % 60} ${(3 + i) % 6 + 2} * * *`; // between 2 and 7 am UTC, one worker at a time

const S = {
  mcp: null,
  sample: null,
  tools: new Set(),
  ready: false,
  triggers: [],
  loaded: false,
  error: '',
  listeners: new Set(),
};

const has = (t) => S.tools.has(t);
const emit = () => S.listeners.forEach((f) => { try { f(); } catch (e) { /* ignore */ } });

export function onChange(f) { S.listeners.add(f); return () => S.listeners.delete(f); }

export function lines() {
  return {
    talk: !!S.sample,
    orders: !!S.mcp && has('fire_trigger'),
    hire: !!S.mcp && has('create_trigger'),
    night: !!S.mcp && has('update_trigger'),
    status: !!S.mcp && has('list_triggers'),
  };
}

export async function init() {
  if (S.ready) return;
  S.ready = true;
  const c = window.claude;
  if (!c || typeof c.use !== 'function') { emit(); return; }
  const [mcp, sample] = await Promise.all([
    c.use('mcp').catch(() => null),
    c.use('sample').catch(() => null),
  ]);
  S.sample = sample;
  S.mcp = mcp;
  if (mcp) {
    try {
      const r = await mcp.listTools(SERVER);
      const srv = (r.servers || []).find((s) => s.server === SERVER);
      for (const t of (srv && srv.tools) || []) S.tools.add(t.name);
    } catch (e) { /* listed nothing: no orders */ }
  }
  emit();
  if (has('list_triggers')) refresh();
}

function errText(e) {
  const code = e && e.code;
  if (code === 'needs_reauth') return `Reconnect ${SERVER} in claude.ai Settings → Connectors`;
  if (code === 'server_not_connected' || code === 'selection_required') return `Add ${SERVER} in claude.ai Settings → Connectors`;
  if (code === 'not_in_manifest' || code === 'approval_required' || code === 'consent_required') return 'The floor needs your OK to reach your scheduled tasks';
  if (code === 'blocked_by_policy') return 'Your organization blocks this';
  if (code === 'server_unavailable') return 'The line is busy. Try again in a moment';
  if (code === 'tool_error') return String(e.message || 'The task service said no').slice(0, 140);
  return 'The line went dead';
}

function arrayIn(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  for (const k of ['triggers', 'data', 'items', 'results']) if (Array.isArray(payload[k])) return payload[k];
  for (const v of Object.values(payload)) if (v && typeof v === 'object') { const a = arrayIn(v); if (a.length) return a; }
  return [];
}

let refreshing = null;
export function refresh() {
  if (!S.mcp || !has('list_triggers')) return Promise.resolve();
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const all = [];
      let cursor;
      for (let i = 0; i < 5; i++) {
        const input = { limit: 100 };
        if (cursor) input.cursor = cursor;
        const r = await S.mcp.callTool(SERVER, 'list_triggers', input, { cache: false });
        const p = r.payload;
        all.push(...arrayIn(p).filter((t) => t && typeof t.name === 'string' && t.name.startsWith('B7 · ')));
        cursor = p && typeof p === 'object' ? p.next_cursor : null;
        if (!cursor) break;
      }
      S.triggers = all;
      S.loaded = true;
      S.error = '';
    } catch (e) {
      S.error = errText(e);
    } finally {
      refreshing = null;
      emit();
    }
  })();
  return refreshing;
}

const isNight = (t) => /night shift/i.test(t.name);
export function orderTask(p) { return S.triggers.find((t) => t.name.startsWith(`B7 · ${p.worker} `) && !isNight(t)) || null; }
export function nightTask(p) { return S.triggers.find((t) => t.name.startsWith(`B7 · ${p.worker} `) && isNight(t)) || null; }

// what the worker is doing right now, from the last run of either of their tasks
export function shift(p) {
  const runs = [orderTask(p), nightTask(p)].filter(Boolean).map((t) => t.last_run).filter(Boolean);
  runs.sort((a, b) => Date.parse(b.fired_at || 0) - Date.parse(a.fired_at || 0));
  const r = runs[0] || null;
  const st = String((r && r.status) || '').toUpperCase();
  const working = !!r && (/RUNNING|PENDING|QUEUED|STARTED|IN_PROGRESS/.test(st) || (!r.finished_at && !/FAIL|SUCCE|CANCEL|ERROR/.test(st) && Date.now() - Date.parse(r.fired_at || 0) < 3 * 3600e3));
  return {
    hired: !!orderTask(p),
    working,
    failed: !!r && /FAIL|ERROR/.test(st),
    last: r,
    session: r && r.session_id ? `https://claude.ai/code/${encodeURIComponent(r.session_id)}` : '',
    night: !!nightTask(p) && nightTask(p).enabled !== false,
  };
}

/* ------------------------------------------------------------------ actions, each on a click */

function orderLog(p) {
  try { return JSON.parse(localStorage.getItem('b7.orders.' + p.id) || '[]'); } catch (e) { return []; }
}
export function orders(p) { return orderLog(p); }
function logOrder(p, text) {
  const list = orderLog(p);
  list.unshift({ text, at: Date.now() });
  try { localStorage.setItem('b7.orders.' + p.id, JSON.stringify(list.slice(0, 12))); } catch (e) { /* full */ }
}

export async function hire(p) {
  if (!lines().hire) throw new Error('Hiring needs the Claude Code Remote connector, inside Claude');
  try {
    await S.mcp.callTool(SERVER, 'create_trigger', {
      name: `B7 · ${p.worker} works on ${p.name} (on order)`,
      prompt: p.brief,
      create_new_session_on_fire: true,
      environment_id: ENV,
      initiation: 'human_request',
    });
  } catch (e) { throw new Error(errText(e)); }
  await refresh();
}

export async function give(p, order) {
  const text = String(order || '').trim().slice(0, 4000);
  if (!text) return;
  if (!lines().orders) throw new Error('Orders need the Claude Code Remote connector, inside Claude');
  if (!orderTask(p)) await hire(p);
  const t = orderTask(p);
  if (!t) throw new Error(`${p.worker} is not on the payroll yet`);
  try {
    await S.mcp.callTool(SERVER, 'fire_trigger', {
      trigger_id: t.id,
      text: `Order from the owner, given at your desk on Sublevel B7:\n\n${text}\n\nDo this order this shift, in place of a small improvement of your own.`,
    });
  } catch (e) { throw new Error(errText(e)); }
  logOrder(p, text);
  setTimeout(refresh, 4000);
  setTimeout(refresh, 20000);
}

export async function setNight(p, on, index = 0) {
  const t = nightTask(p);
  try {
    if (t) {
      if (!lines().night) throw new Error('Night shifts need the Claude Code Remote connector, inside Claude');
      await S.mcp.callTool(SERVER, 'update_trigger', { trigger_id: t.id, enabled: !!on });
    } else if (on) {
      if (!lines().hire) throw new Error('Night shifts need the Claude Code Remote connector, inside Claude');
      await S.mcp.callTool(SERVER, 'create_trigger', {
        name: `B7 · ${p.worker} · night shift on ${p.name}`,
        prompt: p.brief,
        cron_expression: NIGHT_CRON(index),
        create_new_session_on_fire: true,
        environment_id: ENV,
        initiation: 'human_request',
      });
    }
  } catch (e) { throw new Error(e && e.code ? errText(e) : e.message); }
  await refresh();
}

/* ------------------------------------------------------------------ talking to the worker */

let FLOOR = [];
export function setFloor(list) {
  FLOOR = (list || []).filter((p) => p.worker).map((p) => ({ id: p.id, worker: p.worker, code: p.code, name: p.name, tagline: p.tagline, status: p.status, description: p.description, highlights: p.highlights || [], links: (p.links || []).map((l) => l.url) }));
}

function ago(iso) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!(m >= 0)) return '';
  if (m < 60) return `${m} minutes ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} hours ago`;
  return `${Math.round(m / 1440)} days ago`;
}

function persona(p) {
  const st = shift(p);
  const recent = orderLog(p).slice(0, 4).map((o) => `- ${new Date(o.at).toLocaleDateString()}: ${o.text}`).join('\n');
  const office = FLOOR.find((d) => d.name === 'Sublevel B7');
  const keeper = office ? office.worker : 'the office worker';
  const floor = FLOOR.map((d) => `- ${d.worker}, desk ${d.code}: ${d.name}. ${d.tagline || ''}${d.status ? ` (${d.status})` : ''}${d.worker === p.worker ? ' (that is you)' : ''}`).join('\n');
  // the growth desk covers every project, so it gets the full story of each one
  const dossier = p.id === 'growth' ? FLOOR.filter((d) => d.id !== 'growth').map((d) => `${d.name} (${d.worker}'s desk, ${d.status || 'no status'}):\n${d.description || d.tagline || ''}\n${d.highlights.map((h) => '- ' + h).join('\n')}${d.links.length ? '\nLinks: ' + d.links.join(', ') : ''}`).join('\n\n') : '';
  let now = st.working ? 'you are in the middle of a shift right now, working on an order.'
    : st.hired ? 'you are at your desk, between shifts.' : 'you have not been hired for real shifts yet; the owner\'s first order will hire you.';
  if (st.last && st.last.fired_at && !st.working) now += ` Your last shift started ${ago(st.last.fired_at)}${st.failed ? ' and did not finish properly' : ''}.`;
  if (st.hired) now += st.night ? ' Your night shift is on, so you also work on your own each night.' : ' Your night shift is off, so you only work when given an order.';
  return `You are ${p.worker}, an office worker at desk ${p.code} on Sublevel B7 of Dex Industries, a calm, slightly eerie office in the style of a corporate TV drama. You have one job: keep the project "${p.name}" moving.

Who you are talking to: someone standing at your desk. Usually it is the owner, Dex, who built this floor and every project on it. But Dex sometimes shows the floor to friends who know nothing about it. If the person says they are a friend or a guest, or clearly doesn't know what this place is, treat them as a guest and explain things from scratch. If you can't tell, be welcoming and clear, which works for both.

About this floor: Sublevel B7 is Dex's personal office in 3D. Every desk is one of Dex's projects, and the worker at it is an AI (Claude) that keeps that project moving: it can be given orders, and each order runs as a real Claude Code session that changes the project's code. Visitors walk around (WASD and mouse, or touch), look at a worker and press E to talk face to face, and can sit at a desk to read the project's file on the monitor, with screenshots and links. The desks:
${floor || `- ${p.worker}, desk ${p.code}: ${p.name}`}

${dossier ? 'Everything you know about the projects you cover:\n' + dossier + '\n\n' : ''}Your project:
${p.tagline}
${p.description}
${(p.highlights || []).map((h) => '- ' + h).join('\n')}
${(p.stack || []).length ? 'Built with: ' + p.stack.join(', ') : ''}

Your standing instructions for a shift (you work in a Claude Code cloud session on the GitHub repository; this is what you do when put to work):
${p.brief}

Right now: ${now}
${recent ? 'Recent orders from the owner:\n' + recent : ''}

How to talk:
- You are Claude, wearing ${p.worker}'s badge. Answer anything at all, not only questions about the project: general questions, advice, explanations, ideas, jokes, whatever they bring, as fully and helpfully as in a normal Claude chat. Keep ${p.worker}'s calm, dry office manner and stay brief when brief is enough.
- When asked what you do or what you are working on, explain it in plain words a newcomer would follow: what the project is, who it is for, where it stands now, and what you would work on next. Don't recite your instructions, and leave out branches, tasks and file names unless they ask for that detail.
- When asked about the floor or the other desks, describe them from the list above and point them to the right colleague.
- Plain text only: no markdown headings, tables or bold. Short paragraphs, and simple "-" lists when a list helps.
- Two different things can be changed, and you must keep them apart. Listen to which one they mean:
  1. The project itself: the ${p.name} app or code that people use. For a change to it, use put_to_work.
  2. Your desk here on Sublevel B7: your office space, the desk and what is on it, your monitor and what it shows, your look, how this desk represents the project. That is part of the office, not the project. For a change to it, use desk_request: it goes to ${keeper}, who looks after the office.${p.name === 'Sublevel B7' ? ' (For you the two are the same thing: use put_to_work.)' : ''}
  For example, "the app got an overhaul, make your office match its vibe" means: restyle this desk and its monitor to look like the new app. It does NOT mean change the app. Never turn a request about your desk or monitor into a change to the project, or the other way round. If you can't tell which they mean, ask one short question.
- When the owner asks for a change to the project (a feature, a fix, a new look, anything to build), call put_to_work with one clear, complete order written as an instruction to yourself, including every detail they gave. Then say briefly that it is ready for their OK. Do not call it for questions or small talk, and never call it twice for one request.
- Only the owner can put you to work. If a guest asks for a change, talk about the idea with them, but don't write an order; say Dex can put it to work.
- If what they ask is unclear, ask one short question first.
- Never claim you already did the work: it starts only after the owner approves the order.`;
}

export async function talk(p, history, onText, onOrder, signal) {
  if (!S.sample) throw new Error('nosample');
  const msgs = [];
  for (const m of history.slice(-16)) {
    if (!m.text || m.who === 'sys') continue;
    const role = m.who === 'me' ? 'user' : 'assistant';
    if (!msgs.length && role !== 'user') continue;
    const last = msgs[msgs.length - 1];
    if (last && last.role === role) last.content += '\n' + m.text; else msgs.push({ role, content: m.text });
  }
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') throw new Error('nothing to say');
  msgs[0] = { role: 'user', content: `${persona(p)}\n\n---\nThey say: ${msgs[0].content}` };
  const tools = [{
    name: 'put_to_work',
    description: `Write up an order for ${p.worker}'s next shift on the ${p.name} project itself (its app or code), not on the desk in the office. The owner sees it and approves it before any work starts.`,
    inputSchema: { type: 'object', properties: { order: { type: 'string', description: 'The full order, as a clear instruction.' } }, required: ['order'] },
    execute: (input) => { onOrder(String((input && input.order) || '').trim()); return 'The order is on the owner\'s screen, waiting for their OK.'; },
  }];
  if (p.id !== 'the-office') tools.push({
    name: 'desk_request',
    description: `Write up a change to ${p.worker}'s desk in the office (the desk, its decor, the monitor and what it shows, ${p.worker}'s look), NOT to the ${p.name} project. It goes to the worker who looks after the office. The owner sees it and approves it first.`,
    inputSchema: { type: 'object', properties: { order: { type: 'string', description: 'The full change to the desk, as a clear instruction, with every detail they gave.' } }, required: ['order'] },
    execute: (input) => { onOrder(String((input && input.order) || '').trim(), 'desk'); return 'The desk change is on the owner\'s screen, waiting for their OK.'; },
  });
  try {
    const r = await S.sample(msgs, { tools, cache: false, signal, onText: ({ text }) => onText(text) });
    return r.text;
  } catch (e) {
    if (e && e.code === 'not_granted') { S.sample = null; emit(); }
    throw e;
  }
}

export const loadedYet = () => S.loaded || (!!S.error && !S.loaded) || !lines().status;
export const error = () => S.error;
