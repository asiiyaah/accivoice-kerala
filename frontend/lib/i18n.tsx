"use client";

/**
 * Witness-facing interface language: English or Malayalam.
 * Only the citizen area provides a language (see app/(citizen)/layout.tsx); staff
 * consoles have no provider and always render English.
 *
 * Translations were written for clarity under stress — short, everyday Malayalam.
 * Have a native speaker review wording before a public launch.
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Lang = "en" | "ml";

const STRINGS = {
  // ---- common
  "common.home": { en: "Home", ml: "ഹോം" },
  "common.back": { en: "Back", ml: "തിരികെ" },
  "common.signIn": { en: "Sign in", ml: "ലോഗിൻ" },
  "common.myReports": { en: "My reports", ml: "എന്റെ റിപ്പോർട്ടുകൾ" },
  "common.cancel": { en: "Cancel", ml: "റദ്ദാക്കുക" },
  "common.call112": { en: "Call 112", ml: "112-ൽ വിളിക്കൂ" },
  "common.dangerQ": { en: "Someone in immediate danger?", ml: "ആരെങ്കിലും അപകടനിലയിലാണോ?" },
  "common.dangerA": { en: "Call emergency services", ml: "അടിയന്തര സേവനത്തെ വിളിക്കൂ" },
  "common.prototype": {
    en: "Prototype — responses are simulated. No real emergency service is contacted.",
    ml: "പ്രോട്ടോടൈപ്പ് — പ്രതികരണങ്ങൾ സിമുലേറ്റ് ചെയ്തവയാണ്. യഥാർത്ഥ അടിയന്തര സേവനങ്ങളെ ബന്ധപ്പെടുന്നില്ല.",
  },
  "common.offline": {
    en: "You're offline — your report can't be sent yet. If someone is in danger, call 112.",
    ml: "നിങ്ങൾ ഓഫ്‌ലൈനാണ് — റിപ്പോർട്ട് ഇപ്പോൾ അയയ്ക്കാനാവില്ല. ആരെങ്കിലും അപകടത്തിലാണെങ്കിൽ 112-ൽ വിളിക്കൂ.",
  },
  "common.demo": { en: "Demo", ml: "ഡെമോ" },
  "common.live": { en: "Live", ml: "ലൈവ്" },
  "lang.switchTo": { en: "മലയാളം", ml: "English" },
  "lang.switchLabel": { en: "Switch to Malayalam", ml: "ഇംഗ്ലീഷിലേക്ക് മാറുക" },

  // ---- steps
  "step.speak": { en: "Speak", ml: "സംസാരിക്കൂ" },
  "step.check": { en: "Check", ml: "പരിശോധന" },
  "step.details": { en: "Details", ml: "വിവരങ്ങൾ" },
  "step.sent": { en: "Sent", ml: "അയച്ചു" },
  "step.of": { en: "Step {n} of 4", ml: "4-ൽ {n}-ാം ഘട്ടം" },

  // ---- home
  "home.eyebrow": { en: "Report an accident", ml: "അപകടം റിപ്പോർട്ട് ചെയ്യുക" },
  "home.subA": { en: "Saw an accident?", ml: "" },
  "home.subB": { en: "Just say what you see.", ml: "കണ്ടത് പറഞ്ഞാൽ മതി." },
  "home.subC": { en: "We'll get the right help moving.", ml: "ശരിയായ സഹായം ഞങ്ങൾ എത്തിക്കും." },
  "home.btn1": { en: "Report", ml: "അപകടം" },
  "home.btn2": { en: "accident", ml: "റിപ്പോർട്ട് ചെയ്യൂ" },
  "home.tap": { en: "Tap & speak", ml: "ടാപ്പ് ചെയ്ത് സംസാരിക്കൂ" },
  "home.how1t": { en: "Speak", ml: "സംസാരിക്കൂ" },
  "home.how1d": { en: "Malayalam, Manglish or English", ml: "മലയാളം, മംഗ്ലീഷ് അല്ലെങ്കിൽ ഇംഗ്ലീഷ്" },
  "home.how2t": { en: "Check", ml: "ഉറപ്പാക്കൂ" },
  "home.how2d": { en: "Confirm what we understood", ml: "ഞങ്ങൾ മനസ്സിലാക്കിയത് ഉറപ്പാക്കൂ" },
  "home.how3t": { en: "Help moves", ml: "സഹായം എത്തുന്നു" },
  "home.how3d": { en: "Police, ambulance, hospital", ml: "പോലീസ്, ആംബുലൻസ്, ആശുപത്രി" },
  "home.staffTitle": { en: "For emergency services", ml: "അടിയന്തര സേവനങ്ങൾക്ക്" },
  "home.staffSub": { en: "Sign in to your console", ml: "നിങ്ങളുടെ കൺസോളിൽ ലോഗിൻ ചെയ്യൂ" },
  "home.staffPolice": { en: "Police", ml: "പോലീസ്" },
  "home.staffHospital": { en: "Hospital", ml: "ആശുപത്രി" },
  "home.staffAdmin": { en: "Admin", ml: "അഡ്മിൻ" },
  "home.yourReport": { en: "Your report", ml: "നിങ്ങളുടെ റിപ്പോർട്ട്" },
  "home.track": { en: "Track", ml: "ട്രാക്ക് ചെയ്യൂ" },

  // ---- desktop side panel
  "aside.tagA": { en: "See an accident.", ml: "അപകടം കണ്ടോ?" },
  "aside.tagB": { en: "Speak naturally.", ml: "സ്വാഭാവികമായി സംസാരിക്കൂ." },
  "aside.tagC": { en: "Get the right help moving.", ml: "ശരിയായ സഹായം എത്തും." },
  "aside.how1": {
    en: "Describe the accident in Malayalam, Manglish or English. No forms.",
    ml: "മലയാളത്തിലോ മംഗ്ലീഷിലോ ഇംഗ്ലീഷിലോ അപകടം വിവരിക്കൂ. ഫോമുകൾ ഇല്ല.",
  },
  "aside.how2": { en: "See what we understood. Correct anything by voice.", ml: "ഞങ്ങൾ മനസ്സിലാക്കിയത് കാണൂ. എന്തും ശബ്ദത്തിലൂടെ തിരുത്താം." },
  "aside.how3": {
    en: "Police, ambulance, hospital and traffic teams are coordinated.",
    ml: "പോലീസ്, ആംബുലൻസ്, ആശുപത്രി, ഗതാഗത സംഘങ്ങളെ ഏകോപിപ്പിക്കുന്നു.",
  },
  "aside.proto": { en: "Prototype — responses are simulated.", ml: "പ്രോട്ടോടൈപ്പ് — പ്രതികരണങ്ങൾ സിമുലേറ്റ് ചെയ്തവ." },

  // ---- location chip
  "loc.near": { en: "Near {place}", ml: "{place}-ന് സമീപം" },
  "loc.detected": { en: "Location detected", ml: "ലൊക്കേഷൻ കണ്ടെത്തി" },
  "loc.shared": { en: "· shared with report", ml: "· റിപ്പോർട്ടിനൊപ്പം പങ്കിടും" },
  "loc.finding": { en: "Finding your location…", ml: "ലൊക്കേഷൻ കണ്ടെത്തുന്നു…" },
  "loc.denied": { en: "Location blocked — just say where you are", ml: "ലൊക്കേഷൻ തടഞ്ഞിരിക്കുന്നു — സ്ഥലം പറഞ്ഞാൽ മതി" },
  "loc.unavailable": { en: "Location unavailable — say where you are", ml: "ലൊക്കേഷൻ ലഭ്യമല്ല — സ്ഥലം പറയൂ" },
  "loc.share": { en: "Share my location", ml: "എന്റെ ലൊക്കേഷൻ പങ്കിടൂ" },

  // ---- report intro
  "intro.title": { en: "Tell us like you'd tell a friend.", ml: "ഒരു സുഹൃത്തിനോട് പറയുന്നതുപോലെ പറയൂ." },
  "intro.sub": { en: "No forms. Just mention these if you can:", ml: "ഫോമുകൾ ഇല്ല. കഴിയുമെങ്കിൽ ഇവ പറയൂ:" },
  "intro.whereT": { en: "Where", ml: "എവിടെ" },
  "intro.whereD": { en: "Junction, landmark or road name", ml: "ജംഗ്ഷൻ, അടയാളം അല്ലെങ്കിൽ റോഡിന്റെ പേര്" },
  "intro.vehT": { en: "Vehicles", ml: "വാഹനങ്ങൾ" },
  "intro.vehD": { en: "Bike, car, bus, auto, lorry…", ml: "ബൈക്ക്, കാർ, ബസ്, ഓട്ടോ, ലോറി…" },
  "intro.injT": { en: "Injuries", ml: "പരിക്കുകൾ" },
  "intro.injD": { en: "Is anyone hurt?", ml: "ആർക്കെങ്കിലും പരിക്കുണ്ടോ?" },
  "intro.roadT": { en: "Road", ml: "റോഡ്" },
  "intro.roadD": { en: "Is traffic blocked?", ml: "ഗതാഗതം തടസ്സപ്പെട്ടോ?" },
  "intro.example": { en: "For example", ml: "ഉദാഹരണം" },
  "intro.start": { en: "Start speaking", ml: "സംസാരിച്ചു തുടങ്ങൂ" },

  // ---- listening
  "listen.understanding": { en: "Understanding", ml: "മനസ്സിലാക്കുന്നു" },
  "listen.listening": { en: "Listening", ml: "കേൾക്കുന്നു" },
  "listen.ready": { en: "Ready", ml: "തയ്യാർ" },
  "listen.words": { en: "{n} words", ml: "{n} വാക്കുകൾ" },
  "listen.word": { en: "1 word", ml: "1 വാക്ക്" },
  "listen.keepGoing": { en: "Keep going, or tap Done.", ml: "തുടരൂ, അല്ലെങ്കിൽ 'കഴിഞ്ഞു' ടാപ്പ് ചെയ്യൂ." },
  "listen.what": { en: "What happened?", ml: "എന്താണ് സംഭവിച്ചത്?" },
  "listen.placeholder": { en: "Describe the accident — type or dictate here…", ml: "അപകടം വിവരിക്കൂ — ഇവിടെ ടൈപ്പ് ചെയ്യൂ അല്ലെങ്കിൽ ഡിക്റ്റേറ്റ് ചെയ്യൂ…" },
  "listen.wisprTitle": { en: "Dictate with Wispr Flow", ml: "Wispr Flow ഉപയോഗിച്ച് ഡിക്റ്റേറ്റ് ചെയ്യൂ" },
  "listen.wisprHow": {
    en: "Wispr Flow is a separate dictation app. Keep this text box focused, then hold its dictation key and speak — Fn on Mac, Ctrl + Win (or Caps Lock) on Windows. Your words will appear here.",
    ml: "Wispr Flow ഒരു വേറിട്ട ഡിക്റ്റേഷൻ ആപ്പാണ്. ഈ ടെക്സ്റ്റ് ബോക്സ് തുറന്നിരിക്കുമ്പോൾ അതിന്റെ കീ അമർത്തിപ്പിടിച്ച് സംസാരിക്കൂ — Mac-ൽ Fn, Windows-ൽ Ctrl + Win (അല്ലെങ്കിൽ Caps Lock). നിങ്ങളുടെ വാക്കുകൾ ഇവിടെ എത്തും.",
  },
  "listen.wisprNo": { en: "No Wispr Flow? Tap the mic below.", ml: "Wispr Flow ഇല്ലേ? താഴെയുള്ള മൈക്കിൽ ടാപ്പ് ചെയ്യൂ." },
  "listen.wisprNoMic": {
    en: "No Wispr Flow? Open this page in Chrome or Edge to use the mic, or type.",
    ml: "Wispr Flow ഇല്ലേ? മൈക്കിനായി ഈ പേജ് Chrome-ലോ Edge-ലോ തുറക്കൂ, അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യൂ.",
  },
  "listen.wisprOk": { en: "Got it", ml: "ശരി" },
  "home.wispr": { en: "Dictate here with Wispr Flow", ml: "Wispr Flow ഉപയോഗിച്ച് ഇവിടെ ഡിക്റ്റേറ്റ് ചെയ്യൂ" },
  "listen.wisprQ": { en: "Using Wispr Flow?", ml: "Wispr Flow ഉപയോഗിക്കുന്നുണ്ടോ?" },
  "listen.wisprA": {
    en: "Wispr Flow is a separate dictation app: hold its key and speak to type here. Or use the browser microphone below.",
    ml: "Wispr Flow വേറിട്ട ഡിക്റ്റേഷൻ ആപ്പാണ്: അതിന്റെ കീ അമർത്തിപ്പിടിച്ച് സംസാരിച്ചാൽ ഇവിടെ എഴുതപ്പെടും. അല്ലെങ്കിൽ താഴെയുള്ള ബ്രൗസർ മൈക്ക് ഉപയോഗിക്കൂ.",
  },
  "listen.done": { en: "Done speaking", ml: "സംസാരിച്ചു കഴിഞ്ഞു" },
  "listen.understandingDots": { en: "Understanding…", ml: "മനസ്സിലാക്കുന്നു…" },
  "listen.clear": { en: "Clear and start over", ml: "മായ്ച്ച് വീണ്ടും തുടങ്ങൂ" },
  "listen.signInNeeded": {
    en: "The server needs you to sign in before it can understand your report.",
    ml: "റിപ്പോർട്ട് മനസ്സിലാക്കാൻ ആദ്യം ലോഗിൻ ചെയ്യണം.",
  },
  "listen.kept": {
    en: "What you said is kept. If someone is in danger, call 112 now.",
    ml: "നിങ്ങൾ പറഞ്ഞത് സൂക്ഷിച്ചിട്ടുണ്ട്. ആരെങ്കിലും അപകടത്തിലാണെങ്കിൽ ഇപ്പോൾ തന്നെ 112-ൽ വിളിക്കൂ.",
  },
  "listen.createAccount": { en: "Create account", ml: "അക്കൗണ്ട് ഉണ്ടാക്കൂ" },
  "listen.speechLang": { en: "Speech language", ml: "സംസാര ഭാഷ" },

  // ---- voice button
  "voice.tap": { en: "Use browser mic", ml: "ബ്രൗസർ മൈക്ക് ഉപയോഗിക്കുക" },
  "voice.listening": { en: "Browser mic listening — tap to stop", ml: "ബ്രൗസർ മൈക്ക് കേൾക്കുന്നു — നിർത്താൻ ടാപ്പ് ചെയ്യൂ" },
  "voice.start": { en: "Start browser speech-to-text", ml: "ബ്രൗസറിലെ ശബ്ദ-ടെക്സ്റ്റ് ആരംഭിക്കുക" },
  "voice.stop": { en: "Stop listening", ml: "കേൾക്കൽ നിർത്തൂ" },
  "voice.unsupported": {
    en: "Browser speech-to-text isn't available here. Use Wispr Flow to dictate into the text box, open this page in Chrome or Edge, or type.",
    ml: "ഈ ബ്രൗസറിൽ ശബ്ദം ടെക്സ്റ്റാക്കൽ ലഭ്യമല്ല. ടെക്സ്റ്റ് ബോക്സിലേക്ക് ഡിക്റ്റേറ്റ് ചെയ്യാൻ Wispr Flow ഉപയോഗിക്കൂ, Chrome-ലോ Edge-ലോ ഈ പേജ് തുറക്കൂ, അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യൂ.",
  },
  "voice.denied": { en: "Microphone permission denied", ml: "മൈക്രോഫോൺ അനുമതി ലഭിച്ചില്ല" },
  "voice.retry": { en: "Couldn't hear that — try again", ml: "കേൾക്കാനായില്ല — വീണ്ടും ശ്രമിക്കൂ" },

  // ---- review
  "review.speakAgain": { en: "Speak again", ml: "വീണ്ടും പറയൂ" },
  "review.title": { en: "Here's what I understood.", ml: "ഞാൻ മനസ്സിലാക്കിയത് ഇതാണ്." },
  "review.updated": { en: "Updated with your correction. Look right now?", ml: "നിങ്ങളുടെ തിരുത്തൽ ചേർത്തു. ഇപ്പോൾ ശരിയാണോ?" },
  "review.isRight": {
    en: "Is this right? Nothing is sent until you confirm and submit.",
    ml: "ഇത് ശരിയാണോ? നിങ്ങൾ ഉറപ്പാക്കി അയയ്ക്കുന്നതുവരെ ഒന്നും അയയ്ക്കില്ല.",
  },
  "review.whereQ": { en: "Where did it happen?", ml: "എവിടെയാണ് സംഭവിച്ചത്?" },
  "review.whereA": {
    en: "Responders need a place. Tap Correct and say a junction or nearby landmark.",
    ml: "രക്ഷാപ്രവർത്തകർക്ക് സ്ഥലം അറിയണം. 'തിരുത്തുക' ടാപ്പ് ചെയ്ത് ജംഗ്ഷനോ അടുത്തുള്ള അടയാളമോ പറയൂ.",
  },
  "review.youSaid": { en: "What you said", ml: "നിങ്ങൾ പറഞ്ഞത്" },
  "review.correction": { en: "Correction", ml: "തിരുത്തൽ" },
  "review.fixQ": { en: "What should I fix?", ml: "എന്താണ് തിരുത്തേണ്ടത്?" },
  "review.fixEg": { en: "e.g. “I said Kakkanad, not Kalamassery”", ml: "ഉദാ: “കളമശ്ശേരി അല്ല, കാക്കനാട് ആണ്”" },
  "review.fixPlaceholder": { en: "Speak or type the correction…", ml: "തിരുത്തൽ പറയൂ അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യൂ…" },
  "review.sayCorrection": { en: "Say correction", ml: "തിരുത്തൽ പറയൂ" },
  "review.update": { en: "Update details", ml: "വിവരങ്ങൾ പുതുക്കൂ" },
  "review.updating": { en: "Updating…", ml: "പുതുക്കുന്നു…" },
  "review.correct": { en: "Correct", ml: "തിരുത്തുക" },
  "review.looksRight": { en: "Looks right", ml: "ശരിയാണ്" },
  "review.gapsIntro": { en: "If you know, tap Correct and tell us:", ml: "അറിയാമെങ്കിൽ 'തിരുത്തുക' ടാപ്പ് ചെയ്ത് പറയൂ:" },
  "review.gapsOk": { en: "It's fine to send without it.", ml: "ഇതില്ലാതെയും അയയ്ക്കാം." },
  "review.askInjury": { en: "is anyone hurt?", ml: "ആർക്കെങ്കിലും പരിക്കുണ്ടോ?" },
  "review.askRoad": { en: "is the road blocked?", ml: "റോഡ് തടസ്സപ്പെട്ടോ?" },
  "review.askVehicles": { en: "which vehicles are involved?", ml: "ഏതൊക്കെ വാഹനങ്ങൾ?" },

  // ---- accident summary
  "sum.draft": { en: "Incident draft", ml: "റിപ്പോർട്ട് കരട്" },
  "sum.confirmed": { en: "Confirmed by you", ml: "നിങ്ങൾ ഉറപ്പാക്കിയത്" },
  "sum.location": { en: "Location", ml: "സ്ഥലം" },
  "sum.notUnderstood": { en: "Not understood yet", ml: "ഇതുവരെ മനസ്സിലായില്ല" },
  "sum.vehicles": { en: "Vehicles", ml: "വാഹനങ്ങൾ" },
  "sum.notMentioned": { en: "Not mentioned", ml: "പറഞ്ഞിട്ടില്ല" },
  "sum.unclear": { en: "Unclear", ml: "വ്യക്തമല്ല" },
  "sum.injury": { en: "Injury", ml: "പരിക്ക്" },
  "sum.injuryYes": { en: "Reported", ml: "ഉണ്ട്" },
  "sum.injuryNo": { en: "None reported", ml: "റിപ്പോർട്ട് ചെയ്തിട്ടില്ല" },
  "sum.road": { en: "Road", ml: "റോഡ്" },
  "sum.roadYes": { en: "Blocked", ml: "തടസ്സപ്പെട്ടു" },
  "sum.roadNo": { en: "Not blocked", ml: "തടസ്സമില്ല" },
  "prio.CRITICAL": { en: "Critical priority", ml: "അതീവ ഗുരുതരം" },
  "prio.HIGH": { en: "High priority", ml: "ഉയർന്ന മുൻഗണന" },
  "prio.MEDIUM": { en: "Medium priority", ml: "ഇടത്തരം മുൻഗണന" },
  "prio.LOW": { en: "Low priority", ml: "കുറഞ്ഞ മുൻഗണന" },

  // ---- details
  "details.title": { en: "Almost done.", ml: "ഏതാണ്ട് കഴിഞ്ഞു." },
  "details.vehicleTitle": { en: "Vehicle details", ml: "വാഹനത്തിന്റെ വിവരങ്ങൾ" },
  "details.optional": { en: "optional", ml: "ഐച്ഛികം" },
  "details.vehicleHint": {
    en: "Add a plate or brief description if you know it. You can leave either blank.",
    ml: "അറിയാമെങ്കിൽ നമ്പർ പ്ലേറ്റോ ചെറിയ വിവരണമോ ചേർക്കാം. അറിയില്ലെങ്കിൽ ഒഴിവാക്കാം.",
  },
  "details.vehiclePlate": { en: "Registration plate (optional)", ml: "രജിസ്ട്രേഷൻ നമ്പർ (ഐച്ഛികം)" },
  "details.vehicleDescription": { en: "Description, e.g. damaged front (optional)", ml: "വിവരണം, ഉദാ: മുൻവശം തകർന്നു (ഐച്ഛികം)" },
  "details.sub": {
    en: "So we can send your tracking link — and responders can reach you if they need directions.",
    ml: "ട്രാക്കിംഗ് ലിങ്ക് അയയ്ക്കാനും, വഴി അറിയാൻ രക്ഷാപ്രവർത്തകർക്ക് നിങ്ങളെ ബന്ധപ്പെടാനും.",
  },
  "details.unpinnedQ": { en: "We can't pin “{place}” on the map.", ml: "“{place}” മാപ്പിൽ കണ്ടെത്താനായില്ല." },
  "details.unpinnedA": {
    en: "You can still send the report — sharing your location helps responders find it and assign the nearest hospital.",
    ml: "എങ്കിലും റിപ്പോർട്ട് അയയ്ക്കാം — ലൊക്കേഷൻ പങ്കിട്ടാൽ സ്ഥലം കണ്ടെത്താനും അടുത്തുള്ള ആശുപത്രിയെ ഏൽപ്പിക്കാനും സഹായിക്കും.",
  },
  "details.name": { en: "Name", ml: "പേര്" },
  "details.nameHint": { en: "So responders know who reported it", ml: "ആരാണ് റിപ്പോർട്ട് ചെയ്തതെന്ന് അറിയാൻ" },
  "details.namePh": { en: "Your name", ml: "നിങ്ങളുടെ പേര്" },
  "details.mobile": { en: "Mobile", ml: "മൊബൈൽ" },
  "details.mobileHint": { en: "Responders may call you for directions", ml: "വഴി ചോദിക്കാൻ രക്ഷാപ്രവർത്തകർ വിളിച്ചേക്കാം" },
  "details.email": { en: "Email", ml: "ഇമെയിൽ" },
  "details.emailHint": { en: "We'll send your tracking link here", ml: "ട്രാക്കിംഗ് ലിങ്ക് ഇവിടേക്ക് അയയ്ക്കും" },
  "details.voiceHint": {
    en: "Missed one? Use the browser mic again and say just that. Wispr Flow is a separate app; hold its key and dictate into any focused field.",
    ml: "ഒന്ന് വിട്ടുപോയോ? ബ്രൗസർ മൈക്ക് വീണ്ടും ഉപയോഗിച്ച് അത് മാത്രം പറയൂ. Wispr Flow വേറിട്ട ആപ്പാണ്; അതിന്റെ കീ അമർത്തിപ്പിടിച്ച് ഫോക്കസ് ചെയ്ത ഫീൽഡിലേക്ക് ഡിക്റ്റേറ്റ് ചെയ്യൂ.",
  },
  "details.sayAll": { en: "Say all your details", ml: "എല്ലാ വിവരങ്ങളും ഒരുമിച്ച് പറയൂ" },
  "details.sayAllEg": {
    en: "e.g. “My name is Athira, number 98470 01234, email athira at gmail dot com”",
    ml: "ഉദാ: “എന്റെ പേര് അതിര, നമ്പർ 98470 01234, ഇമെയിൽ athira at gmail dot com”",
  },
  "details.listeningAll": { en: "Listening… tap when done", ml: "കേൾക്കുന്നു… കഴിഞ്ഞാൽ ടാപ്പ് ചെയ്യൂ" },
  "details.filled": { en: "Filled: {fields}.", ml: "പൂരിപ്പിച്ചു: {fields}." },
  "details.missing": { en: "Still needed: {fields}.", ml: "ഇനി വേണ്ടത്: {fields}." },
  "details.nothing": {
    en: "Couldn't pick out a name, number or email — try again, or type it below.",
    ml: "പേര്, നമ്പർ, ഇമെയിൽ ഒന്നും കിട്ടിയില്ല — വീണ്ടും ശ്രമിക്കൂ, അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യൂ.",
  },
  "details.required": { en: "required", ml: "നിർബന്ധം" },
  "details.errName": { en: "Enter your name", ml: "പേര് നൽകൂ" },
  "details.errPhone": { en: "Enter your phone number", ml: "ഫോൺ നമ്പർ നൽകൂ" },
  "details.errPhoneBad": { en: "Enter a valid phone number", ml: "ശരിയായ ഫോൺ നമ്പർ നൽകൂ" },
  "details.errEmail": { en: "Enter your email", ml: "ഇമെയിൽ നൽകൂ" },
  "details.errEmailBad": { en: "Enter a valid email address", ml: "ശരിയായ ഇമെയിൽ വിലാസം നൽകൂ" },
  "details.remember": { en: "Remember these details on this device", ml: "ഈ വിവരങ്ങൾ ഈ ഉപകരണത്തിൽ ഓർത്തുവയ്ക്കുക" },
  "details.notSent": {
    en: "Your report was not sent — please try again. If someone is in danger, call 112.",
    ml: "റിപ്പോർട്ട് അയച്ചിട്ടില്ല — വീണ്ടും ശ്രമിക്കൂ. ആരെങ്കിലും അപകടത്തിലാണെങ്കിൽ 112-ൽ വിളിക്കൂ.",
  },
  "details.submit": { en: "Submit report", ml: "റിപ്പോർട്ട് അയയ്ക്കൂ" },
  "details.sending": { en: "Sending report…", ml: "അയയ്ക്കുന്നു…" },
  "details.privacy": {
    en: "Used for your tracking link and for responders to contact you. Hospitals don't see your contact details.",
    ml: "ട്രാക്കിംഗ് ലിങ്കിനും രക്ഷാപ്രവർത്തകർ ബന്ധപ്പെടാനും മാത്രം. ആശുപത്രികൾക്ക് നിങ്ങളുടെ ബന്ധപ്പെടൽ വിവരങ്ങൾ കാണാനാവില്ല.",
  },

  // ---- submitted
  "sent.title": { en: "Report sent.", ml: "റിപ്പോർട്ട് അയച്ചു." },
  "sent.sub": { en: "Help is being coordinated.", ml: "സഹായം ഏകോപിപ്പിക്കുന്നു." },
  "sent.id": { en: "Incident ID", ml: "റിപ്പോർട്ട് നമ്പർ" },
  "sent.registered": { en: "Incident registered", ml: "റിപ്പോർട്ട് രജിസ്റ്റർ ചെയ്തു" },
  "sent.done": { en: "Done", ml: "ചെയ്തു" },
  "sent.checking": { en: "Checking response status…", ml: "പ്രതികരണ നില പരിശോധിക്കുന്നു…" },
  "sent.staySafeA": { en: "Stay safe.", ml: "സുരക്ഷിതരായിരിക്കൂ." },
  "sent.staySafeB": {
    en: "Don't move injured people unless they're in immediate danger.",
    ml: "അടിയന്തര അപകടമില്ലെങ്കിൽ പരിക്കേറ്റവരെ നീക്കരുത്.",
  },
  "sent.savedToMine": { en: "Saved to My Reports", ml: "എന്റെ റിപ്പോർട്ടുകളിൽ സേവ് ചെയ്തു" },
  "sent.linkSent": { en: "Tracking link sent to {email}", ml: "ട്രാക്കിംഗ് ലിങ്ക് {email}-ലേക്ക് അയച്ചു" },
  "sent.simulated": { en: "simulated", ml: "സിമുലേഷൻ" },
  "sent.createToTrack": { en: "Create an account to track it", ml: "ട്രാക്ക് ചെയ്യാൻ അക്കൗണ്ട് ഉണ്ടാക്കൂ" },
  "sent.openEmail": {
    en: "Open the link in that email to create your account and follow live updates. Until then, this device keeps a copy of your report.",
    ml: "അക്കൗണ്ട് ഉണ്ടാക്കി തത്സമയ വിവരങ്ങൾ അറിയാൻ ആ ഇമെയിലിലെ ലിങ്ക് തുറക്കൂ. അതുവരെ ഈ ഉപകരണത്തിൽ റിപ്പോർട്ടിന്റെ ഒരു പകർപ്പ് ഉണ്ടാകും.",
  },
  "sent.track": { en: "Track the response", ml: "പ്രതികരണം ട്രാക്ക് ചെയ്യൂ" },
  "sent.viewSummary": { en: "View report summary", ml: "റിപ്പോർട്ട് സംഗ്രഹം കാണൂ" },
  "sent.guestEmail": {
    en: "Use the secure tracking link in that email to follow live response updates without an account. It shows operational status and a safe timeline only. Creating an account later is optional; the separate account setup link can claim this report.",
    ml: "അക്കൗണ്ട് ഇല്ലാതെ തത്സമയ വിവരങ്ങൾ അറിയാൻ ആ ഇമെയിലിലെ സുരക്ഷിത ട്രാക്കിംഗ് ലിങ്ക് ഉപയോഗിക്കൂ. അതിൽ പ്രതികരണ നിലയും സുരക്ഷിതമായ സമയക്രമവും മാത്രമേ കാണിക്കൂ. പിന്നീട് അക്കൗണ്ട് ഉണ്ടാക്കുന്നത് ഐച്ഛികമാണ്; പ്രത്യേക അക്കൗണ്ട് സജ്ജീകരണ ലിങ്ക് വഴി ഈ റിപ്പോർട്ട് അക്കൗണ്ടിലേക്ക് ചേർക്കാം.",
  },
  "sent.backHome": { en: "Back to home", ml: "ഹോമിലേക്ക് മടങ്ങൂ" },

  // ---- services & statuses (witness wording)
  "svc.police": { en: "Police", ml: "പോലീസ്" },
  "svc.ambulance": { en: "Ambulance", ml: "ആംബുലൻസ്" },
  "svc.hospital": { en: "Hospital", ml: "ആശുപത്രി" },
  "svc.traffic": { en: "Traffic", ml: "ഗതാഗതം" },
  "svc.incident": { en: "Incident", ml: "സംഭവം" },
  "svc.verification": { en: "Police check", ml: "പോലീസ് പരിശോധന" },
  "ver.PENDING": { en: "Checking", ml: "പരിശോധിക്കുന്നു" },
  "ver.VERIFIED": { en: "Verified", ml: "സ്ഥിരീകരിച്ചു" },
  "ver.REJECTED": { en: "Closed by police", ml: "പോലീസ് അവസാനിപ്പിച്ചു" },
  "st.WITHDRAWN": { en: "Withdrawn", ml: "പിൻവലിച്ചു" },
  "st.TRANSPORTING": { en: "To hospital", ml: "ആശുപത്രിയിലേക്ക്" },
  "st.AT_HOSPITAL": { en: "At hospital", ml: "ആശുപത്രിയിൽ എത്തി" },
  "track.toHospital": { en: "On the way to {name}", ml: "{name}-ലേക്ക് കൊണ്ടുപോകുന്നു" },
  "track.atHospital": { en: "The injured person is at {name}", ml: "പരിക്കേറ്റയാൾ {name}-ൽ എത്തി" },
  "track.closedThanks": { en: "Incident closed — thank you for reporting", ml: "സംഭവം അവസാനിച്ചു — റിപ്പോർട്ട് ചെയ്തതിന് നന്ദി" },
  "track.checking": { en: "Police are checking your report", ml: "പോലീസ് നിങ്ങളുടെ റിപ്പോർട്ട് പരിശോധിക്കുന്നു" },
  "track.rejected": { en: "Closed by police", ml: "പോലീസ് അവസാനിപ്പിച്ചു" },
  "st.WAITING": { en: "Waiting", ml: "കാത്തിരിക്കുന്നു" },
  "st.NOT_REQUIRED": { en: "Not needed", ml: "ആവശ്യമില്ല" },
  "st.PENDING": { en: "Waiting", ml: "കാത്തിരിക്കുന്നു" },
  "st.REQUESTED": { en: "Requested", ml: "ആവശ്യപ്പെട്ടു" },
  "st.DISPATCHED": { en: "Dispatched", ml: "അയച്ചു" },
  "st.EN_ROUTE": { en: "En route", ml: "വഴിയിലാണ്" },
  "st.ARRIVED": { en: "Arrived", ml: "എത്തി" },
  "st.NOTIFIED": { en: "Notified", ml: "അറിയിച്ചു" },
  "st.ACCEPTED": { en: "Accepted", ml: "സ്വീകരിച്ചു" },
  "st.DECLINED": { en: "Declined", ml: "നിരസിച്ചു" },
  "st.BLOCKED": { en: "Road blocked", ml: "റോഡ് തടസ്സം" },
  "st.DIVERSION_INITIATED": { en: "Diversion initiated", ml: "വഴിതിരിച്ചുവിട്ടു" },
  "st.NORMAL": { en: "Traffic normal", ml: "ഗതാഗതം സാധാരണ നിലയിൽ" },
  "st.REPORTED": { en: "Reported", ml: "റിപ്പോർട്ട് ചെയ്തു" },
  "st.CONFIRMED": { en: "Confirmed", ml: "സ്ഥിരീകരിച്ചു" },
  "st.RESPONDING": { en: "Responding", ml: "പ്രതികരിക്കുന്നു" },
  "st.RESOLVED": { en: "Resolved", ml: "പരിഹരിച്ചു" },

  // ---- tracking
  "track.incident": { en: "Incident", ml: "റിപ്പോർട്ട്" },
  "track.closed": { en: "Closed", ml: "അവസാനിച്ചു" },
  "track.savedCopy": { en: "Saved copy", ml: "സേവ് ചെയ്ത പകർപ്പ്" },
  "track.live": { en: "Live", ml: "തത്സമയം" },
  "track.resolved": { en: "Resolved", ml: "പരിഹരിച്ചു" },
  "track.waiting": { en: "Waiting for control room", ml: "കൺട്രോൾ റൂമിന്റെ പ്രതികരണം കാത്തിരിക്കുന്നു" },
  "track.onTheWay": { en: "Help is on the way", ml: "സഹായം വരുന്നു" },
  "track.reported": { en: "reported {ago}", ml: "{ago} റിപ്പോർട്ട് ചെയ്തു" },
  "track.notLiveA": { en: "This is the status when you sent the report.", ml: "നിങ്ങൾ റിപ്പോർട്ട് അയച്ചപ്പോഴുള്ള നിലയാണിത്." },
  "track.notLiveB": {
    en: "To see live updates, open the link we emailed you to create your account — or sign in if you already linked this report.",
    ml: "തത്സമയ വിവരങ്ങൾ കാണാൻ ഇമെയിലിലെ ലിങ്ക് തുറന്ന് അക്കൗണ്ട് ഉണ്ടാക്കൂ — ഇതിനകം ബന്ധിപ്പിച്ചിട്ടുണ്ടെങ്കിൽ ലോഗിൻ ചെയ്യൂ.",
  },
  "track.signInArrow": { en: "Sign in →", ml: "ലോഗിൻ →" },
  "track.response": { en: "Response", ml: "പ്രതികരണം" },
  "track.timeline": { en: "Timeline", ml: "സമയക്രമം" },
  "track.yourReport": { en: "Your report", ml: "നിങ്ങളുടെ റിപ്പോർട്ട്" },
  "track.autoUpdate": { en: "Updates automatically · last checked {time}", ml: "സ്വയം പുതുക്കുന്നു · അവസാനം പരിശോധിച്ചത് {time}" },
  "track.retrying": {
    en: "Connection issue — retrying… If someone is in danger, call 112.",
    ml: "കണക്ഷൻ പ്രശ്നം — വീണ്ടും ശ്രമിക്കുന്നു… ആരെങ്കിലും അപകടത്തിലാണെങ്കിൽ 112-ൽ വിളിക്കൂ.",
  },
  "track.loading": { en: "Loading {id}…", ml: "{id} ലോഡ് ചെയ്യുന്നു…" },
  "track.noUpdates": { en: "No updates yet.", ml: "ഇതുവരെ അപ്ഡേറ്റുകൾ ഇല്ല." },
  "track.kmAway": { en: "{name} · ~{km} km away", ml: "{name} · ഏകദേശം {km} കി.മീ. അകലെ" },
  "track.assignPending": { en: "Hospital assignment pending", ml: "ആശുപത്രിയെ നിയോഗിക്കാനിരിക്കുന്നു" },
  "ago.s": { en: "{n}s ago", ml: "{n} സെക്കൻഡ് മുമ്പ്" },
  "ago.m": { en: "{n} min ago", ml: "{n} മിനിറ്റ് മുമ്പ്" },
  "ago.h": { en: "{n} h ago", ml: "{n} മണിക്കൂർ മുമ്പ്" },
  "ago.now": { en: "just now", ml: "ഇപ്പോൾ" },

  // ---- guest tracking page
  "guest.eyebrow": { en: "Guest live tracking", ml: "അതിഥി തത്സമയ ട്രാക്കിംഗ്" },
  "guest.title": { en: "Incident status", ml: "സംഭവത്തിന്റെ നില" },
  "guest.loading": { en: "Loading secure incident status…", ml: "സുരക്ഷിത നില ലോഡ് ചെയ്യുന്നു…" },
  "guest.location": { en: "Reported location", ml: "റിപ്പോർട്ട് ചെയ്ത സ്ഥലം" },
  "guest.priority": { en: "Priority:", ml: "മുൻഗണന:" },
  "guest.response": { en: "Response status", ml: "പ്രതികരണ നില" },
  "guest.hospital": { en: "Assigned hospital", ml: "നിയോഗിച്ച ആശുപത്രി" },
  "guest.timeline": { en: "Public timeline", ml: "പൊതു സമയക്രമം" },
  "guest.noUpdates": { en: "No public updates yet.", ml: "ഇതുവരെ അപ്ഡേറ്റുകൾ ഇല്ല." },
  "guest.expires": { en: "Guest tracking link expires after 30 days.", ml: "ഈ ട്രാക്കിംഗ് ലിങ്ക് 30 ദിവസത്തിനു ശേഷം കാലഹരണപ്പെടും." },
  "guest.return": { en: "Return to AcciVoice", ml: "AcciVoice-ലേക്ക് മടങ്ങൂ" },
  "guest.created": { en: "Created {time}", ml: "സൃഷ്ടിച്ചത് {time}" },
  "guest.updated": { en: "Updated {time}", ml: "പുതുക്കിയത് {time}" },
  "guest.tryAgain": { en: "Try again", ml: "വീണ്ടും ശ്രമിക്കൂ" },
  "guest.refresh": { en: "Refresh status", ml: "നില പുതുക്കൂ" },
  "guest.privacy": {
    en: "This secure guest view shows operational status only. Reporter contact details and medical information are not shown. Account creation is optional; the separate account setup link in your email can connect this report to a reporter account.",
    ml: "ഈ സുരക്ഷിത കാഴ്ചയിൽ പ്രതികരണ നില മാത്രമേ കാണിക്കൂ. റിപ്പോർട്ട് ചെയ്തയാളുടെ ബന്ധപ്പെടൽ വിവരങ്ങളോ മെഡിക്കൽ വിവരങ്ങളോ കാണിക്കില്ല. അക്കൗണ്ട് ഉണ്ടാക്കുന്നത് ഐച്ഛികമാണ്; ഇമെയിലിലെ പ്രത്യേക സജ്ജീകരണ ലിങ്ക് വഴി ഈ റിപ്പോർട്ട് അക്കൗണ്ടിലേക്ക് ചേർക്കാം.",
  },
  "guest.invalid": {
    en: "This tracking link is missing, expired, or invalid. Reopen the tracking email.",
    ml: "ഈ ട്രാക്കിംഗ് ലിങ്ക് അസാധുവാണ് അല്ലെങ്കിൽ കാലഹരണപ്പെട്ടു. ട്രാക്കിംഗ് ഇമെയിൽ വീണ്ടും തുറക്കൂ.",
  },

  // ---- my reports
  "mine.signedInAs": { en: "Signed in as {email}", ml: "{email} ആയി ലോഗിൻ ചെയ്തു" },
  "mine.title": { en: "My reports", ml: "എന്റെ റിപ്പോർട്ടുകൾ" },
  "mine.logout": { en: "Log out", ml: "ലോഗൗട്ട്" },
  "mine.none": { en: "No reports yet", ml: "ഇതുവരെ റിപ്പോർട്ടുകൾ ഇല്ല" },
  "mine.noneHint": { en: "Reports you submit with {email} will appear here.", ml: "{email} ഉപയോഗിച്ച് അയയ്ക്കുന്ന റിപ്പോർട്ടുകൾ ഇവിടെ കാണാം." },
  "mine.report": { en: "Report an accident", ml: "അപകടം റിപ്പോർട്ട് ചെയ്യൂ" },
  "mine.active": { en: "Active", ml: "സജീവം" },
  "mine.resolved": { en: "Resolved", ml: "പരിഹരിച്ചവ" },
  "mine.viewLive": { en: "View live tracking", ml: "തത്സമയ ട്രാക്കിംഗ് കാണൂ" },

  // ---- sign-in forms (witness area)
  "auth.login": { en: "Log in", ml: "ലോഗിൻ" },
  "auth.register": { en: "Create account", ml: "അക്കൗണ്ട് ഉണ്ടാക്കൂ" },
  "auth.name": { en: "Name", ml: "പേര്" },
  "auth.email": { en: "Email", ml: "ഇമെയിൽ" },
  "auth.password": { en: "Password", ml: "പാസ്‌വേഡ്" },
  "auth.minChars": { en: "At least {n} characters.", ml: "കുറഞ്ഞത് {n} അക്ഷരങ്ങൾ." },
  "auth.forgot": { en: "Forgot password?", ml: "പാസ്‌വേഡ് മറന്നോ?" },
  "auth.wait": { en: "Please wait…", ml: "കാത്തിരിക്കൂ…" },
  "auth.errEmail": { en: "Enter a valid email address.", ml: "ശരിയായ ഇമെയിൽ വിലാസം നൽകൂ." },
  "auth.errPassword": { en: "Enter your password.", ml: "പാസ്‌വേഡ് നൽകൂ." },
  "auth.errShort": { en: "Password must be at least {n} characters.", ml: "പാസ്‌വേഡിൽ കുറഞ്ഞത് {n} അക്ഷരങ്ങൾ വേണം." },
  "auth.demoNote": { en: "Demo mode — simulated sign-in. Don't use a real password.", ml: "ഡെമോ മോഡ് — യഥാർത്ഥ പാസ്‌വേഡ് ഉപയോഗിക്കരുത്." },
  "auth.liveNote": { en: "Secure sign-in to the AcciVoice server.", ml: "AcciVoice സെർവറിലേക്കുള്ള സുരക്ഷിത ലോഗിൻ." },
  "auth.signInTitle": { en: "Sign in", ml: "ലോഗിൻ ചെയ്യൂ" },
  "auth.signInSub": {
    en: "Reporters, police, hospital staff and admins all sign in here.",
    ml: "റിപ്പോർട്ട് ചെയ്യുന്നവർക്കും പോലീസിനും ആശുപത്രി ജീവനക്കാർക്കും അഡ്മിനുകൾക്കും ഇവിടെ ലോഗിൻ ചെയ്യാം.",
  },
  "auth.noAccountNeeded": { en: "You never need an account to report an accident.", ml: "അപകടം റിപ്പോർട്ട് ചെയ്യാൻ അക്കൗണ്ട് ആവശ്യമില്ല." },
  "auth.trackTitle": { en: "Track your reports.", ml: "നിങ്ങളുടെ റിപ്പോർട്ടുകൾ ട്രാക്ക് ചെയ്യൂ." },
  "acct.trackReport": { en: "Track your report.", ml: "നിങ്ങളുടെ റിപ്പോർട്ട് ട്രാക്ക് ചെയ്യൂ." },
  "acct.create": { en: "Create an account.", ml: "അക്കൗണ്ട് ഉണ്ടാക്കൂ." },
  "acct.addToAccount": { en: "Add this report to your account ({email}).", ml: "ഈ റിപ്പോർട്ട് നിങ്ങളുടെ അക്കൗണ്ടിലേക്ക് ചേർക്കൂ ({email})." },
  "acct.follow": {
    en: "Create an account to follow your accident report and any future ones.",
    ml: "ഈ റിപ്പോർട്ടും ഇനിയുള്ളവയും പിന്തുടരാൻ അക്കൗണ്ട് ഉണ്ടാക്കൂ.",
  },
  "acct.keepTrack": { en: "Keep track of every accident you report.", ml: "നിങ്ങൾ റിപ്പോർട്ട് ചെയ്യുന്ന എല്ലാ അപകടങ്ങളും ട്രാക്ക് ചെയ്യൂ." },
  "acct.newPassword": { en: "New password", ml: "പുതിയ പാസ്‌വേഡ്" },
  "acct.emailFromReport": {
    en: "At least {n} characters. Your email comes from the report.",
    ml: "കുറഞ്ഞത് {n} അക്ഷരങ്ങൾ. ഇമെയിൽ റിപ്പോർട്ടിൽ നിന്ന് എടുക്കും.",
  },
  "acct.addToMine": { en: "Add to my reports", ml: "എന്റെ റിപ്പോർട്ടുകളിൽ ചേർക്കൂ" },
  "acct.createTrack": { en: "Create account & track", ml: "അക്കൗണ്ട് ഉണ്ടാക്കി ട്രാക്ക് ചെയ്യൂ" },
  "acct.haveAccount": { en: "Already have an account?", ml: "അക്കൗണ്ട് ഉണ്ടോ?" },
  "acct.thenOpen": {
    en: "to the email used on the report, then open the email link again.",
    ml: "— റിപ്പോർട്ടിൽ ഉപയോഗിച്ച ഇമെയിൽ ഉപയോഗിച്ച് — എന്നിട്ട് ഇമെയിൽ ലിങ്ക് വീണ്ടും തുറക്കൂ.",
  },
  "acct.errName": { en: "Enter your name.", ml: "പേര് നൽകൂ." },
  "pw.resetTitle": { en: "Reset your password", ml: "പാസ്‌വേഡ് പുനഃസജ്ജമാക്കൂ" },
  "pw.resetSub": {
    en: "Enter your account email and we'll send a link to choose a new password.",
    ml: "അക്കൗണ്ട് ഇമെയിൽ നൽകൂ — പുതിയ പാസ്‌വേഡ് തിരഞ്ഞെടുക്കാനുള്ള ലിങ്ക് അയയ്ക്കാം.",
  },
  "pw.checkEmail": { en: "Check your email", ml: "ഇമെയിൽ പരിശോധിക്കൂ" },
  "pw.ifExists": {
    en: "If an account exists for {email}, a reset link is on its way. It expires after a short time — use it on this device.",
    ml: "{email}-ന് അക്കൗണ്ട് ഉണ്ടെങ്കിൽ, പുനഃസജ്ജീകരണ ലിങ്ക് അയച്ചിട്ടുണ്ട്. കുറച്ച് സമയത്തിനകം ഇത് കാലഹരണപ്പെടും — ഈ ഉപകരണത്തിൽ തന്നെ ഉപയോഗിക്കൂ.",
  },
  "pw.demo": { en: "Demo mode: no email is sent.", ml: "ഡെമോ മോഡ്: ഇമെയിൽ അയയ്ക്കുന്നില്ല." },
  "pw.openLink": { en: "Open the reset link", ml: "ലിങ്ക് തുറക്കൂ" },
  "pw.otherEmail": { en: "Use a different email", ml: "മറ്റൊരു ഇമെയിൽ ഉപയോഗിക്കൂ" },
  "pw.send": { en: "Send reset link", ml: "ലിങ്ക് അയയ്ക്കൂ" },
  "pw.sending": { en: "Sending…", ml: "അയയ്ക്കുന്നു…" },
  "pw.staffNote": {
    en: "Staff: if you no longer have access to your email, ask your administrator to reset your password.",
    ml: "ജീവനക്കാർ: ഇമെയിൽ ലഭ്യമല്ലെങ്കിൽ പാസ്‌വേഡ് മാറ്റാൻ അഡ്മിനിസ്ട്രേറ്ററോട് ആവശ്യപ്പെടൂ.",
  },
  "pw.chooseTitle": { en: "Choose a new password", ml: "പുതിയ പാസ്‌വേഡ് തിരഞ്ഞെടുക്കൂ" },
  "pw.updated": { en: "Password updated", ml: "പാസ്‌വേഡ് മാറ്റി" },
  "pw.signInNew": { en: "Sign in with your new password.", ml: "പുതിയ പാസ്‌വേഡ് ഉപയോഗിച്ച് ലോഗിൻ ചെയ്യൂ." },
  "pw.checking": { en: "Checking your reset link…", ml: "ലിങ്ക് പരിശോധിക്കുന്നു…" },
  "pw.invalid": { en: "This link is invalid or has expired", ml: "ഈ ലിങ്ക് അസാധുവാണ് അല്ലെങ്കിൽ കാലഹരണപ്പെട്ടു" },
  "pw.sendNew": { en: "Send a new reset link", ml: "പുതിയ ലിങ്ക് അയയ്ക്കൂ" },
  "pw.confirm": { en: "Confirm new password", ml: "പുതിയ പാസ്‌വേഡ് സ്ഥിരീകരിക്കൂ" },
  "pw.mismatch": { en: "The two passwords don't match.", ml: "രണ്ട് പാസ്‌വേഡുകളും ഒന്നല്ല." },
  "pw.saving": { en: "Saving…", ml: "സേവ് ചെയ്യുന്നു…" },
  "pw.save": { en: "Save new password", ml: "പുതിയ പാസ്‌വേഡ് സേവ് ചെയ്യൂ" },
  "auth.trackSub": {
    en: "Log in or create an account to see live updates on every accident you've reported.",
    ml: "നിങ്ങൾ റിപ്പോർട്ട് ചെയ്ത അപകടങ്ങളുടെ തത്സമയ വിവരങ്ങൾ കാണാൻ ലോഗിൻ ചെയ്യൂ അല്ലെങ്കിൽ അക്കൗണ്ട് ഉണ്ടാക്കൂ.",
  },
} as const;

export type StringKey = keyof typeof STRINGS;

/** Known English timeline texts (backend codes and mock events) → Malayalam. */
const EVENTS_ML: Record<string, string> = {
  "Accident reported": "അപകടം റിപ്പോർട്ട് ചെയ്തു",
  "Witness confirmed details": "സാക്ഷി വിവരങ്ങൾ ഉറപ്പാക്കി",
  "Nearest hospital assigned": "അടുത്തുള്ള ആശുപത്രിയെ ഏൽപ്പിച്ചു",
  "Nearest active hospital notified": "അടുത്തുള്ള ആശുപത്രിയെ അറിയിച്ചു",
  "Hospital notified": "ആശുപത്രിയെ അറിയിച്ചു",
  "Hospital accepted": "ആശുപത്രി സ്വീകരിച്ചു",
  "Hospital declined — finding another": "ആശുപത്രി നിരസിച്ചു — മറ്റൊന്ന് കണ്ടെത്തുന്നു",
  "Hospital response updated": "ആശുപത്രിയുടെ പ്രതികരണം പുതുക്കി",
  "Police response updated": "പോലീസ് പ്രതികരണം പുതുക്കി",
  "Police dispatched": "പോലീസിനെ അയച്ചു",
  "Police arrived at scene": "പോലീസ് സ്ഥലത്തെത്തി",
  "Ambulance requested": "ആംബുലൻസ് ആവശ്യപ്പെട്ടു",
  "Ambulance dispatched": "ആംബുലൻസ് അയച്ചു",
  "Ambulance en route": "ആംബുലൻസ് വഴിയിലാണ്",
  "Ambulance arrived": "ആംബുലൻസ് സ്ഥലത്തെത്തി",
  "Ambulance arrived at scene": "ആംബുലൻസ് സ്ഥലത്തെത്തി",
  "Ambulance response updated": "ആംബുലൻസ് പ്രതികരണം പുതുക്കി",
  "Traffic response updated": "ഗതാഗത പ്രതികരണം പുതുക്കി",
  "Traffic diversion initiated": "ഗതാഗതം വഴിതിരിച്ചുവിട്ടു",
  "Road blockage confirmed": "റോഡ് തടസ്സം സ്ഥിരീകരിച്ചു",
  "Road cleared — traffic normal": "റോഡ് തുറന്നു — ഗതാഗതം സാധാരണ നിലയിൽ",
  "Emergency response under way": "അടിയന്തര പ്രതികരണം നടക്കുന്നു",
  "Emergency response is underway": "അടിയന്തര പ്രതികരണം നടക്കുന്നു",
  "Officer update received": "ഉദ്യോഗസ്ഥന്റെ അപ്ഡേറ്റ് ലഭിച്ചു",
  "Incident resolved": "സംഭവം പരിഹരിച്ചു",
  "Incident resolved — closed without police attendance": "സംഭവം പരിഹരിച്ചു — പോലീസ് സ്ഥലത്ത് പോകേണ്ടി വന്നില്ല",
  "Police verified the report": "പോലീസ് റിപ്പോർട്ട് സ്ഥിരീകരിച്ചു",
  "Patient is being taken to hospital": "പരിക്കേറ്റയാളെ ആശുപത്രിയിലേക്ക് കൊണ്ടുപോകുന്നു",
  "Patient handed over at the hospital": "പരിക്കേറ്റയാളെ ആശുപത്രിയിൽ ഏൽപ്പിച്ചു",
  "Report verified by police": "പോലീസ് റിപ്പോർട്ട് സ്ഥിരീകരിച്ചു",
  "Report verified by police (response started)": "പോലീസ് റിപ്പോർട്ട് സ്ഥിരീകരിച്ചു",
  "Report closed by police": "പോലീസ് റിപ്പോർട്ട് അവസാനിപ്പിച്ചു",
  "Hospital alert withdrawn": "ആശുപത്രി അറിയിപ്പ് പിൻവലിച്ചു",
  "Hospital alert withdrawn by police": "ആശുപത്രി അറിയിപ്പ് പോലീസ് പിൻവലിച്ചു",
  "Hospital pre-alerted — injury reported, police verifying": "പരിക്ക് ഉള്ളതിനാൽ ആശുപത്രിയെ മുൻകൂട്ടി അറിയിച്ചു — പോലീസ് പരിശോധിക്കുന്നു",
  "Nearest hospital notified at police request": "പോലീസിന്റെ ആവശ്യപ്രകാരം അടുത്തുള്ള ആശുപത്രിയെ അറിയിച്ചു",
};

