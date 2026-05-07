import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { getRouter } from "./router";
import "./styles.css";

// Recuperação automática quando a internet volta + limpeza de caches obsoletos
// (causa comum de tela em branco/"Publish or update" presa após reconexão).
if (typeof window !== "undefined") {
  // Desregistra service workers antigos que possam estar servindo HTML obsoleto.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => regs.forEach((r) => r.unregister()))
      .catch(() => {});
  }

  // Limpa CacheStorage residual.
  if ("caches" in window) {
    caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
  }

  // Ao voltar da condição offline, recarrega uma única vez para pegar o estado fresco.
  let wasOffline = !navigator.onLine;
  window.addEventListener("offline", () => {
    wasOffline = true;
  });
  window.addEventListener("online", () => {
    if (!wasOffline) return;
    const FLAG = "__lov_online_reload";
    if (sessionStorage.getItem(FLAG)) return;
    sessionStorage.setItem(FLAG, "1");
    setTimeout(() => sessionStorage.removeItem(FLAG), 10_000);
    window.location.reload();
  });
}

const router = getRouter();

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
);