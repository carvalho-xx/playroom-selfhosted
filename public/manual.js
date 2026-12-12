import { getLang } from './i18n.js';

const PLATFORMS = ['pc', 'emulator', 'playstation', 'xbox', 'nintendo', 'mobile', 'other'];
const STORES = ['steam', 'gog', 'epic', 'ea', 'ubisoft', 'itch', 'other'];
const COLORS = { pc: 'var(--pc)', emulator: 'var(--emulator)', playstation: 'var(--playstation)', xbox: 'var(--xbox)', nintendo: 'var(--nintendo)', mobile: 'var(--mobile)', other: 'var(--other)' };
const LABELS = {
  en: {
    add: '+ Add a game', globalAdd: '+ Add game', addTitle: 'Add a game', editTitle: 'Edit game',
    platform: 'Platform', pc: 'PC', emulator: 'Emulator', playstation: 'PlayStation', xbox: 'Xbox', nintendo: 'Nintendo', mobile: 'Mobile', other: 'Other',
    store: 'Store', steam: 'Steam', gog: 'GOG', epic: 'Epic Games', ea: 'EA app', ubisoft: 'Ubisoft Connect', itch: 'itch.io',
    system: 'System / console', title: 'Title', titlePh: 'Game title', emulatorName: 'Emulator', emulatorPh: 'e.g. RetroArch',
    hours: 'Playtime (hours)', lastPlayed: 'Last played', completed: '100% completed', online: 'Online game', note: 'Short note',
    search: 'Search IGDB', searching: 'Searching…', noResults: 'No games found.', coverHint: 'Choose a cover from IGDB or add one in advanced options.',
    advanced: 'Advanced options', cover: 'Cover URL (HTTPS)', banner: 'Banner URL (HTTPS)', timeToBeat: 'Time to beat (hours)', url: 'External link (HTTPS)',
    save: 'Save game', cancel: 'Cancel', delete: 'Delete game', deleteConfirm: 'Delete “{title}”? This cannot be undone.', manual: 'Manual',
    existingTitle: 'This title already exists on this platform:', existingOpen: 'Open existing game',
  },
  fr: {
    add: '+ Ajouter un jeu', globalAdd: '+ Ajouter', addTitle: 'Ajouter un jeu', editTitle: 'Modifier le jeu',
    platform: 'Plateforme', pc: 'PC', emulator: 'Émulateur', playstation: 'PlayStation', xbox: 'Xbox', nintendo: 'Nintendo', mobile: 'Mobile', other: 'Autre',
    store: 'Boutique', steam: 'Steam', gog: 'GOG', epic: 'Epic Games', ea: 'EA app', ubisoft: 'Ubisoft Connect', itch: 'itch.io',
    system: 'Système / console', title: 'Titre', titlePh: 'Titre du jeu', emulatorName: 'Émulateur', emulatorPh: 'ex. RetroArch',
    hours: 'Temps de jeu (heures)', lastPlayed: 'Dernière session', completed: 'Terminé à 100 %', online: 'Jeu en ligne', note: 'Note courte',
    search: 'Chercher sur IGDB', searching: 'Recherche…', noResults: 'Aucun jeu trouvé.', coverHint: 'Choisissez une jaquette IGDB ou ajoutez-en une dans les options avancées.',
    advanced: 'Options avancées', cover: 'URL de jaquette (HTTPS)', banner: 'URL de bannière (HTTPS)', timeToBeat: 'Durée pour terminer (heures)', url: 'Lien externe (HTTPS)',
    save: 'Enregistrer', cancel: 'Annuler', delete: 'Supprimer le jeu', deleteConfirm: 'Supprimer « {title} » ? Cette action est irréversible.', manual: 'Manuel',
    existingTitle: 'Ce titre existe déjà sur cette plateforme :', existingOpen: 'Ouvrir le jeu existant',
  },
  'pt-BR': {
    add: '+ Adicionar jogo', globalAdd: '+ Adicionar', addTitle: 'Adicionar jogo', editTitle: 'Editar jogo',
    platform: 'Plataforma', pc: 'PC', emulator: 'Emulador', playstation: 'PlayStation', xbox: 'Xbox', nintendo: 'Nintendo', mobile: 'Mobile', other: 'Outro',
    store: 'Loja', steam: 'Steam', gog: 'GOG', epic: 'Epic Games', ea: 'EA app', ubisoft: 'Ubisoft Connect', itch: 'itch.io',
    system: 'Sistema / console', title: 'Título', titlePh: 'Título do jogo', emulatorName: 'Emulador', emulatorPh: 'ex.: RetroArch',
    hours: 'Tempo de jogo (horas)', lastPlayed: 'Última sessão', completed: 'Concluído em 100%', online: 'Jogo online', note: 'Nota curta',
    search: 'Buscar no IGDB', searching: 'Buscando…', noResults: 'Nenhum jogo encontrado.', coverHint: 'Escolha uma capa do IGDB ou adicione uma nas opções avançadas.',
    advanced: 'Opções avançadas', cover: 'URL da capa (HTTPS)', banner: 'URL do banner (HTTPS)', timeToBeat: 'Tempo para zerar (horas)', url: 'Link externo (HTTPS)',
    save: 'Salvar jogo', cancel: 'Cancelar', delete: 'Excluir jogo', deleteConfirm: 'Excluir “{title}”? Esta ação não pode ser desfeita.', manual: 'Manual',
    existingTitle: 'Este título já existe nesta plataforma:', existingOpen: 'Abrir jogo existente',
  },
};

