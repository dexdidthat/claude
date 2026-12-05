// The lobby's "Make it yours" panel: change your blob's colour, shape, eyes, mouth, teeth,
// hat, glasses and shoes. Changes show up for everyone instantly and are remembered.
(() => {
  const { $ } = A;
  const L = window.Looks;
  const TABS = [
    ['color', '🎨', 'Color'], ['build', '💪', 'Body'], ['shape', '🫧', 'Shape'], ['eyes', '👀', 'Eyes'], ['mouth', '👄', 'Mouth'],
    ['teeth', '🦷', 'Teeth'], ['hat', '🎩', 'Hat'], ['face', '🕶️', 'Face'], ['shoes', '👟', 'Shoes'],
  ];
  const CLOSE_UP = new Set(['eyes', 'mouth', 'teeth', 'face']);
  let tab = 'hat';
  let pending = null; // optimistic look while the server catches up
  let shownKey = '';

  const me = () => A.me();
  const myLook = () => ({ ...(me() && me().look), ...(pending && pending.look) });
  const myColor = () => (pending && pending.color) || (me() && me().color) || L.COLORS[0];

  // Remember the look for next time
  function remember(look, color) {
    localStorage.setItem('answers-look', JSON.stringify(look));
    if (color) localStorage.setItem('answers-color', color);
  }
  A.savedLook = () => {
    try { return { look: JSON.parse(localStorage.getItem('answers-look') || 'null') || undefined, color: localStorage.getItem('answers-color') || undefined }; }
    catch { return {}; }
  };

  async function change(patch) {
    pending = { look: { ...(pending && pending.look), ...(patch.look || {}) }, color: patch.color || (pending && pending.color) };
    render(true);
    try {
      const res = await A.api('look', patch);
      remember(res.look, res.color);
    } catch (err) {
      A.toast(err.message);
    }
    pending = null;
    render(true);
  }

  function renderTabs() {
    $('customTabs').innerHTML = TABS.map(([k, icon, label]) =>
      `<button class="ctab ${k === tab ? 'on' : ''}" data-tab="${k}" title="${label}"><span>${icon}</span>${label}</button>`).join('');
  }

  function renderOptions() {
    const look = myLook(), color = myColor();
    let html;
    if (tab === 'color') {
      const taken = new Map(A.state.players.filter(p => p.id !== A.myId() && p.connected).map(p => [p.color, p.name]));
      html = L.COLORS.map(c => {
        const owner = taken.get(c);
        return `<button class="copt swatch ${c === color ? 'on' : ''}" data-color="${c}" ${owner ? 'disabled' : ''} title="${owner ? A.escape(owner) + ' has this one' : 'Pick this colour'}">
          <span style="background:${c}"></span>${owner ? '<em>taken</em>' : ''}</button>`;
      }).join('');
    } else {
      html = L.OPTIONS[tab].map(([value, label]) => {
        const url = A.lookURL && A.lookURL(color, { ...look, [tab]: value }, CLOSE_UP.has(tab) ? 'face' : tab === 'hat' ? 'hat' : '');
        return `<button class="copt ${look[tab] === value ? 'on' : ''}" data-key="${tab}" data-value="${value}" title="${label}">
          ${url ? `<img src="${url}" alt="">` : ''}<span>${label}</span></button>`;
      }).join('');
    }
    $('customOptions').innerHTML = html;
  }

  function render(force) {
    if (!A.state || A.state.phase !== 'lobby' || !me()) return;
    const key = tab + myColor() + JSON.stringify(myLook()) + A.state.players.map(p => p.color + p.connected).join() + !!A.lookURL;
    if (!force && key === shownKey) return;
    shownKey = key;
    renderTabs();
    renderOptions();
  }

  $('customTabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    tab = b.dataset.tab;
    render(true);
  });
  $('customOptions').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.color) change({ color: b.dataset.color });
    else change({ look: { [b.dataset.key]: b.dataset.value } });
  });
  $('customRandom').onclick = () => {
    const look = L.random(Math.floor(Math.random() * 1e9));
    const free = L.COLORS.filter(c => !A.state.players.some(p => p.id !== A.myId() && p.connected && p.color === c));
    change({ look, color: free[Math.floor(Math.random() * free.length)] });
  };

  // Re-render whenever the lobby updates (someone joins, takes a colour, etc.)
  const baseRender = A.render;
  A.render = prev => { baseRender(prev); render(); };
  A.customize = { render };
})();
