/* Martha Mburli Lingong — site interactions */
(function () {
  "use strict";

  /* Sticky header shadow */
  const header = document.querySelector(".site-header");
  const onScroll = () => header && header.classList.toggle("scrolled", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* Mobile navigation */
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".site-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      nav.classList.toggle("open", !open);
    });
    nav.addEventListener("click", (e) => {
      if (e.target.closest("a")) {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* Mark current page in nav */
  const here = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll('.site-nav a[href]').forEach((link) => {
    const target = link.getAttribute("href").split("/").pop() || "index.html";
    if (target === here) link.setAttribute("aria-current", "page");
  });

  /* Reveal on scroll (respects reduced motion) */
  const reveals = document.querySelectorAll(".reveal");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce && "IntersectionObserver" in window && reveals.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("visible"));
  }

  /* Contact form: compose an email in the visitor's mail app (no backend) */
  const form = document.getElementById("contact-form");
  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = (id) => (document.getElementById(id) || {}).value || "";
      const subject = val("subject").trim() || "Website enquiry";
      const body = [
        "Name: " + val("name").trim(),
        "Email: " + val("email").trim(),
        "",
        val("message").trim()
      ].join("\n");
      const status = document.getElementById("form-status");
      if (status) {
        status.textContent = "Opening your email app — please press Send to deliver your message.";
      }
      window.location.href = "mailto:M.Lingong@derby.ac.uk?subject=" +
        encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    });
  }

  /* Portrait fallback if the photo cannot load */
  const portrait = document.querySelector(".portrait-frame img");
  if (portrait) {
    portrait.addEventListener("error", () => {
      if (!portrait.dataset.fallback) {
        portrait.dataset.fallback = "1";
        portrait.src = "assets/img/portrait-fallback.svg";
      }
    });
  }

  /* Footer year */
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
})();
