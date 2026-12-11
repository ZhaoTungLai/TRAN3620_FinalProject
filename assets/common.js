(function () {
  "use strict";

  const root = document.documentElement;
  const page = document.body.dataset.page;
  const languageButton = document.querySelector(".language-toggle");
  const menuButton = document.querySelector(".menu-button");
  const navigation = document.querySelector(".site-nav");
  const storedLanguage = localStorage.getItem("medterm-language");

  function setLanguage(language) {
    const isChinese = language === "zh-Hant";
    root.classList.toggle("lang-zh", isChinese);
    root.lang = isChinese ? "zh-Hant" : "en";
    localStorage.setItem("medterm-language", root.lang);

    if (languageButton) {
      languageButton.setAttribute(
        "aria-label",
        isChinese ? "Switch interface to English" : "切換至繁體中文介面"
      );
      languageButton.setAttribute("aria-pressed", String(isChinese));
    }

    document.dispatchEvent(
      new CustomEvent("interface-language-change", {
        detail: { language: root.lang },
      })
    );
  }

  if (storedLanguage === "zh-Hant") {
    setLanguage("zh-Hant");
  } else {
    root.classList.remove("lang-zh");
    root.lang = "en";
  }

  languageButton?.addEventListener("click", function () {
    setLanguage(root.classList.contains("lang-zh") ? "en" : "zh-Hant");
  });

  menuButton?.addEventListener("click", function () {
    const isOpen = navigation?.classList.toggle("open") ?? false;
    menuButton.setAttribute("aria-expanded", String(isOpen));
  });

  navigation?.addEventListener("click", function (event) {
    if (event.target.closest("a")) {
      navigation.classList.remove("open");
      menuButton?.setAttribute("aria-expanded", "false");
    }
  });

  document.querySelectorAll("[data-nav]").forEach(function (link) {
    if (link.dataset.nav === page) {
      link.setAttribute("aria-current", "page");
    }
  });

  document.addEventListener("keydown", function (event) {
    const tag = document.activeElement?.tagName;
    if (
      event.key === "/" &&
      !["INPUT", "SELECT", "TEXTAREA"].includes(tag) &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      const search = document.getElementById("searchInput");
      if (search) {
        event.preventDefault();
        search.focus();
      }
    }
  });
})();
