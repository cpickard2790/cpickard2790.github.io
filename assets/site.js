/*
 * Chad Pickard · Shared progressive enhancements
 * 2026-12-19
 *
 * Navigation, links and content are available without JavaScript.
 */

(function () {
  "use strict";

  function initialize() {
    var root = document.documentElement;
    var menu = document.querySelector(".menu");
    var year = document.getElementById("year");

    if (year) {
      year.textContent = String(new Date().getFullYear());
    }

    function readHash() {
      var hash = window.location.hash.slice(1);

      if (!hash) {
        return "";
      }

      try {
        return decodeURIComponent(hash);
      } catch (error) {
        return hash;
      }
    }

    function openFromHash() {
      var id = readHash();
      var target;
      var parent;
      var opened = false;

      if (!id) {
        return;
      }

      target = document.getElementById(id);

      if (!target) {
        return;
      }

      parent = target;

      while (parent && parent !== document.body) {
        if (parent.tagName === "DETAILS" && !parent.open) {
          parent.open = true;
          opened = true;
        }

        parent = parent.parentElement;
      }

      if (opened || target.tagName === "DETAILS") {
        window.requestAnimationFrame(function () {
          target.scrollIntoView({
            block: "start",
            behavior: "auto"
          });
        });
      }
    }

    window.addEventListener("hashchange", openFromHash);
    window.addEventListener("pageshow", openFromHash);

    openFromHash();

    /*
     * Repeat activation of the same fragment does not always
     * dispatch hashchange. Reopen a manually collapsed panel.
     */

    document.addEventListener("click", function (event) {
      var link;
      var url;

      if (!(event.target instanceof Element)) {
        return;
      }

      link = event.target.closest("a[href]");

      if (!link) {
        return;
      }

      if (menu && menu.open && menu.contains(link)) {
        menu.open = false;
      }

      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      try {
        url = new URL(link.href, window.location.href);
      } catch (error) {
        return;
      }

      if (
        url.origin === window.location.origin &&
        url.pathname === window.location.pathname &&
        url.search === window.location.search &&
        url.hash &&
        url.hash === window.location.hash
      ) {
        window.requestAnimationFrame(openFromHash);
      }
    });

    /*
     * Native details remains the mobile menu implementation.
     * JavaScript only adds convenient dismissal behavior.
     */

    if (menu) {
      var summary = menu.querySelector("summary");

      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && menu.open) {
          menu.open = false;

          if (summary) {
            summary.focus();
          }
        }
      });

      document.addEventListener("click", function (event) {
        if (menu.open && !menu.contains(event.target)) {
          menu.open = false;
        }
      });

      document.addEventListener("focusin", function (event) {
        if (menu.open && !menu.contains(event.target)) {
          menu.open = false;
        }
      });

      if (window.matchMedia) {
        var desktop = window.matchMedia("(min-width: 761px)");

        function closeOnDesktop(event) {
          if (event.matches) {
            menu.open = false;
          }
        }

        if (desktop.addEventListener) {
          desktop.addEventListener("change", closeOnDesktop);
        } else if (desktop.addListener) {
          desktop.addListener(closeOnDesktop);
        }
      }
    }

    /*
     * No initial hidden state. Observer failure cannot make
     * cards or their links disappear.
     */

    var items = document.querySelectorAll(".reveal");
    var reducedMotion = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (
      !items.length ||
      reducedMotion ||
      !("IntersectionObserver" in window)
    ) {
      return;
    }

    try {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            observer.unobserve(entry.target);
          }
        });
      }, {
        rootMargin: "0px 0px -4% 0px",
        threshold: 0.01
      });

      root.classList.add("js");

      items.forEach(function (item) {
        observer.observe(item);
      });
    } catch (error) {
      root.classList.remove("js");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, {
      once: true
    });
  } else {
    initialize();
  }
})();
