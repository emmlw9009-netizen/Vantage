/** Entry for the single-file Claude Artifact build (scripts/build-claude-preview.mjs). host.ts must stay the first import. */
import "./host";
import { createRoot } from "react-dom/client";
import { App } from "./app";

function mount() {
  let el = document.getElementById("vantage-root");
  if (!el) {
    el = document.createElement("div");
    el.id = "vantage-root";
    document.body.appendChild(el);
  }
  el.style.display = "contents"; // the page's own blocks lay out against <body>, as in Next
  createRoot(el).render(<App />);
}

if (document.body) mount();
else document.addEventListener("DOMContentLoaded", mount);