/** Event messages that carry a name (hospital, ambulance unit). */
const EVENT_PATTERNS_ML: [RegExp, (name: string) => string][] = [
  [/^Incident assigned to (.+)$/, (n) => `${n}-നെ ഏൽപ്പിച്ചു`],
  [/^Report closed by police: .+$/, () => "പോലീസ് റിപ്പോർട്ട് അവസാനിപ്പിച്ചു"],
  [/^(.+) accepted patient$/, (n) => `${n} രോഗിയെ സ്വീകരിച്ചു`],
  [/^(.+) declined — unable to receive patient$/, (n) => `${n} നിരസിച്ചു`],
  [/^(.+): Accepted patient$/, (n) => `${n} രോഗിയെ സ്വീകരിച്ചു`],
  [/^(.+): Declined — unable to receive patient$/, (n) => `${n} നിരസിച്ചു`],
  [/^(.+) notified$/, (n) => `${n}-നെ അറിയിച്ചു`],
  [/^(.+) dispatched$/, (n) => `${n} അയച്ചു`],
  [/^Accident reported at (.+)$/, (n) => `${n}-ൽ അപകടം റിപ്പോർട്ട് ചെയ്തു`],
];

function translateEvent(text: string): string {
  if (EVENTS_ML[text]) return EVENTS_ML[text];
  for (const [re, fmt] of EVENT_PATTERNS_ML) {
    const m = text.match(re);
    if (m) return fmt(m[1]);
  }
  return text;
}

