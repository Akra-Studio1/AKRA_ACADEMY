import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, HashRouter } from "react-router";
import { MotionConfig } from "motion/react";
import App from "./App";
import { Backdrop } from "@/scene/Backdrop";
import { I18nProvider } from "@/i18n/I18n";
import { AuthProvider } from "@/auth/Auth";
import { HolidayProvider } from "@/holiday/Holiday";
import { ToastProvider } from "@/shared/ui/kit";
import "./styles.css";

// На Cloudflare — обычные адреса (/courses/techlab). VITE_HASH=1 включает адреса через # для статического предпросмотра.
const page = <I18nProvider><AuthProvider><HolidayProvider><ToastProvider><Backdrop /><App /></ToastProvider></HolidayProvider></AuthProvider></I18nProvider>;
createRoot(document.getElementById("root")!).render(
  <StrictMode><MotionConfig reducedMotion="user">{import.meta.env.VITE_HASH ? <HashRouter>{page}</HashRouter> : <BrowserRouter basename={import.meta.env.BASE_URL}>{page}</BrowserRouter>}</MotionConfig></StrictMode>,
);