const SYSTEMS = {
  pc: ['PC (Windows)', 'PC (Linux)', 'macOS', 'Steam Deck'],
  emulator: ['Super Nintendo', 'NES', 'Nintendo 64', 'GameCube', 'Wii', 'Switch', 'Game Boy Advance', 'Game Boy Color', 'Nintendo DS', 'Nintendo 3DS', 'PlayStation', 'PS2', 'PS3', 'PSP', 'PS Vita', 'Mega Drive', 'Dreamcast', 'Saturn', 'Arcade', 'Xbox'],
  playstation: ['PS5', 'PS4', 'PS3', 'PS2', 'PlayStation', 'PS Vita', 'PSP'],
  xbox: ['Xbox Series', 'Xbox One', 'Xbox 360', 'Xbox'],
  nintendo: ['Switch 2', 'Switch', 'Wii U', 'Wii', '3DS', 'DS', 'GameCube', 'Nintendo 64', 'Game Boy Advance', 'Game Boy', 'Super Nintendo', 'NES'],
  mobile: ['Android', 'iOS', 'iPadOS'],
  other: ['Mega Drive', 'Dreamcast', 'Atari', 'Arcade', 'VR', 'Web', 'Analogue Pocket'],
};
const EMULATORS = ['RetroArch', 'Dolphin', 'PCSX2', 'PPSSPP', 'DuckStation', 'Cemu', 'Ryujinx', 'mGBA', 'RPCS3', 'Xemu', 'Flycast'];
const DEFAULTS = { pc: 'PC (Windows)', emulator: 'Super Nintendo', playstation: 'PS5', xbox: 'Xbox Series', nintendo: 'Switch 2', mobile: 'Android', other: 'Other' };
const labels = () => LABELS[getLang()] || LABELS.en;
const mt = (key, vars = {}) => String(labels()[key] ?? LABELS.en[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const normalizeTitle = (title) => String(title || '').normalize('NFKC').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/gu, ' ').trim().replace(/ +/g, ' ');
const optionList = (values, selected, label = (v) => v) => values.map((v) => `<option value="${v}" ${v === selected ? 'selected' : ''}>${label(v)}</option>`).join('');
let activeManualFormState = null;

export function registerManualPlatforms(platforms, groups, noAchievements) {
  platforms.emulator = { get label() { return mt('emulator'); }, color: COLORS.emulator };
  platforms.mobile = { get label() { return mt('mobile'); }, color: COLORS.mobile };
  platforms.other = { get label() { return mt('other'); }, color: COLORS.other };
  if (!groups.emu.members.includes('emulator')) groups.emu.members.push('emulator');
  groups.emu.sources.emulator = { get label() { return mt('manual'); }, color: COLORS.emulator };
  noAchievements.add('emulator');
  noAchievements.add('mobile');
  noAchievements.add('other');
}

export function renderManualToolbarBtn(key, store, owner) {
  if (!owner) return '';
  let platform = PLATFORMS.includes(key) ? key : null;
  if (key === 'pc') platform = 'pc';
  if (key === 'emu') platform = 'emulator';
  if (key === 'console') platform = ['playstation', 'xbox', 'nintendo'].includes(store) ? store : 'playstation';
  if (!platform) return '';
  const selectedStore = platform === 'pc' && STORES.includes(store) ? store : 'other';
  return `<button class="btn add-btn manual-add" id="addManual" type="button" style="--c:${COLORS[platform]}" data-platform="${platform}" data-store="${selectedStore}">${mt('add')}</button>`;
}

export function renderManualTopbarBtn(owner, onClick) {
  let button = document.getElementById('manualTopbarBtn');
  if (!button) {
    button = document.createElement('button');
    button.id = 'manualTopbarBtn';
    button.className = 'btn manual-topbar';
    button.type = 'button';
    document.getElementById('syncBtn').insertAdjacentElement('afterend', button);
  }
  button.hidden = !owner;
  button.textContent = mt('globalAdd');
  button.setAttribute('aria-label', mt('addTitle'));
  button.onclick = onClick;
}

export function manualGameTags(game, esc) {
  if (!game.manual) return [];
  return [`<span class="tag manual-tag">${mt('manual')}</span>`, ...(game.emulator ? [`<span class="tag">${esc(game.emulator)}</span>`] : [])];
}

/** Opens the isolated manual-game form inside Playroom's existing game dialog. */
export function openManualForm(game, deps, preset = {}) {
  const raw = game?.raw || game || {};
  const platform = PLATFORMS.includes(preset.platform) ? preset.platform : PLATFORMS.includes(raw.platform) ? raw.platform : 'pc';
  const fallbackSystem = raw.system || DEFAULTS[platform];
  const formState = {
    id: game?.manual ? game.id : null,
    title: raw.title || '', platform,
    system: preset.platform && preset.platform !== raw.platform ? DEFAULTS[platform] : fallbackSystem,
    store: preset.store && STORES.includes(preset.store) ? preset.store : raw.store || 'other',
    emulator: raw.emulator || '', hours: raw.hours ?? '', lastPlayed: raw.lastPlayed ? String(raw.lastPlayed).slice(0, 10) : '',
    completed: Boolean(raw.completed), online: Boolean(raw.online), note: raw.note || '', cover: raw.cover || '', banner: raw.banner || '',
    igdbId: raw.igdbId ?? null, timeToBeat: raw.timeToBeat ?? '', url: raw.url || '', results: null, searching: false, searchRequest: 0, error: null,
    previousStore: preset.store && STORES.includes(preset.store) ? preset.store : raw.store || 'other', advancedOpen: false, existing: null,
  };
  activeManualFormState = formState;
  const dialog = document.getElementById('gamepage');
  const draw = () => drawManualForm(formState, deps, game, draw);
  draw();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function drawManualForm(f, deps, original, redraw) {
  const color = deps.PLATFORMS[f.platform].color;
  const preview = { title: f.title || mt('addTitle'), platform: f.platform, system: f.system, cover: f.cover || null };
  const systems = SYSTEMS[f.platform];
  document.getElementById('gpBody').innerHTML = `<form class="nin-form manual-form" id="manualForm" style="--c:${color}">
    <h2 id="gpTitle">${mt(f.id ? 'editTitle' : 'addTitle')}</h2>
    <div class="nin-grid">
      <div class="nin-cover manual-cover">${deps.caseArt(preview, { eager: true })}<p class="muted">${mt('coverHint')}</p></div>
      <div class="nin-fields">
        <div class="field-row">
          <label class="field"><span>${mt('platform')}</span><select class="select" name="platform">${optionList(PLATFORMS, f.platform, (p) => mt(p))}</select></label>
          ${f.platform === 'pc' ? `<label class="field"><span>${mt('store')}</span><select class="select" name="store">${optionList(STORES, f.store, (s) => s === 'other' ? mt('other') : mt(s))}</select></label>` : ''}
          ${f.platform === 'emulator' ? `<label class="field"><span>${mt('emulatorName')}</span><input class="select" name="emulator" list="manualEmulators" maxlength="60" value="${deps.esc(f.emulator)}" placeholder="${mt('emulatorPh')}"><datalist id="manualEmulators">${EMULATORS.map((v) => `<option value="${v}">`).join('')}</datalist></label>` : ''}
        </div>
        <label class="field"><span>${mt('title')}</span><div class="pick-form"><input class="search" name="title" required maxlength="150" value="${deps.esc(f.title)}" placeholder="${mt('titlePh')}">${deps.igdbEnabled ? `<button class="btn ghost" type="button" id="manualSearch">${mt('search')}</button>` : ''}</div></label>
        ${f.searching ? `<p class="muted">${mt('searching')}</p>` : ''}
        ${f.results?.length ? `<div class="pick-grid">${f.results.map((r, i) => `<button type="button" class="pick-item ${f.igdbId === r.id ? 'is-picked' : ''}" data-manual-pick="${i}" title="${deps.esc(r.name)}"><div class="case">${deps.img(r.thumb || r.cover, [], { eager: true })}</div><span>${deps.esc(r.name)}</span><em>${deps.esc(r.year || '')}</em></button>`).join('')}</div>` : ''}
        ${f.results && !f.results.length && !f.searching && !f.error ? `<p class="muted">${mt('noResults')}</p>` : ''}
        <div class="field-row">
          <label class="field"><span>${mt('system')}</span><input class="select" name="system" list="manualSystems" maxlength="60" value="${deps.esc(f.system)}"><datalist id="manualSystems">${systems.map((v) => `<option value="${deps.esc(v)}">`).join('')}</datalist></label>
          <label class="field"><span>${mt('hours')}</span><input class="select" type="number" name="hours" min="0" max="100000" step="0.1" value="${deps.esc(f.hours)}"></label>
        </div>
        <div class="field-row">
          <label class="field"><span>${mt('lastPlayed')}</span><input class="select" type="date" name="lastPlayed" value="${deps.esc(f.lastPlayed)}"></label>
          <div class="field checks"><label><input type="checkbox" name="completed" ${f.completed ? 'checked' : ''}> ${mt('completed')}</label><label><input type="checkbox" name="online" ${f.online ? 'checked' : ''}> ${mt('online')}</label></div>
        </div>
        <label class="field"><span>${mt('note')}</span><input class="select" name="note" maxlength="300" value="${deps.esc(f.note)}"></label>
        <details class="manual-advanced" ${f.advancedOpen ? 'open' : ''}><summary>${mt('advanced')}</summary><div class="nin-fields">
          <label class="field"><span>${mt('cover')}</span><input class="select" type="url" pattern="https://.*" name="cover" value="${deps.esc(f.cover)}" placeholder="https://…"></label>
          <label class="field"><span>${mt('banner')}</span><input class="select" type="url" pattern="https://.*" name="banner" value="${deps.esc(f.banner)}" placeholder="https://…"></label>
          <div class="field-row"><label class="field"><span>${mt('timeToBeat')}</span><input class="select" type="number" name="timeToBeat" min="0.1" max="10000" step="0.1" value="${deps.esc(f.timeToBeat)}"></label>
          <label class="field"><span>${mt('url')}</span><input class="select" type="url" pattern="https://.*" name="url" value="${deps.esc(f.url)}" placeholder="https://…"></label></div>
        </div></details>
        ${f.error ? `<p class="form-error">${deps.esc(f.error)}${f.existing ? `<br><button class="btn ghost" type="button" id="manualOpenExisting">${mt('existingOpen')}</button>` : ''}</p>` : ''}
        <div class="reel-actions"><button class="btn" type="submit">${mt('save')}</button><button class="btn ghost" type="button" id="manualCancel">${mt('cancel')}</button>${f.id ? `<button class="btn ghost danger" type="button" id="manualDelete">${mt('delete')}</button>` : ''}</div>
      </div>
    </div>
  </form>`;

  const form = document.getElementById('manualForm');
  const isCurrentForm = () => {
    const dialog = document.getElementById('gamepage');
    return dialog?.open && activeManualFormState === f && Boolean(document.getElementById('manualForm'));
  };
  const keep = () => {
    const fd = new FormData(form);
    Object.assign(f, {
      title: fd.get('title') || '', system: fd.get('system') || '', hours: fd.get('hours') || '', lastPlayed: fd.get('lastPlayed') || '',
      completed: fd.has('completed'), online: fd.has('online'), note: fd.get('note') || '',
      store: fd.get('store') || f.store, emulator: fd.get('emulator') || '', cover: fd.get('cover') ?? f.cover,
      banner: fd.get('banner') ?? f.banner, timeToBeat: fd.get('timeToBeat') ?? f.timeToBeat, url: fd.get('url') ?? f.url,
    });
  };
  form.querySelector('.manual-advanced')?.addEventListener('toggle', (event) => {
    f.advancedOpen = event.currentTarget.open;
  });
  form.elements.platform.addEventListener('change', () => {
    keep();
    if (f.platform === 'pc') f.previousStore = f.store;
    f.platform = form.elements.platform.value;
    f.system = DEFAULTS[f.platform];
    f.store = f.platform === 'pc' ? f.previousStore || 'other' : f.store;
    f.emulator = '';
    f.error = null;
    redraw();
  });
  document.getElementById('manualSearch')?.addEventListener('click', async () => {
    keep();
    const query = f.title.trim();
    if (!query) return;
    const requestId = ++f.searchRequest;
    f.searching = true;
    f.results = null;
    f.error = null;
    redraw();
    try {
      const response = await deps.api('GET', `api/covers?q=${encodeURIComponent(query)}&system=${encodeURIComponent(f.system)}`);
      if (requestId !== f.searchRequest) return;
      f.results = Array.isArray(response?.results) ? response.results : [];
    } catch (e) {
      if (requestId !== f.searchRequest) return;
      f.results = [];
      f.error = e.data?.message || e.message;
    }
    if (requestId !== f.searchRequest) return;
    f.searching = false;
    if (isCurrentForm()) redraw();
  });
  form.querySelectorAll('[data-manual-pick]').forEach((button) => button.addEventListener('click', () => {
    const result = f.results[Number(button.dataset.manualPick)];
    if (!result) return;
    keep();
    // /api/covers returns cover and hero (not banner); map them to the manual form fields.
    Object.assign(f, {
      title: result.name || f.title,
      cover: result.cover || '',
      banner: result.hero || '',
      igdbId: result.id,
    });
    redraw();
  }));
  document.getElementById('manualOpenExisting')?.addEventListener('click', () => {
    if (f.existing) deps.openGame(f.existing.id);
  });
  document.getElementById('manualCancel').addEventListener('click', () => {
    if (original?.id && deps.gameById(original.id)) deps.openGame(original.id);
    else document.getElementById('gamepage').close();
  });
  document.getElementById('manualDelete')?.addEventListener('click', async () => {
    if (!confirm(mt('deleteConfirm', { title: f.title }))) return;
    const button = document.getElementById('manualDelete');
    if (button) button.disabled = true;
    try {
      await deps.api('DELETE', `api/manual/${encodeURIComponent(f.id)}`);
      document.getElementById('gamepage').close();
      await deps.load();
    } catch (e) { f.error = e.data?.message || e.message; if (button) button.disabled = false; redraw(); }
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    keep();
    if (!f.id) {
      const existing = (deps.library?.games || []).find((game) => !game.manual
        && game.platform === f.platform
        && normalizeTitle(game.title) === normalizeTitle(f.title));
      if (existing) {
        f.existing = existing;
        f.error = `${mt('existingTitle')} ${existing.title}`;
        redraw();
        return;
      }
    }
    const body = {
      title: f.title, platform: f.platform, system: f.system, store: f.platform === 'pc' ? f.store : null,
      emulator: f.platform === 'emulator' ? f.emulator : null,
      hours: f.hours === '' ? null : Number(f.hours), lastPlayed: f.lastPlayed || null,
      completed: f.completed, online: f.online, note: f.note || null, cover: f.cover || null, banner: f.banner || null,
      igdbId: f.igdbId, timeToBeat: f.timeToBeat === '' ? null : Number(f.timeToBeat), url: f.url || null,
    };
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      const { id } = await deps.api(f.id ? 'PUT' : 'POST', `api/manual${f.id ? `/${encodeURIComponent(f.id)}` : ''}`, body);
      await deps.load();
      if (deps.gameById(id)) deps.openGame(id);
      else document.getElementById('gamepage').close();
    } catch (e) { f.error = e.data?.message || e.message; if (submit) submit.disabled = false; redraw(); }
  });
}
