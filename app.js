(() => {
  const app = document.querySelector("#app");
  const toastRegion = document.querySelector("#toast-region");
  const configKey = "tuition-desk.supabase-config";
  const appearanceKey = "tuition-desk.appearance";
  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: "◫" },
    { id: "students", label: "Students", icon: "♙" },
    { id: "attendance", label: "Attendance", icon: "✓" },
    { id: "fees", label: "Fees & payments", icon: "¤" },
    { id: "subjects", label: "Subjects & rates", icon: "▦" },
  ];

  let supabaseClient = null;
  let currentUser = null;
  let currentPage = "dashboard";
  let attendanceDraft = {};
  let searchTerm = "";
  let busy = false;
  let enrollOnOpen = false;

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
  const money = (value) => new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
  const todayISO = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  };
  const monthISO = () => `${todayISO().slice(0, 7)}-01`;
  const nextMonthISO = (month) => {
    const [year, monthNumber] = month.slice(0, 7).split("-").map(Number);
    const next = new Date(year, monthNumber, 1);
    return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-01`;
  };
  const prettyDate = (date) => date ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    month: "short", day: "numeric", year: "numeric",
  }) : "—";
  const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();

  function showToast(message, type = "success") {
    const toast = document.createElement("div");
    toast.className = `toast${type === "error" ? " error" : ""}`;
    toast.textContent = message;
    toastRegion.append(toast);
    window.setTimeout(() => toast.remove(), 4800);
  }

  function setBusy(value) {
    busy = value;
    document.querySelectorAll("button[type='submit']").forEach((button) => {
      button.disabled = value;
    });
  }

  function showError(error, prefix = "Something went wrong") {
    const message = error?.message || String(error);
    showToast(`${prefix}: ${message}`, "error");
  }

  function readConfig() {
    try {
      return JSON.parse(localStorage.getItem(configKey) || "null");
    } catch (error) {
      showError(error, "Could not read saved Supabase settings");
      return null;
    }
  }

  function saveConfig(url, key) {
    const cleanUrl = url.trim().replace(/\/+$/, "");
    const cleanKey = key.trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cleanUrl)) {
      throw new Error("Enter the Project URL shown in Supabase API settings.");
    }
    if (!cleanKey || /service_role|secret/i.test(cleanKey)) {
      throw new Error("Use the publishable/anon key, never a secret or service_role key.");
    }
    localStorage.setItem(configKey, JSON.stringify({ url: cleanUrl, key: cleanKey }));
    return { url: cleanUrl, key: cleanKey };
  }

  function configureClient(config) {
    if (!window.supabase?.createClient) throw new Error("Supabase JS did not load. Check your internet connection and reload.");
    supabaseClient = window.supabase.createClient(config.url, config.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }

  function floatingDecor() {
    return `<div class="floating-decor" aria-hidden="true">
      <span class="float-object book-object">▤</span>
      <span class="float-object pencil-object">✎</span>
      <span class="float-object star-object">✦</span>
      <span class="float-object orbit-object"></span>
    </div>`;
  }

  function themeControl() {
    const activeTheme = document.documentElement.dataset.theme || "light";
    return `<div class="theme-control">
      <button class="lamp-button" type="button" data-action="toggle-theme-menu" aria-label="Choose website colors" aria-haspopup="true" aria-expanded="false">
        <svg class="lamp-icon" viewBox="0 0 48 48" aria-hidden="true">
          <path class="lamp-shade" d="M25 7h12l8 14H17z"></path>
          <path class="lamp-arm" d="m23 21-8 12m13-12 9 10"></path>
          <path class="lamp-base" d="M22 33h19M25 38h13"></path>
        </svg>
        <span>Appearance</span>
      </button>
      <div class="theme-popover" role="group" aria-label="Website color themes" hidden>
        <p>Website colors</p>
        <button class="theme-option" type="button" data-theme-choice="light" aria-pressed="${activeTheme === "light"}">
          <span><i class="theme-swatch light-swatch"></i>Warm light</span><span class="theme-check" aria-hidden="true">✓</span>
        </button>
        <button class="theme-option" type="button" data-theme-choice="dark" aria-pressed="${activeTheme === "dark"}">
          <span><i class="theme-swatch dark-swatch"></i>Midnight amber</span><span class="theme-check" aria-hidden="true">✓</span>
        </button>
        <button class="theme-option" type="button" data-theme-choice="blue" aria-pressed="${activeTheme === "blue"}">
          <span><i class="theme-swatch blue-swatch"></i>Electric blue</span><span class="theme-check" aria-hidden="true">✓</span>
        </button>
      </div>
    </div>`;
  }

  function closeThemeMenus() {
    app.querySelectorAll(".theme-control.open").forEach((control) => {
      control.classList.remove("open");
      control.querySelector(".theme-popover").hidden = true;
      control.querySelector(".lamp-button").setAttribute("aria-expanded", "false");
    });
  }

  function applyTheme(theme, persist = true) {
    const selected = theme === "dark" || theme === "blue" ? theme : "light";
    document.documentElement.dataset.theme = selected;
    app.querySelectorAll("[data-theme-choice]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.themeChoice === selected));
    });
    if (persist) {
      try {
        localStorage.setItem(appearanceKey, selected);
      } catch (error) {
        showError(error, "Could not save appearance preference");
      }
    }
  }

  app.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const toggle = target.closest("[data-action='toggle-theme-menu']");
    if (toggle) {
      const control = toggle.closest(".theme-control");
      const open = !control.classList.contains("open");
      closeThemeMenus();
      control.classList.toggle("open", open);
      control.querySelector(".theme-popover").hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      return;
    }
    const choice = target.closest("[data-theme-choice]");
    if (choice) {
      applyTheme(choice.dataset.themeChoice);
      closeThemeMenus();
    }
  });

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target && !target.closest(".theme-control")) closeThemeMenus();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeThemeMenus();
  });

  function renderWelcome() {
    app.innerHTML = `
      <div class="login-wrap">
        <aside class="welcome-panel">
          ${floatingDecor()}
          <div class="brand"><span class="brand-mark">T</span><span>Tuition Desk</span></div>
          <div class="welcome-copy">
            <h1>More time for teaching.</h1>
            <p>A calm, simple place to keep student enrollment, attendance, and monthly fee records together.</p>
          </div>
          <div class="welcome-foot">Your centre, thoughtfully organized.</div>
        </aside>
        <section class="login-panel">
          ${themeControl()}
          <form id="login-form" class="form-card">
            <h2>Welcome back</h2>
            <p class="intro">Sign in with the staff account you created in Supabase Authentication.</p>
            <label class="field"><span>Email address</span><input name="email" type="email" autocomplete="username" required></label>
            <label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
            <button class="btn btn-block" type="submit">Sign in</button>
            <p class="connection-note">Only accounts added to your Supabase <code>staff</code> table can read centre records.</p>
            <button class="btn ghost" type="button" data-action="edit-connection">Change database connection</button>
          </form>
        </section>
      </div>`;
    document.querySelector("#login-form").addEventListener("submit", login);
    document.querySelector("[data-action='edit-connection']").addEventListener("click", renderSetup);
  }

  function renderSetup() {
    const config = readConfig();
    app.innerHTML = `
      <div class="setup-wrap">
        <aside class="welcome-panel">
          ${floatingDecor()}
          <div class="brand"><span class="brand-mark">T</span><span>Tuition Desk</span></div>
          <div class="welcome-copy">
            <h1>Connect your centre.</h1>
            <p>Use your Supabase project's public API details. Student data stays protected by your database's staff-only policies.</p>
          </div>
          <div class="welcome-foot">Never enter a secret or service_role key here.</div>
        </aside>
        <section class="login-panel">
          ${themeControl()}
          <form id="config-form" class="form-card">
            <h2>Database connection</h2>
            <p class="intro">Find these in Supabase under Project Settings → API Keys (or API).</p>
            <label class="field"><span>Project URL</span><input name="url" type="url" placeholder="https://your-project.supabase.co" required value="${escapeHtml(config?.url || "")}"><small>Copy the Project URL from your Supabase API settings.</small></label>
            <label class="field"><span>Publishable key (or legacy anon key)</span><textarea name="key" autocomplete="off" placeholder="sb_publishable_..." required>${escapeHtml(config?.key || "")}</textarea><small>This key is designed for browser use. Do not use a secret or service_role key.</small></label>
            <button class="btn btn-block" type="submit">Save connection</button>
            <button class="btn ghost" type="button" data-action="clear-connection">Clear saved connection</button>
            <p class="connection-note">Connection details are stored in this browser only. You can update or clear them here.</p>
          </form>
        </section>
      </div>`;
    document.querySelector("#config-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      try {
        const saved = saveConfig(String(form.get("url") || ""), String(form.get("key") || ""));
        configureClient(saved);
        boot();
      } catch (error) {
        showError(error, "Could not save connection");
      }
    });
    document.querySelector("[data-action='clear-connection']").addEventListener("click", () => {
      localStorage.removeItem(configKey);
      renderSetup();
      showToast("Saved connection details cleared.");
    });
  }

  async function login(event) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    const { error } = await supabaseClient.auth.signInWithPassword({
      email: String(values.get("email") || "").trim(),
      password: String(values.get("password") || ""),
    });
    setBusy(false);
    if (error) showError(error, "Sign-in failed");
    else await boot();
  }

  async function boot() {
    const config = readConfig();
    if (!config) {
      renderSetup();
      return;
    }
    try {
      configureClient(config);
      const { data: { session }, error } = await supabaseClient.auth.getSession();
      if (error) throw error;
      if (!session) {
        renderWelcome();
        return;
      }
      currentUser = session.user;
      const { data: staffRecord, error: staffError } = await supabaseClient
        .from("staff").select("user_id").eq("user_id", currentUser.id).maybeSingle();
      if (staffError) throw staffError;
      if (!staffRecord) {
        await supabaseClient.auth.signOut();
        currentUser = null;
        app.innerHTML = `<section class="login-panel"><div class="form-card"><h2>Staff access needed</h2><p class="intro">Your login works, but this account is not listed in the centre's <code>public.staff</code> table. Add your Supabase Authentication user there, then sign in again.</p><button class="btn" data-action="back-to-login">Back to sign in</button></div></section>`;
        document.querySelector("[data-action='back-to-login']").addEventListener("click", renderWelcome);
        return;
      }
      renderShell();
      await loadPage();
    } catch (error) {
      app.innerHTML = `<section class="login-panel"><div class="form-card"><h2>Could not connect</h2><p class="intro">${escapeHtml(error.message || error)}</p><button class="btn" data-action="retry">Try again</button> <button class="btn secondary" data-action="edit">Connection settings</button></div></section>`;
      document.querySelector("[data-action='retry']").addEventListener("click", boot);
      document.querySelector("[data-action='edit']").addEventListener("click", renderSetup);
    }
  }

  function navMarkup(className = "") {
    return `<nav class="${className}" aria-label="Main navigation">${navItems.map((item) => `
      <button class="nav-link${currentPage === item.id ? " active" : ""}" type="button" data-page="${item.id}">
        <span class="nav-icon" aria-hidden="true">${item.icon}</span><span>${item.label}</span>
      </button>`).join("")}</nav>`;
  }

  function renderShell() {
    app.innerHTML = `
      <div class="app-layout">
        <aside class="sidebar">
          <div class="brand"><span class="brand-mark small">T</span><span>Tuition Desk</span></div>
          <div class="nav-label">Workspace</div>
          ${navMarkup("nav-list")}
          <div class="sidebar-bottom">
            <div class="staff-chip"><span class="avatar">${escapeHtml(initials(currentUser?.email))}</span><span class="staff-email" title="${escapeHtml(currentUser?.email)}">${escapeHtml(currentUser?.email)}</span></div>
            <button class="btn secondary" type="button" data-action="sign-out">Sign out</button>
          </div>
        </aside>
        <section class="main-area">
          <header class="topbar">
            <div class="workspace-decor" aria-hidden="true">
              <span class="workspace-book">▤</span>
              <span class="workspace-pencil">✎</span>
              <span class="workspace-sparkle">✦</span>
            </div>
            <div class="brand mobile-brand"><span class="brand-mark small">T</span><span>Tuition Desk</span></div>
            <span class="topbar-title">Centre management</span>
            <div class="topbar-tools">
              <span class="topbar-date">${new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</span>
              ${themeControl()}
              <button class="btn secondary topbar-action" type="button" data-action="sign-out">Sign out</button>
            </div>
          </header>
          <main class="content" id="page-content"><div class="empty-state">Loading your centre records…</div></main>
        </section>
        ${navMarkup("mobile-nav")}
      </div>`;
    app.querySelectorAll("[data-page]").forEach((button) => button.addEventListener("click", async () => {
      currentPage = button.dataset.page;
      searchTerm = "";
      renderShell();
      await loadPage();
    }));
    app.querySelectorAll("[data-action='sign-out']").forEach((button) => button.addEventListener("click", async () => {
      const { error } = await supabaseClient.auth.signOut();
      if (error) showError(error, "Could not sign out");
      else {
        currentUser = null;
        renderWelcome();
      }
    }));
  }

  async function loadPage() {
    const target = document.querySelector("#page-content");
    target.innerHTML = `<div class="empty-state">Loading your centre records…</div>`;
    try {
      if (currentPage === "dashboard") await renderDashboard(target);
      if (currentPage === "students") await renderStudents(target);
      if (currentPage === "attendance") await renderAttendance(target);
      if (currentPage === "fees") await renderFees(target);
      if (currentPage === "subjects") await renderSubjects(target);
    } catch (error) {
      target.innerHTML = `<div class="alert error">Could not load this page: ${escapeHtml(error.message || error)}. Check the Supabase connection and table policies, then try again.</div><button class="btn secondary" data-action="reload-page">Retry</button>`;
      target.querySelector("[data-action='reload-page']").addEventListener("click", loadPage);
    }
  }

  async function getStudents(activeOnly = false) {
    let query = supabaseClient.from("students").select("id, student_name, father_name, guardian_phone, grade, school_name, enrolled_on, is_active").order("student_name");
    if (activeOnly) query = query.eq("is_active", true);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async function getStudentSubjects(activeOnly = false) {
    let query = supabaseClient.from("student_subjects").select("student_id, subject_id, monthly_fee, is_active, subjects(subject_name)");
    if (activeOnly) query = query.eq("is_active", true);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async function getSubjects() {
    const { data, error } = await supabaseClient.from("subjects").select("id, subject_name").order("subject_name");
    if (error) throw error;
    return data || [];
  }

  async function getPayments(fromMonth = null, toMonth = null) {
    let query = supabaseClient.from("fee_payments")
      .select("id, student_id, billing_month, amount, paid_on, payment_method, notes, students(student_name)")
      .order("paid_on", { ascending: false });
    if (fromMonth) query = query.gte("billing_month", fromMonth);
    if (toMonth) query = query.lt("billing_month", toMonth);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  function pageHeader(title, description, action = "") {
    return `<div class="page-heading"><div><h1>${title}</h1><p>${description}</p></div>${action ? `<div class="heading-actions">${action}</div>` : ""}</div>`;
  }

  async function renderDashboard(target) {
    const month = monthISO();
    const nextMonth = nextMonthISO(month);
    const [students, memberships, payments, attendance] = await Promise.all([
      getStudents(true),
      getStudentSubjects(true),
      getPayments(month, nextMonth),
      supabaseClient.from("attendance").select("student_id, status").eq("attendance_date", todayISO()),
    ]);
    if (attendance.error) throw attendance.error;
    const expected = memberships.reduce((sum, item) => sum + Number(item.monthly_fee || 0), 0);
    const received = payments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const activeIds = new Set(students.map((student) => student.id));
    const expectedByStudent = {};
    memberships.forEach((item) => { expectedByStudent[item.student_id] = (expectedByStudent[item.student_id] || 0) + Number(item.monthly_fee || 0); });
    const paidByStudent = {};
    payments.forEach((item) => { paidByStudent[item.student_id] = (paidByStudent[item.student_id] || 0) + Number(item.amount || 0); });
    const outstanding = Array.from(activeIds).reduce((sum, id) => sum + Math.max(0, (expectedByStudent[id] || 0) - (paidByStudent[id] || 0)), 0);
    const present = (attendance.data || []).filter((item) => item.status === "present").length;
    const absent = (attendance.data || []).filter((item) => item.status === "absent").length;
    const marked = present + absent;
    const attendancePct = marked ? Math.round((present / marked) * 100) : 0;
    const recent = payments.slice(0, 5);
    target.innerHTML = `
      ${pageHeader("Good ${getGreeting()},", "Here’s how your tuition centre is doing today.", `<button class="btn" type="button" data-action="new-student">＋ Enroll student</button>`)}
      <section class="stats-grid">
        ${statCard("Active students", students.length, "Currently enrolled", "♙")}
        ${statCard("Monthly fees expected", money(expected), `Based on ${memberships.length} active subject enrollments`, "¤")}
        ${statCard("Received this month", money(received), `${payments.length} payment${payments.length === 1 ? "" : "s"} recorded`, "↗")}
        ${statCard("Fees outstanding", money(outstanding), "Outstanding balances across active students", "◷")}
      </section>
      <section class="dashboard-grid">
        <article class="panel">
          <div class="panel-head"><div><h2>Recent payments</h2><p>Latest fee entries for this month</p></div><button class="btn ghost" type="button" data-page="fees">View all →</button></div>
          <div class="panel-content">${recent.length ? `<div class="recent-list">${recent.map((payment) => `<div class="recent-row"><div><div class="recent-name">${escapeHtml(payment.students?.student_name || "Student")}</div><div class="recent-detail">${prettyDate(payment.paid_on)} · ${prettyDate(payment.billing_month).slice(0, 8)}</div></div><span class="amount">${money(payment.amount)}</span></div>`).join("")}</div>` : `<div class="empty-state">No payments recorded for this month yet.</div>`}</div>
        </article>
        <article class="panel">
          <div class="panel-head"><div><h2>Today’s attendance</h2><p>${prettyDate(todayISO())}</p></div><button class="btn ghost" type="button" data-page="attendance">Take attendance →</button></div>
          <div class="panel-content">${marked ? `<div class="attendance-overview"><div class="ring" style="--progress:${attendancePct}%"><div class="ring-inner"><strong>${attendancePct}%</strong><span>present</span></div></div><div class="attendance-legend"><div class="legend-line"><span><i class="legend-dot"></i>Present</span><strong>${present}</strong></div><div class="legend-line"><span><i class="legend-dot absent"></i>Absent</span><strong>${absent}</strong></div><div class="legend-line"><span>Not marked</span><strong>${Math.max(0, students.length - marked)}</strong></div></div></div>` : `<div class="empty-state">No attendance recorded today.<br><button class="btn secondary" type="button" data-page="attendance">Mark attendance</button></div>`}</div>
        </article>
      </section>`;
    target.querySelector("[data-action='new-student']").addEventListener("click", () => navigate("students", true));
    target.querySelectorAll("[data-page]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.page)));
  }

  function getGreeting() {
    const hour = new Date().getHours();
    return hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  }

  function statCard(label, value, caption, icon) {
    return `<article class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-caption">${caption}</div></article>`;
  }

  function navigate(page, openEnrollment = false) {
    currentPage = page;
    searchTerm = "";
    enrollOnOpen = openEnrollment;
    renderShell();
    loadPage();
  }

  async function renderStudents(target) {
    const [students, memberships, subjects] = await Promise.all([
      getStudents(), getStudentSubjects(), getSubjects(),
    ]);
    const activeMemberships = memberships.filter((item) => item.is_active);
    const filtered = students.filter((student) => {
      const searchable = `${student.student_name} ${student.father_name || ""} ${student.guardian_phone || ""} ${student.grade} ${student.school_name || ""}`.toLowerCase();
      return searchable.includes(searchTerm.toLowerCase());
    });
    const renderRows = (items) => items.length ? items.map((student) => {
      const own = activeMemberships.filter((item) => item.student_id === student.id);
      const names = own.map((item) => item.subjects?.subject_name).filter(Boolean).join(", ");
      return `<tr><td><div class="student-cell"><span class="student-initial">${escapeHtml(initials(student.student_name))}</span><div><strong>${escapeHtml(student.student_name)}</strong><div class="recent-detail">${escapeHtml(student.father_name || "Father name not added")}</div></div></div></td><td>${escapeHtml(student.grade)}</td><td>${escapeHtml(names || "No subjects added")}</td><td>${escapeHtml(student.guardian_phone || "—")}</td><td>${prettyDate(student.enrolled_on)}</td><td><span class="badge${student.is_active ? "" : " inactive"}">${student.is_active ? "Active" : "Inactive"}</span></td></tr>`;
    }).join("") : `<tr><td colspan="6" class="table-empty">${students.length ? "No students match this search." : "No students enrolled yet. Add your first student to get started."}</td></tr>`;
    target.innerHTML = `
      ${pageHeader("Students", "Manage enrollments and subject selections.", `<button class="btn" type="button" data-action="add-student">＋ Enroll student</button>`)}
      <section class="table-card">
        <div class="table-head"><h2>Student directory <span class="subtle">(${students.length})</span></h2><div class="table-tools"><input class="search-input" type="search" placeholder="Search students…" value="${escapeHtml(searchTerm)}" aria-label="Search students"></div></div>
        <div class="table-scroll"><table><thead><tr><th>Student</th><th>Grade</th><th>Subjects</th><th>Guardian phone</th><th>Enrolled</th><th>Status</th></tr></thead>
        <tbody>${renderRows(filtered)}</tbody></table></div>
      </section>
      <div id="student-modal-root"></div>`;
    target.querySelector("[data-action='add-student']").addEventListener("click", () => {
      openStudentForm(target, subjects).catch((error) => showError(error, "Could not open enrollment"));
    });
    target.querySelector(".search-input").addEventListener("input", (event) => {
      searchTerm = event.target.value;
      target.querySelector("tbody").innerHTML = renderRows(students.filter((student) => {
        const searchable = `${student.student_name} ${student.father_name || ""} ${student.guardian_phone || ""} ${student.grade} ${student.school_name || ""}`.toLowerCase();
        return searchable.includes(searchTerm.toLowerCase());
      }));
    });
    if (enrollOnOpen) {
      enrollOnOpen = false;
      openStudentForm(target, subjects).catch((error) => showError(error, "Could not open enrollment"));
    }
  }

  async function openStudentForm(target, subjects) {
    if (!subjects.length) {
      showToast("Add at least one subject in Subjects & rates before enrolling students.", "error");
      return;
    }
    const root = target.querySelector("#student-modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="student-form-title">
          <div class="modal-heading"><div><h2 id="student-form-title">Enroll a student</h2><p>Add student details and select their subjects.</p></div><button class="icon-close" type="button" aria-label="Close">×</button></div>
          <form id="student-form">
            <div class="form-grid">
              <label class="field"><span>Student full name *</span><input name="student_name" required maxlength="120"></label>
              <label class="field"><span>Father’s name</span><input name="father_name" maxlength="120"></label>
              <label class="field"><span>Guardian phone</span><input name="guardian_phone" type="tel" maxlength="40"></label>
              <label class="field"><span>Class / grade *</span><input name="grade" required maxlength="80" placeholder="e.g. Grade 8"></label>
              <label class="field"><span>School name</span><input name="school_name" maxlength="160"></label>
              <label class="field"><span>Enrollment date *</span><input name="enrolled_on" type="date" value="${todayISO()}" required></label>
              <div class="field full"><span class="field-label">Subjects and monthly fee</span><span class="helper">Select one or more. Suggested rates use the class rates you have entered; edit per student if needed.</span><div class="subject-choices">${subjects.map((subject) => `<label class="subject-choice"><input type="checkbox" name="subject_id" value="${escapeHtml(subject.id)}"><span class="subject-choice-name">${escapeHtml(subject.subject_name)}</span><input type="number" min="0" step="0.01" name="fee_${escapeHtml(subject.id)}" placeholder="Monthly fee" aria-label="${escapeHtml(subject.subject_name)} monthly fee"></label>`).join("")}</div></div>
            </div>
            <div class="form-actions"><button class="btn secondary" type="button" data-action="cancel">Cancel</button><button class="btn" type="submit">Save enrollment</button></div>
          </form>
        </section>
      </div>`;
    root.querySelector(".icon-close").addEventListener("click", () => { root.innerHTML = ""; });
    root.querySelector("[data-action='cancel']").addEventListener("click", () => { root.innerHTML = ""; });
    const form = root.querySelector("#student-form");
    const gradeInput = form.elements.grade;
    const rateMap = await getClassRates();
    const updateSuggestions = () => {
      const grade = gradeInput.value.trim().toLowerCase();
      subjects.forEach((subject) => {
        const feeInput = form.elements[`fee_${subject.id}`];
        const match = rateMap.find((rate) => rate.subject_id === subject.id && rate.grade.toLowerCase() === grade);
        if (match && !feeInput.value) feeInput.placeholder = `Suggested ${money(match.monthly_fee)}`;
      });
    };
    gradeInput.addEventListener("input", updateSuggestions);
    form.querySelectorAll("input[name='subject_id']").forEach((checkbox) => checkbox.addEventListener("change", updateSuggestions));
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const data = new FormData(form);
      const selectedIds = data.getAll("subject_id").map(String);
      if (!selectedIds.length) {
        showToast("Select at least one subject for this student.", "error");
        return;
      }
      const membershipsToSave = selectedIds.map((subjectId) => {
        const rawFee = String(data.get(`fee_${subjectId}`) || "").trim();
        const placeholder = form.elements[`fee_${subjectId}`].placeholder;
        const suggested = placeholder.startsWith("Suggested ") ? Number(placeholder.replace(/[^\d.]/g, "")) : NaN;
        const fee = rawFee ? Number(rawFee) : suggested;
        return { student_id: "", subject_id: subjectId, monthly_fee: fee, joined_on: String(data.get("enrolled_on") || todayISO()), is_active: true };
      });
      if (membershipsToSave.some((item) => !Number.isFinite(item.monthly_fee) || item.monthly_fee < 0)) {
        showToast("Enter a monthly fee for each selected subject, or set a class rate under Subjects & rates.", "error");
        return;
      }
      setBusy(true);
      const { data: student, error } = await supabaseClient.from("students").insert({
        student_name: String(data.get("student_name") || "").trim(),
        father_name: String(data.get("father_name") || "").trim() || null,
        guardian_phone: String(data.get("guardian_phone") || "").trim() || null,
        grade: String(data.get("grade") || "").trim(),
        school_name: String(data.get("school_name") || "").trim() || null,
        enrolled_on: String(data.get("enrolled_on") || todayISO()),
      }).select("id").single();
      if (error) {
        setBusy(false);
        showError(error, "Could not save student");
        return;
      }
      const { error: subjectError } = await supabaseClient.from("student_subjects").insert(
        membershipsToSave.map((membership) => ({ ...membership, student_id: student.id })),
      );
      setBusy(false);
      if (subjectError) {
        showToast(`Student was saved, but subjects were not: ${subjectError.message}. Open enrollment again to add the subjects.`, "error");
      } else {
        showToast("Student enrolled successfully.");
      }
      await loadPage();
    });
  }

  async function getClassRates() {
    const { data, error } = await supabaseClient.from("class_subject_fees").select("grade, subject_id, monthly_fee");
    if (error) throw error;
    return data || [];
  }

  async function renderAttendance(target) {
    const date = attendanceDraft.date || todayISO();
    const [students, { data: records, error }] = await Promise.all([
      getStudents(true),
      supabaseClient.from("attendance").select("student_id, status").eq("attendance_date", date),
    ]);
    if (error) throw error;
    const saved = Object.fromEntries((records || []).map((item) => [item.student_id, item.status]));
    target.innerHTML = `
      ${pageHeader("Attendance", "Mark and review daily student attendance.")}
      <div class="split-layout">
        <section class="form-panel">
          <h2>Take attendance</h2><p class="form-intro">Choose a date, mark students present or absent, and save. Unmarked students are left unchanged.</p>
          <label class="field"><span>Attendance date</span><input id="attendance-date" type="date" value="${escapeHtml(date)}"></label>
          <div class="attendance-list">${students.length ? students.map((student) => {
            const status = attendanceDraft[student.id] || saved[student.id] || "";
            return `<div class="attendance-row" data-student="${escapeHtml(student.id)}"><div><strong>${escapeHtml(student.student_name)}</strong><div class="recent-detail">${escapeHtml(student.grade)}</div></div><div class="attendance-controls"><button type="button" data-status="present" class="${status === "present" ? "selected-present" : ""}">Present</button><button type="button" data-status="absent" class="${status === "absent" ? "selected-absent" : ""}">Absent</button></div></div>`;
          }).join("") : `<div class="empty-state">Enroll students before taking attendance.</div>`}</div>
          <div class="form-actions"><button class="btn" type="button" data-action="save-attendance"${students.length ? "" : " disabled"}>Save attendance</button></div>
        </section>
        <section class="table-card">
          <div class="table-head"><div><h2>Attendance summary</h2><p class="subtle" style="margin:5px 0 0;font-size:11px">Records saved for the selected date</p></div></div>
          <div class="panel-content"><div class="attendance-summary">${students.map((student) => {
            const status = saved[student.id];
            return `<div class="recent-row"><div><div class="recent-name">${escapeHtml(student.student_name)}</div><div class="recent-detail">${escapeHtml(student.grade)}</div></div>${status ? `<span class="badge${status === "absent" ? " absent" : ""}">${status}</span>` : `<span class="subtle">Not marked</span>`}</div>`;
          }).join("") || `<div class="empty-state">No active students.</div>`}</div></div>
        </section>
      </div>`;
    target.querySelector("#attendance-date").addEventListener("change", async (event) => {
      attendanceDraft = { date: event.target.value };
      await loadPage();
    });
    target.querySelectorAll(".attendance-row button").forEach((button) => button.addEventListener("click", () => {
      const studentId = button.closest(".attendance-row").dataset.student;
      attendanceDraft[studentId] = button.dataset.status;
      button.closest(".attendance-controls").querySelectorAll("button").forEach((choice) => {
        choice.classList.toggle("selected-present", choice.dataset.status === "present" && choice.dataset.status === button.dataset.status);
        choice.classList.toggle("selected-absent", choice.dataset.status === "absent" && choice.dataset.status === button.dataset.status);
      });
    }));
    target.querySelector("[data-action='save-attendance']").addEventListener("click", async () => {
      const dateValue = document.querySelector("#attendance-date").value;
      const entries = students.filter((student) => attendanceDraft[student.id]).map((student) => ({
        student_id: student.id, attendance_date: dateValue, status: attendanceDraft[student.id],
      }));
      if (!entries.length) {
        showToast("Mark at least one student before saving.", "error");
        return;
      }
      setBusy(true);
      const { error: saveError } = await supabaseClient.from("attendance").upsert(entries, { onConflict: "student_id,attendance_date" });
      setBusy(false);
      if (saveError) {
        showError(saveError, "Could not save attendance");
        return;
      }
      attendanceDraft = { date: dateValue };
      showToast(`Attendance saved for ${entries.length} student${entries.length === 1 ? "" : "s"}.`);
      await loadPage();
    });
  }

  async function renderFees(target) {
    const students = await getStudents();
    const month = attendanceDraft.feeMonth || monthISO();
    const monthDate = new Date(`${month}T00:00:00`);
    const nextMonth = nextMonthISO(month);
    const [memberships, payments] = await Promise.all([
      getStudentSubjects(true),
      getPayments(month, nextMonth),
    ]);
    const activeStudents = students.filter((student) => student.is_active);
    const expectedByStudent = Object.fromEntries(activeStudents.map((student) => [student.id, 0]));
    memberships.forEach((membership) => {
      expectedByStudent[membership.student_id] = (expectedByStudent[membership.student_id] || 0) + Number(membership.monthly_fee || 0);
    });
    const paidByStudent = {};
    payments.forEach((payment) => { paidByStudent[payment.student_id] = (paidByStudent[payment.student_id] || 0) + Number(payment.amount || 0); });
    const expected = Object.values(expectedByStudent).reduce((sum, value) => sum + value, 0);
    const received = payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const outstanding = activeStudents.reduce((sum, student) => sum + Math.max(0, (expectedByStudent[student.id] || 0) - (paidByStudent[student.id] || 0)), 0);
    target.innerHTML = `
      ${pageHeader("Fees & payments", "Track monthly fees and record every payment.")}
      <label class="field" style="max-width:220px"><span>Billing month</span><input id="billing-month" type="month" value="${escapeHtml(month.slice(0, 7))}"></label>
      <section class="payment-summary">
        <div class="mini-stat"><span>Expected this month</span><strong>${money(expected)}</strong></div>
        <div class="mini-stat"><span>Received this month</span><strong>${money(received)}</strong></div>
        <div class="mini-stat"><span>Outstanding</span><strong>${money(outstanding)}</strong></div>
      </section>
      <div class="split-layout">
        <section class="form-panel">
          <h2>Record a payment</h2><p class="form-intro">Payments can be partial. Select the month this payment is for.</p>
          <form id="payment-form">
            <label class="field"><span>Student *</span><select name="student_id" required><option value="">Choose student</option>${activeStudents.map((student) => `<option value="${escapeHtml(student.id)}">${escapeHtml(student.student_name)} · ${escapeHtml(student.grade)}</option>`).join("")}</select></label>
            <div class="form-grid">
              <label class="field"><span>Amount *</span><input name="amount" type="number" min="0.01" step="0.01" required></label>
              <label class="field"><span>Payment date *</span><input name="paid_on" type="date" value="${todayISO()}" required></label>
              <label class="field"><span>For month *</span><input name="billing_month" type="month" value="${escapeHtml(month.slice(0, 7))}" required></label>
              <label class="field"><span>Method</span><select name="payment_method"><option value="">Not specified</option><option>Cash</option><option>Bank transfer</option><option>Mobile payment</option><option>Card</option><option>Other</option></select></label>
              <label class="field full"><span>Note (optional)</span><input name="notes" maxlength="300" placeholder="Receipt number or short note"></label>
            </div>
            <div class="form-actions"><button class="btn" type="submit"${activeStudents.length ? "" : " disabled"}>Save payment</button></div>
          </form>
        </section>
        <section class="table-card">
          <div class="table-head"><h2>Student balances</h2></div>
          <div class="table-scroll"><table><thead><tr><th>Student</th><th>Expected</th><th>Paid</th><th>Balance</th></tr></thead><tbody>${activeStudents.map((student) => {
            const studentExpected = expectedByStudent[student.id] || 0;
            const studentPaid = paidByStudent[student.id] || 0;
            return `<tr><td><strong>${escapeHtml(student.student_name)}</strong><div class="recent-detail">${escapeHtml(student.grade)}</div></td><td>${money(studentExpected)}</td><td>${money(studentPaid)}</td><td><strong>${money(Math.max(0, studentExpected - studentPaid))}</strong></td></tr>`;
          }).join("") || `<tr><td colspan="4" class="table-empty">Enroll students to see monthly balances.</td></tr>`}</tbody></table></div>
        </section>
      </div>
      <section class="table-card" style="margin-top:16px">
        <div class="table-head"><h2>Payment history <span class="subtle">(${payments.length})</span></h2></div>
        <div class="table-scroll"><table><thead><tr><th>Student</th><th>Paid on</th><th>For month</th><th>Method</th><th>Amount</th><th>Note</th></tr></thead><tbody>${payments.map((payment) => `<tr><td><strong>${escapeHtml(payment.students?.student_name || "Student")}</strong></td><td>${prettyDate(payment.paid_on)}</td><td>${new Date(`${payment.billing_month}T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</td><td>${escapeHtml(payment.payment_method || "—")}</td><td><strong>${money(payment.amount)}</strong></td><td>${escapeHtml(payment.notes || "—")}</td></tr>`).join("") || `<tr><td colspan="6" class="table-empty">No payments recorded for this month.</td></tr>`}</tbody></table></div>
      </section>`;
    target.querySelector("#billing-month").addEventListener("change", (event) => {
      attendanceDraft.feeMonth = `${event.target.value}-01`;
      renderFees(target).catch((error) => showError(error, "Could not load fees"));
    });
    target.querySelector("#payment-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const values = new FormData(event.currentTarget);
      setBusy(true);
      const { error: insertError } = await supabaseClient.from("fee_payments").insert({
        student_id: String(values.get("student_id")),
        amount: Number(values.get("amount")),
        paid_on: String(values.get("paid_on")),
        billing_month: `${String(values.get("billing_month"))}-01`,
        payment_method: String(values.get("payment_method") || "") || null,
        notes: String(values.get("notes") || "").trim() || null,
      });
      setBusy(false);
      if (insertError) {
        showError(insertError, "Could not record payment");
        return;
      }
      showToast("Payment recorded.");
      await loadPage();
    });
  }

  async function renderSubjects(target) {
    const [subjects, rates] = await Promise.all([getSubjects(), getClassRates()]);
    target.innerHTML = `
      ${pageHeader("Subjects & rates", "Set up subjects and their standard monthly rates by grade.")}
      <div class="split-layout">
        <section class="form-panel">
          <h2>Add a subject</h2><p class="form-intro">Create each subject once, then add a monthly rate for each class or grade.</p>
          <form id="subject-form">
            <label class="field"><span>Subject name *</span><input name="subject_name" maxlength="100" placeholder="e.g. Mathematics" required></label>
            <div class="form-actions"><button class="btn" type="submit">Add subject</button></div>
          </form>
          <hr class="rule">
          <h2>Set a class rate</h2>
          <form id="rate-form">
            <label class="field"><span>Class / grade *</span><input name="grade" maxlength="80" placeholder="Use the same grade name as enrollment" required></label>
            <label class="field"><span>Subject *</span><select name="subject_id" required><option value="">Choose subject</option>${subjects.map((subject) => `<option value="${escapeHtml(subject.id)}">${escapeHtml(subject.subject_name)}</option>`).join("")}</select></label>
            <label class="field"><span>Monthly fee *</span><input name="monthly_fee" type="number" min="0" step="0.01" required></label>
            <button class="btn" type="submit"${subjects.length ? "" : " disabled"}>Save class rate</button>
          </form>
        </section>
        <section class="table-card">
          <div class="table-head"><h2>Current class rates</h2></div>
          <div class="table-scroll"><table><thead><tr><th>Grade</th><th>Subject</th><th>Monthly fee</th></tr></thead><tbody>${rates.map((rate) => {
            const subject = subjects.find((item) => item.id === rate.subject_id);
            return `<tr><td><strong>${escapeHtml(rate.grade)}</strong></td><td>${escapeHtml(subject?.subject_name || "Subject")}</td><td>${money(rate.monthly_fee)}</td></tr>`;
          }).join("") || `<tr><td colspan="3" class="table-empty">No class rates added yet.</td></tr>`}</tbody></table></div>
          <div class="table-head"><h2>Subjects</h2></div>
          <div class="panel-content">${subjects.length ? `<div class="recent-list">${subjects.map((subject) => `<div class="recent-row"><span class="recent-name">${escapeHtml(subject.subject_name)}</span><span class="subtle">${rates.filter((rate) => rate.subject_id === subject.id).length} class rate${rates.filter((rate) => rate.subject_id === subject.id).length === 1 ? "" : "s"}</span></div>`).join("")}</div>` : `<div class="empty-state">No subjects created yet.</div>`}</div>
        </section>
      </div>`;
    target.querySelector("#subject-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const value = new FormData(event.currentTarget);
      setBusy(true);
      const { error } = await supabaseClient.from("subjects").insert({ subject_name: String(value.get("subject_name") || "").trim() });
      setBusy(false);
      if (error) {
        showError(error, "Could not add subject");
        return;
      }
      showToast("Subject added.");
      await loadPage();
    });
    target.querySelector("#rate-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const value = new FormData(event.currentTarget);
      setBusy(true);
      const { error } = await supabaseClient.from("class_subject_fees").upsert({
        grade: String(value.get("grade") || "").trim(),
        subject_id: String(value.get("subject_id")),
        monthly_fee: Number(value.get("monthly_fee")),
      }, { onConflict: "grade,subject_id" });
      setBusy(false);
      if (error) {
        showError(error, "Could not save class rate");
        return;
      }
      showToast("Class rate saved.");
      await loadPage();
    });
  }

  const style = document.createElement("style");
  style.textContent = `
    .modal-backdrop { position: fixed; z-index: 15; inset: 0; display: grid; place-items: center; overflow-y: auto; padding: 22px; background: rgba(19,34,27,.42); }
    .modal-card { width: min(100%, 700px); max-height: min(92vh, 850px); overflow-y: auto; border: 1px solid var(--line); border-radius: 15px; padding: 23px; background: white; box-shadow: 0 18px 60px rgba(20,35,27,.22); }
    .modal-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:20px; }
    .modal-heading h2 { margin:0 0 5px; font-size:20px; letter-spacing:-.03em; }
    .modal-heading p { margin:0; color:var(--muted); font-size:12px; }
    .icon-close { width:32px; height:32px; border:0; border-radius:8px; color:var(--muted); background:#f3f5f3; font-size:22px; }
    .rule { margin:23px 0; border:0; border-top:1px solid var(--line); }
    @media(max-width:520px) { .modal-backdrop { padding:0; place-items:end center; } .modal-card { max-height:95vh; border-radius:16px 16px 0 0; padding:19px; } }
  `;
  document.head.append(style);

  try {
    const savedAppearance = localStorage.getItem(appearanceKey);
    applyTheme(savedAppearance === "dark" || savedAppearance === "blue" ? savedAppearance : "light", false);
  } catch (error) {
    applyTheme("light", false);
    showError(error, "Could not load appearance preference");
  }
  boot();
})();