const VEHICLES_ML: Record<string, string> = {
  bike: "ബൈക്ക്",
  scooter: "സ്കൂട്ടർ",
  car: "കാർ",
  bus: "ബസ്",
  lorry: "ലോറി",
  truck: "ട്രക്ക്",
  auto: "ഓട്ടോ",
  pedestrian: "കാൽനടയാത്രക്കാരൻ",
  bicycle: "സൈക്കിൾ",
  van: "വാൻ",
  jeep: "ജീപ്പ്",
};

const STORAGE_KEY = "accivoice.lang.v1";

type Translate = (key: StringKey, vars?: Record<string, string | number>) => string;

interface LangValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Translate;
  /** Translate a timeline event text (falls back to the original). */
  event: (text: string) => string;
  /** Translate a status code (witness wording). */
  status: (code: string) => string;
  vehicle: (name: string) => string;
  ago: (iso: string, now?: number) => string;
}

function makeT(lang: Lang): Translate {
  return (key, vars) => {
    let s: string = STRINGS[key]?.[lang] ?? STRINGS[key]?.en ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
}

function makeValue(lang: Lang, setLang: (l: Lang) => void): LangValue {
  const t = makeT(lang);
  return {
    lang,
    setLang,
    t,
    event: (text) => (lang === "ml" ? translateEvent(text) : text),
    status: (code) => {
      const key = `st.${code}` as StringKey;
      if (key in STRINGS) return t(key);
      return code.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
    },
    vehicle: (name) => {
      const lower = name.toLowerCase();
      if (lang === "ml" && VEHICLES_ML[lower]) return VEHICLES_ML[lower];
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    },
    ago: (iso, now = Date.now()) => {
      const s = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
      if (s < 10) return t("ago.now");
      if (s < 60) return t("ago.s", { n: s });
      if (s < 3600) return t("ago.m", { n: Math.floor(s / 60) });
      return t("ago.h", { n: Math.floor(s / 3600) });
    },
  };
}

const LangContext = createContext<LangValue | null>(null);
const ENGLISH = makeValue("en", () => {});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as Lang | null;
    const initial: Lang = saved === "ml" || saved === "en" ? saved : navigator.language?.toLowerCase().startsWith("ml") ? "ml" : "en";
    setLangState(initial);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem(STORAGE_KEY, l);
  }, []);

  return <LangContext.Provider value={makeValue(lang, setLang)}>{children}</LangContext.Provider>;
}

/** Translations for the current area. Outside the witness area this is always English. */
export function useT(): LangValue {
  return useContext(LangContext) ?? ENGLISH;
}

/** Compact language switch: shows the *other* language's name. */
export function LanguageToggle({ className = "" }: { className?: string }) {
  const { lang, setLang, t } = useT();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === "en" ? "ml" : "en")}
      aria-label={t("lang.switchLabel")}
      className={`rounded-full border border-line bg-card px-3 py-1.5 text-xs font-bold text-ink ${className}`}
    >
      {t("lang.switchTo")}
    </button>
  );
}
