/* ============================================================
   JELLYFLIX NOTIFY - notifications de nouveaux médias
   - cloche dans la barre du haut, avec pastille rouge (nombre de nouveautés non lues)
   - panneau « Notifications » : films ajoutés + séries avec nouveaux épisodes
     (épisodes regroupés par série), « il y a 2 h », clic = fiche du titre
   - alerte (toast) quand un nouveau média arrive pendant que tu es sur le site
   - option : notification du navigateur quand l'onglet est en arrière-plan
   - vérification toutes les 60 s, et dès que tu reviens sur l'onglet
   Plugin Jellyflix Notifications. Jellyfin 10.11 à 12.3.
   Limite : ça fonctionne tant que Jellyfin est ouvert dans un onglet. Pour être prévenu
   hors du site (Discord, Telegram, e-mail), utilise le plugin officiel « Webhook ».
   ============================================================ */
(function () {
  "use strict";

  function flag(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  if (flag("nf_notif", "1") === "0") return;

  var POLL_MS = 60000, MAX = 20;
  var state = { items: [], known: null, snap: 0, open: false };

  function api() { return window.ApiClient; }
  function uid() { var a = api(); return a && a.getCurrentUserId && a.getCurrentUserId(); }
  function esc(t) { var d = document.createElement("div"); d.textContent = t == null ? "" : t; return d.innerHTML; }

  /* ---------- « Dernière vue » (par utilisateur) ---------- */
  function seenKey() { return "nf_notif_seen_" + uid(); }
  function setSeen(t) { lsSet(seenKey(), String(t)); }
  function getSeen() {
    var v = parseInt(flag(seenKey(), "0"), 10);
    if (!v) { v = Date.now(); setSeen(v); }   // première fois : on part de maintenant, sans noyer l'utilisateur
    return v;
  }

  function ago(ts) {
    var s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 90) return "\u00e0 l'instant";
    var m = Math.round(s / 60);
    if (m < 60) return "il y a " + m + " min";
    var h = Math.round(m / 60);
    if (h < 24) return "il y a " + h + " h";
    var d = Math.round(h / 24);
    return "il y a " + d + " jour" + (d > 1 ? "s" : "");
  }

  /* ---------- Données ---------- */
  function imgFor(it) {
    var a = api();
    if (it.BackdropImageTags && it.BackdropImageTags.length)
      return a.getImageUrl(it.Id, { type: "Backdrop", maxWidth: 360, tag: it.BackdropImageTags[0] });
    if (it.ParentBackdropItemId && it.ParentBackdropImageTags && it.ParentBackdropImageTags.length)
      return a.getImageUrl(it.ParentBackdropItemId, { type: "Backdrop", maxWidth: 360, tag: it.ParentBackdropImageTags[0] });
    if (it.ImageTags && it.ImageTags.Primary)
      return a.getImageUrl(it.Id, { type: "Primary", maxWidth: 360, tag: it.ImageTags.Primary });
    if (it.SeriesId && it.SeriesPrimaryImageTag)
      return a.getImageUrl(it.SeriesId, { type: "Primary", maxWidth: 360, tag: it.SeriesPrimaryImageTag });
    return "";
  }

  function group(items) {
    var out = [], bySeries = {};
    items.forEach(function (it) {
      var d = Date.parse(it.DateCreated) || 0;
      if (it.Type === "Movie") {
        out.push({ key: "m:" + it.Id, id: it.Id, type: "Movie", title: it.Name, sub: "Nouveau film", date: d, img: imgFor(it) });
      } else if (it.SeriesId) {
        var e = bySeries[it.SeriesId];
        if (!e) {
          e = { key: "s:" + it.SeriesId, id: it.SeriesId, type: "Series", title: it.SeriesName || it.Name, count: 0, date: d, img: imgFor(it), first: it };
          bySeries[it.SeriesId] = e;
          out.push(e);
        }
        e.count++;
        if (d > e.date) e.date = d;
      }
    });
    out.forEach(function (e) {
      if (e.type !== "Series") return;
      var f = e.first;
      e.sub = e.count > 1
        ? e.count + " nouveaux \u00e9pisodes"
        : "Nouvel \u00e9pisode" + (f.ParentIndexNumber != null && f.IndexNumber != null ? " \u00b7 S" + f.ParentIndexNumber + ":E" + f.IndexNumber : "");
    });
    out.sort(function (x, y) { return y.date - x.date; });
    return out.slice(0, MAX);
  }

  function refresh() {
    var a = api();
    if (!uid()) return Promise.resolve();
    return a.getJSON(a.getUrl("Users/" + uid() + "/Items", {
      IncludeItemTypes: "Movie,Episode", Recursive: true, SortBy: "DateCreated", SortOrder: "Descending", Limit: 60,
      Fields: "DateCreated", ImageTypeLimit: 1, EnableImageTypes: "Backdrop,Primary"
    })).then(function (r) {
      var list = group(r.Items || []);
      var seen = getSeen();
      var prev = state.known;
      var fresh = prev ? list.filter(function (e) { return (prev[e.key] === undefined || e.date > prev[e.key]) && e.date > seen; }) : [];
      state.known = prev || {};
      list.forEach(function (e) { state.known[e.key] = e.date; });
      state.items = list;
      renderBell();
      if (state.open) renderList();
      if (fresh.length) announce(fresh);
    }).catch(function () {});
  }

  /* ---------- Ouverture d'un titre ---------- */
  function openEntry(e) {
    if ((e.type === "Movie" || e.type === "Series") && window.nfOpenModal && window.nfOpenModal(e.id)) return;
    window.location.hash = "#/details?id=" + e.id + "&serverId=" + api().serverId();
  }

  /* ---------- Styles ---------- */
  var css = `
  .nf-bellwrap { position: relative; display: inline-flex; align-items: center; }
  .nf-bell { position: relative; background: none; border: 0; color: #fff; cursor: pointer; display: flex; padding: .3rem; }
  .nf-bell:hover { color: var(--nf-red, #e50914); }
  .nf-bell .material-icons { font-size: 1.6rem; }
  .nf-badge { position: absolute; top: -2px; right: -4px; min-width: 18px; height: 18px; padding: 0 4px; box-sizing: border-box; border-radius: 9px;
    background: var(--nf-red, #e50914); color: #fff; font: 700 .7rem/18px "Inter", Arial, sans-serif; text-align: center; box-shadow: 0 0 0 2px #141414; }
  .nf-badge[hidden] { display: none; }
  .nf-npanel { display: none; position: absolute; right: -60px; top: calc(100% + 12px); width: min(400px, 92vw); max-height: 72vh; overflow-y: auto;
    background: rgba(20,20,20,.98); border: 1px solid #333; border-top: 2px solid var(--nf-red, #e50914); border-radius: 8px; z-index: 99950;
    box-shadow: 0 20px 60px rgba(0,0,0,.85); color: #fff; font: .9rem/1.4 "Inter", Arial, sans-serif; text-align: left; }
  .nf-bellwrap.open .nf-npanel { display: block; }
  .nf-nhead { display: flex; justify-content: space-between; align-items: center; padding: .8rem 1rem; border-bottom: 1px solid #2a2a2a; position: sticky; top: 0; background: rgba(20,20,20,.98); }
  .nf-nhead b { font-size: 1rem; }
  .nf-nlink { background: none; border: 0; color: #999; cursor: pointer; text-decoration: underline; font: inherit; font-size: .8rem; padding: 0; }
  .nf-nlink:hover { color: #fff; }
  .nf-nitem { display: flex; gap: .8rem; padding: .7rem 1rem; cursor: pointer; border-bottom: 1px solid #262626; position: relative; }
  .nf-nitem:hover { background: #2a2a2a; }
  .nf-nitem.unread::after { content: ""; position: absolute; right: 1rem; top: 50%; width: 9px; height: 9px; margin-top: -4px; border-radius: 50%; background: var(--nf-red, #e50914); }
  .nf-nimg { width: 120px; aspect-ratio: 16 / 9; border-radius: 4px; object-fit: cover; background: #2a2a2a; flex: none; }
  .nf-ntxt { min-width: 0; padding-right: 1.4rem; }
  .nf-ntxt b { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nf-ntxt span { display: block; color: #bbb; font-size: .82rem; }
  .nf-ntxt small { color: #777; font-size: .75rem; }
  .nf-nempty { padding: 2rem 1rem; text-align: center; color: #888; }
  .nf-nfoot { display: flex; align-items: center; gap: .6rem; padding: .7rem 1rem; color: #aaa; font-size: .82rem; cursor: pointer; }
  .nf-nfoot input { accent-color: var(--nf-red, #e50914); width: 16px; height: 16px; }

  #nf-ntoast { position: fixed; right: 22px; bottom: 22px; z-index: 99960; display: flex; gap: .8rem; width: min(380px, 92vw); padding: .8rem;
    background: #181818; border: 1px solid #333; border-left: 4px solid var(--nf-red, #e50914); border-radius: 8px; cursor: pointer; color: #fff;
    box-shadow: 0 16px 50px rgba(0,0,0,.85); font: .9rem/1.4 "Inter", Arial, sans-serif; transform: translateY(20px); opacity: 0;
    transition: transform .3s ease, opacity .3s ease; }
  #nf-ntoast.in { transform: none; opacity: 1; }
  #nf-ntoast .k { color: var(--nf-red, #e50914); font-weight: 700; font-size: .72rem; letter-spacing: 1px; text-transform: uppercase; }
  #nf-ntoast b { display: block; margin: .1rem 0; }
  #nf-ntoast span { color: #bbb; font-size: .82rem; }
  #nf-ntoast .x { position: absolute; top: 4px; right: 6px; background: none; border: 0; color: #888; font-size: 1.2rem; cursor: pointer; }
  `;
  var st = document.createElement("style");
  st.id = "nf-notify-style";
  st.textContent = css;
  document.head.appendChild(st);

  /* ---------- Cloche ---------- */
  var wrap = null;

  function target() {
    return document.querySelector("#nf-top .nf-top-right") || document.querySelector(".skinHeader .headerRight");
  }

  function ensureBell() {
    var t = target();
    if (!t) return;
    if (wrap && document.body.contains(wrap) && wrap.parentNode === t) return;
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "nf-bellwrap";
      wrap.innerHTML = '<button class="nf-bell" title="Notifications"><span class="material-icons" aria-hidden="true">notifications</span>' +
        '<span class="nf-badge" hidden></span></button><div class="nf-npanel"></div>';
      wrap.querySelector(".nf-bell").addEventListener("click", function (e) { e.stopPropagation(); toggle(); });
      wrap.querySelector(".nf-npanel").addEventListener("click", onPanelClick);
      renderBell();
    }
    t.insertBefore(wrap, t.querySelector("#nf-rand-top, #nf-rand, .nf-user, .headerUserButton"));
  }

  function renderBell() {
    if (!wrap) return;
    var seen = state.open ? state.snap : getSeen();
    var n = state.items.filter(function (e) { return e.date > seen; }).length;
    var b = wrap.querySelector(".nf-badge");
    b.textContent = n > 9 ? "9+" : String(n);
    b.hidden = n === 0 || state.open;
  }

  function renderList() {
    var panel = wrap.querySelector(".nf-npanel");
    var perm = ("Notification" in window);
    var html = '<div class="nf-nhead"><b>Notifications</b><span><button class="nf-nlink" data-a="unread" title="Pour tester">tout marquer comme non lu</button></span></div>';
    if (!state.items.length) html += '<div class="nf-nempty">Aucune nouveaut\u00e9 pour le moment.</div>';
    state.items.forEach(function (e, i) {
      html += '<div class="nf-nitem' + (e.date > state.snap ? " unread" : "") + '" data-i="' + i + '">' +
        (e.img ? '<img class="nf-nimg" loading="lazy" src="' + e.img + '" alt="">' : '<div class="nf-nimg"></div>') +
        '<div class="nf-ntxt"><b>' + esc(e.title) + "</b><span>" + esc(e.sub) + "</span><small>" + ago(e.date) + "</small></div></div>";
    });
    if (perm) {
      html += '<label class="nf-nfoot"><input type="checkbox" data-a="browser"' + (flag("nf_notif_browser", "0") === "1" ? " checked" : "") +
        '> Notifications du navigateur (onglet en arri\u00e8re-plan)</label>';
    }
    panel.innerHTML = html;
  }

  function onPanelClick(e) {
    var it = e.target.closest(".nf-nitem");
    if (it) { var entry = state.items[parseInt(it.getAttribute("data-i"), 10)]; close(); if (entry) openEntry(entry); return; }
    var a = e.target.closest("[data-a]");
    if (!a) return;
    var act = a.getAttribute("data-a");
    if (act === "unread") {
      var oldest = state.items.length ? state.items[state.items.length - 1].date : Date.now();
      setSeen(oldest - 1);
      state.snap = oldest - 1;
      renderList();
    }
    if (act === "browser") {
      if (a.checked) {
        if (Notification.permission === "granted") lsSet("nf_notif_browser", "1");
        else Notification.requestPermission().then(function (p) {
          lsSet("nf_notif_browser", p === "granted" ? "1" : "0");
          a.checked = p === "granted";
        });
      } else lsSet("nf_notif_browser", "0");
    }
  }

  function toggle() { if (state.open) close(); else openPanel(); }

  function openPanel() {
    state.open = true;
    state.snap = getSeen();                 // pour garder la mise en évidence pendant que le panneau est ouvert
    wrap.classList.add("open");
    renderList();
    var newest = state.items.length ? state.items[0].date : Date.now();
    setSeen(Math.max(newest, getSeen()));   // ouvrir le panneau = tout est lu
    renderBell();
    refresh();
  }

  function close() {
    state.open = false;
    if (wrap) wrap.classList.remove("open");
    renderBell();
  }

  document.addEventListener("click", function (e) { if (state.open && !e.target.closest(".nf-bellwrap")) close(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && state.open) close(); });
  window.addEventListener("hashchange", function () { if (state.open) close(); });

  /* ---------- Alerte quand un nouveau média arrive ---------- */
  var toastT = null;
  function announce(fresh) {
    var first = fresh[0];
    var many = fresh.length > 1;

    if (flag("nf_notif_browser", "0") === "1" && "Notification" in window && Notification.permission === "granted" && document.hidden) {
      try {
        var n = new Notification(many ? fresh.length + " nouveaut\u00e9s sur Jellyfin" : "Nouveau : " + first.title,
          { body: many ? fresh.slice(0, 3).map(function (e) { return e.title; }).join(", ") : first.sub, icon: first.img || undefined });
        n.onclick = function () { window.focus(); openEntry(first); n.close(); };
      } catch (e) {}
    }

    var old = document.getElementById("nf-ntoast");
    if (old) old.remove();
    var el = document.createElement("div");
    el.id = "nf-ntoast";
    el.innerHTML = (first.img ? '<img class="nf-nimg" src="' + first.img + '" alt="">' : "") +
      '<div class="nf-ntxt"><div class="k">Nouveaut\u00e9</div><b>' + esc(many ? fresh.length + " nouveaux titres" : first.title) + "</b><span>" +
      esc(many ? fresh.slice(0, 3).map(function (e) { return e.title; }).join(", ") : first.sub) + '</span></div><button class="x" aria-label="Fermer">\u00d7</button>';
    el.addEventListener("click", function (e) {
      if (e.target.closest(".x")) { el.remove(); return; }
      el.remove();
      if (many) { if (wrap) openPanel(); } else openEntry(first);
    });
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add("in"); });
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.classList.remove("in"); setTimeout(function () { el.remove(); }, 350); }, 9000);
  }

  /* ---------- Démarrage ---------- */
  var started = false, pending = false;
  function tick() {
    pending = false;
    ensureBell();
    if (!started && uid()) {
      started = true;
      refresh();
      setInterval(refresh, POLL_MS);
    }
  }
  function schedule() { if (!pending) { pending = true; requestAnimationFrame(tick); } }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && started) refresh(); });
  setTimeout(tick, 1200);
  window.nfNotifRefresh = refresh;
})();
