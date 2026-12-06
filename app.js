(() => {
  const app = document.querySelector("#app");
  const toastRegion = document.querySelector("#toast-region");
  const supabaseConfig = {
    url: "https://ameavqpzpqvowypadzuw.supabase.co",
    key: "sb_publishable_TNhZ_7EC0d5hZ6nJ2DEGDQ_qRGZdaHA",
  };
  const appearanceKey = "tuition-desk.appearance";
  const navIcons = {
    students: `<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>`,
    staff: `<svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"></path><circle cx="12" cy="10" r="2.5"></circle><path d="M8.5 16c.8-1.4 2.1-2 3.5-2s2.7.6 3.5 2"></path></svg>`,
    subjects: `<svg viewBox="0 0 24 24"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"></path></svg>`,
    student_subject: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><path d="M14 17.5h7M17.5 14v7"></path></svg>`,
    attendance: `<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="3"></rect><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"></path></svg>`,
    "class-subject_fees": `<svg viewBox="0 0 24 24"><path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z"></path><circle cx="7" cy="7" r="1.5"></circle></svg>`,
    fee_payment: `<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2.5"></rect><path d="M2 10h20M6 15h4"></path></svg>`,
    assessments: `<svg viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 0 0-2 2v16h18V5a2 2 0 0 0-2-2h-3"></path><path d="M8 3a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2 2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2ZM7 13l3 3 7-7"></path></svg>`,
    announcements: `<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"></path></svg>`,
  };
  const navItems = [
    { id: "students", label: "Students" },
    { id: "staff", label: "Staff" },
    { id: "subjects", label: "Subjects" },
    { id: "student_subject", label: "Student Subject" },
    { id: "attendance", label: "Attendance" },
    { id: "class-subject_fees", label: "Class-Subject Fees" },
    { id: "fee_payment", label: "Fee Payment" },
    { id: "assessments", label: "Grades" },
    { id: "announcements", label: "Announcements" },
  ];

  let supabaseClient = null;
  let currentUser = null;
  let currentPage = "students";
  let attendanceDraft = {};
  let searchTerm = "";
  let gradeFilter = "";
  let subjectFilter = "";
  let statusFilter = "";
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
  const normalizeCnic = (value) => String(value || "").replace(/[- ]/g, "");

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

  function configureClient() {
    if (!window.supabase?.createClient) throw new Error("Supabase JS did not load. Check your internet connection and reload.");
    supabaseClient = window.supabase.createClient(supabaseConfig.url, supabaseConfig.key, {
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

  function renderWelcome(mode = "login", notice = "") {
    const signingUp = mode === "signup";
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
          <div class="auth-stage">
            <div class="auth-decor" aria-hidden="true">
              <span class="auth-shape sphere-1"></span>
              <span class="auth-shape sphere-2"></span>
              <span class="auth-shape sphere-3"></span>
              <span class="auth-shape sphere-4"></span>
              <span class="auth-shape sphere-5"></span>
            </div>
            <form id="auth-form" class="form-card ${signingUp ? "signup-card" : "login-card"}">
              <h2>${signingUp ? "Create your account" : "Welcome back"}</h2>
              <p class="intro">${signingUp ? "Create a parent or guardian account. Use the same CNIC given to the centre so your linked children can be found." : "Sign in with your approved staff or parent account."}</p>
              <label class="field"><span>Email address</span><input name="email" type="email" autocomplete="username" required></label>
              ${signingUp ? `<label class="field"><span>Parent / guardian CNIC *</span><input name="guardian_cnic" type="text" inputmode="numeric" autocomplete="off" placeholder="13 digits, with or without dashes" pattern="[0-9 -]{13,16}" maxlength="16" required><small>It is used only for matching your family account. CNICs are handled by the database and must not be exposed in family records.</small></label>` : ""}
              <label class="field"><span>Password</span><span class="password-field"><input name="password" type="password" autocomplete="${signingUp ? "new-password" : "current-password"}" required><button class="password-toggle" type="button" data-action="toggle-password" aria-label="Show password" aria-pressed="false"><svg class="eye-open" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z"></path><circle cx="12" cy="12" r="3"></circle></svg><svg class="eye-closed" viewBox="0 0 24 24" aria-hidden="true" hidden><path d="M3 3l18 18"></path><path d="M10.6 5.7A10.7 10.7 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a18.2 18.2 0 0 1-4.1 4.8"></path><path d="M6.6 6.6A18 18 0 0 0 2 12s3.8 6.5 10 6.5a10.4 10.4 0 0 0 5.4-1.5"></path><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"></path></svg></button></span></label>
              <button class="btn btn-block" type="submit">${signingUp ? "Create parent account" : "Sign in"}</button>
              <p class="connection-note">${signingUp ? "You may need to confirm your email. A CNIC match will link all matching children; staff can link records if the CNIC does not match." : "Staff accounts can manage the centre. Parent accounts only see linked children."}</p>
              ${notice ? `<p class="connection-note" role="status">${escapeHtml(notice)}</p>` : ""}
              <button class="btn ghost" type="button" data-action="switch-auth" data-mode="${signingUp ? "login" : "signup"}">${signingUp ? "Back to sign in" : "Parent/guardian sign up"}</button>
            </form>
          </div>
        </section>
      </div>`;
    document.querySelector("#auth-form").addEventListener("submit", signingUp ? register : login);
    const passwordInput = document.querySelector("#auth-form input[name='password']");
    const passwordToggle = document.querySelector("[data-action='toggle-password']");
    passwordToggle.addEventListener("click", () => {
      const reveal = passwordInput.type === "password";
      passwordInput.type = reveal ? "text" : "password";
      passwordToggle.setAttribute("aria-pressed", String(reveal));
      passwordToggle.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
      passwordToggle.querySelector(".eye-open").hidden = reveal;
      passwordToggle.querySelector(".eye-closed").hidden = !reveal;
    });
    document.querySelector("[data-action='switch-auth']").addEventListener("click", (event) => {
      renderWelcome(event.currentTarget.dataset.mode);
    });
  }

  async function login(event) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const { error } = await supabaseClient.auth.signInWithPassword({
        email: String(values.get("email") || "").trim(),
        password: String(values.get("password") || ""),
      });
      if (error) showError(error, "Sign-in failed");
      else await boot();
    } catch (error) {
      showError(error, "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function register(event) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const guardianCnic = normalizeCnic(values.get("guardian_cnic"));
    if (!/^\d{13}$/.test(guardianCnic)) {
      showToast("Enter a valid 13-digit guardian CNIC.", "error");
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email: String(values.get("email") || "").trim(),
        password: String(values.get("password") || ""),
        options: { data: { account_type: "parent", guardian_cnic: guardianCnic } },
      });
      if (error) {
        showError(error, "Registration failed");
        return;
      }
      if (data.session) {
        const { error: signOutError } = await supabaseClient.auth.signOut();
        if (signOutError) {
          showError(signOutError, "Account created, but sign-out failed");
          return;
        }
      }
      renderWelcome("login", "Account created. Confirm your email if asked. Matching children are linked automatically; contact the centre if no children appear.");
    } catch (error) {
      showError(error, "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  async function boot() {
    try {
      configureClient();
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
      if (staffRecord) {
        renderShell();
        await loadPage();
        return;
      }
      const { data: children, error: childrenError } = await supabaseClient
        .from("students").select("id, student_name, grade").order("student_name");
      if (childrenError) throw childrenError;
      if (!children?.length) {
        renderParentPending();
        return;
      }
      renderParentPortal(children);
    } catch (error) {
      app.innerHTML = `<section class="login-panel"><div class="form-card"><h2>Could not connect</h2><p class="intro">${escapeHtml(error.message || error)}</p><button class="btn" data-action="retry">Try again</button></div></section>`;
      document.querySelector("[data-action='retry']").addEventListener("click", boot);
    }
  }

  function renderParentPending() {
    app.innerHTML = `
      <div class="parent-layout">
        <section class="main-area">
          <header class="topbar">
            <div class="brand"><span class="brand-mark small">T</span><span>Tuition Desk</span></div>
            <span class="topbar-title">Family portal</span>
            <div class="topbar-tools">${themeControl()}<button class="btn secondary topbar-action" type="button" data-action="parent-sign-out">Sign out</button></div>
          </header>
          <main class="content">
            <section class="panel">
              <div class="panel-head"><div><h2>No linked children found yet</h2><p>Check that the CNIC used at sign-up matches the guardian CNIC recorded by the centre.</p></div></div>
              <div class="panel-content"><p class="intro">A staff member can verify your details and link your child if the CNIC does not match. Once linked, refresh this page or sign in again to see attendance, grades, announcements, and fee status.</p></div>
            </section>
          </main>
        </section>
      </div>`;
    app.querySelector("[data-action='parent-sign-out']").addEventListener("click", signOut);
  }

  function renderParentPortal(children) {
    app.innerHTML = `
      <div class="parent-layout">
        <section class="main-area">
          <header class="topbar">
            <div class="brand"><span class="brand-mark small">T</span><span>Tuition Desk</span></div>
            <span class="topbar-title">Family portal</span>
            <div class="topbar-tools">${themeControl()}<button class="btn secondary topbar-action" type="button" data-action="parent-sign-out">Sign out</button></div>
          </header>
          <main class="content">
            <div class="page-heading">
              <div><h1>Family portal</h1><p>Attendance, grades, announcements, and fee information for children linked to your account.</p></div>
              <label class="field"><span>Choose child</span><select id="family-child">${children.map((child) => `<option value="${escapeHtml(child.id)}">${escapeHtml(child.student_name)} · ${escapeHtml(child.grade)}</option>`).join("")}</select></label>
            </div>
            <div id="family-records" aria-live="polite"></div>
          </main>
        </section>
      </div>`;
    app.querySelector("[data-action='parent-sign-out']").addEventListener("click", signOut);
    app.querySelector("#family-child").addEventListener("change", (event) => {
      loadFamilyRecords(event.currentTarget.value);
    });
    loadFamilyRecords(children[0].id);
  }

  async function loadFamilyRecords(studentId) {
    const target = app.querySelector("#family-records");
    if (!target) return;
    target.innerHTML = `<div class="empty-state">Loading your child's records…</div>`;
    try {
      const [studentResult, membershipsResult, attendanceResult, paymentsResult, feeStatusResult, assessmentsResult, announcementsResult] = await Promise.all([
        supabaseClient.from("students").select("id, student_name, grade").eq("id", studentId).maybeSingle(),
        supabaseClient.from("student_subjects").select("monthly_fee").eq("student_id", studentId).eq("is_active", true),
        supabaseClient.from("attendance").select("attendance_date, status").eq("student_id", studentId).order("attendance_date", { ascending: false }).limit(90),
        supabaseClient.from("fee_payments").select("billing_month, amount, paid_on, payment_method").eq("student_id", studentId).order("paid_on", { ascending: false }).limit(100),
        supabaseClient.from("student_fee_status").select("billing_month, status, amount").eq("student_id", studentId).order("billing_month", { ascending: false }).limit(24),
        supabaseClient.from("student_assessments").select("assessment_name, assessed_on, marks_obtained, total_marks, teacher_note, subjects(subject_name)").eq("student_id", studentId).order("assessed_on", { ascending: false }).limit(100),
        supabaseClient.from("tuition_announcements").select("id, title, body, published_at").eq("is_published", true).order("published_at", { ascending: false }).limit(30),
      ]);
      if (studentResult.error) throw studentResult.error;
      if (membershipsResult.error) throw membershipsResult.error;
      if (attendanceResult.error) throw attendanceResult.error;
      if (paymentsResult.error) throw paymentsResult.error;
      if (feeStatusResult.error) throw feeStatusResult.error;
      if (assessmentsResult.error) throw assessmentsResult.error;
      if (announcementsResult.error) throw announcementsResult.error;
      if (!studentResult.data) throw new Error("This child is no longer linked to your account.");

      const expected = (membershipsResult.data || []).reduce((sum, item) => sum + Number(item.monthly_fee || 0), 0);
      const payments = paymentsResult.data || [];
      const recordedPaidThisMonth = payments
        .filter((payment) => payment.billing_month === monthISO())
        .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
      const currentFeeStatus = (feeStatusResult.data || []).find((status) => status.billing_month === monthISO());
      const paidThisMonth = currentFeeStatus ? Number(currentFeeStatus.amount || 0) : recordedPaidThisMonth;
      const attendance = attendanceResult.data || [];
      target.innerHTML = `
        <section class="stats-grid family-stats">
          ${statCard("Monthly fee", money(expected), "For active subjects", "¤")}
          ${statCard("Paid this month", money(paidThisMonth), "Payments recorded for this month", "↗")}
          ${statCard("Balance this month", money(Math.max(0, expected - paidThisMonth)), "Expected fee less payments", "◷")}
        </section>
        <section class="table-card">
          <div class="table-head"><div><h2>Attendance</h2><p class="subtle">Latest records for ${escapeHtml(studentResult.data.student_name)}</p></div></div>
          <div class="table-scroll"><table><thead><tr><th>Date</th><th>Status</th></tr></thead><tbody>${attendance.map((record) => `<tr><td>${prettyDate(record.attendance_date)}</td><td><span class="badge${record.status === "absent" ? " absent" : ""}">${escapeHtml(record.status)}</span></td></tr>`).join("") || `<tr><td colspan="2" class="table-empty">No attendance records yet.</td></tr>`}</tbody></table></div>
        </section>
        <section class="table-card" style="margin-top:16px">
          <div class="table-head"><div><h2>Assessment results</h2><p class="subtle">Scores shared by the centre</p></div></div>
          <div class="table-scroll"><table><thead><tr><th>Date</th><th>Assessment</th><th>Subject</th><th>Score</th><th>Teacher note</th></tr></thead><tbody>${(assessmentsResult.data || []).map((assessment) => `<tr><td>${prettyDate(assessment.assessed_on)}</td><td>${escapeHtml(assessment.assessment_name)}</td><td>${escapeHtml(assessment.subjects?.subject_name || "—")}</td><td><strong>${money(assessment.marks_obtained)} / ${money(assessment.total_marks)}</strong></td><td>${escapeHtml(assessment.teacher_note || "—")}</td></tr>`).join("") || `<tr><td colspan="5" class="table-empty">No assessment results have been shared yet.</td></tr>`}</tbody></table></div>
        </section>
        <section class="table-card" style="margin-top:16px">
          <div class="table-head"><div><h2>Fee status</h2><p class="subtle">Monthly status set by the centre</p></div></div>
          <div class="table-scroll"><table><thead><tr><th>For month</th><th>Status</th><th>Amount</th></tr></thead><tbody>${(feeStatusResult.data || []).map((status) => `<tr><td>${new Date(`${status.billing_month}T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</td><td><span class="badge${status.status === "unpaid" ? " pending" : ""}">${status.status === "paid" ? "Paid" : "Unpaid"}</span></td><td>${money(status.amount)}</td></tr>`).join("") || `<tr><td colspan="3" class="table-empty">No monthly fee statuses have been set yet.</td></tr>`}</tbody></table></div>
        </section>
        <section class="table-card" style="margin-top:16px">
          <div class="table-head"><div><h2>Fee payments</h2><p class="subtle">Payment history for ${escapeHtml(studentResult.data.student_name)}</p></div></div>
          <div class="table-scroll"><table><thead><tr><th>Paid on</th><th>For month</th><th>Method</th><th>Amount</th></tr></thead><tbody>${payments.map((payment) => `<tr><td>${prettyDate(payment.paid_on)}</td><td>${new Date(`${payment.billing_month}T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</td><td>${escapeHtml(payment.payment_method || "—")}</td><td><strong>${money(payment.amount)}</strong></td></tr>`).join("") || `<tr><td colspan="4" class="table-empty">No fee payments recorded yet.</td></tr>`}</tbody></table></div>
        </section>`;
      const announcements = announcementsResult.data || [];
      const announcementsPanel = document.createElement("section");
      announcementsPanel.className = "table-card";
      announcementsPanel.style.marginTop = "16px";
      announcementsPanel.innerHTML = `<div class="table-head"><div><h2>Centre announcements</h2><p class="subtle">Notices from your tuition centre</p></div></div><div class="panel-content">${announcements.length ? announcements.map((announcement) => `<article class="announcement-card"><div class="announcement-meta">${prettyDate(announcement.published_at)}</div><h3>${escapeHtml(announcement.title)}</h3><p>${escapeHtml(announcement.body).replace(/\n/g, "<br>")}</p></article>`).join("") : `<div class="empty-state">No announcements at this time.</div>`}</div>`;
      target.prepend(announcementsPanel);
    } catch (error) {
      target.innerHTML = `<div class="alert error">Could not load family records: ${escapeHtml(error.message || error)}.</div>`;
      showError(error, "Could not load family records");
    }
  }

  async function signOut() {
    const { error } = await supabaseClient.auth.signOut();
    if (error) showError(error, "Could not sign out");
    else {
      currentUser = null;
      renderWelcome();
    }
  }

  function navMarkup(className = "") {
    return `<nav class="${className}" aria-label="Main navigation">${navItems.map((item) => `
      <button class="nav-link${currentPage === item.id ? " active" : ""}" type="button" data-page="${item.id}">
        <span class="nav-icon" aria-hidden="true">${navIcons[item.id] || ""}</span><span>${item.label}</span>
      </button>`).join("")}</nav>`;
  }

  function renderShell() {
    const activeNav = navItems.find((item) => item.id === currentPage);
    app.innerHTML = `
      <div class="app-layout">
        <div class="dashboard-decor" aria-hidden="true">
          <span class="dash-sphere dash-sphere-1"></span>
          <span class="dash-sphere dash-sphere-2"></span>
          <span class="dash-sphere dash-sphere-3"></span>
          <span class="dash-sphere dash-sphere-4"></span>
        </div>
        <section class="main-area">
          <header class="topbar">
            <div class="topbar-left">
              <div class="brand"><span class="brand-mark small">T</span><span>Tuition Desk</span></div>
              <span class="topbar-title">${escapeHtml(activeNav?.label || "Tuition Desk")}</span>
            </div>
            <div class="topbar-tools">
              <div class="topbar-user"><span class="avatar">${escapeHtml(initials(currentUser?.email))}</span><span class="staff-email" title="${escapeHtml(currentUser?.email)}">${escapeHtml(currentUser?.email)}</span></div>
              <span class="topbar-date">${new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</span>
              <button class="btn topbar-action" type="button" data-action="sign-out">Logout</button>
            </div>
          </header>
          ${navMarkup("top-navigation")}
          <main class="content" id="page-content"><div class="empty-state">Loading your centre records…</div></main>
        </section>
      </div>`;
    app.querySelectorAll("[data-page]").forEach((button) => button.addEventListener("click", async () => {
      currentPage = button.dataset.page;
      searchTerm = "";
      gradeFilter = "";
      subjectFilter = "";
      statusFilter = "";
      renderShell();
      await loadPage();
    }));
    app.querySelectorAll("[data-action='sign-out']").forEach((button) => button.addEventListener("click", signOut));
  }

  async function loadPage() {
    const target = document.querySelector("#page-content");
    target.innerHTML = `<div class="empty-state">Loading your centre records…</div>`;
    try {
      if (currentPage === "students") await renderStudents(target);
      else if (currentPage === "staff") await renderStaff(target);
      else if (currentPage === "subjects") await renderSubjects(target);
      else if (currentPage === "student_subject") await renderStudentSubject(target);
      else if (currentPage === "attendance") await renderAttendance(target);
      else if (currentPage === "class-subject_fees") await renderClassSubjectFees(target);
      else if (currentPage === "fee_payment") await renderFeePayment(target);
      else if (currentPage === "assessments") await renderAssessments(target);
      else if (currentPage === "announcements") await renderAnnouncements(target);
      else await renderStudents(target);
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
    let query = supabaseClient.from("student_subjects").select("student_id, subject_id, monthly_fee, joined_on, is_active, subjects(subject_name), students(student_name, grade)");
    if (activeOnly) query = query.eq("is_active", true);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async function getSubjects() {
    const { data, error } = await supabaseClient.from("subjects").select("id, subject_name, created_at").order("subject_name");
    if (error) throw error;
    return data || [];
  }

  async function getClassRates() {
    const { data, error } = await supabaseClient.from("class_subject_fees").select("grade, subject_id, monthly_fee, created_at").order("grade");
    if (error) throw error;
    return data || [];
  }

  async function getPayments(fromMonth = null, toMonth = null) {
    let query = supabaseClient.from("fee_payments")
      .select("id, student_id, billing_month, amount, paid_on, payment_method, notes, students(student_name, grade)")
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

  function statCard(label, value, caption, icon) {
    return `<article class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon" aria-hidden="true">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-caption">${caption}</div></article>`;
  }

  function navigate(page, openEnrollment = false) {
    currentPage = page;
    searchTerm = "";
    gradeFilter = "";
    subjectFilter = "";
    statusFilter = "";
    enrollOnOpen = openEnrollment;
    renderShell();
    loadPage();
  }

  /* 1. Students Tab */
  async function renderStudents(target) {
    const [students, memberships, subjects] = await Promise.all([
      getStudents(), getStudentSubjects(), getSubjects(),
    ]);
    const activeMemberships = memberships.filter((item) => item.is_active);
    const activeStudents = students.filter((item) => item.is_active);
    const grades = Array.from(new Set(students.map((s) => s.grade).filter(Boolean))).sort();
    const expectedTotal = activeMemberships.reduce((sum, item) => sum + Number(item.monthly_fee || 0), 0);

    const filterList = () => students.filter((student) => {
      const matchGrade = !gradeFilter || student.grade === gradeFilter;
      const searchable = `${student.student_name} ${student.father_name || ""} ${student.guardian_phone || ""} ${student.grade} ${student.school_name || ""}`.toLowerCase();
      return matchGrade && searchable.includes(searchTerm.toLowerCase());
    });

    const renderRows = (items) => items.length ? items.map((student) => {
      const own = activeMemberships.filter((item) => item.student_id === student.id);
      const names = own.map((item) => item.subjects?.subject_name).filter(Boolean).join(", ");
      return `<tr>
        <td><div class="student-cell"><span class="student-initial">${escapeHtml(initials(student.student_name))}</span><div><strong>${escapeHtml(student.student_name)}</strong><div class="recent-detail">${escapeHtml(student.father_name || "Guardian not listed")}</div></div></div></td>
        <td>${escapeHtml(student.grade)}</td>
        <td>${escapeHtml(names || "No subjects")}</td>
        <td>${escapeHtml(student.guardian_phone || "—")}</td>
        <td>${prettyDate(student.enrolled_on)}</td>
        <td><span class="badge${student.is_active ? "" : " inactive"}">${student.is_active ? "Active" : "Inactive"}</span></td>
        <td><button class="btn secondary btn-sm" type="button" data-action="edit-student" data-id="${escapeHtml(student.id)}">Edit</button></td>
      </tr>`;
    }).join("") : `<tr><td colspan="7" class="table-empty">${students.length ? "No students match this filter." : "No students enrolled yet. Add your first student to get started."}</td></tr>`;

    target.innerHTML = `
      ${pageHeader("Students", "Manage student directory, grade levels, and subject enrollments.", `<button class="btn" type="button" data-action="add-student">+ Add Student</button>`)}
      <section class="stats-grid">
        ${statCard("Total students", students.length, "All records in directory", navIcons.students)}
        ${statCard("Active students", activeStudents.length, "Currently attending", navIcons.attendance)}
        ${statCard("Grade levels", grades.length, "Distinct classes", navIcons.subjects)}
        ${statCard("Monthly expected", money(expectedTotal), `${activeMemberships.length} active subject enrollments`, navIcons.fee_payment)}
      </section>
      <section class="table-card">
        <div class="table-head">
          <h2>Student directory <span class="subtle">(${students.length})</span></h2>
          <div class="table-tools">
            <select class="pill-select" id="student-grade-filter" aria-label="Filter by grade">
              <option value="">All grades</option>
              ${grades.map((g) => `<option value="${escapeHtml(g)}"${gradeFilter === g ? " selected" : ""}>${escapeHtml(g)}</option>`).join("")}
            </select>
            <input class="search-input" type="search" placeholder="Search students…" value="${escapeHtml(searchTerm)}" aria-label="Search students">
          </div>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr><th>Student</th><th>Grade</th><th>Subjects</th><th>Guardian phone</th><th>Enrolled</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${renderRows(filterList())}</tbody>
          </table>
        </div>
      </section>
      <div id="student-modal-root"></div>`;

    const bindRowActions = () => {
      target.querySelectorAll("[data-action='edit-student']").forEach((btn) => {
        btn.addEventListener("click", () => {
          const found = students.find((s) => s.id === btn.dataset.id);
          if (found) openStudentForm(target, subjects, found, memberships).catch((error) => showError(error, "Could not open student"));
        });
      });
    };
    bindRowActions();

    target.querySelector("[data-action='add-student']").addEventListener("click", () => {
      openStudentForm(target, subjects, null, memberships).catch((error) => showError(error, "Could not open enrollment"));
    });
    target.querySelector("#student-grade-filter").addEventListener("change", (event) => {
      gradeFilter = event.target.value;
      target.querySelector("tbody").innerHTML = renderRows(filterList());
      bindRowActions();
    });
    target.querySelector(".search-input").addEventListener("input", (event) => {
      searchTerm = event.target.value;
      target.querySelector("tbody").innerHTML = renderRows(filterList());
      bindRowActions();
    });
    if (enrollOnOpen) {
      enrollOnOpen = false;
      openStudentForm(target, subjects, null, memberships).catch((error) => showError(error, "Could not open enrollment"));
    }
  }

  async function openStudentForm(target, subjects, existingStudent = null, memberships = []) {
    if (!subjects.length) {
      showToast("Add at least one subject in Subjects before enrolling students.", "error");
      return;
    }
    const editing = Boolean(existingStudent);
    const existingOwn = editing ? memberships.filter((m) => m.student_id === existingStudent.id && m.is_active) : [];
    const ownBySubject = new Map(existingOwn.map((m) => [m.subject_id, m]));
    const root = target.querySelector("#student-modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="student-form-title">
          <div class="modal-heading"><div><h2 id="student-form-title">${editing ? "Edit student" : "Add student"}</h2><p>${editing ? "Update student profile and active subject enrollments." : "Add student details and select their subjects."}</p></div><button class="icon-close" type="button" aria-label="Close">×</button></div>
          <form id="student-form">
            <div class="form-grid">
              <label class="field"><span>Student full name *</span><input name="student_name" value="${escapeHtml(existingStudent?.student_name || "")}" required maxlength="120"></label>
              <label class="field"><span>Father’s name</span><input name="father_name" value="${escapeHtml(existingStudent?.father_name || "")}" maxlength="120"></label>
              <label class="field"><span>Guardian phone</span><input name="guardian_phone" type="tel" value="${escapeHtml(existingStudent?.guardian_phone || "")}" maxlength="40"></label>
              <label class="field"><span>Guardian CNIC</span><input name="guardian_cnic" type="text" inputmode="numeric" autocomplete="off" placeholder="Optional; 13 digits${editing ? " (leave blank to keep current)" : ""}" pattern="[0-9 -]{13,16}" maxlength="16"><small>Used for secure family matching. Staff must enter this for each child; never put CNIC in notes.</small></label>
              <label class="field"><span>Class / grade *</span><input name="grade" value="${escapeHtml(existingStudent?.grade || "")}" required maxlength="80" placeholder="e.g. Grade 8"></label>
              <label class="field"><span>School name</span><input name="school_name" value="${escapeHtml(existingStudent?.school_name || "")}" maxlength="160"></label>
              <label class="field"><span>Enrollment date *</span><input name="enrolled_on" type="date" value="${escapeHtml(existingStudent?.enrolled_on || todayISO())}" required></label>
              ${editing ? `<label class="field full"><span>Status</span><select name="is_active"><option value="true"${existingStudent.is_active ? " selected" : ""}>Active</option><option value="false"${!existingStudent.is_active ? " selected" : ""}>Inactive</option></select></label>` : ""}
              <div class="field full"><span class="field-label">Subjects and monthly fee</span><span class="helper">Select one or more. Suggested rates use Class-Subject Fees; edit per student if needed.</span><div class="subject-choices">${subjects.map((subject) => {
                const enrolled = ownBySubject.get(subject.id);
                return `<label class="subject-choice"><input type="checkbox" name="subject_id" value="${escapeHtml(subject.id)}"${enrolled ? " checked" : ""}><span class="subject-choice-name">${escapeHtml(subject.subject_name)}</span><input type="number" min="0" step="0.01" name="fee_${escapeHtml(subject.id)}" value="${enrolled ? escapeHtml(enrolled.monthly_fee) : ""}" placeholder="Monthly fee" aria-label="${escapeHtml(subject.subject_name)} monthly fee"></label>`;
              }).join("")}</div></div>
            </div>
            <div class="form-actions"><button class="btn secondary" type="button" data-action="cancel">Cancel</button><button class="btn" type="submit">${editing ? "Save changes" : "Save enrollment"}</button></div>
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
    updateSuggestions();
    gradeInput.addEventListener("input", updateSuggestions);
    form.querySelectorAll("input[name='subject_id']").forEach((checkbox) => checkbox.addEventListener("change", updateSuggestions));
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const data = new FormData(form);
      const guardianCnicInput = String(data.get("guardian_cnic") || "").trim();
      const guardianCnic = normalizeCnic(guardianCnicInput);
      if (guardianCnicInput && !/^\d{13}$/.test(guardianCnic)) {
        showToast("Guardian CNIC must contain exactly 13 digits.", "error");
        return;
      }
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
        return { student_id: existingStudent?.id || "", subject_id: subjectId, monthly_fee: fee, joined_on: String(data.get("enrolled_on") || todayISO()), is_active: true };
      });
      if (membershipsToSave.some((item) => !Number.isFinite(item.monthly_fee) || item.monthly_fee < 0)) {
        showToast("Enter a monthly fee for each selected subject, or set a rate under Class-Subject Fees.", "error");
        return;
      }
      const payload = {
        student_name: String(data.get("student_name") || "").trim(),
        father_name: String(data.get("father_name") || "").trim() || null,
        guardian_phone: String(data.get("guardian_phone") || "").trim() || null,
        grade: String(data.get("grade") || "").trim(),
        school_name: String(data.get("school_name") || "").trim() || null,
        enrolled_on: String(data.get("enrolled_on") || todayISO()),
      };
      if (editing) payload.is_active = data.get("is_active") !== "false";

      setBusy(true);
      let studentId = existingStudent?.id;
      if (editing) {
        const { error } = await supabaseClient.from("students").update(payload).eq("id", studentId);
        if (error) {
          setBusy(false);
          showError(error, "Could not update student");
          return;
        }
        const selectedSet = new Set(selectedIds);
        const deselected = existingOwn.filter((m) => !selectedSet.has(m.subject_id));
        for (const item of deselected) {
          await supabaseClient.from("student_subjects").update({ is_active: false }).eq("student_id", studentId).eq("subject_id", item.subject_id);
        }
        const { error: upsertErr } = await supabaseClient.from("student_subjects").upsert(
          membershipsToSave.map((m) => ({ ...m, student_id: studentId })),
          { onConflict: "student_id,subject_id" },
        );
        setBusy(false);
        if (upsertErr) showError(upsertErr, "Student updated, but subjects failed");
        if (guardianCnic) await saveStudentGuardianCnic(studentId, guardianCnic);
        else if (!upsertErr) showToast("Student updated successfully.");
      } else {
        const { data: student, error } = await supabaseClient.from("students").insert(payload).select("id").single();
        if (error) {
          setBusy(false);
          showError(error, "Could not save student");
          return;
        }
        studentId = student.id;
        const { error: subjectError } = await supabaseClient.from("student_subjects").insert(
          membershipsToSave.map((membership) => ({ ...membership, student_id: studentId })),
        );
        setBusy(false);
        if (subjectError) showToast(`Student saved, but subjects failed: ${subjectError.message}.`, "error");
        if (guardianCnic) await saveStudentGuardianCnic(studentId, guardianCnic);
        else if (!subjectError) showToast("Student enrolled successfully.");
      }
      await loadPage();
    });
  }

  async function saveStudentGuardianCnic(studentId, guardianCnic) {
    setBusy(true);
    try {
      const { data: linkedCount, error } = await supabaseClient.rpc("set_student_guardian_cnic", {
        p_student_id: studentId,
        p_guardian_cnic: guardianCnic,
      });
      if (error) {
        showError(error, "Student saved, but family matching could not be updated");
        return;
      }
      const matchCount = Number(linkedCount) || 0;
      showToast(matchCount
        ? `Student saved and linked to ${matchCount} matching parent account${matchCount === 1 ? "" : "s"}.`
        : "Student saved; no matching parent account yet. Staff can link the family manually.");
    } catch (error) {
      showError(error, "Student saved, but family matching could not be updated");
    } finally {
      setBusy(false);
    }
  }

  /* 2. Staff Tab */
  async function renderStaff(target) {
    const [staffResult, accountsResult, students, accessResult] = await Promise.all([
      supabaseClient.from("staff").select("*").order("created_at", { ascending: false }),
      supabaseClient.from("parent_accounts").select("user_id, email, created_at").order("created_at", { ascending: false }),
      getStudents(),
      supabaseClient.from("parent_student_access").select("user_id, student_id, created_at").order("created_at", { ascending: false }),
    ]);
    if (staffResult.error) throw staffResult.error;
    const staffRows = (staffResult.data || []).map((row) => ({
      ...row,
      display_name: row.full_name || row.staff_name || row.name || (row.user_id === currentUser?.id ? currentUser.email?.split("@")[0] : "Staff member"),
      display_email: row.email || (row.user_id === currentUser?.id ? currentUser.email : "—"),
      display_role: row.role || "Staff",
      display_phone: row.phone || "—",
      active: row.is_active !== false,
    }));
    const accounts = accountsResult.data || [];
    const links = accessResult.data || [];
    const accountById = new Map(accounts.map((a) => [a.user_id, a]));
    const studentById = new Map(students.map((s) => [s.id, s]));
    const linkedCountByAccount = new Map();
    links.forEach((l) => linkedCountByAccount.set(l.user_id, (linkedCountByAccount.get(l.user_id) || 0) + 1));

    const filterStaff = () => staffRows.filter((row) => {
      const text = `${row.display_name} ${row.display_email} ${row.display_role} ${row.user_id}`.toLowerCase();
      return text.includes(searchTerm.toLowerCase());
    });

    const renderStaffRows = (items) => items.length ? items.map((row) => `<tr>
      <td><div class="student-cell"><span class="student-initial">${escapeHtml(initials(row.display_name))}</span><div><strong>${escapeHtml(row.display_name)}</strong><div class="recent-detail">${escapeHtml(row.user_id)}</div></div></div></td>
      <td>${escapeHtml(row.display_email)}</td>
      <td><span class="badge">${escapeHtml(row.display_role)}</span></td>
      <td>${escapeHtml(row.display_phone)}</td>
      <td>${prettyDate(row.created_at?.slice(0, 10))}</td>
      <td><span class="badge${row.active ? "" : " inactive"}">${row.active ? "Active" : "Inactive"}</span></td>
      <td><button class="btn secondary btn-sm" type="button" data-action="edit-staff" data-id="${escapeHtml(row.user_id)}">Edit</button></td>
    </tr>`).join("") : `<tr><td colspan="7" class="table-empty">No staff members match this search.</td></tr>`;

    const linkRows = links.map((link) => {
      const account = accountById.get(link.user_id);
      const student = studentById.get(link.student_id);
      if (!account || !student) return "";
      return `<tr><td><strong>${escapeHtml(account.email)}</strong></td><td>${escapeHtml(student.student_name)}</td><td>${escapeHtml(student.grade)}</td><td><button class="btn danger btn-sm" type="button" data-action="remove-family-link" data-user-id="${escapeHtml(link.user_id)}" data-student-id="${escapeHtml(link.student_id)}">Remove</button></td></tr>`;
    }).join("");

    target.innerHTML = `
      ${pageHeader("Staff", "Teachers, staff directory, and parent account access.", `<button class="btn" type="button" data-action="add-staff">+ Add Staff</button>`)}
      <section class="stats-grid">
        ${statCard("Staff members", staffRows.length, "Authorized staff records", navIcons.staff)}
        ${statCard("Signed-in user", escapeHtml(currentUser?.email?.split("@")[0] || "Staff"), escapeHtml(currentUser?.email || ""), navIcons.students)}
        ${statCard("Parent accounts", accounts.length, "Registered family accounts", navIcons.student_subject)}
        ${statCard("Linked students", links.length, "Active parent-child links", navIcons.attendance)}
      </section>
      <section class="table-card" style="margin-bottom:18px">
        <div class="table-head">
          <h2>Teachers &amp; staff directory <span class="subtle">(${staffRows.length})</span></h2>
          <div class="table-tools"><input class="search-input" type="search" placeholder="Search staff…" value="${escapeHtml(searchTerm)}" aria-label="Search staff"></div>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr><th>Member</th><th>Email</th><th>Role</th><th>Phone</th><th>Added</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${renderStaffRows(filterStaff())}</tbody>
          </table>
        </div>
      </section>
      <div class="split-layout">
        <section class="form-panel">
          <h2>Link parent to student</h2>
          <p class="form-intro">Grant a registered parent or guardian read access to their child’s attendance and fees.</p>
          <form id="family-link-form">
            <label class="field"><span>Parent account *</span><select name="user_id" required><option value="">Choose parent</option>${accounts.map((a) => `<option value="${escapeHtml(a.user_id)}">${escapeHtml(a.email)} · ${linkedCountByAccount.get(a.user_id) || 0} linked</option>`).join("")}</select></label>
            <label class="field"><span>Student *</span><select name="student_id" required><option value="">Choose student</option>${students.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.student_name)} · ${escapeHtml(s.grade)}</option>`).join("")}</select></label>
            <div class="form-actions"><button class="btn" type="submit"${accounts.length && students.length ? "" : " disabled"}>Grant family access</button></div>
            ${accounts.length ? "" : `<p class="connection-note">No parent accounts have registered yet.</p>`}
          </form>
        </section>
        <section class="table-card">
          <div class="table-head"><h2>Family access links <span class="subtle">(${links.length})</span></h2></div>
          <div class="table-scroll"><table><thead><tr><th>Parent account</th><th>Student</th><th>Grade</th><th>Action</th></tr></thead><tbody>${linkRows || `<tr><td colspan="4" class="table-empty">No family accounts linked yet.</td></tr>`}</tbody></table></div>
        </section>
      </div>
      <div id="staff-modal-root"></div>`;

    const bindStaffActions = () => {
      target.querySelectorAll("[data-action='edit-staff']").forEach((btn) => {
        btn.addEventListener("click", () => {
          const found = staffRows.find((r) => r.user_id === btn.dataset.id);
          if (found) openStaffForm(target, found);
        });
      });
    };
    bindStaffActions();

    target.querySelector("[data-action='add-staff']").addEventListener("click", () => openStaffForm(target, null));
    target.querySelector(".search-input").addEventListener("input", (event) => {
      searchTerm = event.target.value;
      target.querySelector("tbody").innerHTML = renderStaffRows(filterStaff());
      bindStaffActions();
    });
    target.querySelector("#family-link-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const values = new FormData(event.currentTarget);
      setBusy(true);
      const { error } = await supabaseClient.from("parent_student_access").insert({
        user_id: String(values.get("user_id")),
        student_id: String(values.get("student_id")),
      });
      setBusy(false);
      if (error) {
        showError(error, "Could not grant family access");
        return;
      }
      showToast("Parent linked to the student.");
      await loadPage();
    });
    target.querySelectorAll("[data-action='remove-family-link']").forEach((button) => button.addEventListener("click", async () => {
      if (busy || !window.confirm("Remove this parent's access to the student?")) return;
      setBusy(true);
      const { error } = await supabaseClient.from("parent_student_access").delete()
        .eq("user_id", button.dataset.userId)
        .eq("student_id", button.dataset.studentId);
      setBusy(false);
      if (error) {
        showError(error, "Could not remove family access");
        return;
      }
      showToast("Family access removed.");
      await loadPage();
    }));
  }

  function openStaffForm(target, existingStaff = null) {
    const editing = Boolean(existingStaff);
    const root = target.querySelector("#staff-modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="staff-form-title">
          <div class="modal-heading"><div><h2 id="staff-form-title">${editing ? "Edit staff member" : "Add staff member"}</h2><p>Manage authorized teachers and staff in your Supabase staff table.</p></div><button class="icon-close" type="button" aria-label="Close">×</button></div>
          <form id="staff-form">
            <div class="form-grid">
              <label class="field full"><span>Auth User ID (UUID) *</span><input name="user_id" value="${escapeHtml(existingStaff?.user_id || "")}" ${editing ? "readonly" : "required"} placeholder="e.g. 00000000-0000-0000-0000-000000000000"></label>
              <label class="field"><span>Full name</span><input name="full_name" value="${escapeHtml(existingStaff?.full_name || existingStaff?.display_name || "")}" maxlength="120" placeholder="Teacher or staff name"></label>
              <label class="field"><span>Email</span><input name="email" type="email" value="${escapeHtml(existingStaff?.email || (existingStaff?.user_id === currentUser?.id ? currentUser?.email : "") || "")}" maxlength="160"></label>
              <label class="field"><span>Role</span><select name="role"><option value="Teacher"${existingStaff?.display_role === "Teacher" ? " selected" : ""}>Teacher</option><option value="Admin"${existingStaff?.display_role === "Admin" ? " selected" : ""}>Admin</option><option value="Staff"${existingStaff?.display_role === "Staff" || !existingStaff ? " selected" : ""}>Staff</option></select></label>
              <label class="field"><span>Phone</span><input name="phone" type="tel" value="${escapeHtml(existingStaff?.phone || "")}" maxlength="40"></label>
            </div>
            <div class="form-actions"><button class="btn secondary" type="button" data-action="cancel">Cancel</button><button class="btn" type="submit">${editing ? "Save changes" : "Add staff"}</button></div>
          </form>
        </section>
      </div>`;
    root.querySelector(".icon-close").addEventListener("click", () => { root.innerHTML = ""; });
    root.querySelector("[data-action='cancel']").addEventListener("click", () => { root.innerHTML = ""; });
    root.querySelector("#staff-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const values = new FormData(event.currentTarget);
      const userId = String(values.get("user_id") || "").trim();
      const fullPayload = {
        user_id: userId,
        full_name: String(values.get("full_name") || "").trim() || null,
        email: String(values.get("email") || "").trim() || null,
        role: String(values.get("role") || "Staff"),
        phone: String(values.get("phone") || "").trim() || null,
      };
      setBusy(true);
      let { error } = editing
        ? await supabaseClient.from("staff").update(fullPayload).eq("user_id", userId)
        : await supabaseClient.from("staff").insert(fullPayload);
      if (error && /column .* does not exist/i.test(error.message || "")) {
        ({ error } = editing
          ? { error: null }
          : await supabaseClient.from("staff").insert({ user_id: userId }));
      }
      setBusy(false);
      if (error) {
        showError(error, "Could not save staff record (check staff table RLS/columns)");
        return;
      }
      showToast(editing ? "Staff member updated." : "Staff member added.");
      await loadPage();
    });
  }

  /* 3. Subjects Tab */
  async function renderSubjects(target) {
    const [subjects, rates, memberships] = await Promise.all([
      getSubjects(), getClassRates(), getStudentSubjects(true),
    ]);
    const grades = new Set(rates.map((r) => r.grade));

    const filterSubjects = () => subjects.filter((s) => s.subject_name.toLowerCase().includes(searchTerm.toLowerCase()));
    const renderCards = (items) => items.length ? items.map((subject) => {
      const subjectRates = rates.filter((r) => r.subject_id === subject.id);
      const enrolledCount = memberships.filter((m) => m.subject_id === subject.id).length;
      const gradeList = subjectRates.map((r) => r.grade).join(", ") || "No grade rates yet";
      return `<article class="panel subject-card-item">
        <div class="panel-head">
          <div><h2>${escapeHtml(subject.subject_name)}</h2><p>${escapeHtml(gradeList)}</p></div>
          <span class="badge">${enrolledCount} student${enrolledCount === 1 ? "" : "s"}</span>
        </div>
        <div class="panel-content subject-card-foot">
          <span class="subtle">${subjectRates.length} fee rule${subjectRates.length === 1 ? "" : "s"}</span>
          <div class="row-actions">
            <button class="btn secondary btn-sm" type="button" data-action="edit-subject" data-id="${escapeHtml(subject.id)}">Edit</button>
            <button class="btn danger btn-sm" type="button" data-action="delete-subject" data-id="${escapeHtml(subject.id)}">Delete</button>
          </div>
        </div>
      </article>`;
    }).join("") : `<div class="empty-state panel" style="grid-column:1/-1">${subjects.length ? "No subjects match this search." : "No subjects created yet."}</div>`;

    target.innerHTML = `
      ${pageHeader("Subjects", "Subjects offered and grade levels covered across your centre.", `<button class="btn" type="button" data-action="add-subject">+ Add Subject</button>`)}
      <section class="stats-grid family-stats">
        ${statCard("Total subjects", subjects.length, "Subjects available", navIcons.subjects)}
        ${statCard("Grade levels", grades.size, "Grades with fee rules", navIcons["class-subject_fees"])}
        ${statCard("Active enrollments", memberships.length, "Student subject seats", navIcons.student_subject)}
      </section>
      <section class="table-card" style="margin-bottom:18px">
        <div class="table-head">
          <h2>Subject catalogue <span class="subtle">(${subjects.length})</span></h2>
          <div class="table-tools"><input class="search-input" type="search" placeholder="Search subjects…" value="${escapeHtml(searchTerm)}" aria-label="Search subjects"></div>
        </div>
      </section>
      <section class="subjects-card-grid" id="subjects-grid">${renderCards(filterSubjects())}</section>
      <div id="subject-modal-root"></div>`;

    const bindSubjectActions = () => {
      target.querySelectorAll("[data-action='edit-subject']").forEach((btn) => {
        btn.addEventListener("click", () => {
          const found = subjects.find((s) => s.id === btn.dataset.id);
          if (found) openSubjectForm(target, found);
        });
      });
      target.querySelectorAll("[data-action='delete-subject']").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (busy || !window.confirm("Delete this subject? Existing student enrollments will prevent deletion.")) return;
          setBusy(true);
          const { error } = await supabaseClient.from("subjects").delete().eq("id", btn.dataset.id);
          setBusy(false);
          if (error) showError(error, "Could not delete subject");
          else {
            showToast("Subject deleted.");
            await loadPage();
          }
        });
      });
    };
    bindSubjectActions();

    target.querySelector("[data-action='add-subject']").addEventListener("click", () => openSubjectForm(target, null));
    target.querySelector(".search-input").addEventListener("input", (event) => {
      searchTerm = event.target.value;
      target.querySelector("#subjects-grid").innerHTML = renderCards(filterSubjects());
      bindSubjectActions();
    });
  }

  function openSubjectForm(target, existingSubject = null) {
    const editing = Boolean(existingSubject);
    const root = target.querySelector("#subject-modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="subject-form-title" style="max-width:460px">
          <div class="modal-heading"><div><h2 id="subject-form-title">${editing ? "Edit subject" : "Add subject"}</h2><p>${editing ? "Rename this subject across enrollments and fees." : "Create a new subject for your tuition centre."}</p></div><button class="icon-close" type="button" aria-label="Close">×</button></div>
          <form id="subject-form">
            <label class="field"><span>Subject name *</span><input name="subject_name" value="${escapeHtml(existingSubject?.subject_name || "")}" maxlength="100" placeholder="e.g. Mathematics" required></label>
            <div class="form-actions"><button class="btn secondary" type="button" data-action="cancel">Cancel</button><button class="btn" type="submit">${editing ? "Save changes" : "Add subject"}</button></div>
          </form>
        </section>
      </div>`;
    root.querySelector(".icon-close").addEventListener("click", () => { root.innerHTML = ""; });
    root.querySelector("[data-action='cancel']").addEventListener("click", () => { root.innerHTML = ""; });
    root.querySelector("#subject-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const name = String(new FormData(event.currentTarget).get("subject_name") || "").trim();
      setBusy(true);
      const { error } = editing
        ? await supabaseClient.from("subjects").update({ subject_name: name }).eq("id", existingSubject.id)
        : await supabaseClient.from("subjects").insert({ subject_name: name });
      setBusy(false);
      if (error) {
        showError(error, "Could not save subject");
        return;
      }
      showToast(editing ? "Subject updated." : "Subject added.");
      await loadPage();
    });
  }

  /* 4. Student Subject Tab */
  async function renderStudentSubject(target) {
    const [students, subjects, memberships, rates] = await Promise.all([
      getStudents(), getSubjects(), getStudentSubjects(), getClassRates(),
    ]);
    const activeStudents = students.filter((s) => s.is_active);
    const activeCount = memberships.filter((m) => m.is_active).length;
    const totalFees = memberships.filter((m) => m.is_active).reduce((sum, m) => sum + Number(m.monthly_fee || 0), 0);

    const filterItems = () => memberships.filter((m) => {
      const studentName = m.students?.student_name || "";
      const grade = m.students?.grade || "";
      const subjectName = m.subjects?.subject_name || "";
      const matchSubject = !subjectFilter || m.subject_id === subjectFilter;
      const matchText = `${studentName} ${grade} ${subjectName}`.toLowerCase().includes(searchTerm.toLowerCase());
      return matchSubject && matchText;
    });

    const renderRows = (items) => items.length ? items.map((m) => `<tr>
      <td><strong>${escapeHtml(m.students?.student_name || "Student")}</strong></td>
      <td>${escapeHtml(m.students?.grade || "—")}</td>
      <td>${escapeHtml(m.subjects?.subject_name || "Subject")}</td>
      <td><strong>${money(m.monthly_fee)}</strong></td>
      <td>${prettyDate(m.joined_on)}</td>
      <td><span class="badge${m.is_active ? "" : " inactive"}">${m.is_active ? "Active" : "Inactive"}</span></td>
      <td>
        <div class="row-actions">
          <button class="btn secondary btn-sm" type="button" data-action="edit-assignment" data-student="${escapeHtml(m.student_id)}" data-subject="${escapeHtml(m.subject_id)}">Edit</button>
          <button class="btn ghost btn-sm" type="button" data-action="toggle-assignment" data-student="${escapeHtml(m.student_id)}" data-subject="${escapeHtml(m.subject_id)}" data-active="${m.is_active}">${m.is_active ? "Pause" : "Activate"}</button>
        </div>
      </td>
    </tr>`).join("") : `<tr><td colspan="7" class="table-empty">No student subject assignments match this filter.</td></tr>`;

    target.innerHTML = `
      ${pageHeader("Student Subject", "Assign students to subjects and manage per-subject monthly fees.", `<button class="btn" type="button" data-action="assign-subject">+ Assign Subject</button>`)}
      <section class="stats-grid family-stats">
        ${statCard("Total assignments", memberships.length, "All subject enrollments", navIcons.student_subject)}
        ${statCard("Active enrollments", activeCount, "Currently billed monthly", navIcons.subjects)}
        ${statCard("Monthly fee total", money(totalFees), "Sum of active enrollments", navIcons.fee_payment)}
      </section>
      <section class="table-card">
        <div class="table-head">
          <h2>Subject enrollments <span class="subtle">(${memberships.length})</span></h2>
          <div class="table-tools">
            <select class="pill-select" id="enrollment-subject-filter" aria-label="Filter by subject">
              <option value="">All subjects</option>
              ${subjects.map((s) => `<option value="${escapeHtml(s.id)}"${subjectFilter === s.id ? " selected" : ""}>${escapeHtml(s.subject_name)}</option>`).join("")}
            </select>
            <input class="search-input" type="search" placeholder="Search student or subject…" value="${escapeHtml(searchTerm)}" aria-label="Search enrollments">
          </div>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr><th>Student</th><th>Grade</th><th>Subject</th><th>Monthly fee</th><th>Joined</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${renderRows(filterItems())}</tbody>
          </table>
        </div>
      </section>
      <div id="assignment-modal-root"></div>`;

    const bindRowActions = () => {
      target.querySelectorAll("[data-action='edit-assignment']").forEach((btn) => {
        btn.addEventListener("click", () => {
          const found = memberships.find((m) => m.student_id === btn.dataset.student && m.subject_id === btn.dataset.subject);
          if (found) openAssignmentForm(target, activeStudents, subjects, rates, found);
        });
      });
      target.querySelectorAll("[data-action='toggle-assignment']").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (busy) return;
          const nextActive = btn.dataset.active !== "true";
          setBusy(true);
          const { error } = await supabaseClient.from("student_subjects")
            .update({ is_active: nextActive })
            .eq("student_id", btn.dataset.student)
            .eq("subject_id", btn.dataset.subject);
          setBusy(false);
          if (error) showError(error, "Could not update enrollment");
          else {
            showToast(nextActive ? "Enrollment activated." : "Enrollment paused.");
            await loadPage();
          }
        });
      });
    };
    bindRowActions();

    target.querySelector("[data-action='assign-subject']").addEventListener("click", () => {
      openAssignmentForm(target, activeStudents, subjects, rates, null);
    });
    target.querySelector("#enrollment-subject-filter").addEventListener("change", (event) => {
      subjectFilter = event.target.value;
      target.querySelector("tbody").innerHTML = renderRows(filterItems());
      bindRowActions();
    });
    target.querySelector(".search-input").addEventListener("input", (event) => {
      searchTerm = event.target.value;
      target.querySelector("tbody").innerHTML = renderRows(filterItems());
      bindRowActions();
    });
  }

  function openAssignmentForm(target, students, subjects, rates, existing = null) {
    if (!students.length || !subjects.length) {
      showToast("Add at least one active student and one subject first.", "error");
      return;
    }
    const editing = Boolean(existing);
    const root = target.querySelector("#assignment-modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="assign-form-title" style="max-width:520px">
          <div class="modal-heading"><div><h2 id="assign-form-title">${editing ? "Edit subject enrollment" : "Assign student to subject"}</h2><p>Monthly fee auto-fills from Class-Subject Fees when available.</p></div><button class="icon-close" type="button" aria-label="Close">×</button></div>
          <form id="assignment-form">
            <label class="field"><span>Student *</span><select name="student_id" ${editing ? "disabled" : "required"}><option value="">Choose student</option>${students.map((s) => `<option value="${escapeHtml(s.id)}" data-grade="${escapeHtml(s.grade)}"${existing?.student_id === s.id ? " selected" : ""}>${escapeHtml(s.student_name)} · ${escapeHtml(s.grade)}</option>`).join("")}</select></label>
            <label class="field"><span>Subject *</span><select name="subject_id" ${editing ? "disabled" : "required"}><option value="">Choose subject</option>${subjects.map((sub) => `<option value="${escapeHtml(sub.id)}"${existing?.subject_id === sub.id ? " selected" : ""}>${escapeHtml(sub.subject_name)}</option>`).join("")}</select></label>
            <div class="form-grid">
              <label class="field"><span>Monthly fee *</span><input name="monthly_fee" type="number" min="0" step="0.01" value="${existing ? escapeHtml(existing.monthly_fee) : ""}" required></label>
              <label class="field"><span>Joined on *</span><input name="joined_on" type="date" value="${escapeHtml(existing?.joined_on || todayISO())}" required></label>
            </div>
            <label class="field"><span>Status</span><select name="is_active"><option value="true"${!existing || existing.is_active ? " selected" : ""}>Active</option><option value="false"${existing && !existing.is_active ? " selected" : ""}>Inactive</option></select></label>
            <div class="form-actions"><button class="btn secondary" type="button" data-action="cancel">Cancel</button><button class="btn" type="submit">${editing ? "Save changes" : "Assign subject"}</button></div>
          </form>
        </section>
      </div>`;
    root.querySelector(".icon-close").addEventListener("click", () => { root.innerHTML = ""; });
    root.querySelector("[data-action='cancel']").addEventListener("click", () => { root.innerHTML = ""; });
    const form = root.querySelector("#assignment-form");
    const suggestFee = () => {
      if (editing) return;
      const sOpt = form.elements.student_id.selectedOptions[0];
      const grade = (sOpt?.dataset.grade || "").trim().toLowerCase();
      const subjectId = form.elements.subject_id.value;
      const match = rates.find((r) => r.subject_id === subjectId && r.grade.toLowerCase() === grade);
      if (match) form.elements.monthly_fee.value = match.monthly_fee;
    };
    form.elements.student_id.addEventListener("change", suggestFee);
    form.elements.subject_id.addEventListener("change", suggestFee);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const values = new FormData(form);
      const studentId = existing ? existing.student_id : String(values.get("student_id"));
      const subjectId = existing ? existing.subject_id : String(values.get("subject_id"));
      setBusy(true);
      const { error } = await supabaseClient.from("student_subjects").upsert({
        student_id: studentId,
        subject_id: subjectId,
        monthly_fee: Number(values.get("monthly_fee")),
        joined_on: String(values.get("joined_on") || todayISO()),
        is_active: values.get("is_active") !== "false",
      }, { onConflict: "student_id,subject_id" });
      setBusy(false);
      if (error) {
        showError(error, "Could not save assignment");
        return;
      }
      showToast("Subject assignment saved.");
      await loadPage();
    });
  }

  /* 5. Attendance Tab */
  async function renderAttendance(target) {
    const date = attendanceDraft.date || todayISO();
    const selectedSubject = attendanceDraft.subjectId || "";
    const [students, subjects, memberships, { data: records, error }] = await Promise.all([
      getStudents(true),
      getSubjects(),
      getStudentSubjects(true),
      supabaseClient.from("attendance").select("student_id, status").eq("attendance_date", date),
    ]);
    if (error) throw error;

    const visibleStudents = selectedSubject
      ? students.filter((s) => memberships.some((m) => m.student_id === s.id && m.subject_id === selectedSubject))
      : students;
    const saved = Object.fromEntries((records || []).map((item) => [item.student_id, item.status]));
    const countStatus = (name) => visibleStudents.filter((s) => (attendanceDraft[s.id] || saved[s.id]) === name).length;
    const presentCount = countStatus("present");
    const absentCount = countStatus("absent");
    const lateCount = countStatus("late");
    const unmarkedCount = Math.max(0, visibleStudents.length - presentCount - absentCount - lateCount);

    target.innerHTML = `
      ${pageHeader("Attendance", "Select a date and subject, then mark students Present, Absent, or Late.", `<button class="btn" type="button" data-action="save-attendance"${visibleStudents.length ? "" : " disabled"}>Save Attendance</button>`)}
      <section class="stats-grid">
        ${statCard("Present", presentCount, "Marked present", navIcons.attendance)}
        ${statCard("Absent", absentCount, "Marked absent", navIcons.students)}
        ${statCard("Late", lateCount, "Arrived late", navIcons.staff)}
        ${statCard("Unmarked", unmarkedCount, "Pending for date", navIcons.subjects)}
      </section>
      <div class="split-layout">
        <section class="form-panel">
          <h2>Daily roster</h2>
          <p class="form-intro">Filter by subject and toggle Present, Absent, or Late before saving.</p>
          <div class="form-grid">
            <label class="field"><span>Date</span><input id="attendance-date" type="date" value="${escapeHtml(date)}"></label>
            <label class="field"><span>Subject</span><select id="attendance-subject"><option value="">All subjects</option>${subjects.map((sub) => `<option value="${escapeHtml(sub.id)}"${selectedSubject === sub.id ? " selected" : ""}>${escapeHtml(sub.subject_name)}</option>`).join("")}</select></label>
          </div>
          <div class="attendance-list">${visibleStudents.length ? visibleStudents.map((student) => {
            const status = attendanceDraft[student.id] || saved[student.id] || "";
            return `<div class="attendance-row" data-student="${escapeHtml(student.id)}">
              <div><strong>${escapeHtml(student.student_name)}</strong><div class="recent-detail">${escapeHtml(student.grade)}</div></div>
              <div class="attendance-controls">
                <button type="button" data-status="present" class="${status === "present" ? "selected-present" : ""}">Present</button>
                <button type="button" data-status="absent" class="${status === "absent" ? "selected-absent" : ""}">Absent</button>
                <button type="button" data-status="late" class="${status === "late" ? "selected-late" : ""}">Late</button>
              </div>
            </div>`;
          }).join("") : `<div class="empty-state">No active students match this subject filter.</div>`}</div>
        </section>
        <section class="table-card">
          <div class="table-head"><div><h2>Saved summary</h2><p class="subtle" style="margin:5px 0 0;font-size:11px">${prettyDate(date)}</p></div></div>
          <div class="panel-content"><div class="attendance-summary">${visibleStudents.map((student) => {
            const status = saved[student.id];
            return `<div class="recent-row"><div><div class="recent-name">${escapeHtml(student.student_name)}</div><div class="recent-detail">${escapeHtml(student.grade)}</div></div>${status ? `<span class="badge${status === "absent" ? " absent" : status === "late" ? " late" : ""}">${escapeHtml(status)}</span>` : `<span class="subtle">Not marked</span>`}</div>`;
          }).join("") || `<div class="empty-state">No students to display.</div>`}</div></div>
        </section>
      </div>`;

    target.querySelector("#attendance-date").addEventListener("change", async (event) => {
      attendanceDraft = { date: event.target.value, subjectId: selectedSubject };
      await loadPage();
    });
    target.querySelector("#attendance-subject").addEventListener("change", async (event) => {
      attendanceDraft = { ...attendanceDraft, date, subjectId: event.target.value };
      await loadPage();
    });
    target.querySelectorAll(".attendance-row button").forEach((button) => button.addEventListener("click", () => {
      const studentId = button.closest(".attendance-row").dataset.student;
      attendanceDraft[studentId] = button.dataset.status;
      button.closest(".attendance-controls").querySelectorAll("button").forEach((choice) => {
        choice.classList.toggle("selected-present", choice.dataset.status === "present" && choice.dataset.status === button.dataset.status);
        choice.classList.toggle("selected-absent", choice.dataset.status === "absent" && choice.dataset.status === button.dataset.status);
        choice.classList.toggle("selected-late", choice.dataset.status === "late" && choice.dataset.status === button.dataset.status);
      });
    }));
    target.querySelector("[data-action='save-attendance']").addEventListener("click", async () => {
      const dateValue = document.querySelector("#attendance-date").value;
      const entries = visibleStudents.filter((student) => attendanceDraft[student.id]).map((student) => ({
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
        if (entries.some((e) => e.status === "late") && /check|attendance_status/i.test(saveError.message || "")) {
          showToast("Your Supabase attendance table currently checks ('present', 'absent'). Allow 'late' in the table constraint to save Late statuses.", "error");
        } else {
          showError(saveError, "Could not save attendance");
        }
        return;
      }
      attendanceDraft = { date: dateValue, subjectId: selectedSubject };
      showToast(`Attendance saved for ${entries.length} student${entries.length === 1 ? "" : "s"}.`);
      await loadPage();
    });
  }

  /* 6. Class-Subject Fees Tab */
  async function renderClassSubjectFees(target) {
    const [subjects, rates] = await Promise.all([getSubjects(), getClassRates()]);
    const subjectMap = new Map(subjects.map((s) => [s.id, s.subject_name]));
    const grades = Array.from(new Set(rates.map((r) => r.grade))).sort();
    const avgFee = rates.length ? rates.reduce((sum, r) => sum + Number(r.monthly_fee || 0), 0) / rates.length : 0;

    const filterRates = () => rates.filter((r) => {
      const sName = subjectMap.get(r.subject_id) || "";
      const matchGrade = !gradeFilter || r.grade === gradeFilter;
      const matchSearch = `${r.grade} ${sName}`.toLowerCase().includes(searchTerm.toLowerCase());
      return matchGrade && matchSearch;
    });

    const renderRows = (items) => items.length ? items.map((r) => `<tr>
      <td><strong>${escapeHtml(r.grade)}</strong></td>
      <td>${escapeHtml(subjectMap.get(r.subject_id) || "Subject")}</td>
      <td><strong>${money(r.monthly_fee)}</strong></td>
      <td>
        <div class="row-actions">
          <button class="btn secondary btn-sm" type="button" data-action="edit-fee-rule" data-grade="${escapeHtml(r.grade)}" data-subject="${escapeHtml(r.subject_id)}">Edit</button>
          <button class="btn danger btn-sm" type="button" data-action="delete-fee-rule" data-grade="${escapeHtml(r.grade)}" data-subject="${escapeHtml(r.subject_id)}">Delete</button>
        </div>
      </td>
    </tr>`).join("") : `<tr><td colspan="4" class="table-empty">No class-subject fee rules match this filter.</td></tr>`;

    target.innerHTML = `
      ${pageHeader("Class-Subject Fees", "Configure standard monthly fees per grade and subject.", `<button class="btn" type="button" data-action="add-fee-rule">+ Add Fee Rule</button>`)}
      <section class="stats-grid family-stats">
        ${statCard("Fee structures", rates.length, "Grade + subject rules", navIcons["class-subject_fees"])}
        ${statCard("Grades covered", grades.length, "Configured grade levels", navIcons.students)}
        ${statCard("Average fee", money(avgFee), "Across all configured rules", navIcons.fee_payment)}
      </section>
      <section class="table-card">
        <div class="table-head">
          <h2>Fee structure table <span class="subtle">(${rates.length})</span></h2>
          <div class="table-tools">
            <select class="pill-select" id="fee-grade-filter" aria-label="Filter by grade">
              <option value="">All grades</option>
              ${grades.map((g) => `<option value="${escapeHtml(g)}"${gradeFilter === g ? " selected" : ""}>${escapeHtml(g)}</option>`).join("")}
            </select>
            <input class="search-input" type="search" placeholder="Search grade or subject…" value="${escapeHtml(searchTerm)}" aria-label="Search fee structure">
          </div>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr><th>Grade</th><th>Subject</th><th>Monthly fee</th><th>Actions</th></tr></thead>
            <tbody>${renderRows(filterRates())}</tbody>
          </table>
        </div>
      </section>
      <div id="fee-rule-modal-root"></div>`;

    const bindRowActions = () => {
      target.querySelectorAll("[data-action='edit-fee-rule']").forEach((btn) => {
        btn.addEventListener("click", () => {
          const found = rates.find((r) => r.grade === btn.dataset.grade && r.subject_id === btn.dataset.subject);
          if (found) openFeeStructureForm(target, subjects, found);
        });
      });
      target.querySelectorAll("[data-action='delete-fee-rule']").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (busy || !window.confirm("Remove this class-subject fee rule?")) return;
          setBusy(true);
          const { error } = await supabaseClient.from("class_subject_fees").delete()
            .eq("grade", btn.dataset.grade)
            .eq("subject_id", btn.dataset.subject);
          setBusy(false);
          if (error) showError(error, "Could not delete fee rule");
          else {
            showToast("Fee rule removed.");
            await loadPage();
          }
        });
      });
    };
    bindRowActions();

    target.querySelector("[data-action='add-fee-rule']").addEventListener("click", () => openFeeStructureForm(target, subjects, null));
    target.querySelector("#fee-grade-filter").addEventListener("change", (event) => {
      gradeFilter = event.target.value;
      target.querySelector("tbody").innerHTML = renderRows(filterRates());
      bindRowActions();
    });
    target.querySelector(".search-input").addEventListener("input", (event) => {
      searchTerm = event.target.value;
      target.querySelector("tbody").innerHTML = renderRows(filterRates());
      bindRowActions();
    });
  }

  function openFeeStructureForm(target, subjects, existing = null) {
    if (!subjects.length) {
      showToast("Add a subject in Subjects before configuring class fees.", "error");
      return;
    }
    const editing = Boolean(existing);
    const root = target.querySelector("#fee-rule-modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="fee-rule-title" style="max-width:480px">
          <div class="modal-heading"><div><h2 id="fee-rule-title">${editing ? "Edit class-subject fee" : "Add class-subject fee"}</h2><p>Set the standard monthly rate for a grade and subject.</p></div><button class="icon-close" type="button" aria-label="Close">×</button></div>
          <form id="rate-form">
            <label class="field"><span>Class / grade *</span><input name="grade" value="${escapeHtml(existing?.grade || "")}" ${editing ? "readonly" : "required"} maxlength="80" placeholder="e.g. Grade 8"></label>
            <label class="field"><span>Subject *</span><select name="subject_id" ${editing ? "disabled" : "required"}><option value="">Choose subject</option>${subjects.map((subject) => `<option value="${escapeHtml(subject.id)}"${existing?.subject_id === subject.id ? " selected" : ""}>${escapeHtml(subject.subject_name)}</option>`).join("")}</select></label>
            <label class="field"><span>Monthly fee *</span><input name="monthly_fee" type="number" min="0" step="0.01" value="${existing ? escapeHtml(existing.monthly_fee) : ""}" required></label>
            <div class="form-actions"><button class="btn secondary" type="button" data-action="cancel">Cancel</button><button class="btn" type="submit">${editing ? "Save changes" : "Save fee rule"}</button></div>
          </form>
        </section>
      </div>`;
    root.querySelector(".icon-close").addEventListener("click", () => { root.innerHTML = ""; });
    root.querySelector("[data-action='cancel']").addEventListener("click", () => { root.innerHTML = ""; });
    root.querySelector("#rate-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const values = new FormData(event.currentTarget);
      const grade = existing ? existing.grade : String(values.get("grade") || "").trim();
      const subjectId = existing ? existing.subject_id : String(values.get("subject_id"));
      setBusy(true);
      const { error } = await supabaseClient.from("class_subject_fees").upsert({
        grade,
        subject_id: subjectId,
        monthly_fee: Number(values.get("monthly_fee")),
      }, { onConflict: "grade,subject_id" });
      setBusy(false);
      if (error) {
        showError(error, "Could not save class rate");
        return;
      }
      showToast("Class-subject fee saved.");
      await loadPage();
    });
  }

  async function renderAnnouncements(target) {
    const { data: announcements, error } = await supabaseClient
      .from("tuition_announcements")
      .select("id, title, body, is_published, published_at, created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;

    target.innerHTML = `
      ${pageHeader("Announcements", "Post notices for all linked parent and guardian accounts.")}
      <div class="split-layout">
        <section class="form-panel">
          <h2>Write an announcement</h2>
          <p class="form-intro">Published notices appear in the family portal. Unpublished notices remain staff-only.</p>
          <form id="announcement-form">
            <label class="field"><span>Title *</span><input name="title" maxlength="140" required></label>
            <label class="field"><span>Message *</span><textarea name="body" maxlength="4000" rows="6" required></textarea></label>
            <label class="check-row"><input name="is_published" type="checkbox" checked><span>Publish to families now</span></label>
            <div class="form-actions"><button class="btn" type="submit">Save announcement</button></div>
          </form>
        </section>
        <section class="table-card">
          <div class="table-head"><div><h2>Recent announcements <span class="subtle">(${announcements.length})</span></h2></div></div>
          <div class="announcement-list">${announcements.length ? announcements.map((item) => `
            <article class="announcement-card">
              <div class="announcement-meta">${item.is_published ? "Published" : "Draft"} · ${prettyDate(item.published_at || item.created_at)}</div>
              <h3>${escapeHtml(item.title)}</h3>
              <p>${escapeHtml(item.body).replace(/\n/g, "<br>")}</p>
              <button class="btn secondary btn-sm" type="button" data-action="toggle-announcement" data-id="${escapeHtml(item.id)}" data-published="${item.is_published}">${item.is_published ? "Unpublish" : "Publish"}</button>
            </article>`).join("") : `<div class="empty-state">No announcements yet.</div>`}</div>
        </section>
      </div>`;

    target.querySelector("#announcement-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const values = new FormData(event.currentTarget);
      const isPublished = values.get("is_published") === "on";
      setBusy(true);
      try {
        const { error: saveError } = await supabaseClient.from("tuition_announcements").insert({
          title: String(values.get("title") || "").trim(),
          body: String(values.get("body") || "").trim(),
          is_published: isPublished,
          published_at: isPublished ? new Date().toISOString() : null,
          created_by: currentUser?.id,
        });
        if (saveError) {
          showError(saveError, "Could not save announcement");
          return;
        }
        showToast(isPublished ? "Announcement published." : "Draft saved.");
        await renderAnnouncements(target);
      } catch (saveError) {
        showError(saveError, "Could not save announcement");
      } finally {
        setBusy(false);
      }
    });

    target.querySelectorAll("[data-action='toggle-announcement']").forEach((button) => {
      button.addEventListener("click", async () => {
        if (busy) return;
        const publish = button.dataset.published !== "true";
        setBusy(true);
        try {
          const { error: updateError } = await supabaseClient.from("tuition_announcements")
            .update({
              is_published: publish,
              published_at: publish ? new Date().toISOString() : null,
            })
            .eq("id", button.dataset.id);
          if (updateError) {
            showError(updateError, "Could not update announcement");
            return;
          }
          showToast(publish ? "Announcement published." : "Announcement unpublished.");
          await renderAnnouncements(target);
        } catch (updateError) {
          showError(updateError, "Could not update announcement");
        } finally {
          setBusy(false);
        }
      });
    });
  }

  async function renderAssessments(target) {
    const [students, subjects, assessmentResult] = await Promise.all([
      getStudents(true),
      getSubjects(),
      supabaseClient.from("student_assessments")
        .select("id, student_id, subject_id, assessment_name, assessed_on, marks_obtained, total_marks, teacher_note, students(student_name, grade), subjects(subject_name)")
        .order("assessed_on", { ascending: false })
        .limit(300),
    ]);
    if (assessmentResult.error) throw assessmentResult.error;
    const assessments = assessmentResult.data || [];

    target.innerHTML = `
      ${pageHeader("Grades", "Record assessment results and share them with linked families.")}
      <div class="split-layout">
        <section class="form-panel">
          <h2>Record an assessment</h2>
          <form id="assessment-form">
            <label class="field"><span>Student *</span><select name="student_id" required><option value="">Choose student</option>${students.map((student) => `<option value="${escapeHtml(student.id)}">${escapeHtml(student.student_name)} · ${escapeHtml(student.grade)}</option>`).join("")}</select></label>
            <label class="field"><span>Subject *</span><select name="subject_id" required><option value="">Choose subject</option>${subjects.map((subject) => `<option value="${escapeHtml(subject.id)}">${escapeHtml(subject.subject_name)}</option>`).join("")}</select></label>
            <div class="form-grid">
              <label class="field"><span>Assessment name *</span><input name="assessment_name" maxlength="140" placeholder="e.g. Unit test 1" required></label>
              <label class="field"><span>Date *</span><input name="assessed_on" type="date" value="${todayISO()}" required></label>
              <label class="field"><span>Marks scored *</span><input name="marks_obtained" type="number" min="0" step="0.01" required></label>
              <label class="field"><span>Total marks *</span><input name="total_marks" type="number" min="0.01" step="0.01" required></label>
            </div>
            <label class="field"><span>Teacher note (optional)</span><textarea name="teacher_note" maxlength="1000" rows="3"></textarea></label>
            <div class="form-actions"><button class="btn" type="submit"${students.length && subjects.length ? "" : " disabled"}>Save result</button></div>
          </form>
        </section>
        <section class="table-card">
          <div class="table-head"><div><h2>Recent results <span class="subtle">(${assessments.length})</span></h2></div></div>
          <div class="table-scroll"><table><thead><tr><th>Date</th><th>Student</th><th>Assessment</th><th>Subject</th><th>Score</th><th>Note</th></tr></thead><tbody>${assessments.map((item) => `<tr><td>${prettyDate(item.assessed_on)}</td><td><strong>${escapeHtml(item.students?.student_name || "Student")}</strong><div class="recent-detail">${escapeHtml(item.students?.grade || "")}</div></td><td>${escapeHtml(item.assessment_name)}</td><td>${escapeHtml(item.subjects?.subject_name || "—")}</td><td><strong>${money(item.marks_obtained)} / ${money(item.total_marks)}</strong></td><td>${escapeHtml(item.teacher_note || "—")}</td></tr>`).join("") || `<tr><td colspan="6" class="table-empty">No assessment results recorded yet.</td></tr>`}</tbody></table></div>
        </section>
      </div>`;

    target.querySelector("#assessment-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const values = new FormData(event.currentTarget);
      const marks = Number(values.get("marks_obtained"));
      const total = Number(values.get("total_marks"));
      if (!Number.isFinite(marks) || !Number.isFinite(total) || total <= 0 || marks < 0 || marks > total) {
        showToast("Marks scored must be from 0 to the total marks.", "error");
        return;
      }
      setBusy(true);
      try {
        const { error: saveError } = await supabaseClient.from("student_assessments").insert({
          student_id: String(values.get("student_id")),
          subject_id: String(values.get("subject_id")),
          assessment_name: String(values.get("assessment_name") || "").trim(),
          assessed_on: String(values.get("assessed_on")),
          marks_obtained: marks,
          total_marks: total,
          teacher_note: String(values.get("teacher_note") || "").trim() || null,
          created_by: currentUser?.id,
        });
        if (saveError) {
          showError(saveError, "Could not save assessment");
          return;
        }
        showToast("Assessment result saved and shared with the family.");
        await renderAssessments(target);
      } catch (saveError) {
        showError(saveError, "Could not save assessment");
      } finally {
        setBusy(false);
      }
    });
  }

  /* 7. Fee Payment Tab */
  async function renderFeePayment(target) {
    const students = await getStudents();
    const month = attendanceDraft.feeMonth || monthISO();
    const nextMonth = nextMonthISO(month);
    const [memberships, payments, feeStatusResult] = await Promise.all([
      getStudentSubjects(true),
      getPayments(month, nextMonth),
      supabaseClient.from("student_fee_status")
        .select("student_id, billing_month, status, amount")
        .eq("billing_month", month),
    ]);
    if (feeStatusResult.error) throw feeStatusResult.error;
    const feeStatusByStudent = new Map((feeStatusResult.data || []).map((item) => [item.student_id, item]));
    const activeStudents = students.filter((s) => s.is_active);
    const expectedByStudent = Object.fromEntries(activeStudents.map((s) => [s.id, 0]));
    memberships.forEach((m) => {
      expectedByStudent[m.student_id] = (expectedByStudent[m.student_id] || 0) + Number(m.monthly_fee || 0);
    });
    const paidByStudent = {};
    payments.forEach((p) => {
      paidByStudent[p.student_id] = (paidByStudent[p.student_id] || 0) + Number(p.amount || 0);
    });
    const expected = Object.values(expectedByStudent).reduce((sum, v) => sum + v, 0);
    const ledgerEntries = activeStudents.map((s) => {
      const exp = expectedByStudent[s.id] || 0;
      const manualStatus = feeStatusByStudent.get(s.id);
      const paid = manualStatus ? Number(manualStatus.amount || 0) : (paidByStudent[s.id] || 0);
      const balance = Math.max(0, exp - paid);
      const status = manualStatus
        ? (manualStatus.status === "paid" ? "Paid" : "Unpaid")
        : (exp === 0 || balance === 0 ? "Paid" : "Unpaid");
      return { student: s, expected: exp, paid, balance, status };
    });
    const received = ledgerEntries.reduce((sum, entry) => sum + entry.paid, 0);
    const outstanding = ledgerEntries.reduce((sum, entry) => sum + entry.balance, 0);
    const pct = expected > 0 ? Math.min(100, Math.round((received / expected) * 100)) : 0;

    const filterLedger = () => ledgerEntries.filter((entry) => {
      const matchStatus = !statusFilter || entry.status.toLowerCase() === statusFilter;
      const matchText = `${entry.student.student_name} ${entry.student.grade}`.toLowerCase().includes(searchTerm.toLowerCase());
      return matchStatus && matchText;
    });

    const renderLedgerRows = (items) => items.length ? items.map((entry) => `<tr>
      <td><strong>${escapeHtml(entry.student.student_name)}</strong><div class="recent-detail">${escapeHtml(entry.student.grade)}</div></td>
      <td>${money(entry.expected)}</td>
      <td>${money(entry.paid)}</td>
      <td><strong>${money(entry.balance)}</strong></td>
      <td><span class="badge${entry.status === "Unpaid" ? " pending" : ""}">${entry.status}</span></td>
      <td><div class="table-actions"><button class="btn secondary btn-sm" type="button" data-action="set-fee-status" data-student="${escapeHtml(entry.student.id)}" data-status="${entry.status === "Paid" ? "unpaid" : "paid"}">Mark ${entry.status === "Paid" ? "unpaid" : "paid"}</button><button class="btn ghost btn-sm" type="button" data-action="quick-pay" data-student="${escapeHtml(entry.student.id)}" data-amount="${entry.balance || entry.expected}">Record amount</button></div></td>
    </tr>`).join("") : `<tr><td colspan="6" class="table-empty">No student fee records match this filter.</td></tr>`;

    target.innerHTML = `
      ${pageHeader("Fee Payment", "Monthly collection ledger, balances, and payment recording.", `<button class="btn" type="button" data-action="record-payment"${activeStudents.length ? "" : " disabled"}>+ Record Payment</button>`)}
      <section class="stats-grid">
        ${statCard("Expected this month", money(expected), `${activeStudents.length} active students`, navIcons["class-subject_fees"])}
        ${statCard("Marked paid", money(received), "Based on payment records or staff status", navIcons.fee_payment)}
        ${statCard("Outstanding", money(outstanding), "Remaining balance", navIcons.attendance)}
        ${statCard("Collection rate", `${pct}%`, "Of monthly expected", navIcons.subjects)}
      </section>
      <section class="table-card" style="margin-bottom:18px">
        <div class="table-head">
          <h2>Fee collection ledger</h2>
          <div class="table-tools">
            <input class="pill-input" id="billing-month" type="month" value="${escapeHtml(month.slice(0, 7))}" aria-label="Billing month">
            <select class="pill-select" id="fee-status-filter" aria-label="Filter by payment status">
              <option value="">All statuses</option>
              <option value="paid"${statusFilter === "paid" ? " selected" : ""}>Paid</option>
              <option value="unpaid"${statusFilter === "unpaid" ? " selected" : ""}>Unpaid</option>
            </select>
            <input class="search-input" type="search" placeholder="Search student…" value="${escapeHtml(searchTerm)}" aria-label="Search student fees">
          </div>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr><th>Student</th><th>Expected</th><th>Paid</th><th>Balance</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${renderLedgerRows(filterLedger())}</tbody>
          </table>
        </div>
      </section>
      <section class="table-card">
        <div class="table-head"><div><h2>Payment history <span class="subtle">(${payments.length})</span></h2><p class="subtle">Status changes do not create a receipt; use “Record amount” to log an actual payment.</p></div></div>
        <div class="table-scroll">
          <table>
            <thead><tr><th>Student</th><th>Paid on</th><th>For month</th><th>Method</th><th>Amount</th><th>Note</th></tr></thead>
            <tbody>${payments.map((payment) => `<tr><td><strong>${escapeHtml(payment.students?.student_name || "Student")}</strong></td><td>${prettyDate(payment.paid_on)}</td><td>${new Date(`${payment.billing_month}T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</td><td>${escapeHtml(payment.payment_method || "—")}</td><td><strong>${money(payment.amount)}</strong></td><td>${escapeHtml(payment.notes || "—")}</td></tr>`).join("") || `<tr><td colspan="6" class="table-empty">No payments recorded for this month.</td></tr>`}</tbody>
          </table>
        </div>
      </section>
      <div id="payment-modal-root"></div>`;

    const bindQuickPay = () => {
      target.querySelectorAll("[data-action='quick-pay']").forEach((btn) => {
        btn.addEventListener("click", () => {
          openPaymentForm(target, activeStudents, month, btn.dataset.student, btn.dataset.amount);
        });
      });
      target.querySelectorAll("[data-action='set-fee-status']").forEach((button) => {
        button.addEventListener("click", async () => {
          if (busy) return;
          const student = activeStudents.find((item) => item.id === button.dataset.student);
          if (!student) return;
          const status = button.dataset.status;
          setBusy(true);
          try {
            const { error: statusError } = await supabaseClient.from("student_fee_status").upsert({
              student_id: student.id,
              billing_month: month,
              status,
              amount: status === "paid" ? (expectedByStudent[student.id] || 0) : 0,
              updated_by: currentUser?.id,
              updated_at: new Date().toISOString(),
            }, { onConflict: "student_id,billing_month" });
            if (statusError) {
              showError(statusError, "Could not update monthly fee status");
              return;
            }
            showToast(`Fee marked ${status} for ${student.student_name}.`);
            await renderFeePayment(target);
          } catch (statusError) {
            showError(statusError, "Could not update monthly fee status");
          } finally {
            setBusy(false);
          }
        });
      });
    };
    bindQuickPay();

    target.querySelector("[data-action='record-payment']").addEventListener("click", () => {
      openPaymentForm(target, activeStudents, month);
    });
    target.querySelector("#billing-month").addEventListener("change", (event) => {
      attendanceDraft.feeMonth = `${event.target.value}-01`;
      renderFeePayment(target).catch((error) => showError(error, "Could not load fees"));
    });
    target.querySelector("#fee-status-filter").addEventListener("change", (event) => {
      statusFilter = event.target.value;
      target.querySelector("tbody").innerHTML = renderLedgerRows(filterLedger());
      bindQuickPay();
    });
    target.querySelector(".search-input").addEventListener("input", (event) => {
      searchTerm = event.target.value;
      target.querySelector("tbody").innerHTML = renderLedgerRows(filterLedger());
      bindQuickPay();
    });
  }

  function openPaymentForm(target, activeStudents, month, preselectedStudentId = "", preselectedAmount = "") {
    if (!activeStudents.length) {
      showToast("Enroll an active student before recording payments.", "error");
      return;
    }
    const root = target.querySelector("#payment-modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="payment-form-title" style="max-width:540px">
          <div class="modal-heading"><div><h2 id="payment-form-title">Record payment</h2><p>Payments can be partial. Select the billing month this payment covers.</p></div><button class="icon-close" type="button" aria-label="Close">×</button></div>
          <form id="payment-form">
            <label class="field"><span>Student *</span><select name="student_id" required><option value="">Choose student</option>${activeStudents.map((s) => `<option value="${escapeHtml(s.id)}"${preselectedStudentId === s.id ? " selected" : ""}>${escapeHtml(s.student_name)} · ${escapeHtml(s.grade)}</option>`).join("")}</select></label>
            <div class="form-grid">
              <label class="field"><span>Amount *</span><input name="amount" type="number" min="0.01" step="0.01" value="${Number(preselectedAmount) > 0 ? escapeHtml(preselectedAmount) : ""}" required></label>
              <label class="field"><span>Payment date *</span><input name="paid_on" type="date" value="${todayISO()}" required></label>
              <label class="field"><span>For month *</span><input name="billing_month" type="month" value="${escapeHtml(month.slice(0, 7))}" required></label>
              <label class="field"><span>Method</span><select name="payment_method"><option value="">Not specified</option><option>Cash</option><option>Bank transfer</option><option>Mobile payment</option><option>Card</option><option>Other</option></select></label>
              <label class="field full"><span>Note (optional)</span><input name="notes" maxlength="300" placeholder="Receipt number or short note"></label>
            </div>
            <div class="form-actions"><button class="btn secondary" type="button" data-action="cancel">Cancel</button><button class="btn" type="submit">Record Payment</button></div>
          </form>
        </section>
      </div>`;
    root.querySelector(".icon-close").addEventListener("click", () => { root.innerHTML = ""; });
    root.querySelector("[data-action='cancel']").addEventListener("click", () => { root.innerHTML = ""; });
    root.querySelector("#payment-form").addEventListener("submit", async (event) => {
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

  try {
    const savedAppearance = localStorage.getItem(appearanceKey);
    applyTheme(savedAppearance === "dark" || savedAppearance === "blue" ? savedAppearance : "light", false);
  } catch (error) {
    applyTheme("light", false);
    showError(error, "Could not load appearance preference");
  }
  boot();
})();
