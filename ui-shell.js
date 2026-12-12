(function () {
  function goTab(id, btn, deps) {
    const currentViewId = document.querySelector(".view.on")?.id;
    const wasAddActive = currentViewId === "v-add";
    if (wasAddActive && id !== "add") deps.captureAddDraft?.();
    const nav = document.querySelector(".nav");
    const topbar = document.querySelector("#wrap > .topbar");
    document.querySelectorAll(".view").forEach((view) => view.classList.remove("on"));
    document.querySelectorAll(".nav button").forEach((button) => button.classList.remove("on"));
    document.getElementById(`v-${id}`).classList.add("on");
    if (btn && btn.id) btn.classList.add("on");
    if (topbar) topbar.classList.toggle("home-header", id === "dash");
    if (nav) nav.style.display = "flex";
    if (id === "dash") deps.renderDash();
    if (id === "hist") {
      deps.renderHist();
    }
    if (id === "ins") deps.renderIns();
    if (id === "groc") deps.renderGroceries();
    if (id === "list") {
      const sess = document.getElementById("sub-sess");
      const cal = document.getElementById("sub-cal");
      const sessTab = document.getElementById("st-sess");
      const calTab = document.getElementById("st-cal");
      if (sess) sess.style.display = "block";
      if (cal) cal.style.display = "none";
      if (sessTab) {
        sessTab.classList.add("on");
        sessTab.setAttribute("aria-selected", "true");
        sessTab.tabIndex = 0;
      }
      if (calTab) {
        calTab.classList.remove("on");
        calTab.setAttribute("aria-selected", "false");
        calTab.tabIndex = -1;
      }
      deps.renderSessions();
    }
    if (id === "add" && !wasAddActive && !deps.hasAddDraft?.()) deps.setAddMode(deps.getAddMode());
  }

  function setAddMode(mode, deps) {
    deps.setAddModeState(mode);
    document.querySelectorAll('[id^="addTab-"]').forEach((element) => {
      const selected = element.id === `addTab-${mode}`;
      element.classList.toggle("on", selected);
      element.setAttribute("aria-selected", String(selected));
      element.tabIndex = selected ? 0 : -1;
    });
    const hint = document.getElementById("addModeHint");
    if (hint) {
      hint.textContent = mode === "expense"
        ? "Select a category first, then a sub-category, and log the amount in one simple flow."
        : mode === "income"
          ? "Choose the income category and record the incoming amount."
          : "Transfers with people count as income or spending; transfers between your own accounts do not.";
    }
    deps.resetExpPath();
  }

  function showSubTab(id, deps) {
    document.querySelectorAll('[id^="st-"]').forEach((tab) => {
      const selected = tab.id === `st-${id}`;
      tab.classList.toggle("on", selected);
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    document.getElementById("sub-sess").style.display = id === "sess" ? "block" : "none";
    document.getElementById("sub-cal").style.display = id === "cal" ? "block" : "none";
    if (id === "sess") deps.renderSessions();
    if (id === "cal") deps.renderCalendarView();
  }

  function openListSessions(deps) {
    goTab("list", document.getElementById("navList"), deps);
    showSubTab("sess", deps);
  }

  function openCalendarView(deps) {
    goTab("list", document.getElementById("navList"), deps);
    showSubTab("cal", deps);
    document.getElementById("sub-cal")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function openCategoriesManager(deps) {
    deps.renderCategoryManager();
    document.getElementById("catMgrMod").classList.add("on");
  }

  function closeCategoriesManager() {
    document.getElementById("catMgrMod").classList.remove("on");
  }

  window.MoneyNestUI = {
    goTab,
    setAddMode,
    showSubTab,
    openListSessions,
    openCalendarView,
    openCategoriesManager,
    closeCategoriesManager
  };
})();
