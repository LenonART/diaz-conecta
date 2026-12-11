// Carta pública de Díaz Conecta: solo lee datos publicados mediante funciones
// públicas de Supabase (get_public_restaurant_menu, list_public_restaurants).
(function () {
  const cfg = window.DIAZ_CONFIG || {};
  const root = (document.querySelector('meta[name="site-root"]') || {}).content || './';

  const ALLERGENS = {
    gluten: 'Gluten', crustaceans: 'Crustáceos', eggs: 'Huevos', fish: 'Pescado', peanuts: 'Cacahuetes',
    soybeans: 'Soja', milk: 'Lácteos', nuts: 'Frutos secos', celery: 'Apio', mustard: 'Mostaza',
    sesame: 'Sésamo', sulphites: 'Sulfitos', lupin: 'Altramuces', molluscs: 'Moluscos',
  };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const euro = (n) => (n == null ? '' : Number(n).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' }));
  const img = (path) => (path ? `${cfg.supabaseUrl}/storage/v1/object/public/menu-public-assets/${path.split('/').map(encodeURIComponent).join('/')}` : null);
  const bg = (path) => (img(path) ? `style="background-image:url('${img(path)}')"` : '');

  async function rpc(name, params) {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${cfg.supabaseAnonKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(params || {}),
    });
    if (!res.ok) throw new Error(`Error ${res.status}`);
    return res.json();
  }

  function shell(app, html) { app.innerHTML = html; }

  // ---------------------------------------------------------------- Restaurantes
  async function renderRestaurants(app) {
    try {
      const list = await rpc('list_public_restaurants');
      if (!list.length) return shell(app, '<p class="empty">Todavía no hay restaurantes disponibles.</p>');
      shell(app, `
        <div class="hello"><p>¡Hola!</p><h1>¿Dónde te apetece comer?</h1></div>
        <div class="section"><h3>Elige tu restaurante</h3>
        ${list.map((r) => `
          <a class="place-row" href="${root}carta/?o=${encodeURIComponent(r.organization_slug)}&r=${encodeURIComponent(r.slug)}">
            <div class="thumb">🏪</div>
            <div><b>${esc(r.name)}</b><span>${esc([r.address, r.city].filter(Boolean).join(' · '))}<br>${r.menu_published ? 'Carta disponible' : 'Carta próximamente'}</span></div>
            <span class="pill">Ver carta</span>
          </a>`).join('')}
        </div>`);
    } catch (e) {
      shell(app, '<p class="error">No se pudo cargar la lista de restaurantes. Inténtalo de nuevo en unos segundos.</p>');
    }
  }

  // ---------------------------------------------------------------- Carta
  async function renderMenu(app, org, rest) {
    let data;
    try {
      data = await rpc('get_public_restaurant_menu', { p_organization_slug: org, p_restaurant_slug: rest });
    } catch (e) {
      return shell(app, '<p class="error">No se pudo cargar la carta. Revisa tu conexión e inténtalo de nuevo.</p>');
    }
    if (!data) {
      return shell(app, `<div class="hello"><p>¡Hola!</p><h1>Carta muy pronto</h1></div>
        <p class="empty">Este restaurante todavía no ha publicado su carta.<br><a href="${root}">Ver otros restaurantes</a></p>`);
    }
    const r = data.restaurant || {};
    const s = data.settings || {};
    document.title = `${s.title || r.name} · Carta`;
    const categories = (data.categories || []).filter((c) => (c.items || []).length);
    const dishes = categories.flatMap((c) => c.items.map((i) => ({ ...i, category: c.name })));
    const price = (d) => (d.price_table ?? d.price_bar);
    let highlights = dishes.filter((d) => d.featured);
    if (!highlights.length) highlights = dishes.filter((d) => d.image_path);
    highlights = highlights.slice(0, 8);
    const state = { q: '', cat: null };

    shell(app, `
      <div class="hello"><p>¡Hola!</p><h1>Bienvenido a ${esc(r.name)}</h1></div>
      <div class="place"><div class="ico">🏪</div>
        <div><b>${esc(s.title || r.name)}</b><span>${esc([r.address, r.city].filter(Boolean).join(' · '))}</span></div>
        ${r.phone ? `<a class="call" href="tel:${esc(String(r.phone).replace(/\s+/g, ''))}">Llamar</a>` : ''}
      </div>
      ${s.introduction ? `<p class="intro">${esc(s.introduction)}</p>` : ''}
      ${dishes.length ? '<input class="search" type="search" placeholder="Busca tu plato favorito" aria-label="Buscar plato">' : ''}
      <div id="menu"></div>
      <div id="promos"></div>
      <dialog id="dish"></dialog>`);

    const menuEl = app.querySelector('#menu');
    const dialog = app.querySelector('#dish');

    function openDish(d) {
      const tags = (d.allergens || []).map((a) => `<span>${esc(ALLERGENS[a] || a)}</span>`).join('');
      dialog.innerHTML = `<div class="sheet">
        <div class="art" ${bg(d.image_path)}>${d.image_path ? '' : '🍽️'}</div>
        <h2>${esc(d.name)}</h2><div>${esc(d.category)}</div>
        ${d.description ? `<p>${esc(d.description)}</p>` : ''}
        ${price(d) != null ? `<div class="big">${euro(price(d))}</div>` : ''}
        ${d.price_table != null && d.price_bar != null && d.price_bar !== d.price_table ? `<div>En barra: ${euro(d.price_bar)}</div>` : ''}
        ${tags ? `<p><b>Alérgenos</b></p><div class="tags">${tags}</div>` : ''}
        ${d.out_of_stock ? '<p style="color:var(--ember);font-weight:700">Agotado hoy</p>' : ''}
        <button class="close" type="button">Cerrar</button></div>`;
      dialog.querySelector('.close').onclick = () => dialog.close();
      dialog.showModal();
    }
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

    function draw() {
      if (!dishes.length) {
        menuEl.innerHTML = '<p class="empty">La carta se está preparando. ¡Vuelve pronto!</p>';
        return;
      }
      const q = state.q.trim().toLowerCase();
      const match = (d) => !q || `${d.name} ${d.description || ''} ${d.category}`.toLowerCase().includes(q);
      const showHighlights = !q && !state.cat && highlights.length;
      let html = '';
      if (showHighlights) {
        html += `<div class="panel"><h2>Destacados</h2><div class="carousel">${highlights.map((d) => `
          <button class="feature" data-id="${esc(d.id)}" type="button">
            <div class="art" ${bg(d.image_path)}>${d.image_path ? '' : '🍽️'}</div>
            <div class="stars">★★★★★</div>
            <b>${esc(d.name)}</b><span>${esc([euro(price(d)), d.category].filter(Boolean).join(' · '))}</span>
            <span class="pill">Ver plato</span>
          </button>`).join('')}</div></div>`;
      }
      html += `<div class="chips">${[null, ...categories.map((c) => c.name)].map((c) => `
        <button class="chip ${state.cat === c ? 'on' : ''}" data-cat="${esc(c ?? '')}" type="button">${esc(c ?? 'Todo')}</button>`).join('')}</div>`;
      let any = false;
      for (const c of categories) {
        if (state.cat && c.name !== state.cat) continue;
        const items = c.items.map((i) => ({ ...i, category: c.name })).filter(match);
        if (!items.length) continue;
        any = true;
        html += `<div class="section"><h3>${esc(c.name)}</h3>${items.map((d) => `
          <button class="row ${d.out_of_stock ? 'out' : ''}" data-id="${esc(d.id)}" type="button">
            <div class="thumb" ${bg(d.image_path)}>${d.image_path ? '' : '🍽️'}</div>
            <div class="txt">${d.out_of_stock ? '<span class="badge">Agotado</span>' : d.featured ? '<span class="badge">Destacado</span>' : ''}
              <b>${esc(d.name)}</b><span>${esc(d.description || '')}</span></div>
            ${price(d) != null ? `<span class="price">${euro(price(d))}</span>` : ''}
          </button>`).join('')}</div>`;
      }
      if (!any) html += `<p class="empty">Ningún plato coincide con «${esc(state.q)}».</p>`;
      menuEl.innerHTML = html;
      menuEl.querySelectorAll('[data-id]').forEach((el) => { el.onclick = () => openDish(dishes.find((d) => String(d.id) === el.dataset.id)); });
      menuEl.querySelectorAll('[data-cat]').forEach((el) => { el.onclick = () => { state.cat = el.dataset.cat || null; draw(); }; });
    }

    const search = app.querySelector('.search');
    if (search) search.oninput = () => { state.q = search.value; draw(); };
    draw();

    const promos = data.promotions || [];
    if (promos.length) {
      app.querySelector('#promos').innerHTML = `<div class="section"><h3>Promociones</h3>${promos.map((p) => `
        <div class="news"><div class="ic">🎉</div><div><b>${esc(p.title)}</b><p>${esc(p.description || '')}</p></div></div>`).join('')}</div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const app = document.getElementById('app');
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return shell(app, '<p class="error">Falta la configuración de la carta.</p>');
    const params = new URLSearchParams(location.search);
    const org = params.get('o');
    const rest = params.get('r');
    if (document.body.dataset.page === 'carta' && org && rest) renderMenu(app, org, rest);
    else renderRestaurants(app);
  });
})();
