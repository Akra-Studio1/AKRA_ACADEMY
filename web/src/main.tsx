import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router";
import { MotionConfig } from "motion/react";
import App from "./App";
import { I18nProvider } from "@/i18n/I18n";
import { HolidayProvider } from "@/holiday/Holiday";
import "./styles.css";

// HashRouter: сайт работает на любом статическом хостинге без настройки переадресаций.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <I18nProvider><HolidayProvider><HashRouter><App /></HashRouter></HolidayProvider></I18nProvider>
    </MotionConfig>
  </StrictMode>,
);
