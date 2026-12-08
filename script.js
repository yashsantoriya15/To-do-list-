(function () {
  "use strict";

  var KEY = "task-manager-v2";
  var THEME_KEY = "task-manager-theme";
  var tasks = [];
  var filter = "all";
  var editingId = null;
  var lastDeleted = null;
  var PRI = { high: 0, medium: 1, low: 2 };

  var $ = function (id) { return document.getElementById(id); };

  // ---------- storage ----------
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) tasks = JSON.parse(raw) || [];
    } catch (e) { tasks = []; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(tasks)); } catch (e) {}
  }

  // ---------- helpers ----------
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function dueLabel(t) {
    if (!t.due) return null;
    var today = todayStr();
    if (!t.done && t.due < today) return { text: "Overdue: " + t.due, over: true };
    if (t.due === today) return { text: "Due today", over: false };
    return { text: "Due " + t.due, over: false };
  }

  // ---------- rendering ----------
  function visibleTasks() {
    var q = $("search").value.trim().toLowerCase();
    var cat = $("catFilter").value;
    var list = tasks.filter(function (t) {
      if (filter === "active" && t.done) return false;
      if (filter === "done" && !t.done) return false;
      if (cat && t.cat !== cat) return false;
      if (q && (t.title + " " + t.notes + " " + t.cat).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var sort = $("sort").value;
    list.sort(function (a, b) {
      if (a.done !== b.done) return a.done - b.done;
      if (sort === "due") return (a.due || "9999").localeCompare(b.due || "9999");
      if (sort === "new") return b.created - a.created;
      if (sort === "az") return a.title.localeCompare(b.title);
      return PRI[a.pri] - PRI[b.pri] || (a.due || "9999").localeCompare(b.due || "9999");
    });
    return list;
  }

  function renderCategories() {
    var cats = [];
    tasks.forEach(function (t) { if (t.cat && cats.indexOf(t.cat) === -1) cats.push(t.cat); });
    cats.sort();
    $("cats").innerHTML = "";
    cats.forEach(function (c) {
      var o = document.createElement("option"); o.value = c; $("cats").appendChild(o);
    });
    var sel = $("catFilter"), prev = sel.value;
    sel.innerHTML = "";
    var all = document.createElement("option"); all.value = ""; all.textContent = "All categories"; sel.appendChild(all);
    cats.forEach(function (c) {
      var o = document.createElement("option"); o.value = c; o.textContent = c; sel.appendChild(o);
    });
    sel.value = cats.indexOf(prev) > -1 ? prev : "";
  }

  function renderStats() {
    var done = tasks.filter(function (t) { return t.done; }).length;
    var today = todayStr();
    var overdue = tasks.filter(function (t) { return !t.done && t.due && t.due < today; }).length;
    var dueToday = tasks.filter(function (t) { return !t.done && t.due === today; }).length;
    $("bar").style.width = (tasks.length ? (done / tasks.length) * 100 : 0) + "%";
    $("sub").textContent = tasks.length ? done + " of " + tasks.length + " tasks done" : "Plan it, then check it off.";
    $("stats").innerHTML = "";
    [["Overdue", overdue], ["Due today", dueToday], ["Completed", done]].forEach(function (s) {
      var span = document.createElement("span");
      var b = document.createElement("b"); b.textContent = s[1];
      span.append(b, " " + s[0].toLowerCase());
      $("stats").appendChild(span);
    });
    $("count").textContent = tasks.length - done + " left";
    $("undo").hidden = !lastDeleted;
  }

  function render() {
    renderCategories();
    var list = $("list");
    list.innerHTML = "";
    var shown = visibleTasks();
    if (!shown.length) {
      var e = document.createElement("div");
      e.className = "empty";
      e.textContent = tasks.length ? "No tasks match these filters." : "No tasks yet. Add your first one above.";
      list.appendChild(e);
    }
    shown.forEach(function (t) {
      var li = document.createElement("li");
      li.className = t.pri + (t.done ? " done" : "");

      var cb = document.createElement("input");
      cb.type = "checkbox"; cb.checked = t.done; cb.setAttribute("aria-label", "Mark done");
      cb.onchange = function () { t.done = cb.checked; save(); render(); };

      var body = document.createElement("div"); body.className = "body";
      var title = document.createElement("div"); title.className = "title"; title.textContent = t.title;
      body.appendChild(title);
      if (t.notes) {
        var n = document.createElement("div"); n.className = "notes"; n.textContent = t.notes; body.appendChild(n);
      }
      var meta = document.createElement("div"); meta.className = "meta";
      if (t.cat) { var tag = document.createElement("span"); tag.className = "tag"; tag.textContent = t.cat; meta.appendChild(tag); }
      var pri = document.createElement("span"); pri.textContent = t.pri + " priority"; meta.appendChild(pri);
      var d = dueLabel(t);
      if (d) { var ds = document.createElement("span"); ds.textContent = d.text; if (d.over) ds.className = "over"; meta.appendChild(ds); }
      body.appendChild(meta);

      var icons = document.createElement("div"); icons.className = "icons";
      var edit = document.createElement("button"); edit.textContent = "Edit"; edit.type = "button";
      edit.onclick = function () { startEdit(t); };
      var del = document.createElement("button"); del.textContent = "Delete"; del.type = "button";
      del.onclick = function () {
        lastDeleted = t;
        tasks = tasks.filter(function (x) { return x !== t; });
        if (editingId === t.id) stopEdit();
        save(); render();
      };
      icons.append(edit, del);

      li.append(cb, body, icons);
      list.appendChild(li);
    });
    renderStats();
  }

  // ---------- add / edit ----------
  function startEdit(t) {
    editingId = t.id;
    $("title").value = t.title; $("notes").value = t.notes; $("cat").value = t.cat;
    $("pri").value = t.pri; $("due").value = t.due;
    $("save").textContent = "Save changes"; $("cancel").hidden = false;
    $("title").focus(); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function stopEdit() {
    editingId = null; $("form").reset(); $("pri").value = "medium";
    $("save").textContent = "Add task"; $("cancel").hidden = true;
  }

  $("form").onsubmit = function (e) {
    e.preventDefault();
    var title = $("title").value.trim();
    if (!title) return;
    var data = {
      title: title, notes: $("notes").value.trim(), cat: $("cat").value.trim(),
      pri: $("pri").value, due: $("due").value
    };
    if (editingId) {
      tasks.forEach(function (t) { if (t.id === editingId) Object.assign(t, data); });
    } else {
      tasks.push(Object.assign({ id: uid(), done: false, created: Date.now() }, data));
    }
    stopEdit(); save(); render(); $("title").focus();
  };
  $("cancel").onclick = stopEdit;

  // ---------- controls ----------
  $("search").oninput = render;
  $("catFilter").onchange = render;
  $("sort").onchange = render;
  $("filters").onclick = function (e) {
    var f = e.target.getAttribute("data-f");
    if (!f) return;
    filter = f;
    Array.prototype.forEach.call($("filters").children, function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-f") === f);
    });
    render();
  };
  $("clear").onclick = function () {
    tasks = tasks.filter(function (t) { return !t.done; });
    save(); render();
  };
  $("undo").onclick = function () {
    if (lastDeleted) { tasks.push(lastDeleted); lastDeleted = null; save(); render(); }
  };

  // ---------- export / import ----------
  $("export").onclick = function () {
    var blob = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "tasks.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  };
  $("import").onclick = function () { $("file").click(); };
  $("file").onchange = function () {
    var f = $("file").files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var data = JSON.parse(r.result);
        if (!Array.isArray(data)) throw new Error("bad");
        data.forEach(function (t) {
          if (t && typeof t.title === "string") {
            tasks.push({
              id: uid(), title: t.title, notes: t.notes || "", cat: t.cat || "",
              pri: PRI[t.pri] !== undefined ? t.pri : "medium", due: t.due || "",
              done: !!t.done, created: t.created || Date.now()
            });
          }
        });
        save(); render();
      } catch (err) { alert("Could not read that file. Use a JSON file exported from this app."); }
      $("file").value = "";
    };
    r.readAsText(f);
  };

  // ---------- theme ----------
  function applyTheme(t) { document.documentElement.setAttribute("data-theme", t); }
  var theme = "light";
  try { theme = localStorage.getItem(THEME_KEY) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); } catch (e) {}
  applyTheme(theme);
  $("theme").onclick = function () {
    theme = theme === "dark" ? "light" : "dark";
    applyTheme(theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
  };

  load();
  render();
})();
