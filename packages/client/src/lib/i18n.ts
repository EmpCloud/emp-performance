import i18n, { type BackendModule } from "i18next";
import { initReactI18next } from "react-i18next";
import en from "@/locales/en.json";

// English stays available offline; other languages are fetched only when needed.
const translations = import.meta.glob<{ default: typeof en }>("../locales/*.json");
const supportedLanguages = ["en", "hi", "es", "fr", "de", "ar", "pt", "ja", "zh"];
const backend: BackendModule = {
  type: "backend",
  init() {},
  read(language, _namespace, callback) {
    const load = translations[`../locales/${language}.json`];
    if (!load) {
      callback(new Error(`Unsupported language: ${language}`), false);
      return;
    }
    load().then(
      (module) => callback(null, module.default),
      (error) => callback(error, false),
    );
  },
};

function applyDirection(language: string) {
  document.documentElement.setAttribute("dir", language === "ar" ? "rtl" : "ltr");
  document.documentElement.setAttribute("lang", language);
}

applyDirection("en");
i18n.on("languageChanged", (language: string) => {
  localStorage.setItem("emp-performance-language", language);
  applyDirection(i18n.resolvedLanguage || language);
});

i18n.use(backend).use(initReactI18next).init({
  resources: { en: { translation: en } },
  partialBundledLanguages: true,
  supportedLngs: supportedLanguages,
  load: "languageOnly",
  lng: localStorage.getItem("emp-performance-language") || "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export default i18n;
