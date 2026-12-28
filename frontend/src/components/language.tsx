"use client";

import phrases from "@/lib/phrases.json";
import { useEffect, useSyncExternalStore } from "react";
const languages = { en: "English", hi: "हिन्दी", mr: "मराठी" };
const labels = {
  "Main navigation": ["मुख्य नेविगेशन", "मुख्य नेव्हिगेशन"],
  "Open navigation": ["मेन्यू खोलें", "मेनू उघडा"],
  "Close navigation": ["मेन्यू बंद करें", "मेनू बंद करा"],
  "Mobile navigation": ["मोबाइल मेन्यू", "मोबाइल मेनू"],
  "Quick links": ["त्वरित लिंक", "द्रुत दुवे"],
  "Search for intercity rides": ["शहरों के बीच सवारी खोजें", "आंतरशहरी प्रवास शोधा"],
  "Swap departure and destination": [
    "प्रस्थान और गंतव्य बदलें",
    "प्रस्थान आणि गंतव्याची अदलाबदल करा",
  ],
  "Nearby cities and recent searches": [
    "आसपास के शहर और हाल की खोजें",
    "जवळची शहरे आणि अलीकडील शोध",
  ],
  "Clear recent": ["हाल की खोजें हटाएँ", "अलीकडील शोध हटवा"],
  "Location unavailable. Choose a city.": [
    "लोकेशन उपलब्ध नहीं है। शहर चुनें।",
    "स्थान उपलब्ध नाही. शहर निवडा.",
  ],
  "Locating...": ["स्थान खोज रहे हैं…", "स्थान शोधत आहे…"],
  "No supported city within 80 km.": [
    "80 किमी के भीतर कोई उपलब्ध शहर नहीं है।",
    "80 किमीच्या आत कोणतेही उपलब्ध शहर नाही.",
  ],
  "Search for": ["खोज का प्रकार", "शोधाचा प्रकार"],
  "Share, safety and offline access": [
    "साझा करें, सुरक्षा और ऑफ़लाइन सुविधा",
    "शेअर करा, सुरक्षा आणि ऑफलाइन सुविधा",
  ],
  "Save offline": ["ऑफ़लाइन सहेजें", "ऑफलाइन जतन करा"],
  "View or remove offline copy": [
    "ऑफ़लाइन प्रति देखें या हटाएँ",
    "ऑफलाइन प्रत पहा किंवा हटवा",
  ],
  "Emergency dialler (112)": ["आपातकालीन डायलर (112)", "आपत्कालीन डायलर (112)"],
  "Share itinerary": ["यात्रा साझा करें", "प्रवास शेअर करा"],
  "Download sandbox invoice": ["बिल डाउनलोड करें", "बिल डाउनलोड करा"],
  "Find a ride": ["सवारी खोजें", "प्रवास शोधा"],
  "How it works": ["यह कैसे काम करता है", "हे कसे चालते"],
  Safety: ["सुरक्षा", "सुरक्षितता"],
  "My trips": ["मेरी यात्राएँ", "माझे प्रवास"],
  "Log in": ["लॉग इन करें", "लॉग इन करा"],
  "Publish a ride": ["सवारी प्रकाशित करें", "प्रवास जाहीर करा"],
  Home: ["होम", "मुख्यपृष्ठ"],
  Search: ["खोजें", "शोधा"],
  Publish: ["प्रकाशित करें", "जाहीर करा"],
  "Leaving from": ["कहाँ से", "कुठून"],
  "Going to": ["कहाँ तक", "कुठे"],
  "Select city": ["शहर चुनें", "शहर निवडा"],
  Date: ["तारीख", "तारीख"],
  Passengers: ["यात्री", "प्रवासी"],
  adult: ["वयस्क", "प्रौढ"],
  adults: ["वयस्क", "प्रौढ"],
  "Search rides": ["सवारी खोजें", "प्रवास शोधा"],
  "Searching.": ["खोज जारी है…", "शोधत आहे…"],
  "Choose two different cities for an intercity ride.": [
    "दो अलग-अलग शहर चुनें।",
    "दोन वेगवेगळी शहरे निवडा.",
  ],
  "Display name": ["नाम", "नाव"],
  "Email address": ["ईमेल पता", "ईमेल पत्ता"],
  Password: ["पासवर्ड", "पासवर्ड"],
  "Open dashboard": ["डैशबोर्ड खोलें", "डॅशबोर्ड उघडा"],
  passenger: ["यात्री", "प्रवासी"],
  driver: ["चालक", "चालक"],
  "Please wait.": ["कृपया प्रतीक्षा करें।", "कृपया थांबा."],
  "Create account": ["खाता बनाएँ", "खाते तयार करा"],
  "Create an account": ["खाता बनाएँ", "खाते तयार करा"],
  "Continue to ride": ["सवारी पर जाएँ", "प्रवास पहा"],
  "Continue to dashboard": ["डैशबोर्ड पर जाएँ", "डॅशबोर्ड पहा"],
  "Already registered? ": ["पहले से खाता है? ", "आधीच खाते आहे? "],
  "New to HumSafar? ": ["HumSafar पर नए हैं? ", "HumSafar वर नवीन आहात? "],
  "Use my location": ["मेरी लोकेशन का उपयोग करें", "माझे स्थान वापरा"],
  "City or landmark": ["शहर या स्थान", "शहर किंवा ठिकाण"],
  Pickup: ["चढ़ने की जगह", "बसण्याचे ठिकाण"],
  "Drop-off": ["उतरने की जगह", "उतरण्याचे ठिकाण"],
} as const;
function read(): keyof typeof languages {
  try {
    const value = localStorage.getItem("hs.language");
    return value === "hi" || value === "mr" ? value : "en";
  } catch {
    return "en";
  }
}
function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener("hs-language", update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener("hs-language", update);
  };
}
export function useLanguage() {
  const language = useSyncExternalStore(subscribe, read, () => "en" as const);
  function t(key: keyof typeof labels) {
    return language === "en" ? key : labels[key][language === "hi" ? 0 : 1];
  }
  return { language, t, translate: (text: string) => localize(text, language) };
}
export function Copy({ text }: { text: string }) {
  const { language } = useLanguage();
  return localize(text, language);
}
function localize(text: string, language: keyof typeof languages): string {
  // Older inbox entries and server errors still use the previous environment label.
  if (
    /^(Demo payout recorded|Referral credit earned|Use your last signed-in browser for demo|Offers require a local demo)/.test(
      text,
    )
  )
    text = text
      .replace("Demo payout", "Sandbox payout")
      .replace("next demo ride", "next ride")
      .replace("demo password", "test password")
      .replace("local demo fare", "sandbox fare");
  if (language === "en") return text;
  const key = text.trim();
  const pair = Object.hasOwn(phrases, key)
    ? phrases[key as keyof typeof phrases]
    : Object.hasOwn(labels, key)
      ? labels[key as keyof typeof labels]
      : undefined;
  const index = language === "hi" ? 0 : 1;
  if (pair) return text.replace(key, pair[index]);
  for (const prefix of [
    "Local SMS code ",
    "Local email code ",
    "New message from ",
    "Request for ",
    "Reserve for ",
    "Simulate payout · ",
    "Record payout ",
    "Stop ",
    "Driver identity test status: ",
  ]) {
    if (text.startsWith(prefix))
      return (
        localize(prefix.trim(), language) + " " + text.slice(prefix.length)
      );
  }
  if (
    / This listing will| Your seat hold| Your sandbox refund| A test refund/.test(
      text,
    )
  ) {
    for (const part of [
      "to",
      "Cancellation fee",
      "This listing will disappear from search.",
      "Your seat hold will be released.",
      "Your sandbox refund will be",
      "A test refund of",
      "may take time to appear.",
    ]) {
      text = text.replace(" " + part, " " + localize(part, language));
    }
  }
  return text;
}
export function Language() {
  const { language } = useLanguage();
  useEffect(() => {
    document.documentElement.lang = language + "-IN";
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.ready
        .then((reg) => reg.active?.postMessage({ type: "locale", language }))
        .catch(() => {});
    }
  }, [language]);
  return (
    <label className="flex items-center gap-2 text-sm font-semibold">
      <Copy text="Language" />
      <select
        id="hs-locale"
        className="rounded-xl border border-border bg-card p-2"
        value={language}
        onChange={(e) => {
          try {
            localStorage.setItem("hs.language", e.target.value);
            window.dispatchEvent(new Event("hs-language"));
          } catch {
            e.target.value = language;
          }
        }}
      >
        {Object.entries(languages).map(([key, label]) => (
          <option value={key} lang={key} key={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
