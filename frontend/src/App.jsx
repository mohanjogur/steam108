import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bot,
  Brain,
  BookOpen,
  CalendarDays,
  Camera,
  CheckCircle2,
  CheckSquare,
  Clock3,
  FileDown,
  Flame,
  Gauge,
  GraduationCap,
  Languages,
  LayoutDashboard,
  LogOut,
  Mic,
  PlayCircle,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  TimerReset,
  Trash2,
  Trophy,
  Users,
  Video,
  Volume2,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import { openDB } from "idb";
import { initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  class10Content,
  class10ConceptLibrary,
  class10LearningSubjects,
  class10Questions,
  class10Stats,
} from "./data/class10Content";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? "/api" : "http://127.0.0.1:8000");
const RECENT_WINDOW = 6;
const STORAGE_KEYS = {
  tasks: "gapbridge_tasks",
  planner: "gapbridge_planner",
  language: "gapbridge_language",
  lessons: "gapbridge_saved_lessons",
  offlinePacks: "gapbridge_offline_packs",
  gamification: "gapbridge_gamification",
  ncertDrive: "gapbridge_ncert_drive_link",
  focusSession: "gapbridge_focus_session",
};
const OFFLINE_PACK_VERSION = "2026.04.30-v2";
const OFFLINE_PACK_STORE = "offlinePacks";

const XP_RULES = {
  answerAttempt: 12,
  correctAnswer: 38,
  hardBonus: 14,
  recovery: 28,
  explainBack: 30,
  cameraCheckIn: 18,
  taskStart: 14,
  taskComplete: 45,
  savedLesson: 20,
  groupAction: 16,
  focusSession: 35,
};

const GAMIFICATION_BADGES = [
  {
    id: "first-diagnosis",
    title: "First Diagnosis",
    description: "Run your first learning-gap scan.",
    icon: "scan",
  },
  {
    id: "daily-goal",
    title: "Daily Goal",
    description: "Complete today's XP mission.",
    icon: "target",
  },
  {
    id: "streak-3",
    title: "3-Day Streak",
    description: "Return to study three days in a row.",
    icon: "flame",
  },
  {
    id: "recovery-run",
    title: "Recovery Run",
    description: "Fix two concepts after a wrong attempt.",
    icon: "recover",
  },
  {
    id: "level-5",
    title: "Level 5 Learner",
    description: "Earn enough XP to reach level 5.",
    icon: "level",
  },
  {
    id: "offline-collector",
    title: "Offline Collector",
    description: "Save three lessons for offline revision.",
    icon: "offline",
  },
  {
    id: "task-closer",
    title: "Task Closer",
    description: "Complete three productivity tasks.",
    icon: "check",
  },
  {
    id: "group-captain",
    title: "Group Captain",
    description: "Use AI-guided group study actions.",
    icon: "group",
  },
];

const languageOptions = [
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi" },
  { code: "kn", label: "Kannada" },
  { code: "ta", label: "Tamil / தமிழ்" },
  { code: "te", label: "Telugu / తెలుగు" },
  { code: "mr", label: "Marathi / मराठी" },
  { code: "bn", label: "Bengali / বাংলা" },
  { code: "ml", label: "Malayalam / മലയാളം" },
  { code: "hinglish", label: "Hinglish" },
];

const taskStatuses = ["Not Started", "In Progress", "Blocked", "Completed"];
const priorities = ["Low", "Medium", "High"];
const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const learningSubjects = class10LearningSubjects;
const groupFlowSteps = [
  {
    label: "Pinpoint doubt",
    goal: "Turn a vague doubt into one exact missing step.",
    output: "Shared doubt statement",
  },
  {
    label: "Role split",
    goal: "Give every learner a job so nobody is passive.",
    output: "Teacher, checker, skeptic, recorder",
  },
  {
    label: "Peer teach",
    goal: "One student explains before AI answers.",
    output: "Peer explanation",
  },
  {
    label: "Misconception check",
    goal: "Compare the peer method with the correct method.",
    output: "Wrong-step signal",
  },
  {
    label: "Consensus vote",
    goal: "Make the group agree on the correct idea.",
    output: "Confidence before/after",
  },
  {
    label: "Exit ticket",
    goal: "Create teacher-ready recovery evidence.",
    output: "Summary and next task",
  },
];

const groupRoleTemplates = [
  {
    role: "Doubt Owner",
    mission: "States the exact line or step that feels confusing.",
    evidence: "Doubt statement",
  },
  {
    role: "Peer Teacher",
    mission: "Explains the concept in simple words before AI helps.",
    evidence: "Peer explanation",
  },
  {
    role: "Misconception Checker",
    mission: "Finds whether the group added, divided, guessed, or skipped a formula.",
    evidence: "Wrong-step signal",
  },
  {
    role: "Evidence Recorder",
    mission: "Writes the final rule, confidence change, and next revision task.",
    evidence: "Exit ticket",
  },
];

function makeRoomCode() {
  return `GB-${Math.floor(100 + Math.random() * 900)}`;
}

function makeGroupEvent(type, text) {
  return {
    id: makeLocalId("group"),
    type,
    text,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };
}

function makeGroupMember(template, index) {
  return {
    id: `member-${index + 1}`,
    ...template,
    label: index === 0 ? "You" : `Peer ${index}`,
  };
}

function getTodayDate() {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function makeInitialGroupEvidence(question, questionText, profile, teacher) {
  const conceptData = conceptLibrary[question.concept] || {};
  return {
    doubt: `Where exactly do we use ${conceptData.formula || question.formula}?`,
    peerExplanation: "Waiting for a peer to explain before AI reveals the hint.",
    misconceptionCheck: teacher.topType !== "None" ? teacher.topType : profile.recurringErrorType,
    consensus: "Not voted yet",
    confidenceBefore: 2,
    confidenceAfter: 2,
    exitTicket: `One learner explains ${question.concept}; one learner checks ${question.formula}; everyone solves: ${questionText}`,
  };
}

const defaultTaskForm = {
  title: "",
  description: "",
  dueDate: "2026-05-01",
  priority: "Medium",
  status: "Not Started",
  progress: 0,
  estimate: 2,
  actual: 0,
  notes: "",
  checklistText: "",
};

const defaultDemoTasks = [
  {
    id: "demo-task-1",
    title: "Revise fractions with visual examples",
    description: "Practice numerator and denominator using roti/pizza examples.",
    dueDate: "2026-05-01",
    priority: "High",
    status: "In Progress",
    progress: 60,
    estimate: 2,
    actual: 1,
    notes: "Focus on explaining denominator clearly.",
    checklist: [
      { id: "demo-check-1", title: "Watch visual card", done: true },
      { id: "demo-check-2", title: "Solve 3 practice questions", done: false },
    ],
    createdAt: "local-demo",
  },
  {
    id: "demo-task-2",
    title: "Complete photosynthesis recap",
    description: "Write one story explanation and one diagram.",
    dueDate: "2026-05-03",
    priority: "Medium",
    status: "Not Started",
    progress: 0,
    estimate: 1,
    actual: 0,
    notes: "",
    checklist: [
      { id: "demo-check-3", title: "List raw materials", done: false },
      { id: "demo-check-4", title: "Draw leaf kitchen diagram", done: false },
    ],
    createdAt: "local-demo",
  },
  {
    id: "demo-task-3",
    title: "Submit simple interest worksheet",
    description: "Check formula substitution and final units.",
    dueDate: "2026-04-28",
    priority: "Low",
    status: "Completed",
    progress: 100,
    estimate: 2,
    actual: 2,
    notes: "Completed offline.",
    checklist: [
      { id: "demo-check-5", title: "Formula practice", done: true },
      { id: "demo-check-6", title: "Review mistakes", done: true },
    ],
    createdAt: "local-demo",
  },
];

let localIdCounter = 0;

function makeLocalId(prefix) {
  localIdCounter += 1;
  return `${prefix}-${localIdCounter}`;
}

function normalizeRollNo(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, "-");
}

function makeRollStudentId(loginType, rollNo, className) {
  const rawId = `${loginType}-${className || "class"}-${rollNo || "roll"}`;
  return rawId.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || makeLocalId(`${loginType}-student`);
}

function getStudentRollNo(student) {
  return normalizeRollNo(student?.rollNo || student?.name || student?.email?.split("@")[0] || "DEMO-108");
}

function getStudentLabel(student) {
  return `Roll No ${getStudentRollNo(student)}`;
}

const firebaseConfig = {
  apiKey: "AIzaSyD0dyCme1rU2HThutxK4BeMvioc_c7rZM8",
  authDomain: "steam108-783ec.firebaseapp.com",
  projectId: "steam108-783ec",
  storageBucket: "steam108-783ec.firebasestorage.app",
  messagingSenderId: "894851353563",
  appId: "1:894851353563:web:55932d6261af45561875fe",
  measurementId: "G-P0S9NFLVT4"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);

const translations = {
  en: {
    subtitle: "Offline-first misconception diagnosis and recovery",
    studentApp: "Student App",
    teacherDashboard: "Teacher Dashboard",
    practice: "Student Practice",
    confidence: "Confidence",
    submit: "Submit Answer",
    misconception: "Misconception Intelligence",
    mistakeReplay: "Mistake Replay",
    remediation: "Adaptive Micro-Remediation",
    explainBack: "Explain-Back Loop",
    explainPrompt: "Explain this concept to a friend in your own words.",
    evaluate: "Evaluate Explanation",
    sync: "Sync Learning Data",
    realLife: "Real-Life Context",
    peerLearning: "Peer Learning Simulation",
    aiAssistant: "ShikshaSetu",
    languageWarning: "Concept understood, but English concept expression is weak.",
  },
  hi: {
    subtitle: "ऑफलाइन सीखना, गलती पहचानना और सुधार",
    studentApp: "स्टूडेंट ऐप",
    teacherDashboard: "टीचर डैशबोर्ड",
    practice: "स्टूडेंट प्रैक्टिस",
    confidence: "आत्मविश्वास",
    submit: "उत्तर जमा करें",
    misconception: "गलतफहमी पहचान",
    mistakeReplay: "गलती रिप्ले",
    remediation: "छोटी सुधार सीख",
    explainBack: "समझाकर बताओ",
    explainPrompt: "इस concept को अपने दोस्त को आसान शब्दों में समझाओ.",
    evaluate: "Explanation Check करें",
    sync: "Offline Data Sync करें",
    realLife: "Real-Life Context",
    peerLearning: "Peer Learning Simulation",
    aiAssistant: "ShikshaSetu",
    languageWarning: "Concept समझ आया है, पर English concept words कमजोर हैं.",
  },
  kn: {
    subtitle: "ಆಫ್ಲೈನ್ ಕಲಿಕೆ, ತಪ್ಪು ಗುರುತು ಮತ್ತು ಸುಧಾರಣೆ",
    studentApp: "ವಿದ್ಯಾರ್ಥಿ ಆಪ್",
    teacherDashboard: "ಶಿಕ್ಷಕರ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    practice: "ವಿದ್ಯಾರ್ಥಿ ಅಭ್ಯಾಸ",
    confidence: "ವಿಶ್ವಾಸ",
    submit: "ಉತ್ತರ ಸಲ್ಲಿಸಿ",
    misconception: "ತಪ್ಪು ಕಲ್ಪನೆ ಗುರುತು",
    mistakeReplay: "ತಪ್ಪಿನ ರಿಪ್ಲೇ",
    remediation: "ಸಣ್ಣ ಸರಿಪಡಿಸುವಿಕೆ",
    explainBack: "ನೀವೇ ವಿವರಿಸಿ",
    explainPrompt: "ಈ concept ಅನ್ನು ನಿಮ್ಮ ಸ್ನೇಹಿತನಿಗೆ ಸರಳವಾಗಿ ವಿವರಿಸಿ.",
    evaluate: "ವಿವರಣೆ ಪರಿಶೀಲಿಸಿ",
    sync: "Offline Data Sync ಮಾಡಿ",
    realLife: "Real-Life Context",
    peerLearning: "Peer Learning Simulation",
    aiAssistant: "ShikshaSetu",
    languageWarning: "Concept ಅರ್ಥವಾಗಿದೆ, ಆದರೆ English concept words ದುರ್ಬಲವಾಗಿವೆ.",
  },
  ta: {
    subtitle: "ஆஃப்லைன் கற்றல், தவறான புரிதல் கண்டறிதல் மற்றும் மீட்பு",
    studentApp: "மாணவர் ஆப்",
    teacherDashboard: "ஆசிரியர் டாஷ்போர்டு",
    practice: "மாணவர் பயிற்சி",
    confidence: "நம்பிக்கை",
    submit: "பதில் சமர்ப்பி",
    misconception: "தவறான புரிதல் நுண்ணறிவு",
    mistakeReplay: "தவறு மீள்பார்வு",
    remediation: "சிறு திருத்தக் கற்றல்",
    explainBack: "விளக்கிப் பேசும் சுற்று",
    explainPrompt: "இந்த கருத்தை உங்கள் நண்பருக்கு எளிய சொற்களில் விளக்குங்கள்.",
    evaluate: "விளக்கத்தை சரிபார்",
    sync: "ஆஃப்லைன் தரவை ஒத்திசை",
    realLife: "வாழ்க்கை உதாரணம்",
    peerLearning: "சக மாணவர் கற்றல்",
    aiAssistant: "ShikshaSetu",
    languageWarning: "கருத்து புரிந்துள்ளது, ஆனால் ஆங்கில கருத்துச் சொற்கள் இன்னும் பலப்பட வேண்டும்.",
  },
  te: {
    subtitle: "ఆఫ్‌లైన్ నేర్చుకోవడం, అపోహ గుర్తింపు మరియు సరిదిద్దడం",
    studentApp: "విద్యార్థి యాప్",
    teacherDashboard: "ఉపాధ్యాయ డ్యాష్‌బోర్డ్",
    practice: "విద్యార్థి అభ్యాసం",
    confidence: "నమ్మకం",
    submit: "జవాబు సమర్పించు",
    misconception: "అపోహల గుర్తింపు",
    mistakeReplay: "తప్పు రీప్లే",
    remediation: "చిన్న సరిదిద్దే పాఠం",
    explainBack: "వివరించి చెప్పు",
    explainPrompt: "ఈ కాన్సెప్ట్‌ను మీ స్నేహితుడికి సులభంగా వివరించండి.",
    evaluate: "వివరణను తనిఖీ చేయి",
    sync: "ఆఫ్‌లైన్ డేటాను సింక్ చేయి",
    realLife: "జీవిత ఉదాహరణ",
    peerLearning: "సహ విద్యార్థి అభ్యాసం",
    aiAssistant: "ShikshaSetu",
    languageWarning: "కాన్సెప్ట్ అర్థమైంది, కానీ ఆంగ్ల కాన్సెప్ట్ పదాలు ఇంకా బలపడాలి.",
  },
  mr: {
    subtitle: "ऑफलाइन शिकणे, गैरसमज ओळखणे आणि सुधारणा",
    studentApp: "विद्यार्थी अॅप",
    teacherDashboard: "शिक्षक डॅशबोर्ड",
    practice: "विद्यार्थी सराव",
    confidence: "आत्मविश्वास",
    submit: "उत्तर सबमिट करा",
    misconception: "गैरसमज ओळख",
    mistakeReplay: "चूक पुन्हा पाहा",
    remediation: "लहान सुधारणा धडा",
    explainBack: "समजावून सांगा",
    explainPrompt: "हा concept तुमच्या मित्राला सोप्या शब्दांत समजावून सांगा.",
    evaluate: "स्पष्टीकरण तपासा",
    sync: "ऑफलाइन डेटा सिंक करा",
    realLife: "खऱ्या आयुष्यातील उदाहरण",
    peerLearning: "मित्रांसोबत शिकणे",
    aiAssistant: "ShikshaSetu",
    languageWarning: "Concept समजला आहे, पण English concept words अजून मजबूत करायचे आहेत.",
  },
  bn: {
    subtitle: "অফলাইন শেখা, ভুল ধারণা শনাক্তকরণ এবং পুনরুদ্ধার",
    studentApp: "স্টুডেন্ট অ্যাপ",
    teacherDashboard: "শিক্ষক ড্যাশবোর্ড",
    practice: "স্টুডেন্ট প্র্যাকটিস",
    confidence: "আত্মবিশ্বাস",
    submit: "উত্তর জমা দাও",
    misconception: "ভুল ধারণা শনাক্তকরণ",
    mistakeReplay: "ভুল রিপ্লে",
    remediation: "ছোট সংশোধনী শেখা",
    explainBack: "নিজের ভাষায় বোঝাও",
    explainPrompt: "এই ধারণাটি বন্ধুকে সহজ ভাষায় বোঝাও.",
    evaluate: "ব্যাখ্যা পরীক্ষা করো",
    sync: "অফলাইন ডেটা সিঙ্ক করো",
    realLife: "বাস্তব জীবনের উদাহরণ",
    peerLearning: "সহপাঠী শেখা",
    aiAssistant: "ShikshaSetu",
    languageWarning: "ধারণা বোঝা গেছে, কিন্তু English concept words আরও শক্ত করতে হবে.",
  },
  ml: {
    subtitle: "ഓഫ്‌ലൈൻ പഠനം, തെറ്റിദ്ധാരണ കണ്ടെത്തൽ, തിരുത്തൽ",
    studentApp: "വിദ്യാർത്ഥി ആപ്പ്",
    teacherDashboard: "അധ്യാപക ഡാഷ്ബോർഡ്",
    practice: "വിദ്യാർത്ഥി പരിശീലനം",
    confidence: "ആത്മവിശ്വാസം",
    submit: "ഉത്തരം സമർപ്പിക്കുക",
    misconception: "തെറ്റിദ്ധാരണ തിരിച്ചറിയൽ",
    mistakeReplay: "തെറ്റ് വീണ്ടും നോക്കുക",
    remediation: "ചെറിയ തിരുത്തൽ പഠനം",
    explainBack: "വിവരിച്ച് പറയുക",
    explainPrompt: "ഈ ആശയം നിങ്ങളുടെ സുഹൃത്തിന് ലളിതമായി വിശദീകരിക്കുക.",
    evaluate: "വിവരണം പരിശോധിക്കുക",
    sync: "ഓഫ്‌ലൈൻ ഡാറ്റ സിങ്ക് ചെയ്യുക",
    realLife: "ജീവിതത്തിലെ ഉദാഹരണം",
    peerLearning: "സഹപാഠി പഠനം",
    aiAssistant: "ShikshaSetu",
    languageWarning: "ആശയം മനസ്സിലായി, പക്ഷേ English concept words കൂടുതൽ ശക്തമാക്കണം.",
  },
  hinglish: {
    subtitle: "Offline learning, galti pakadna aur recovery",
    studentApp: "Student App",
    teacherDashboard: "Teacher Dashboard",
    practice: "Student Practice",
    confidence: "Confidence",
    submit: "Answer Submit Karo",
    misconception: "Galat Concept Intelligence",
    mistakeReplay: "Mistake Replay",
    remediation: "Chhota Recovery Lesson",
    explainBack: "Samjha Ke Batao Loop",
    explainPrompt: "Is concept ko apne friend ko simple words mein samjhao.",
    evaluate: "Explanation Check Karo",
    sync: "Offline Data Sync Karo",
    realLife: "Real-Life Example",
    peerLearning: "Peer Learning Simulation",
    aiAssistant: "ShikshaSetu",
    languageWarning: "Concept samajh aaya hai, par English concept words weak hain.",
  },
};

const questionLanguageBridge = {
  hi: {
    question: "प्रश्न",
    support: "भाषा सहायता",
    concept: "संकल्पना",
    method: "तरीका",
    answer: "उत्तर संख्या या English concept words में भी लिख सकते हैं.",
  },
  kn: {
    question: "ಪ್ರಶ್ನೆ",
    support: "ಭಾಷಾ ಸಹಾಯ",
    concept: "ಕಾನ್ಸೆಪ್ಟ್",
    method: "ವಿಧಾನ",
    answer: "ಉತ್ತರವನ್ನು ಸಂಖ್ಯೆ ಅಥವಾ English concept words ನಲ್ಲಿ ಕೂಡ ಬರೆಯಬಹುದು.",
  },
  ta: {
    question: "கேள்வி",
    support: "மொழி உதவி",
    concept: "கருத்து",
    method: "முறை",
    answer: "பதில் எண் அல்லது English concept words ஆக எழுதலாம்.",
  },
  te: {
    question: "ప్రశ్న",
    support: "భాష సహాయం",
    concept: "కాన్సెప్ట్",
    method: "విధానం",
    answer: "జవాబు సంఖ్య లేదా English concept words లో కూడా రాయవచ్చు.",
  },
  mr: {
    question: "प्रश्न",
    support: "भाषा मदत",
    concept: "संकल्पना",
    method: "पद्धत",
    answer: "उत्तर संख्या किंवा English concept words मध्येही लिहू शकता.",
  },
  bn: {
    question: "প্রশ্ন",
    support: "ভাষা সহায়তা",
    concept: "ধারণা",
    method: "পদ্ধতি",
    answer: "উত্তর সংখ্যা বা English concept words দিয়েও লেখা যাবে.",
  },
  ml: {
    question: "ചോദ്യം",
    support: "ഭാഷ സഹായം",
    concept: "ആശയം",
    method: "രീതി",
    answer: "ഉത്തരം സംഖ്യയിലോ English concept words-ലോ എഴുതാം.",
  },
  hinglish: {
    question: "Sawal",
    support: "Language help",
    concept: "Concept",
    method: "Method",
    answer: "Answer number ya English concept words mein bhi likh sakte ho.",
  },
};

const conceptLibrary = {
  "Ohm's Law": {
    keywords: ["voltage", "current", "resistance", "multiply", "v", "i", "r"],
    localWords: ["बिजली", "धारा", "रोध", "ವಿದ್ಯುತ್", "ಪ್ರವಾಹ", "ಪ್ರತಿರೋಧ"],
    diagram: "Current (I) x Resistance (R)\n              ↓\n          Voltage (V)",
    story:
      "Imagine a hand pump pushing water through a pipe. More water flow and a tighter pipe need more pressure. In electricity, that pressure is voltage.",
    analogy: "Voltage is like water pressure, current is flow, and resistance is pipe narrowness.",
    formula: "V = I x R",
    steps: ["Find current I.", "Find resistance R.", "Multiply I x R to get voltage V."],
    examples: [
      "A phone charger pushes current through the charging cable.",
      "A fan needs the right voltage to run at proper speed.",
      "Water pressure in a pipe behaves like voltage in a circuit.",
      "A dim bulb often means the push of voltage is not enough.",
      "Road traffic flow changes when the road becomes narrow.",
    ],
    followUp: "If current = 3A and resistance = 4 ohm, what is voltage?",
  },
  Resistance: {
    keywords: ["resistance", "voltage", "current", "divide", "r", "v", "i"],
    localWords: ["रोध", "धीमा", "ವಿರೋಧ", "ನಿಧಾನ", "ಪ್ರತಿರೋಧ"],
    diagram: "Voltage (V) ÷ Current (I)\n              ↓\n        Resistance (R)",
    story:
      "A crowded doorway slows students even when everyone wants to move. Resistance is the part of a circuit that slows electric current.",
    analogy: "Resistance is like a narrow road slowing traffic.",
    formula: "R = V ÷ I",
    steps: ["Find voltage V.", "Find current I.", "Divide V by I to get resistance R."],
    examples: [
      "A thin wire resists current more than a thick wire.",
      "A regulator changes fan speed by changing resistance.",
      "A narrow road slows vehicles like resistance slows current.",
      "A crowded classroom door slows students leaving the room.",
      "A heating coil resists current and becomes hot.",
    ],
    followUp: "If voltage = 20V and current = 5A, what is resistance?",
  },
  Multiplication: {
    keywords: ["multiply", "groups", "times", "product"],
    localWords: ["गुणा", "समूह", "ಗುಣಾಕಾರ", "ಗುಂಪು"],
    diagram: "4 groups x 3 items\n[***] [***] [***] [***]\nTotal = 12",
    story: "A shopkeeper packs equal mangoes into bags. Multiplication counts equal groups faster than repeated addition.",
    analogy: "Multiplication is repeated addition in equal groups.",
    formula: "groups x items per group = total",
    steps: ["Count the number of equal groups.", "Count items in each group.", "Multiply both numbers."],
    examples: [
      "4 plates with 3 idlis each make 12 idlis.",
      "5 benches with 2 students each seat 10 students.",
      "3 packets with 6 pencils each contain 18 pencils.",
      "A bus row pattern can be counted by multiplication.",
      "Tiles on a floor form rows and columns.",
    ],
    followUp: "There are 6 bags with 4 apples each. How many apples?",
  },
  Photosynthesis: {
    keywords: ["sunlight", "carbon dioxide", "water", "glucose", "oxygen", "chlorophyll"],
    localWords: ["plant", "leaf", "sun", "food"],
    diagram: "Sunlight + Water + Carbon dioxide\n              ↓ leaf\n        Glucose + Oxygen",
    story:
      "A leaf works like a tiny kitchen. It uses sunlight as energy, water from roots, and carbon dioxide from air to make plant food.",
    analogy: "Photosynthesis is like a solar-powered kitchen inside a leaf.",
    formula: "CO2 + H2O + sunlight -> glucose + O2",
    steps: ["Leaves capture sunlight.", "Roots bring water.", "Leaves take in carbon dioxide.", "The plant makes glucose and releases oxygen."],
    examples: [
      "A money plant grows better near sunlight because leaves can make more food.",
      "Trees release oxygen while making their own food.",
      "Watering a plant supports photosynthesis because water is a raw material.",
      "A shaded plant grows slowly because it receives less light energy.",
      "Farmers protect leaves because leaves are the plant's food factories.",
    ],
    followUp: "Name two things a plant needs for photosynthesis.",
  },
  Fractions: {
    keywords: ["fraction", "part", "whole", "numerator", "denominator", "equal"],
    localWords: ["half", "quarter", "piece", "share"],
    diagram: "Whole roti\n[ 1/4 ][ 1/4 ][ 1/4 ][ 1/4 ]\n3 pieces = 3/4",
    story:
      "When a roti is shared equally, each piece is a fraction. The bottom number tells total equal parts, and the top number tells selected parts.",
    analogy: "A fraction is like sharing one pizza into equal slices.",
    formula: "fraction = selected equal parts / total equal parts",
    steps: ["Check the whole.", "Count equal total parts.", "Count selected parts.", "Write selected over total."],
    examples: [
      "Eating 2 out of 4 equal dosa pieces means 2/4.",
      "Half a glass of water means 1/2 of the glass.",
      "Three quarters of a cricket ground means 3 out of 4 equal parts.",
      "Sharing chocolate equally creates fractions.",
      "A battery at 50% is like 1/2 full.",
    ],
    followUp: "If 3 out of 4 equal pieces are shaded, what fraction is shaded?",
  },
  "Simple Interest": {
    keywords: ["principal", "rate", "time", "interest", "money"],
    localWords: ["loan", "bank", "extra", "borrow"],
    diagram: "Principal x Rate x Time\n          divided by 100\n              ↓\n        Simple Interest",
    story:
      "If someone borrows money, simple interest is the extra amount paid for using that money for some time.",
    analogy: "Simple interest is like rent paid for using borrowed money.",
    formula: "SI = P x R x T / 100",
    steps: ["Find principal P.", "Find rate R.", "Find time T.", "Multiply P x R x T and divide by 100."],
    examples: [
      "A small bank loan adds interest over time.",
      "Borrowing Rs 100 for a year at 10% adds Rs 10 interest.",
      "A shop credit payment may include extra money for time.",
      "Savings can earn interest while money stays in the bank.",
      "Longer borrowing time usually means more simple interest.",
    ],
    followUp: "Find SI for P=100, R=10%, T=1 year.",
  },
  ...class10ConceptLibrary,
};

const conceptResourceLibrary = {
  "Ohm's Law": {
    goal: "Understand voltage, current, resistance, and how to choose V = I x R.",
    playlist: [
      { title: "Ohm's Law visual basics", query: "Ohm's Law voltage current resistance class 8 visual explanation playlist" },
      { title: "Circuit numericals practice", query: "Ohm's Law numericals practice voltage current resistance playlist" },
      { title: "Water analogy revision", query: "Ohm's Law water analogy voltage current resistance explanation" },
    ],
  },
  Resistance: {
    goal: "See resistance as opposition to current and practice R = V / I.",
    playlist: [
      { title: "Resistance concept animation", query: "electrical resistance class 8 animation explanation playlist" },
      { title: "Resistance numericals", query: "resistance numericals voltage current class 8 playlist" },
      { title: "Current and resistance analogy", query: "resistance narrow pipe current analogy explanation" },
    ],
  },
  Multiplication: {
    goal: "Build multiplication from equal groups before memorizing facts.",
    playlist: [
      { title: "Equal groups multiplication", query: "multiplication equal groups visual explanation playlist" },
      { title: "Multiplication word problems", query: "multiplication word problems class 4 5 playlist" },
      { title: "Arrays and repeated addition", query: "multiplication arrays repeated addition visual lesson" },
    ],
  },
  Photosynthesis: {
    goal: "Connect sunlight, water, carbon dioxide, glucose, and oxygen through a leaf story.",
    playlist: [
      { title: "Photosynthesis animation", query: "photosynthesis animation class 7 visual explanation playlist" },
      { title: "Leaf food factory story", query: "photosynthesis leaf food factory explanation for students" },
      { title: "Raw materials and products", query: "photosynthesis raw materials products class 7 playlist" },
    ],
  },
  Fractions: {
    goal: "Understand fractions as equal parts of a whole with numerator and denominator.",
    playlist: [
      { title: "Fractions with pictures", query: "fractions equal parts visual explanation playlist" },
      { title: "Numerator denominator basics", query: "numerator denominator fractions class 4 playlist" },
      { title: "Fraction word problems", query: "fractions word problems visual lesson playlist" },
    ],
  },
  "Simple Interest": {
    goal: "Use principal, rate, and time to calculate interest confidently.",
    playlist: [
      { title: "Simple interest formula", query: "simple interest formula class 7 8 playlist" },
      { title: "Simple interest word problems", query: "simple interest word problems practice playlist" },
      { title: "Principal rate time explained", query: "principal rate time simple interest explanation" },
    ],
  },
};

function makeClass10VideoResource(item) {
  const subjectLabel = item.subject === "Maths" ? "Maths" : "Science";
  const chapterQuery = item.chapter ? `${item.chapter} chapter` : "";

  return {
    goal: `Revise ${item.concept} from Class 10 ${subjectLabel} with a concept video, worked examples, and quick revision.`,
    playlist: [
      {
        title: `${item.concept} concept explanation`,
        query: `Class 10 ${subjectLabel} ${item.concept} ${chapterQuery} NCERT visual explanation`,
      },
      {
        title: `${item.concept} solved examples`,
        query: `Class 10 ${subjectLabel} ${item.concept} solved examples practice questions`,
      },
      {
        title: `${item.concept} quick revision`,
        query: `Class 10 ${subjectLabel} ${item.concept} ${chapterQuery} quick revision board exam`,
      },
    ],
  };
}

const class10VideoResourceLibrary = Object.fromEntries(
  class10Content.map((item) => [item.concept, makeClass10VideoResource(item)])
);

const NCERT_OFFICIAL_TEXTBOOK_URL = "https://ncert.nic.in/textbook.php";
const DEFAULT_NCERT_DRIVE_URL = "https://drive.google.com/drive/folders/1ubILniEDDO79rf1hOGFFMznrLrAtzIa3?usp=sharing";

const ncertBookLibrary = {
  "Ohm's Law": { subject: "Science", chapter: "Electric Current and Its Effects", className: "Class 7/8 bridge" },
  Resistance: { subject: "Science", chapter: "Electric Current and Its Effects", className: "Class 7/8 bridge" },
  Multiplication: { subject: "Mathematics", chapter: "Numbers and Operations", className: "Foundation" },
  Photosynthesis: { subject: "Science", chapter: "Nutrition in Plants", className: "Class 7" },
  Fractions: { subject: "Mathematics", chapter: "Fractions and Decimals", className: "Class 7" },
  "Simple Interest": { subject: "Mathematics", chapter: "Comparing Quantities", className: "Class 8" },
};

function youtubeSearchUrl(query) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

function getNcertBookResource(concept, driveLink) {
  const book = ncertBookLibrary[concept] || {
    subject: "NCERT",
    chapter: `${concept} textbook reference`,
    className: "Student reference",
  };
  return {
    ...book,
    title: "NCERT Book",
    url: driveLink || NCERT_OFFICIAL_TEXTBOOK_URL,
    sourceLabel: driveLink ? "NCERT Chapter Drive" : "NCERT Official",
    description: driveLink
      ? "Open the attached downloaded NCERT chapter folder from Drive."
      : "No Drive link attached yet. Opens the official NCERT textbook page.",
  };
}

function getConceptResources(concept) {
  const conceptData = conceptLibrary[concept];
  const fallback = {
    goal: `Revise ${concept} with one video lesson and one offline sheet.`,
    playlist: [
      { title: `${concept} visual lesson`, query: `${concept} visual explanation playlist for students` },
      { title: `${concept} practice questions`, query: `${concept} practice questions playlist` },
      { title: `${concept} real life examples`, query: `${concept} real life examples student explanation` },
    ],
  };
  return {
    ...(conceptResourceLibrary[concept] || class10VideoResourceLibrary[concept] || fallback),
    concept,
    formula: conceptData?.formula || "Use the matching rule.",
    examples: conceptData?.examples || [],
  };
}

const bridgeQuestions = [
  {
    id: "q1-easy",
    concept: "Ohm's Law",
    difficulty: "Easy",
    text: {
      en: "If current = 2A and resistance = 5 ohm, find voltage.",
      hi: "यदि current = 2A और resistance = 5 ohm है, तो voltage निकालो.",
      kn: "Current = 2A ಮತ್ತು resistance = 5 ohm ಇದ್ದರೆ, voltage ಕಂಡುಹಿಡಿಯಿರಿ.",
    },
    correctAnswer: "10",
    formula: "V = I x R = 2 x 5 = 10V",
    acceptedAnswers: ["10", "10v", "10 volt", "10 volts"],
    misconceptionRules: [
      {
        wrongAnswer: "2.5",
        type: "Procedural mistake",
        reason: "Student divided instead of multiplying current and resistance.",
        divergence: "Used 5 ÷ 2 instead of 2 x 5.",
      },
      {
        wrongAnswer: "7",
        type: "Conceptual misunderstanding",
        reason: "Student added current and resistance as plain numbers.",
        divergence: "Used 2 + 5, but Ohm's Law needs multiplication.",
      },
    ],
  },
  {
    id: "q1-medium",
    concept: "Ohm's Law",
    difficulty: "Medium",
    text: {
      en: "A torch circuit has current 3A and resistance 4 ohm. Find voltage.",
      hi: "Torch circuit में current 3A और resistance 4 ohm है. Voltage निकालो.",
      kn: "Torch circuit ನಲ್ಲಿ current 3A ಮತ್ತು resistance 4 ohm ಇದೆ. Voltage ಕಂಡುಹಿಡಿಯಿರಿ.",
    },
    correctAnswer: "12",
    formula: "V = I x R = 3 x 4 = 12V",
    acceptedAnswers: ["12", "12v", "12 volt", "12 volts"],
    misconceptionRules: [
      {
        wrongAnswer: "1.33",
        type: "Procedural mistake",
        reason: "Student divided instead of multiplying.",
        divergence: "Used 4 ÷ 3 instead of 3 x 4.",
      },
      {
        wrongAnswer: "7",
        type: "Conceptual misunderstanding",
        reason: "Student added current and resistance.",
        divergence: "Used 3 + 4 instead of the formula V = I x R.",
      },
    ],
  },
  {
    id: "q1-hard",
    concept: "Ohm's Law",
    difficulty: "Hard",
    text: {
      en: "A small motor has resistance 6 ohm and needs 24V. What current flows?",
      hi: "एक motor का resistance 6 ohm है और उसे 24V चाहिए. Current कितना होगा?",
      kn: "Motor resistance 6 ohm ಮತ್ತು voltage 24V ಆಗಿದ್ದರೆ current ಎಷ್ಟು?",
    },
    correctAnswer: "4",
    formula: "I = V ÷ R = 24 ÷ 6 = 4A",
    acceptedAnswers: ["4", "4a", "4 amp", "4 amps"],
    misconceptionRules: [
      {
        wrongAnswer: "144",
        type: "Procedural mistake",
        reason: "Student multiplied when the rearranged formula needs division.",
        divergence: "Used 24 x 6 instead of 24 ÷ 6.",
      },
      {
        wrongAnswer: "30",
        type: "Conceptual misunderstanding",
        reason: "Student added voltage and resistance.",
        divergence: "Used 24 + 6 instead of rearranging Ohm's Law.",
      },
    ],
  },
  {
    id: "q2-easy",
    concept: "Resistance",
    difficulty: "Easy",
    text: {
      en: "If voltage = 12V and current = 3A, find resistance.",
      hi: "यदि voltage = 12V और current = 3A है, तो resistance निकालो.",
      kn: "Voltage = 12V ಮತ್ತು current = 3A ಇದ್ದರೆ, resistance ಕಂಡುಹಿಡಿಯಿರಿ.",
    },
    correctAnswer: "4",
    formula: "R = V ÷ I = 12 ÷ 3 = 4 ohm",
    acceptedAnswers: ["4", "4 ohm", "4 ohms"],
    misconceptionRules: [
      {
        wrongAnswer: "36",
        type: "Procedural mistake",
        reason: "Student multiplied voltage and current instead of dividing.",
        divergence: "Used 12 x 3, but resistance needs 12 ÷ 3.",
      },
      {
        wrongAnswer: "15",
        type: "Conceptual misunderstanding",
        reason: "Student added voltage and current.",
        divergence: "Used 12 + 3 instead of R = V ÷ I.",
      },
    ],
  },
  {
    id: "q2-medium",
    concept: "Resistance",
    difficulty: "Medium",
    text: {
      en: "A wire has 20V across it and 5A current. Find resistance.",
      hi: "एक wire में 20V voltage और 5A current है. Resistance निकालो.",
      kn: "Wire ನಲ್ಲಿ 20V voltage ಮತ್ತು 5A current ಇದೆ. Resistance ಕಂಡುಹಿಡಿಯಿರಿ.",
    },
    correctAnswer: "4",
    formula: "R = V ÷ I = 20 ÷ 5 = 4 ohm",
    acceptedAnswers: ["4", "4 ohm", "4 ohms"],
    misconceptionRules: [
      {
        wrongAnswer: "100",
        type: "Procedural mistake",
        reason: "Student multiplied instead of dividing.",
        divergence: "Used 20 x 5 instead of 20 ÷ 5.",
      },
      {
        wrongAnswer: "25",
        type: "Conceptual misunderstanding",
        reason: "Student added voltage and current.",
        divergence: "Used 20 + 5 instead of R = V ÷ I.",
      },
    ],
  },
  {
    id: "q3-easy",
    concept: "Multiplication",
    difficulty: "Easy",
    text: {
      en: "There are 4 plates with 3 idlis on each plate. How many idlis in total?",
      hi: "4 plates हैं और हर plate में 3 idli हैं. कुल कितनी idli हैं?",
      kn: "4 plates ಇವೆ ಮತ್ತು ಪ್ರತಿಯೊಂದರಲ್ಲಿ 3 idli ಇವೆ. ಒಟ್ಟು ಎಷ್ಟು idli?",
    },
    correctAnswer: "12",
    formula: "4 x 3 = 12",
    acceptedAnswers: ["12"],
    misconceptionRules: [
      {
        wrongAnswer: "7",
        type: "Conceptual misunderstanding",
        reason: "Student added groups and items instead of multiplying equal groups.",
        divergence: "Used 4 + 3 instead of 4 x 3.",
      },
    ],
  },
  {
    id: "q3-medium",
    concept: "Multiplication",
    difficulty: "Medium",
    text: {
      en: "A classroom has 6 rows with 4 students in each row. How many students are there?",
      hi: "एक classroom में 6 rows हैं और हर row में 4 students हैं. कुल कितने students हैं?",
      kn: "Classroom ನಲ್ಲಿ 6 rows ಮತ್ತು ಪ್ರತಿಯೊಂದು row ನಲ್ಲಿ 4 students ಇದ್ದರೆ ಒಟ್ಟು ಎಷ್ಟು?",
    },
    correctAnswer: "24",
    formula: "6 x 4 = 24",
    acceptedAnswers: ["24"],
    misconceptionRules: [
      {
        wrongAnswer: "10",
        type: "Conceptual misunderstanding",
        reason: "Student added rows and students instead of multiplying equal groups.",
        divergence: "Used 6 + 4 instead of 6 x 4.",
      },
      {
        wrongAnswer: "2",
        type: "Procedural mistake",
        reason: "Student subtracted instead of multiplying.",
        divergence: "Used 6 - 4 instead of 6 x 4.",
      },
    ],
  },
  {
    id: "q3-hard",
    concept: "Multiplication",
    difficulty: "Hard",
    text: {
      en: "A shop sells 8 notebooks every day for 7 days. How many notebooks are sold?",
      hi: "एक shop 7 दिनों तक हर दिन 8 notebooks बेचती है. कुल कितनी notebooks बिकीं?",
      kn: "Shop 7 ದಿನಗಳವರೆಗೆ ಪ್ರತಿದಿನ 8 notebooks ಮಾರಿದರೆ ಒಟ್ಟು ಎಷ್ಟು?",
    },
    correctAnswer: "56",
    formula: "8 x 7 = 56",
    acceptedAnswers: ["56"],
    misconceptionRules: [
      {
        wrongAnswer: "15",
        type: "Conceptual misunderstanding",
        reason: "Student added daily amount and days instead of multiplying repeated groups.",
        divergence: "Used 8 + 7 instead of 8 x 7.",
      },
      {
        wrongAnswer: "1",
        type: "Procedural mistake",
        reason: "Student subtracted days from notebooks.",
        divergence: "Used 8 - 7 instead of repeated multiplication.",
      },
    ],
  },
  {
    id: "q2-hard",
    concept: "Resistance",
    difficulty: "Hard",
    text: {
      en: "A bulb has 48V across it and 6A current. Find resistance.",
      hi: "एक bulb में 48V voltage और 6A current है. Resistance निकालो.",
      kn: "Bulb ನಲ್ಲಿ 48V voltage ಮತ್ತು 6A current ಇದ್ದರೆ resistance ಕಂಡುಹಿಡಿಯಿರಿ.",
    },
    correctAnswer: "8",
    formula: "R = V / I = 48 / 6 = 8 ohm",
    acceptedAnswers: ["8", "8 ohm", "8 ohms"],
    misconceptionRules: [
      {
        wrongAnswer: "288",
        type: "Procedural mistake",
        reason: "Student multiplied voltage and current instead of dividing.",
        divergence: "Used 48 x 6 instead of 48 / 6.",
      },
      {
        wrongAnswer: "54",
        type: "Conceptual misunderstanding",
        reason: "Student added voltage and current instead of using the resistance formula.",
        divergence: "Used 48 + 6 instead of R = V / I.",
      },
    ],
  },
  {
    id: "q4-easy",
    concept: "Photosynthesis",
    difficulty: "Easy",
    text: {
      en: "Which gas do plants release during photosynthesis?",
      hi: "Photosynthesis के दौरान plants कौन सी gas छोड़ते हैं?",
      kn: "Photosynthesis ಸಮಯದಲ್ಲಿ plants ಯಾವ gas ಬಿಡುತ್ತವೆ?",
    },
    correctAnswer: "oxygen",
    formula: "Photosynthesis releases oxygen",
    acceptedAnswers: ["oxygen", "o2"],
    misconceptionRules: [
      {
        wrongAnswer: "carbon dioxide",
        type: "Conceptual misunderstanding",
        reason: "Student confused the gas plants take in with the gas they release.",
        divergence: "Plants take in carbon dioxide but release oxygen.",
      },
      {
        wrongAnswer: "nitrogen",
        type: "Partial understanding",
        reason: "Student knows plants interact with gases but chose the wrong one.",
        divergence: "Nitrogen is not the main gas released in photosynthesis.",
      },
    ],
  },
  {
    id: "q4-medium",
    concept: "Photosynthesis",
    difficulty: "Medium",
    text: {
      en: "Name two raw materials plants need for photosynthesis.",
      hi: "Photosynthesis के लिए plants को कौन सी दो raw materials चाहिए?",
      kn: "Photosynthesis ಗೆ plants ಗೆ ಬೇಕಾದ ಎರಡು raw materials ಹೇಳಿ.",
    },
    correctAnswer: "water carbon dioxide",
    formula: "Water + carbon dioxide + sunlight -> glucose + oxygen",
    acceptedAnswers: ["water and carbon dioxide", "carbon dioxide and water", "water carbon dioxide", "co2 water"],
    misconceptionRules: [
      {
        wrongAnswer: "oxygen and glucose",
        type: "Conceptual misunderstanding",
        reason: "Student confused products with raw materials.",
        divergence: "Oxygen and glucose are produced; water and carbon dioxide are used.",
      },
      {
        wrongAnswer: "sunlight and oxygen",
        type: "Partial understanding",
        reason: "Student included sunlight but missed carbon dioxide and water as materials.",
        divergence: "Sunlight is energy, not a raw material.",
      },
    ],
  },
  {
    id: "q4-hard",
    concept: "Photosynthesis",
    difficulty: "Hard",
    text: {
      en: "Why does a plant kept in darkness grow slowly?",
      hi: "अंधेरे में रखा plant slowly क्यों grow करता है?",
      kn: "ಕತ್ತಲೆಯಲ್ಲಿ ಇಟ್ಟ plant ನಿಧಾನವಾಗಿ ಏಕೆ ಬೆಳೆಯುತ್ತದೆ?",
    },
    correctAnswer: "less sunlight",
    formula: "Less sunlight -> less photosynthesis -> less food",
    acceptedAnswers: ["less sunlight", "no sunlight", "less photosynthesis", "cannot make enough food"],
    misconceptionRules: [
      {
        wrongAnswer: "less oxygen",
        type: "Conceptual misunderstanding",
        reason: "Student focused on oxygen instead of sunlight as the energy source.",
        divergence: "Light is needed to make food through photosynthesis.",
      },
      {
        wrongAnswer: "no soil",
        type: "Language comprehension gap",
        reason: "Student may have missed that the question is about darkness, not soil.",
        divergence: "The condition changed is light availability.",
      },
    ],
  },
  {
    id: "q5-easy",
    concept: "Fractions",
    difficulty: "Easy",
    text: {
      en: "A roti is cut into 4 equal parts. You eat 1 part. What fraction did you eat?",
      hi: "एक roti को 4 equal parts में काटा गया. आपने 1 part खाया. Fraction क्या है?",
      kn: "Roti ಅನ್ನು 4 equal parts ಆಗಿ ಕತ್ತರಿಸಿ 1 part ತಿಂದರೆ fraction ಏನು?",
    },
    correctAnswer: "1/4",
    formula: "selected parts / total parts = 1/4",
    acceptedAnswers: ["1/4", "one fourth", "quarter"],
    misconceptionRules: [
      {
        wrongAnswer: "4/1",
        type: "Procedural mistake",
        reason: "Student reversed numerator and denominator.",
        divergence: "Selected parts go on top; total equal parts go below.",
      },
      {
        wrongAnswer: "3/4",
        type: "Partial understanding",
        reason: "Student may have counted remaining parts instead of eaten parts.",
        divergence: "The question asks what was eaten, not what was left.",
      },
    ],
  },
  {
    id: "q5-medium",
    concept: "Fractions",
    difficulty: "Medium",
    text: {
      en: "In a box, 3 out of 5 pencils are blue. What fraction is blue?",
      hi: "एक box में 5 pencils में से 3 blue हैं. Blue fraction क्या है?",
      kn: "Box ನಲ್ಲಿ 5 pencils ನಲ್ಲಿ 3 blue ಇದ್ದರೆ fraction ಏನು?",
    },
    correctAnswer: "3/5",
    formula: "blue pencils / total pencils = 3/5",
    acceptedAnswers: ["3/5", "three fifths"],
    misconceptionRules: [
      {
        wrongAnswer: "5/3",
        type: "Procedural mistake",
        reason: "Student reversed selected and total quantities.",
        divergence: "Blue pencils are selected parts, so 3 goes on top.",
      },
      {
        wrongAnswer: "2/5",
        type: "Partial understanding",
        reason: "Student counted non-blue pencils instead of blue pencils.",
        divergence: "The question asks for blue pencils.",
      },
    ],
  },
  {
    id: "q5-hard",
    concept: "Fractions",
    difficulty: "Hard",
    text: {
      en: "A tank is 3/4 full. What does the 4 represent?",
      hi: "एक tank 3/4 full है. इसमें 4 क्या दिखाता है?",
      kn: "Tank 3/4 full ಇದ್ದರೆ 4 ಏನನ್ನು ಸೂಚಿಸುತ್ತದೆ?",
    },
    correctAnswer: "total equal parts",
    formula: "denominator = total equal parts",
    acceptedAnswers: ["total equal parts", "total parts", "whole divided into 4 parts", "denominator"],
    misconceptionRules: [
      {
        wrongAnswer: "filled parts",
        type: "Conceptual misunderstanding",
        reason: "Student confused numerator with denominator.",
        divergence: "3 is filled parts; 4 is total equal parts.",
      },
      {
        wrongAnswer: "empty parts",
        type: "Partial understanding",
        reason: "Student knows the fraction compares parts but chose the wrong meaning.",
        divergence: "The denominator describes the whole, not only empty space.",
      },
    ],
  },
  {
    id: "q6-easy",
    concept: "Simple Interest",
    difficulty: "Easy",
    text: {
      en: "Find simple interest for P=100, R=10%, T=1 year.",
      hi: "P=100, R=10%, T=1 year के लिए simple interest निकालो.",
      kn: "P=100, R=10%, T=1 year ಇದ್ದರೆ simple interest ಕಂಡುಹಿಡಿಯಿರಿ.",
    },
    correctAnswer: "10",
    formula: "SI = P x R x T / 100 = 100 x 10 x 1 / 100 = 10",
    acceptedAnswers: ["10", "rs 10", "10 rupees"],
    misconceptionRules: [
      {
        wrongAnswer: "1000",
        type: "Procedural mistake",
        reason: "Student multiplied but forgot to divide by 100.",
        divergence: "Simple interest percentage formula must divide by 100.",
      },
      {
        wrongAnswer: "111",
        type: "Conceptual misunderstanding",
        reason: "Student added principal, rate, and time instead of using the formula.",
        divergence: "Interest is not found by adding P, R, and T.",
      },
    ],
  },
  {
    id: "q6-medium",
    concept: "Simple Interest",
    difficulty: "Medium",
    text: {
      en: "Find simple interest for P=500, R=5%, T=2 years.",
      hi: "P=500, R=5%, T=2 years के लिए simple interest निकालो.",
      kn: "P=500, R=5%, T=2 years ಇದ್ದರೆ simple interest ಕಂಡುಹಿಡಿಯಿರಿ.",
    },
    correctAnswer: "50",
    formula: "SI = 500 x 5 x 2 / 100 = 50",
    acceptedAnswers: ["50", "rs 50", "50 rupees"],
    misconceptionRules: [
      {
        wrongAnswer: "5000",
        type: "Procedural mistake",
        reason: "Student forgot to divide by 100 after multiplication.",
        divergence: "Percentage rate means divide by 100.",
      },
      {
        wrongAnswer: "507",
        type: "Conceptual misunderstanding",
        reason: "Student added the values instead of using the SI formula.",
        divergence: "P, R, and T must be multiplied and divided by 100.",
      },
    ],
  },
  {
    id: "q6-hard",
    concept: "Simple Interest",
    difficulty: "Hard",
    text: {
      en: "If SI is 60 for P=300 and T=2 years, what is the rate?",
      hi: "अगर SI=60, P=300 और T=2 years है, तो rate क्या है?",
      kn: "SI=60, P=300, T=2 years ಇದ್ದರೆ rate ಎಷ್ಟು?",
    },
    correctAnswer: "10",
    formula: "R = SI x 100 / (P x T) = 60 x 100 / 600 = 10%",
    acceptedAnswers: ["10", "10%", "10 percent"],
    misconceptionRules: [
      {
        wrongAnswer: "360",
        type: "Procedural mistake",
        reason: "Student added known values instead of rearranging the formula.",
        divergence: "Rate needs SI x 100 divided by P x T.",
      },
      {
        wrongAnswer: "1",
        type: "Partial understanding",
        reason: "Student divided 60 by 60-like values but missed percentage scaling.",
        divergence: "The formula must multiply SI by 100.",
      },
    ],
  },
];

const questions = [...bridgeQuestions, ...class10Questions];
const class10OfflineConcepts = Object.keys(class10ConceptLibrary);
const class10OfflineConceptSet = new Set(class10OfflineConcepts);
const class10OfflineConceptTotal = class10OfflineConcepts.length;

const questionTextTranslations = {
  "q1-easy": {
    ta: "மின்னோட்டம் = 2A மற்றும் எதிர்ப்பு = 5 ohm என்றால், மின்னழுத்தத்தை கண்டுபிடி.",
    te: "కరెంట్ = 2A మరియు రెసిస్టెన్స్ = 5 ohm అయితే, వోల్టేజ్ కనుగొనండి.",
    mr: "Current = 2A आणि resistance = 5 ohm असेल, तर voltage काढा.",
    bn: "current = 2A এবং resistance = 5 ohm হলে voltage বের করো.",
    ml: "Current = 2A, resistance = 5 ohm ആണെങ്കിൽ voltage കണ്ടെത്തുക.",
    hinglish: "Agar current = 2A aur resistance = 5 ohm hai, to voltage nikalo.",
  },
  "q1-medium": {
    ta: "ஒரு torch circuit-ல் current 3A மற்றும் resistance 4 ohm உள்ளது. Voltage கண்டுபிடி.",
    te: "ఒక torch circuit లో current 3A మరియు resistance 4 ohm ఉంది. Voltage కనుగొనండి.",
    mr: "Torch circuit मध्ये current 3A आणि resistance 4 ohm आहे. Voltage काढा.",
    bn: "একটি torch circuit-এ current 3A এবং resistance 4 ohm আছে. Voltage বের করো.",
    ml: "ഒരു torch circuit-ൽ current 3A, resistance 4 ohm ഉണ്ട്. Voltage കണ്ടെത്തുക.",
    hinglish: "Ek torch circuit mein current 3A aur resistance 4 ohm hai. Voltage nikalo.",
  },
  "q1-hard": {
    ta: "ஒரு small motor-க்கு resistance 6 ohm, தேவையான voltage 24V. Current எவ்வளவு ஓடும்?",
    te: "ఒక small motor కి resistance 6 ohm, కావాల్సిన voltage 24V. Current ఎంత ప్రవహిస్తుంది?",
    mr: "एका small motor चा resistance 6 ohm आहे आणि त्याला 24V पाहिजे. Current किती असेल?",
    bn: "একটি small motor-এর resistance 6 ohm এবং দরকার 24V. Current কত হবে?",
    ml: "ഒരു small motor-ന്റെ resistance 6 ohm ആണ്, അതിന് 24V വേണം. Current എത്ര?",
    hinglish: "Ek small motor ka resistance 6 ohm hai aur use 24V chahiye. Current kitna hoga?",
  },
  "q2-easy": {
    ta: "Voltage = 12V மற்றும் current = 3A என்றால், resistance கண்டுபிடி.",
    te: "Voltage = 12V మరియు current = 3A అయితే, resistance కనుగొనండి.",
    mr: "Voltage = 12V आणि current = 3A असेल, तर resistance काढा.",
    bn: "Voltage = 12V এবং current = 3A হলে resistance বের করো.",
    ml: "Voltage = 12V, current = 3A ആണെങ്കിൽ resistance കണ്ടെത്തുക.",
    hinglish: "Agar voltage = 12V aur current = 3A hai, to resistance nikalo.",
  },
  "q2-medium": {
    ta: "ஒரு wire-ல் 20V voltage மற்றும் 5A current உள்ளது. Resistance கண்டுபிடி.",
    te: "ఒక wire లో 20V voltage మరియు 5A current ఉంది. Resistance కనుగొనండి.",
    mr: "एका wire मध्ये 20V voltage आणि 5A current आहे. Resistance काढा.",
    bn: "একটি wire-এ 20V voltage এবং 5A current আছে. Resistance বের করো.",
    ml: "ഒരു wire-ൽ 20V voltage, 5A current ഉണ്ട്. Resistance കണ്ടെത്തുക.",
    hinglish: "Ek wire mein 20V voltage aur 5A current hai. Resistance nikalo.",
  },
  "q2-hard": {
    ta: "ஒரு bulb-ல் 48V voltage மற்றும் 6A current உள்ளது. Resistance கண்டுபிடி.",
    te: "ఒక bulb లో 48V voltage మరియు 6A current ఉంది. Resistance కనుగొనండి.",
    mr: "एका bulb मध्ये 48V voltage आणि 6A current आहे. Resistance काढा.",
    bn: "একটি bulb-এ 48V voltage এবং 6A current আছে. Resistance বের করো.",
    ml: "ഒരു bulb-ൽ 48V voltage, 6A current ഉണ്ട്. Resistance കണ്ടെത്തുക.",
    hinglish: "Ek bulb mein 48V voltage aur 6A current hai. Resistance nikalo.",
  },
  "q3-easy": {
    ta: "4 plates உள்ளன; ஒவ்வொரு plate-லும் 3 idlis உள்ளன. மொத்தம் எத்தனை idlis?",
    te: "4 plates ఉన్నాయి; ప్రతి plate లో 3 idlis ఉన్నాయి. మొత్తం ఎన్ని idlis?",
    mr: "4 plates आहेत आणि प्रत्येक plate मध्ये 3 idlis आहेत. एकूण किती idlis?",
    bn: "4টি plates আছে এবং প্রতিটি plate-এ 3টি idlis আছে. মোট কত idlis?",
    ml: "4 plates ഉണ്ട്; ഓരോ plate-ലും 3 idlis ഉണ്ട്. മൊത്തം എത്ര idlis?",
    hinglish: "4 plates hain aur har plate mein 3 idlis hain. Total kitni idlis?",
  },
  "q3-medium": {
    ta: "ஒரு classroom-ல் 6 rows உள்ளன; ஒவ்வொரு row-லிலும் 4 students உள்ளனர். மொத்தம் எத்தனை students?",
    te: "ఒక classroom లో 6 rows ఉన్నాయి; ప్రతి row లో 4 students ఉన్నారు. మొత్తం ఎంత మంది students?",
    mr: "एका classroom मध्ये 6 rows आहेत आणि प्रत्येक row मध्ये 4 students आहेत. एकूण किती students?",
    bn: "একটি classroom-এ 6 rows আছে এবং প্রতিটি row-তে 4 students আছে. মোট কত students?",
    ml: "ഒരു classroom-ൽ 6 rows ഉണ്ട്; ഓരോ row-ലും 4 students ഉണ്ട്. മൊത്തം എത്ര students?",
    hinglish: "Ek classroom mein 6 rows hain aur har row mein 4 students hain. Total kitne students?",
  },
  "q3-hard": {
    ta: "ஒரு shop 7 நாட்கள் தினமும் 8 notebooks விற்கிறது. மொத்தம் எத்தனை notebooks விற்கப்படும்?",
    te: "ఒక shop 7 రోజులు ప్రతి రోజు 8 notebooks అమ్ముతుంది. మొత్తం ఎన్ని notebooks అమ్మబడ్డాయి?",
    mr: "एक shop 7 दिवस रोज 8 notebooks विकते. एकूण किती notebooks विकल्या?",
    bn: "একটি shop 7 দিন প্রতিদিন 8 notebooks বিক্রি করে. মোট কত notebooks বিক্রি হলো?",
    ml: "ഒരു shop 7 ദിവസം ദിവസവും 8 notebooks വിൽക്കുന്നു. മൊത്തം എത്ര notebooks വിറ്റു?",
    hinglish: "Ek shop 7 din tak har din 8 notebooks bechti hai. Total kitni notebooks bechi gayi?",
  },
  "q4-easy": {
    ta: "Photosynthesis நடக்கும் போது plants எந்த gas-ஐ வெளியிடுகின்றன?",
    te: "Photosynthesis సమయంలో plants ఏ gas విడుదల చేస్తాయి?",
    mr: "Photosynthesis दरम्यान plants कोणता gas सोडतात?",
    bn: "Photosynthesis-এর সময় plants কোন gas ছাড়ে?",
    ml: "Photosynthesis നടക്കുമ്പോൾ plants ഏത് gas പുറത്തുവിടുന്നു?",
    hinglish: "Photosynthesis ke time plants kaunsi gas release karte hain?",
  },
  "q4-medium": {
    ta: "Photosynthesis-க்கு plants-க்கு தேவையான இரண்டு raw materials பெயர் சொல்லு.",
    te: "Photosynthesis కి plants కి కావలసిన రెండు raw materials పేర్లు చెప్పండి.",
    mr: "Photosynthesis साठी plants ला लागणारी दोन raw materials सांगा.",
    bn: "Photosynthesis-এর জন্য plants-এর দরকার এমন দুইটি raw materials বলো.",
    ml: "Photosynthesis-ന് plants-ന് വേണ്ട രണ്ട് raw materials പറയുക.",
    hinglish: "Photosynthesis ke liye plants ko kaunse do raw materials chahiye?",
  },
  "q4-hard": {
    ta: "இருட்டில் வைத்த plant ஏன் மெதுவாக வளர்கிறது?",
    te: "చీకటిలో పెట్టిన plant ఎందుకు నెమ్మదిగా పెరుగుతుంది?",
    mr: "अंधारात ठेवलेला plant हळू का वाढतो?",
    bn: "অন্ধকারে রাখা plant ধীরে ধীরে কেন বড় হয়?",
    ml: "ഇരുട്ടിൽ വെച്ച plant പതുക്കെ വളരുന്നത് എന്തുകൊണ്ട്?",
    hinglish: "Andhere mein rakha plant slow kyun grow karta hai?",
  },
  "q5-easy": {
    ta: "ஒரு roti 4 சமமான parts ஆக வெட்டப்பட்டது. நீங்கள் 1 part சாப்பிட்டீர்கள். எந்த fraction சாப்பிட்டீர்கள்?",
    te: "ఒక roti ని 4 సమాన parts గా కట్ చేశారు. మీరు 1 part తిన్నారు. ఏ fraction తిన్నారు?",
    mr: "एक roti 4 equal parts मध्ये कापली. तुम्ही 1 part खाल्ला. कोणता fraction खाल्ला?",
    bn: "একটি roti 4 equal parts-এ কাটা হলো। তুমি 1 part খেলে। কোন fraction খেলে?",
    ml: "ഒരു roti 4 equal parts ആയി മുറിച്ചു. നിങ്ങൾ 1 part കഴിച്ചു. ഏത് fraction കഴിച്ചു?",
    hinglish: "Ek roti ko 4 equal parts mein kaata. Tumne 1 part khaya. Kaunsa fraction khaya?",
  },
  "q5-medium": {
    ta: "ஒரு box-ல் 5 pencils-ல் 3 blue. Blue fraction என்ன?",
    te: "ఒక box లో 5 pencils లో 3 blue ఉన్నాయి. Blue fraction ఏమిటి?",
    mr: "एका box मध्ये 5 pencils पैकी 3 blue आहेत. Blue fraction काय?",
    bn: "একটি box-এ 5 pencils-এর মধ্যে 3টি blue. Blue fraction কত?",
    ml: "ഒരു box-ൽ 5 pencils-ൽ 3 blue ആണ്. Blue fraction എന്ത്?",
    hinglish: "Ek box mein 5 pencils mein se 3 blue hain. Blue fraction kya hai?",
  },
  "q5-hard": {
    ta: "ஒரு tank 3/4 full உள்ளது. இதில் 4 எதை குறிக்கிறது?",
    te: "ఒక tank 3/4 full ఉంది. ఇందులో 4 ఏమిని సూచిస్తుంది?",
    mr: "एक tank 3/4 full आहे. यात 4 काय दाखवते?",
    bn: "একটি tank 3/4 full। এখানে 4 কী বোঝায়?",
    ml: "ഒരു tank 3/4 full ആണ്. ഇതിലെ 4 എന്താണ് സൂചിപ്പിക്കുന്നത്?",
    hinglish: "Ek tank 3/4 full hai. Isme 4 kya represent karta hai?",
  },
  "q6-easy": {
    ta: "P=100, R=10%, T=1 year என்றால் simple interest கண்டுபிடி.",
    te: "P=100, R=10%, T=1 year అయితే simple interest కనుగొనండి.",
    mr: "P=100, R=10%, T=1 year असेल, तर simple interest काढा.",
    bn: "P=100, R=10%, T=1 year হলে simple interest বের করো.",
    ml: "P=100, R=10%, T=1 year ആണെങ്കിൽ simple interest കണ്ടെത്തുക.",
    hinglish: "P=100, R=10%, T=1 year ke liye simple interest nikalo.",
  },
  "q6-medium": {
    ta: "P=500, R=5%, T=2 years என்றால் simple interest கண்டுபிடி.",
    te: "P=500, R=5%, T=2 years అయితే simple interest కనుగొనండి.",
    mr: "P=500, R=5%, T=2 years असेल, तर simple interest काढा.",
    bn: "P=500, R=5%, T=2 years হলে simple interest বের করো.",
    ml: "P=500, R=5%, T=2 years ആണെങ്കിൽ simple interest കണ്ടെത്തുക.",
    hinglish: "P=500, R=5%, T=2 years ke liye simple interest nikalo.",
  },
  "q6-hard": {
    ta: "SI=60, P=300 மற்றும் T=2 years என்றால், rate என்ன?",
    te: "SI=60, P=300 మరియు T=2 years అయితే, rate ఎంత?",
    mr: "SI=60, P=300 आणि T=2 years असेल, तर rate काय?",
    bn: "SI=60, P=300 এবং T=2 years হলে rate কত?",
    ml: "SI=60, P=300, T=2 years ആണെങ്കിൽ rate എത്ര?",
    hinglish: "Agar SI=60, P=300 aur T=2 years hai, to rate kya hai?",
  },
};

const difficultyOrder = ["Easy", "Medium", "Hard"];
const difficultyLabels = {
  Easy: "Easy",
  Medium: "Moderate",
  Hard: "Difficult",
};

function displayDifficulty(difficulty) {
  return difficultyLabels[difficulty] || difficulty;
}

const focusPresetSeconds = {
  Pomodoro: 25 * 60,
  "Deep Work": 50 * 60,
  "Revision Sprint": 15 * 60,
};

function getFocusPresetSeconds(mode = "Pomodoro") {
  return focusPresetSeconds[mode] || focusPresetSeconds.Pomodoro;
}

function getFocusModeFromPlan(mode = "") {
  const normalized = String(mode).toLowerCase();
  if (normalized.includes("deep")) return "Deep Work";
  if (normalized.includes("revision")) return "Revision Sprint";
  return "Pomodoro";
}

function getPlannedFocusSeconds(minutes, fallbackMode = "Pomodoro") {
  const parsedMinutes = Number(minutes);
  if (Number.isFinite(parsedMinutes) && parsedMinutes > 0) {
    return Math.max(1, Math.round(parsedMinutes)) * 60;
  }
  return getFocusPresetSeconds(fallbackMode);
}

function readFocusSession() {
  const session = readStoredObject(STORAGE_KEYS.focusSession, null);
  if (!session || typeof session !== "object") {
    return {
      topic: "",
      mode: "Pomodoro",
      seconds: getFocusPresetSeconds("Pomodoro"),
      plannedSeconds: null,
    };
  }

  const mode = session.mode || "Pomodoro";
  const savedSeconds = Number(session.seconds);
  const savedPlannedSeconds = Number(session.plannedSeconds);

  return {
    topic: session.topic || "",
    mode,
    seconds: Number.isFinite(savedSeconds) && savedSeconds > 0 ? savedSeconds : getFocusPresetSeconds(mode),
    plannedSeconds: Number.isFinite(savedPlannedSeconds) && savedPlannedSeconds > 0 ? savedPlannedSeconds : null,
  };
}

function saveFocusSession(topic, mode, seconds, plannedSeconds = null) {
  saveStoredObject(STORAGE_KEYS.focusSession, {
    topic,
    mode,
    seconds,
    plannedSeconds,
    updatedAt: new Date().toISOString(),
  });
}

async function initDB() {
  return openDB("gapbridge-db", 3, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("responses")) {
        db.createObjectStore("responses", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("profiles")) {
        db.createObjectStore("profiles", { keyPath: "student_id" });
      }
      if (!db.objectStoreNames.contains(OFFLINE_PACK_STORE)) {
        db.createObjectStore(OFFLINE_PACK_STORE, { keyPath: "id" });
      }
    },
  });
}

async function saveResponse(response) {
  const db = await initDB();
  await db.put("responses", response);
}

async function getResponses() {
  const db = await initDB();
  return db.getAll("responses");
}

async function clearCameraEvidenceFromResponses(filterFn = () => true) {
  const db = await initDB();
  const responses = await db.getAll("responses");
  await Promise.all(
    responses
      .filter((item) => item.cameraCheckIn && filterFn(item))
      .map((item) => db.put("responses", { ...item, cameraCheckIn: null, synced: false }))
  );
}

async function saveProfile(profile) {
  const db = await initDB();
  await db.put("profiles", profile);
}

function readStoredArray(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveStoredArray(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function readStoredObject(key, fallback = {}) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveStoredObject(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getOfflinePackId(concept) {
  return `offline-pack:${concept}`;
}

function estimateTextBytes(value) {
  return new Blob([String(value || "")]).size;
}

function estimatePackBytes(pack) {
  return (pack?.files || []).reduce((sum, file) => {
    const pdfBytes = estimateTextBytes(file.pdf);
    const lineBytes = estimateTextBytes((file.lines || []).join("\n"));
    return sum + pdfBytes + lineBytes;
  }, 0);
}

function formatStorageSize(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatCacheDate(value) {
  if (!value) return "Not prepared yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Saved earlier";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function makeOfflinePackMeta(pack, previousMeta = {}) {
  const now = new Date().toISOString();
  const sizeBytes = estimatePackBytes(pack);
  return {
    id: getOfflinePackId(pack.concept),
    concept: pack.concept,
    questionId: pack.questionId,
    version: OFFLINE_PACK_VERSION,
    createdAt: previousMeta.createdAt || pack.createdAt || now,
    updatedAt: now,
    fileCount: pack.files?.length || 0,
    sizeBytes,
    status: "Offline Ready: NCERT + Worksheets + Visuals saved",
    storage: "IndexedDB",
    resources: (pack.files || []).map((file) => ({
      id: file.id,
      label: file.label,
      title: file.title,
      fileName: file.fileName,
    })),
  };
}

function normalizeOfflinePackMetas(rawPacks = {}) {
  return Object.entries(rawPacks || {}).reduce((normalized, [conceptKey, pack]) => {
    if (!pack) return normalized;
    const concept = pack.concept || conceptKey;
    const createdAt = pack.createdAt || pack.savedAt || pack.files?.[0]?.savedAt || new Date().toISOString();
    const updatedAt = pack.updatedAt || createdAt;
    normalized[concept] = {
      id: pack.id || getOfflinePackId(concept),
      concept,
      questionId: pack.questionId,
      version: pack.version || "legacy-localstorage",
      createdAt,
      updatedAt,
      fileCount: pack.fileCount || pack.files?.length || pack.resources?.length || 0,
      sizeBytes: pack.sizeBytes || estimatePackBytes(pack),
      status: pack.status || "Offline Ready: NCERT + Worksheets + Visuals saved",
      storage: pack.storage || "IndexedDB",
      resources: pack.resources || (pack.files || []).map((file) => ({
        id: file.id,
        label: file.label,
        title: file.title,
        fileName: file.fileName,
      })),
    };
    return normalized;
  }, {});
}

function isOfflinePackCurrent(packMeta) {
  return Boolean(packMeta && packMeta.version === OFFLINE_PACK_VERSION);
}

async function saveOfflinePackRecord(pack, previousMeta) {
  const db = await initDB();
  const meta = makeOfflinePackMeta(pack, previousMeta);
  await db.put(OFFLINE_PACK_STORE, {
    ...pack,
    id: meta.id,
    version: OFFLINE_PACK_VERSION,
    meta,
    savedAt: meta.updatedAt,
  });
  return meta;
}

async function getOfflinePackRecord(concept) {
  const db = await initDB();
  return db.get(OFFLINE_PACK_STORE, getOfflinePackId(concept));
}

async function getAllOfflinePackRecords() {
  const db = await initDB();
  return db.getAll(OFFLINE_PACK_STORE);
}

async function deleteOfflinePackRecord(concept) {
  const db = await initDB();
  await db.delete(OFFLINE_PACK_STORE, getOfflinePackId(concept));
}

async function clearOfflinePackRecords() {
  const db = await initDB();
  await db.clear(OFFLINE_PACK_STORE);
}

function getLocalDayKey(date = new Date()) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function dayGap(fromDay, toDay) {
  if (!fromDay || !toDay) return null;
  const [fromYear, fromMonth, fromDate] = fromDay.split("-").map(Number);
  const [toYear, toMonth, toDate] = toDay.split("-").map(Number);
  const fromTime = Date.UTC(fromYear, fromMonth - 1, fromDate);
  const toTime = Date.UTC(toYear, toMonth - 1, toDate);
  return Math.round((toTime - fromTime) / 86400000);
}

function makeDefaultGamification() {
  return {
    xp: 0,
    dailyGoal: 100,
    dailyXp: {},
    streakDays: 0,
    bestStreak: 0,
    recoveryStreak: 0,
    bestRecoveryStreak: 0,
    lastActiveDate: "",
    conceptRuns: {},
    badges: [],
    recentAwards: [],
  };
}

function getGamificationKey(student) {
  return `${STORAGE_KEYS.gamification}:${student?.id || "guest"}`;
}

function normalizeGamification(profile = {}) {
  const fallback = makeDefaultGamification();
  const badges = Array.isArray(profile.badges)
    ? profile.badges.map((badge) => (typeof badge === "string" ? { id: badge, earnedAt: "saved" } : badge))
    : [];
  return {
    ...fallback,
    ...profile,
    dailyGoal: Number(profile.dailyGoal || fallback.dailyGoal),
    xp: Number(profile.xp || 0),
    dailyXp: profile.dailyXp || {},
    conceptRuns: profile.conceptRuns || {},
    badges,
    recentAwards: Array.isArray(profile.recentAwards) ? profile.recentAwards.slice(0, 5) : [],
  };
}

function readGamificationProfile(student) {
  return normalizeGamification(readStoredObject(getGamificationKey(student), makeDefaultGamification()));
}

function getLevelInfo(xp = 0) {
  const levelSize = 220;
  const level = Math.max(1, Math.floor(Number(xp || 0) / levelSize) + 1);
  const currentLevelXp = (level - 1) * levelSize;
  const nextLevelXp = level * levelSize;
  return {
    level,
    currentLevelXp,
    nextLevelXp,
    progress: Math.min(100, Math.round(((Number(xp || 0) - currentLevelXp) / levelSize) * 100)),
    remaining: Math.max(0, nextLevelXp - Number(xp || 0)),
  };
}

function badgeMeta(id) {
  return GAMIFICATION_BADGES.find((badge) => badge.id === id);
}

function hasBadge(profile, id) {
  return profile.badges?.some((badge) => badge.id === id);
}

function awardBadges(profile, badgeIds, today) {
  const existing = new Set((profile.badges || []).map((badge) => badge.id));
  const unlocked = [];
  const badges = [...(profile.badges || [])];

  badgeIds.forEach((id) => {
    if (!id || existing.has(id)) return;
    existing.add(id);
    badges.push({ id, earnedAt: today });
    const meta = badgeMeta(id);
    if (meta) unlocked.push(`${meta.title} badge`);
  });

  return { badges, unlocked };
}

function inferGamificationBadges(nextProfile, context = {}) {
  const today = getLocalDayKey();
  const todayXp = Number(nextProfile.dailyXp?.[today] || 0);
  const levelInfo = getLevelInfo(nextProfile.xp);
  return [
    context.totalAttempts >= 1 ? "first-diagnosis" : "",
    todayXp >= Number(nextProfile.dailyGoal || 100) ? "daily-goal" : "",
    nextProfile.streakDays >= 3 ? "streak-3" : "",
    nextProfile.recoveryStreak >= 2 || nextProfile.bestRecoveryStreak >= 2 ? "recovery-run" : "",
    levelInfo.level >= 5 ? "level-5" : "",
    context.savedLessonCount >= 3 ? "offline-collector" : "",
    context.completedTaskCount >= 3 ? "task-closer" : "",
    context.groupActionCount >= 3 ? "group-captain" : "",
  ].filter(Boolean);
}

function advanceGamification(profile, event) {
  const today = getLocalDayKey();
  const current = normalizeGamification(profile);
  const xpGain = Math.max(0, Number(event.xp || 0));
  const dayDistance = dayGap(current.lastActiveDate, today);
  const activeToday = xpGain > 0;
  const dailyXp = {
    ...current.dailyXp,
    [today]: Number(current.dailyXp?.[today] || 0) + xpGain,
  };

  let streakDays = current.streakDays || 0;
  if (activeToday && !current.lastActiveDate) {
    streakDays = 1;
  } else if (activeToday && dayDistance === 1) {
    streakDays += 1;
  } else if (activeToday && dayDistance && dayDistance > 1) {
    streakDays = 1;
  }

  const conceptRuns = { ...current.conceptRuns };
  let recoveryStreak = current.recoveryStreak || 0;
  if (event.concept) {
    const oldRun = conceptRuns[event.concept] || { correctStreak: 0, wrongStreak: 0, lastCorrect: null };
    const recovered = event.isCorrect && oldRun.lastCorrect === false;
    recoveryStreak = recovered ? recoveryStreak + 1 : event.isCorrect === false ? 0 : recoveryStreak;
    conceptRuns[event.concept] = {
      correctStreak: event.isCorrect ? oldRun.correctStreak + 1 : 0,
      wrongStreak: event.isCorrect ? 0 : oldRun.wrongStreak + 1,
      lastCorrect: event.isCorrect,
    };
  }

  const next = {
    ...current,
    xp: current.xp + xpGain,
    dailyXp,
    streakDays,
    bestStreak: Math.max(current.bestStreak || 0, streakDays),
    recoveryStreak,
    bestRecoveryStreak: Math.max(current.bestRecoveryStreak || 0, recoveryStreak),
    lastActiveDate: activeToday ? today : current.lastActiveDate,
    conceptRuns,
  };

  const badgeIds = inferGamificationBadges(next, event.context || {});
  const { badges, unlocked } = awardBadges(next, [...badgeIds, ...(event.badgeIds || [])], today);
  const awards = [
    ...(xpGain ? [`+${xpGain} XP ${event.reason || "earned"}`] : []),
    ...unlocked,
  ];

  return {
    ...next,
    badges,
    recentAwards: [...awards, ...(current.recentAwards || [])].slice(0, 5),
  };
}

function buildLeaderboard(student, gamification) {
  const selfXp = Number(gamification.xp || 0);
  const classRivals = [
    { name: "Roll No A-14", xp: Math.max(80, selfXp - 35), streak: 2 },
    { name: "Roll No B-07", xp: Math.max(130, selfXp + 45), streak: 4 },
    { name: "Roll No C-22", xp: Math.max(95, selfXp - 70), streak: 1 },
    { name: "Roll No D-03", xp: Math.max(160, selfXp + 15), streak: 3 },
  ];

  return [
    ...classRivals,
    {
      name: getStudentLabel(student),
      xp: selfXp,
      streak: gamification.streakDays || 0,
      self: true,
    },
  ]
    .sort((a, b) => b.xp - a.xp)
    .map((item, index) => ({ ...item, rank: index + 1 }));
}

function localized(textMap, language) {
  return textMap?.[language] || textMap?.en || "";
}

function buildQuestionLanguageBridge(question, language) {
  const copy = questionLanguageBridge[language];
  const englishQuestion = localized(question.text, "en");
  if (!copy) return englishQuestion;
  return `${copy.question}: ${englishQuestion} ${copy.support}: ${copy.concept} - ${question.concept}. ${copy.method}: ${question.formula}. ${copy.answer}`;
}

function localizedQuestionText(question, language) {
  const directTranslation = questionTextTranslations[question.id]?.[language] || question.text?.[language];
  if (directTranslation) return directTranslation;
  return buildQuestionLanguageBridge(question, language);
}

function cleanAnswer(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function keywordAppearsInExplanation(text, keyword) {
  const normalizedKeyword = cleanAnswer(keyword);
  if (!normalizedKeyword) return false;
  if (/^[a-z0-9]{1,2}$/.test(normalizedKeyword)) {
    return new RegExp(`(^|[^a-z0-9])${normalizedKeyword}([^a-z0-9]|$)`).test(text);
  }
  return text.includes(normalizedKeyword);
}

function isCorrectAnswer(question, answer) {
  const cleaned = cleanAnswer(answer);
  return [question.correctAnswer, ...(question.acceptedAnswers || [])]
    .map(cleanAnswer)
    .includes(cleaned);
}

function classifyUnknownWrong(question, answer, confidence, timeTaken) {
  const numericAnswer = Number(cleanAnswer(answer).replace(/[^\d.-]/g, ""));
  const correctNumber = Number(question.correctAnswer);
  const conceptData = conceptLibrary[question.concept];

  if (timeTaken < 5 && confidence <= 2) {
    return {
      type: "Guessing behavior",
      reason: "Student answered very quickly with low confidence.",
      divergence: "The answer looks like a guess before full solving.",
    };
  }

  if (Number.isFinite(numericAnswer) && Number.isFinite(correctNumber)) {
    const distance = Math.abs(numericAnswer - correctNumber);
    if (distance <= Math.max(1, correctNumber * 0.25)) {
      return {
        type: "Partial understanding",
        reason: "Student is numerically close, but the final calculation or unit may be wrong.",
        divergence: "The method is partly aligned, but the final answer does not match.",
      };
    }
  }

  if (conceptData?.keywords.some((word) => cleanAnswer(answer).includes(word))) {
    return {
      type: "Language comprehension gap",
      reason: "Student used concept words in the answer field but did not compute the final value.",
      divergence: "The student may understand words but not what the question is asking for.",
    };
  }

  return {
    type: "Partial understanding",
    reason: "Wrong answer with no exact misconception pattern matched.",
    divergence: "Needs explain-back to identify the exact missing idea.",
  };
}

function detectMisconception(question, answer, confidence, timeTaken) {
  const cleaned = cleanAnswer(answer);

  if (!cleaned) {
    return {
      type: "Language comprehension gap",
      reason: "Student did not attempt the question; the wording may be unclear.",
      severity: "Medium",
      flags: ["No attempt"],
      divergence: "No solving path was provided.",
    };
  }

  if (isCorrectAnswer(question, answer)) {
    if (confidence <= 2) {
      return {
        type: "Partial understanding",
        reason: "Correct answer with low confidence suggests weak understanding.",
        severity: "Low",
        flags: ["Weak understanding"],
        divergence: "Answer is correct, but confidence is not stable yet.",
      };
    }

    return {
      type: "Mastered",
      reason: "Correct answer with healthy confidence.",
      severity: "Low",
      flags: ["Ready to advance"],
      divergence: "No misconception detected.",
    };
  }

  const matchedRule = question.misconceptionRules.find(
    (rule) => cleanAnswer(rule.wrongAnswer) === cleaned
  );

  const base = matchedRule || classifyUnknownWrong(question, answer, confidence, timeTaken);
  const dangerous = confidence >= 4;
  const severity = dangerous ? "High" : base.type === "Guessing behavior" ? "Medium" : "Medium";

  return {
    ...base,
    type: dangerous ? "Dangerous misconception" : base.type,
    severity,
    flags: dangerous ? ["High confidence + wrong"] : [],
    reason: dangerous
      ? `${base.reason} High confidence makes this a dangerous misconception.`
      : base.reason,
  };
}

function evaluateExplainBack(text, question, language = "en") {
  const lower = cleanAnswer(text);
  const conceptData = conceptLibrary[question.concept];
  const keywords = conceptData?.keywords || [];
  const localWords = conceptData?.localWords || [];
  const symbolKeywords = keywords.filter((word) => /^[a-z0-9]{1,2}$/i.test(cleanAnswer(word)));
  const coreKeywords = keywords.filter((word) => !symbolKeywords.includes(word));
  const presentCore = coreKeywords.filter((word) => keywordAppearsInExplanation(lower, word));
  const presentSymbols = symbolKeywords.filter((word) => keywordAppearsInExplanation(lower, word));
  const missingCore = coreKeywords.filter((word) => !presentCore.includes(word));
  const operationWords = ["multiply", "times", "divide", "divided", "dividing", "formula", "groups", "pressure", "flow", "slow", "slows", "opposes", "opposition", "÷", "/", "x"];
  const hasOperation = operationWords.some((word) => keywordAppearsInExplanation(lower, word));
  const hasLocalWords = localWords.some((word) => lower.includes(word.toLowerCase()));
  const hasEnglishConceptWords = presentCore.length >= 2;
  const languageConfusion = language !== "en" && hasLocalWords && !hasEnglishConceptWords;
  const wordCount = lower.split(" ").filter(Boolean).length;
  const requiredCoreCount = Math.min(3, coreKeywords.length || keywords.length);
  const hasCoreUnderstanding = presentCore.length >= requiredCoreCount;
  const needsReasoning = presentCore.length < 4;
  const hasEnoughExplanation = wordCount >= 6 || lower.length >= 70 || (hasCoreUnderstanding && hasOperation && wordCount >= 5);
  const readyForMastery = hasCoreUnderstanding && hasEnoughExplanation && (!needsReasoning || hasOperation);
  const missing = [
    ...missingCore,
    ...(!hasEnoughExplanation ? ["complete explanation"] : []),
    ...(needsReasoning && !hasOperation ? ["reasoning or formula step"] : []),
  ].slice(0, 4);

  let score = presentCore.length + Math.min(1, presentSymbols.length) + (hasOperation ? 1 : 0);
  if (hasEnoughExplanation) score += 1;

  if (languageConfusion) {
    return {
      quality: "Language expression gap",
      score,
      feedback: "Concept understood partly, but English concept words are missing.",
      missing,
      languageConfusion: true,
      weak: true,
    };
  }

  if (readyForMastery) {
    return {
      quality: "Good understanding",
      score,
      feedback: "Main idea, concept words, and reasoning are clear.",
      missing: [],
      languageConfusion: false,
      weak: false,
    };
  }

  if (score >= 2 && presentCore.length >= 1) {
    return {
      quality: "Partial understanding",
      score,
      feedback: "Some idea is correct, but the explanation is not complete yet.",
      missing,
      languageConfusion: false,
      weak: true,
    };
  }

  return {
    quality: "Needs support",
    score,
    feedback: "Important concept words and reasoning are missing.",
    missing,
    languageConfusion: false,
    weak: true,
  };
}

function makeRemediation(question, profile, simplified = false) {
  const conceptData = conceptLibrary[question.concept];
  const style = profile.learningStyle || "visual learner";

  if (!conceptData) {
    return {
      short: "Read the question slowly, identify what is given, and choose the matching operation.",
      visual: "Given values -> Formula -> Answer",
      analogy: "Like choosing the right tool before repairing something.",
      followUp: "Which formula or operation should be used first?",
      story: "Start from what the question gives you.",
    };
  }

  const symbolicText = `${conceptData.formula}. Steps: ${conceptData.steps.join(" ")}`;
  const visualText = `${conceptData.diagram}\n\n${conceptData.analogy}`;

  return {
    short: simplified
      ? `Simple version: ${conceptData.steps[conceptData.steps.length - 1]}`
      : style === "symbolic learner"
        ? symbolicText
        : conceptData.story,
    visual: style === "symbolic learner" ? symbolicText : visualText,
    analogy: conceptData.analogy,
    followUp: conceptData.followUp,
    story: conceptData.story,
  };
}

function mostFrequent(items) {
  const counts = {};
  items.forEach((item) => {
    if (item) counts[item] = (counts[item] || 0) + 1;
  });
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || "None";
}

function getRetentionInsight(responses) {
  const byConcept = {};
  responses.forEach((response) => {
    byConcept[response.concept] = byConcept[response.concept] || [];
    byConcept[response.concept].push(response);
  });

  for (const [concept, items] of Object.entries(byConcept)) {
    const sorted = [...items].sort((a, b) => Number(a.sequence || 0) - Number(b.sequence || 0));
    const hadEarlierCorrect = sorted.slice(0, -1).some((item) => item.isCorrect);
    const latest = sorted[sorted.length - 1];
    if (hadEarlierCorrect && latest && !latest.isCorrect) {
      return {
        status: "Retention drop",
        concept,
        insight: `${concept} was previously correct but is now wrong. Concept not retained - needs revision.`,
      };
    }
  }

  const recent = responses.slice(-RECENT_WINDOW);
  const recentCorrect = recent.filter((item) => item.isCorrect).length;
  return {
    status: "Stable",
    concept: "All",
    insight:
      recent.length >= 3
        ? `Recent correctness trend: ${recentCorrect}/${recent.length}.`
        : "Need more answers to detect retention pattern.",
  };
}

function buildCognitiveProfile(responses, student) {
  const ownResponses = student
    ? responses.filter((item) => item.student_id === student.id)
    : responses;
  const total = ownResponses.length;
  const safeTotal = total || 1;
  const correct = ownResponses.filter((item) => item.isCorrect).length;
  const recent = ownResponses.slice(-RECENT_WINDOW);
  const recentCorrect = recent.filter((item) => item.isCorrect).length;
  const wrongTypes = ownResponses
    .filter((item) => item.detection?.type && item.detection.type !== "Mastered")
    .map((item) => item.detection.type);
  const recurringErrorType = mostFrequent(wrongTypes);
  const lowConfidence = ownResponses.filter((item) => Number(item.confidence) <= 2).length;
  const overConfidence = ownResponses.filter(
    (item) => !item.isCorrect && Number(item.confidence) >= 4
  ).length;
  const analogySuccess = ownResponses.filter(
    (item) => item.explainBackQuality === "Good understanding"
  ).length;
  const procedural = ownResponses.filter(
    (item) => item.detection?.type === "Procedural mistake"
  ).length;
  const symbolicLearner = procedural <= Math.max(1, total * 0.25) && correct >= total / 2;
  const retention = getRetentionInsight(ownResponses);

  const insights = [];
  if (recurringErrorType === "Procedural mistake") {
    insights.push("Student shows repeated procedural mistakes.");
  }
  if (recurringErrorType === "Conceptual misunderstanding") {
    insights.push("Student needs concept rebuilding before formulas.");
  }
  if (overConfidence > 0 && lowConfidence > 0) {
    insights.push("Student has unstable confidence pattern.");
  } else if (overConfidence > 0) {
    insights.push("High confidence wrong answers need immediate correction.");
  } else if (lowConfidence > total / 3) {
    insights.push("Student may know answers but lacks confidence.");
  }
  if (analogySuccess >= 1 && procedural > 0) {
    insights.push("Student understands visually but struggles with formulas.");
  }
  if (retention.status === "Retention drop") {
    insights.push(retention.insight);
  }
  if (insights.length === 0) {
    insights.push(total ? "Learning pattern is healthy so far." : "No profile yet. Answer a question to build Learning DNA.");
  }

  return {
    student_id: student?.id || "demo-student",
    conceptClarity: Math.round((correct / safeTotal) * 100),
    retentionPattern: retention,
    learningStyle: symbolicLearner ? "symbolic learner" : "visual learner",
    recurringErrorType,
    confidenceHealth: Math.max(0, 100 - lowConfidence * 12 - overConfidence * 18),
    recentCorrectness: recent.length ? `${recentCorrect}/${recent.length}` : "0/0",
    insights,
    updatedAt: "local-demo",
  };
}

function chooseNextQuestion(currentQuestion, responses) {
  const sameConcept = responses.filter((item) => item.concept === currentQuestion.concept).slice(-3);
  const wrongStreak = sameConcept.length && sameConcept.every((item) => !item.isCorrect);
  const correctStreak = sameConcept.length >= 2 && sameConcept.slice(-2).every((item) => item.isCorrect);
  const currentIndex = difficultyOrder.indexOf(currentQuestion.difficulty);
  const nextDifficulty = wrongStreak
    ? difficultyOrder[Math.max(0, currentIndex - 1)]
    : correctStreak
      ? difficultyOrder[Math.min(difficultyOrder.length - 1, currentIndex + 1)]
      : currentQuestion.difficulty;

  const sameConceptQuestion = questions.find(
    (item) => item.concept === currentQuestion.concept && item.difficulty === nextDifficulty
  );
  if (sameConceptQuestion && sameConceptQuestion.id !== currentQuestion.id) {
    return sameConceptQuestion;
  }

  const currentQuestionIndex = questions.findIndex((item) => item.id === currentQuestion.id);
  return questions[(currentQuestionIndex + 1) % questions.length];
}

function detectAssistantTopic(text) {
  const lower = cleanAnswer(text);
  if (/(voltage|current|resistance|ohm|electric|force|motion|energy)/.test(lower)) return "physics";
  if (/(multiply|divide|equation|algebra|fraction|percent|solve|math)/.test(lower)) return "math";
  if (/(code|coding|array|loop|function|python|javascript|program)/.test(lower)) return "coding";
  if (/(english|grammar|sentence|word|meaning|synonym|antonym)/.test(lower)) return "english";
  return "general";
}

function detectAssistantIntent(text) {
  const lower = cleanAnswer(text);
  if (/(solve|calculate|answer)/.test(lower)) return "solve";
  if (/(example|real life|use)/.test(lower)) return "example";
  if (/(practice|question|quiz)/.test(lower)) return "practice";
  if (/(why|doubt|confused|wrong)/.test(lower)) return "doubt";
  return "explain";
}

function detectLearningGapFromMessage(message, result, profile) {
  const lower = cleanAnswer(message);
  const performanceWords = ["exam", "test", "marks", "time", "fear", "panic", "careless", "presentation", "confidence"];
  const comprehensionWords = ["understand", "concept", "basic", "fundamental", "logic", "why", "confused", "meaning"];

  if (result?.isCorrect === false && Number(result.confidence) >= 4) {
    return {
      type: "Comprehension Gap",
      reason: "Wrong answer with high confidence suggests the concept model needs repair.",
    };
  }

  if (performanceWords.some((word) => lower.includes(word))) {
    return {
      type: "Performance Gap",
      reason: "The student is talking about exam execution, confidence, time, or careless mistakes.",
    };
  }

  if (comprehensionWords.some((word) => lower.includes(word)) || profile.conceptClarity < 50) {
    return {
      type: "Comprehension Gap",
      reason: "The student needs simpler concept rebuilding and checked understanding.",
    };
  }

  return {
    type: "General Learning Support",
    reason: "No strong gap signal yet. Continue with guided questioning.",
  };
}

function inferVisualType(question) {
  const conceptName = question.concept.toLowerCase();
  const chapterName = (question.chapter || "").toLowerCase();
  const subjectName = (question.subject || "").toLowerCase();
  const topic = `${conceptName} ${chapterName} ${subjectName}`;

  if (topic.includes("ohm")) return "ohm";
  if (topic.includes("multiplication")) return "multiplication";
  if (topic.includes("resistance")) return "resistance";
  if (topic.includes("photosynthesis")) return "photosynthesis";
  if (topic.includes("fraction")) return "fractions";
  if (topic.includes("interest")) return "interest";
  if (topic.includes("real number") || topic.includes("hcf") || topic.includes("lcm") || topic.includes("decimal") || topic.includes("irrational") || topic.includes("euclid")) return "number-line";
  if (topic.includes("polynomial") || topic.includes("quadratic")) return "algebra-curve";
  if (topic.includes("linear equation") || topic.includes("graphical") || topic.includes("coordinate")) return "coordinate-graph";
  if (topic.includes("ap ") || topic.includes("arithmetic progression")) return "sequence";
  if (topic.includes("triangle") || topic.includes("pythagoras") || topic.includes("similarity") || topic.includes("proportionality")) return "triangle";
  if (topic.includes("trigonometric") || topic.includes("heights") || topic.includes("distances")) return "trigonometry";
  if (topic.includes("circle") || topic.includes("tangent") || topic.includes("sector") || topic.includes("arc")) return "circle";
  if (topic.includes("surface") || topic.includes("volume") || topic.includes("cylinder") || topic.includes("cone") || topic.includes("sphere") || topic.includes("frustum")) return "solid";
  if (topic.includes("statistics") || topic.includes("mean") || topic.includes("median") || topic.includes("mode")) return "statistics";
  if (topic.includes("probability") || topic.includes("event")) return "probability";
  if (topic.includes("chemical") || topic.includes("acid") || topic.includes("base") || topic.includes("salt") || topic.includes("metal") || topic.includes("carbon") || topic.includes("periodic")) return "chemistry";
  if (topic.includes("life process") || topic.includes("nutrition") || topic.includes("respiration") || topic.includes("transportation") || topic.includes("excretion") || topic.includes("control") || topic.includes("coordination") || topic.includes("reproduction") || topic.includes("reproductive") || topic.includes("heredity") || topic.includes("evolution")) return "biology";
  if (topic.includes("light") || topic.includes("refraction") || topic.includes("lens") || topic.includes("vision") || topic.includes("electric") || topic.includes("magnetic") || topic.includes("current")) return "physics";
  if (topic.includes("environment") || topic.includes("resource") || topic.includes("ecosystem") || topic.includes("waste") || topic.includes("management")) return "environment";
  return "generic";
}

function buildVisualExplanation(question) {
  const conceptData = conceptLibrary[question.concept];
  if (!conceptData) {
    return {
      title: "Visual explanation",
      body: "Problem -> Given facts -> Formula/logic -> Answer -> Check",
      format: "Flowchart",
      visualType: "generic",
      panels: [],
      takeaways: ["Identify the given facts.", "Choose the matching rule.", "Check the answer with units."],
      quickReference: ["Given -> Rule -> Solve -> Check"],
      storyBeats: ["Start from the question.", "Pick the right method.", "Explain it back simply."],
    };
  }

  const primaryExample = conceptData.examples?.[0] || "Connect the idea to a daily-life example.";
  const secondExample = conceptData.examples?.[1] || primaryExample;
  const formulaTokens = conceptData.formula
    .replaceAll("=", " = ")
    .replaceAll("x", " x ")
    .replaceAll("/", " / ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 7);
  const visualType = inferVisualType(question);

  return {
    title: `${question.concept} visual`,
    format: question.concept.includes("Law") ? "Formula visualization" : "Step-by-step diagram",
    visualType,
    body: `${conceptData.diagram}\n\nMind map:\n${question.concept}\n├─ Key idea: ${conceptData.analogy}\n├─ Formula: ${conceptData.formula}\n├─ Real life: ${conceptData.examples[0]}\n└─ Check: ${conceptData.followUp}`,
    subtitle: "AI-generated visual explanation board",
    centralTitle: question.concept,
    formulaTokens,
    panels: [
      {
        label: "Meaning",
        title: question.concept,
        text: conceptData.analogy,
        tone: "blue",
      },
      {
        label: "Real life",
        title: "Story anchor",
        text: conceptData.story,
        tone: "green",
      },
      {
        label: "Method",
        title: conceptData.formula,
        text: conceptData.steps.join(" -> "),
        tone: "orange",
      },
      {
        label: "Check",
        title: "Try next",
        text: conceptData.followUp,
        tone: "purple",
      },
    ],
    storyBeats: [
      primaryExample,
      secondExample,
      conceptData.story,
    ],
    takeaways: [
      `Core rule: ${conceptData.formula}`,
      `Visual cue: ${conceptData.analogy}`,
      `Practice check: ${conceptData.followUp}`,
    ],
    quickReference: [
      conceptData.formula,
      ...conceptData.steps.slice(0, 3),
    ],
  };
}

function ConceptVisual({ visual, panels }) {
  const orbitPoints = [
    { x: 50, y: 22 },
    { x: 78, y: 50 },
    { x: 50, y: 78 },
    { x: 22, y: 50 },
  ];
  const type = visual.visualType || "generic";
  const formulaText = visual.quickReference?.[0] || visual.formula || "";

  if (type === "ohm") {
    return (
      <div className="concept-visual concept-visual-ohm">
        <svg viewBox="0 0 420 300" role="img" aria-label="Ohm's law circuit visual">
          <path className="wire-path" d="M96 78 H312 V220 H96 Z" />
          <rect className="battery-body" x="58" y="122" width="54" height="72" rx="8" />
          <line className="battery-terminal" x1="85" x2="85" y1="106" y2="122" />
          <line className="battery-terminal" x1="85" x2="85" y1="194" y2="212" />
          <text className="visual-svg-label" x="85" y="158">V</text>
          <rect className="resistor" x="276" y="132" width="72" height="50" rx="6" />
          <path className="current-flow" d="M126 78 H260" />
          <path className="current-flow delay-flow" d="M312 96 V190" />
          <circle className="concept-node node-v" cx="120" cy="78" r="28" />
          <circle className="concept-node node-i" cx="312" cy="220" r="28" />
          <circle className="concept-node node-r" cx="312" cy="78" r="28" />
          <text className="node-text" x="120" y="83">V</text>
          <text className="node-text" x="312" y="225">I</text>
          <text className="node-text" x="312" y="83">R</text>
          <text className="visual-formula-text" x="210" y="262">{visual.quickReference?.[0] || "V = I x R"}</text>
        </svg>
      </div>
    );
  }

  if (type === "multiplication") {
    return (
      <div className="concept-visual concept-visual-multiplication">
        <svg viewBox="0 0 420 300" role="img" aria-label="Multiplication equal groups visual">
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <g className="apple-group" key={row} style={{ animationDelay: `${row * 0.12}s` }}>
              <rect x="52" y={35 + row * 34} width="222" height="25" rx="12" />
              {[0, 1, 2, 3].map((col) => (
                <circle key={col} cx={78 + col * 52} cy={47 + row * 34} r="9" />
              ))}
            </g>
          ))}
          <path className="group-bracket" d="M298 35 V230" />
          <text className="visual-svg-label" x="334" y="86">6 rows</text>
          <text className="visual-svg-label" x="334" y="124">4 each</text>
          <text className="visual-formula-text" x="210" y="270">6 x 4 = 24</text>
        </svg>
      </div>
    );
  }

  if (type === "resistance") {
    return (
      <div className="concept-visual concept-visual-resistance">
        <svg viewBox="0 0 420 300" role="img" aria-label="Resistance narrow pipe visual">
          <path className="pipe-wide" d="M36 126 C112 126 124 126 166 126" />
          <path className="pipe-narrow" d="M166 126 C204 84 238 84 276 126 C238 168 204 168 166 126" />
          <path className="pipe-wide" d="M276 126 C322 126 350 126 390 126" />
          {[0, 1, 2, 3, 4, 5].map((dot) => (
            <circle className="electron-dot" key={dot} cx={58 + dot * 35} cy="126" r="7" style={{ animationDelay: `${dot * 0.18}s` }} />
          ))}
          <path className="flow-arrow" d="M70 200 H350" />
          <text className="visual-svg-label" x="98" y="66">More resistance</text>
          <text className="visual-svg-label" x="88" y="238">Less current flows</text>
          <text className="visual-formula-text" x="210" y="270">{visual.quickReference?.[0] || "R = V / I"}</text>
        </svg>
      </div>
    );
  }

  if (type === "photosynthesis") {
    return (
      <div className="concept-visual concept-visual-photosynthesis">
        <svg viewBox="0 0 420 300" role="img" aria-label="Photosynthesis leaf kitchen visual">
          <circle className="sun-core" cx="76" cy="70" r="31" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((ray) => (
            <line className="sun-ray" key={ray} x1="76" y1="22" x2="76" y2="2" transform={`rotate(${ray * 45} 76 70)`} />
          ))}
          <path className="leaf-shape" d="M170 154 C212 66 326 72 348 156 C292 226 215 236 170 154 Z" />
          <path className="leaf-vein" d="M190 156 C235 148 282 137 330 108" />
          <path className="input-arrow water-arrow" d="M82 238 C118 210 132 190 170 164" />
          <path className="input-arrow co2-arrow" d="M346 232 C332 198 324 178 308 154" />
          <path className="input-arrow light-arrow" d="M96 96 C130 112 154 126 186 142" />
          <text className="visual-svg-label" x="54" y="252">H2O</text>
          <text className="visual-svg-label" x="332" y="252">CO2</text>
          <text className="visual-svg-label" x="44" y="122">Light</text>
          <text className="visual-formula-text" x="250" y="270">Glucose + O2</text>
        </svg>
      </div>
    );
  }

  if (type === "fractions") {
    return (
      <div className="concept-visual concept-visual-fractions">
        <svg viewBox="0 0 420 300" role="img" aria-label="Fraction equal parts visual">
          <circle className="fraction-whole" cx="210" cy="130" r="92" />
          <path className="fraction-slice active" d="M210 130 L210 38 A92 92 0 0 1 302 130 Z" />
          <path className="fraction-line" d="M210 38 V222 M118 130 H302" />
          <text className="visual-svg-label" x="210" y="250">selected parts / total equal parts</text>
        </svg>
      </div>
    );
  }

  if (type === "interest") {
    return (
      <div className="concept-visual concept-visual-interest">
        <svg viewBox="0 0 420 300" role="img" aria-label="Simple interest money growth visual">
          <rect className="money-stack" x="58" y="142" width="82" height="72" rx="8" />
          <rect className="money-stack second" x="168" y="112" width="82" height="102" rx="8" />
          <rect className="money-stack third" x="278" y="74" width="82" height="140" rx="8" />
          <path className="growth-arrow" d="M86 92 C156 42 260 42 342 52" />
          <text className="visual-svg-label" x="98" y="238">Principal</text>
          <text className="visual-svg-label" x="210" y="238">Rate</text>
          <text className="visual-svg-label" x="320" y="238">Time</text>
          <text className="visual-formula-text" x="210" y="270">{visual.quickReference?.[0] || "SI = P x R x T / 100"}</text>
        </svg>
      </div>
    );
  }

  if (type === "number-line") {
    return (
      <div className="concept-visual concept-visual-number-line">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} number line visual`}>
          <path className="visual-axis" d="M54 150 H366" />
          {[0, 1, 2, 3, 4, 5].map((tick) => (
            <g key={tick}>
              <line className="visual-tick" x1={72 + tick * 54} x2={72 + tick * 54} y1="136" y2="164" />
              <circle className="concept-node" cx={72 + tick * 54} cy="150" r={tick === 3 ? 18 : 10} />
            </g>
          ))}
          <path className="growth-arrow" d="M72 104 C142 54 242 54 342 104" />
          <text className="visual-svg-label" x="210" y="72">divide, compare, locate</text>
          <text className="visual-formula-text" x="210" y="244">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "algebra-curve") {
    return (
      <div className="concept-visual concept-visual-algebra">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} algebra graph visual`}>
          <path className="visual-axis" d="M76 232 H356 M104 250 V42" />
          <path className="curve-path" d="M76 210 C130 92 178 76 214 142 C250 208 300 214 350 72" />
          <circle className="concept-node node-v" cx="166" cy="142" r="16" />
          <circle className="concept-node node-i" cx="274" cy="162" r="16" />
          <text className="visual-svg-label" x="222" y="54">zeros / roots / coefficients</text>
          <text className="visual-formula-text" x="210" y="270">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "coordinate-graph") {
    return (
      <div className="concept-visual concept-visual-coordinate">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} coordinate graph visual`}>
          <path className="grid-line" d="M80 60 H350 M80 105 H350 M80 150 H350 M80 195 H350 M80 240 H350 M125 40 V248 M170 40 V248 M215 40 V248 M260 40 V248 M305 40 V248" />
          <path className="visual-axis" d="M80 240 H358 M80 240 V36" />
          <path className="line-a" d="M92 212 L342 72" />
          <path className="line-b" d="M98 74 L336 216" />
          <circle className="concept-node" cx="218" cy="142" r="18" />
          <text className="visual-svg-label" x="218" y="112">solution point</text>
          <text className="visual-formula-text" x="210" y="274">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "sequence") {
    return (
      <div className="concept-visual concept-visual-sequence">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} arithmetic progression visual`}>
          {[0, 1, 2, 3, 4].map((step) => (
            <g key={step}>
              <rect className="sequence-step" x={60 + step * 62} y={192 - step * 28} width="42" height={44 + step * 28} rx="8" />
              <text className="visual-svg-label" x={81 + step * 62} y="250">T{step + 1}</text>
            </g>
          ))}
          <path className="growth-arrow" d="M76 96 C150 42 250 42 336 72" />
          <text className="visual-svg-label" x="210" y="52">same difference each step</text>
          <text className="visual-formula-text" x="210" y="280">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "triangle" || type === "trigonometry") {
    return (
      <div className={`concept-visual concept-visual-${type}`}>
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} triangle visual`}>
          <path className="triangle-shape" d="M82 232 L334 232 L334 68 Z" />
          <path className="height-line" d="M334 68 V232" />
          <path className="angle-arc" d="M112 232 A44 44 0 0 1 134 198" />
          <text className="visual-svg-label" x="208" y="254">base</text>
          <text className="visual-svg-label" x="358" y="150">height</text>
          <text className="visual-svg-label" x="132" y="202">{type === "trigonometry" ? "theta" : "ratio"}</text>
          <text className="visual-formula-text" x="210" y="42">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "circle") {
    return (
      <div className="concept-visual concept-visual-circle">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} circle visual`}>
          <circle className="circle-outline" cx="210" cy="142" r="86" />
          <path className="sector-fill" d="M210 142 L210 56 A86 86 0 0 1 296 142 Z" />
          <path className="tangent-line" d="M296 142 H380" />
          <path className="radius-line" d="M210 142 H296" />
          <text className="visual-svg-label" x="322" y="126">tangent / arc</text>
          <text className="visual-formula-text" x="210" y="270">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "solid") {
    return (
      <div className="concept-visual concept-visual-solid">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} solid shape visual`}>
          <ellipse className="solid-top" cx="142" cy="92" rx="58" ry="22" />
          <path className="solid-side" d="M84 92 V206 C84 218 200 218 200 206 V92" />
          <ellipse className="solid-base" cx="142" cy="206" rx="58" ry="22" />
          <path className="cone-side" d="M258 206 L322 70 L376 206 Z" />
          <ellipse className="solid-base" cx="317" cy="206" rx="59" ry="18" />
          <text className="visual-svg-label" x="142" y="248">cylinder</text>
          <text className="visual-svg-label" x="320" y="248">cone / sphere</text>
          <text className="visual-formula-text" x="210" y="34">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "statistics") {
    return (
      <div className="concept-visual concept-visual-statistics">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} statistics visual`}>
          {[80, 128, 176, 224, 272, 320].map((x, index) => (
            <rect className="bar-column" key={x} x={x} y={220 - index * 22} width="32" height={40 + index * 22} rx="6" />
          ))}
          <path className="visual-axis" d="M58 236 H368 M58 236 V60" />
          <path className="line-a" d="M80 172 L144 160 L192 126 L240 134 L288 86 L336 104" />
          <text className="visual-svg-label" x="210" y="52">data pattern</text>
          <text className="visual-formula-text" x="210" y="272">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "probability") {
    return (
      <div className="concept-visual concept-visual-probability">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} probability visual`}>
          <rect className="probability-box" x="82" y="74" width="256" height="146" rx="18" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((dot) => (
            <circle className={dot < 3 ? "probability-dot favourable" : "probability-dot"} key={dot} cx={118 + (dot % 4) * 58} cy={116 + Math.floor(dot / 4) * 56} r="16" />
          ))}
          <text className="visual-svg-label" x="210" y="54">favourable / total</text>
          <text className="visual-formula-text" x="210" y="264">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "chemistry") {
    return (
      <div className="concept-visual concept-visual-chemistry">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} chemistry visual`}>
          <circle className="molecule-node" cx="126" cy="124" r="26" />
          <circle className="molecule-node node-i" cx="210" cy="82" r="22" />
          <circle className="molecule-node node-r" cx="292" cy="126" r="28" />
          <path className="bond-line" d="M150 114 L190 92 M230 94 L268 114" />
          <path className="reaction-arrow" d="M104 210 H318" />
          <text className="visual-svg-label" x="210" y="48">reactants to products</text>
          <text className="visual-formula-text" x="210" y="264">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "biology") {
    return (
      <div className="concept-visual concept-visual-biology">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} biology visual`}>
          <circle className="cell-body" cx="210" cy="148" r="86" />
          <circle className="cell-nucleus" cx="214" cy="146" r="34" />
          <path className="life-flow" d="M72 148 C104 62 308 62 348 148 C308 238 112 238 72 148 Z" />
          <text className="visual-svg-label" x="210" y="54">living system</text>
          <text className="visual-formula-text" x="210" y="270">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "physics") {
    return (
      <div className="concept-visual concept-visual-physics">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} physics visual`}>
          <path className="ray-line" d="M50 92 H178 L350 48" />
          <path className="ray-line second" d="M50 206 H178 L350 246" />
          <ellipse className="lens-shape" cx="210" cy="150" rx="30" ry="104" />
          <path className="magnetic-loop" d="M118 150 C118 72 302 72 302 150 C302 228 118 228 118 150 Z" />
          <text className="visual-svg-label" x="210" y="38">light / current / force</text>
          <text className="visual-formula-text" x="210" y="276">{formulaText}</text>
        </svg>
      </div>
    );
  }

  if (type === "environment") {
    return (
      <div className="concept-visual concept-visual-environment">
        <svg viewBox="0 0 420 300" role="img" aria-label={`${visual.concept} environment cycle visual`}>
          <circle className="eco-cycle" cx="210" cy="150" r="92" />
          <path className="cycle-arrow" d="M210 58 C284 72 326 130 302 196" />
          <path className="cycle-arrow second" d="M296 204 C232 252 142 236 112 164" />
          <path className="cycle-arrow third" d="M108 154 C98 92 146 58 210 58" />
          <text className="visual-svg-label" x="210" y="144">reuse</text>
          <text className="visual-svg-label" x="210" y="166">restore</text>
          <text className="visual-formula-text" x="210" y="274">{formulaText}</text>
        </svg>
      </div>
    );
  }

  return (
    <div className="visual-orbit-map">
      <svg viewBox="0 0 100 100" role="img" aria-label={`${visual.concept} relationship map`}>
        <defs>
          <marker id="orbit-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" />
          </marker>
        </defs>
        <circle className="orbit-ring" cx="50" cy="50" r="31" />
        <path className="orbit-path orbit-path-a" d="M50 19 C76 20 81 45 72 61" markerEnd="url(#orbit-arrow)" />
        <path className="orbit-path orbit-path-b" d="M72 61 C58 84 30 77 22 52" markerEnd="url(#orbit-arrow)" />
        <path className="orbit-path orbit-path-c" d="M22 52 C18 29 33 19 50 19" markerEnd="url(#orbit-arrow)" />
        <circle className="orbit-center" cx="50" cy="50" r="15" />
        <text className="orbit-center-text" x="50" y="47">{visual.concept?.slice(0, 11)}</text>
        <text className="orbit-center-sub" x="50" y="56">concept</text>
        {panels.map((panel, index) => (
          <g className="orbit-node" key={panel.label}>
            <circle cx={orbitPoints[index]?.x || 50} cy={orbitPoints[index]?.y || 50} r="10" />
            <text x={orbitPoints[index]?.x || 50} y={(orbitPoints[index]?.y || 50) + 1}>{panel.label.slice(0, 1)}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function VisualInfographic({ visual }) {
  const panels = visual.panels?.length ? visual.panels : [];

  return (
    <div className="ai-visual-board">
      <div className="visual-board-title">
        <span>{visual.subtitle || "AI-generated visual explanation"}</span>
        <h3>{visual.centralTitle || visual.concept}</h3>
        <div className="formula-token-row">
          {(visual.formulaTokens || []).map((token, index) => (
            <b key={`${token}-${index}`}>{token}</b>
          ))}
        </div>
      </div>

      <div className="visual-infographic-grid">
        <div className="visual-side-stack">
          {panels.slice(0, 2).map((panel) => (
            <article className={`visual-info-panel tone-${panel.tone}`} key={panel.label}>
              <span>{panel.label}</span>
              <h4>{panel.title}</h4>
              <p>{panel.text}</p>
            </article>
          ))}
        </div>

        <ConceptVisual visual={visual} panels={panels} />

        <div className="visual-side-stack">
          {panels.slice(2, 4).map((panel) => (
            <article className={`visual-info-panel tone-${panel.tone}`} key={panel.label}>
              <span>{panel.label}</span>
              <h4>{panel.title}</h4>
              <p>{panel.text}</p>
            </article>
          ))}
        </div>
      </div>

      <div className="visual-story-row">
        <article>
          <h4>Story mode</h4>
          {(visual.storyBeats || []).map((item) => <p key={item}>{item}</p>)}
        </article>
        <article>
          <h4>Key takeaways</h4>
          {(visual.takeaways || []).map((item) => <p key={item}>{item}</p>)}
        </article>
        <article>
          <h4>Quick reference</h4>
          {(visual.quickReference || []).map((item) => <p key={item}>{item}</p>)}
        </article>
      </div>
    </div>
  );
}

function OfflineLearningStudio({ question, visual, materials, activeMode, setActiveMode, onDownloadMaterial, onViewMaterial, onDownloadKit, onSaveLesson }) {
  const [activeMindNode, setActiveMindNode] = useState("meaning");
  const conceptData = conceptLibrary[question.concept] || {};
  const mindNodes = [
    {
      id: "meaning",
      label: "Meaning",
      title: question.concept,
      text: conceptData.analogy || "Understand the concept through one strong mental picture.",
    },
    {
      id: "formula",
      label: "Formula",
      title: conceptData.formula || question.formula,
      text: "Write the rule first, then substitute values. This prevents random operation mistakes.",
    },
    {
      id: "story",
      label: "Story",
      title: "Daily-life anchor",
      text: conceptData.story || "Connect the concept to something a student can imagine without internet.",
    },
    {
      id: "mistake",
      label: "Mistake Watch",
      title: "Catch the wrong path",
      text: question.misconceptionRules?.[0]?.reason || "Check whether the answer uses the correct relation, not only matching numbers.",
    },
    {
      id: "practice",
      label: "Practice",
      title: "One-minute check",
      text: conceptData.followUp || "Solve one small question and explain why the method fits.",
    },
  ];
  const activeNode = mindNodes.find((node) => node.id === activeMindNode) || mindNodes[0];
  const selectedMaterial = materials.find((material) => material.id === activeMode) || materials[0];
  const studySteps = [
    { title: "Look", text: "Scan the visual and name each part aloud." },
    { title: "Link", text: "Connect the picture to the formula or rule." },
    { title: "Try", text: "Solve once, then explain the method in your own words." },
  ];

  return (
    <div className="offline-studio" aria-label="Interactive offline learning studio">
      <div className="offline-studio-head">
        <div>
          <span className="eyebrow">Interactive offline studio</span>
          <h3><Sparkles size={20} /> Local visual lab</h3>
        </div>
        <button onClick={onDownloadKit}><FileDown size={16} /> Complete kit</button>
      </div>

      <div className="offline-studio-tabs">
        {materials.map((material) => (
          <button
            className={activeMode === material.id ? "active" : ""}
            key={material.id}
            onClick={() => setActiveMode(material.id)}
          >
            {material.id === "mindmap" ? <Brain size={16} /> : material.id === "worksheet" ? <CheckSquare size={16} /> : <Target size={16} />}
            {material.label.replace(" PDF", "")}
          </button>
        ))}
      </div>

      <div className={`offline-studio-stage mode-${activeMode}`}>
        <div className="offline-stage-visual">
          {activeMode === "mindmap" ? (
            <div className="interactive-mindmap">
              <div className="mindmap-core">
                <span>Core</span>
                <b>{question.concept}</b>
                <small>{visual.quickReference?.[0] || question.formula}</small>
              </div>
              {mindNodes.map((node, index) => (
                <button
                  className={`mindmap-node node-${index + 1} ${activeMindNode === node.id ? "active" : ""}`}
                  key={node.id}
                  onClick={() => setActiveMindNode(node.id)}
                >
                  <span>{index + 1}</span>
                  <b>{node.label}</b>
                </button>
              ))}
              <div className="mindmap-detail">
                <span>{activeNode.label}</span>
                <h4>{activeNode.title}</h4>
                <p>{activeNode.text}</p>
              </div>
            </div>
          ) : activeMode === "worksheet" ? (
            <div className="offline-worksheet-preview">
              <span>Offline worksheet preview</span>
              <h4>{question.text?.en || question.formula}</h4>
              <div className="worksheet-answer-line" />
              <div className="worksheet-grid">
                <b>Confidence</b>
                <b>Method used</b>
                <b>Mistake check</b>
              </div>
              <p>{conceptData.followUp || "Explain why this rule fits the question."}</p>
            </div>
          ) : activeMode === "revision" ? (
            <div className="offline-revision-deck">
              {studySteps.map((step, index) => (
                <article key={step.title} style={{ animationDelay: `${index * 0.12}s` }}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <h4>{step.title}</h4>
                  <p>{step.text}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="offline-diagram-showcase">
              <ConceptVisual visual={visual} panels={visual.panels || []} />
              <div className="diagram-glow-label">
                <span>Animated local diagram</span>
                <b>{visual.quickReference?.[0] || question.formula}</b>
              </div>
            </div>
          )}
        </div>

        <div className="offline-stage-info">
          <span>{selectedMaterial?.label || "Offline material"}</span>
          <h4>{selectedMaterial?.title || `${question.concept} offline material`}</h4>
          <p>{selectedMaterial?.description || "Built to work without internet, backend, or live AI."}</p>
          <div className="offline-impact-list">
            <div><ShieldCheck size={16} /><b>No internet required</b><small>Generated from local concept data</small></div>
            <div><Brain size={16} /><b>Memory friendly</b><small>Visual, story, formula, and check</small></div>
            <div><Activity size={16} /><b>Teacher ready</b><small>Practice can sync later</small></div>
          </div>
          <div className="offline-stage-actions">
            <button onClick={() => onDownloadMaterial(selectedMaterial)}><FileDown size={16} /> Download this</button>
            <button onClick={() => onViewMaterial(selectedMaterial)}><BookOpen size={16} /> View offline</button>
            <button onClick={onSaveLesson}><ShieldCheck size={16} /> Save lesson</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function clampChartValue(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

function makeCameraCheckIn() {
  return {
    purpose: "Show notebook working",
    teacherQuestion: "",
    evidence: "",
    capturedAt: "",
    status: "Waiting",
    reviewState: "Not submitted",
    summary: "",
  };
}

function PerformanceAnalytics({ id, title, subtitle, score, scoreLabel, scoreDescription, trend, radar }) {
  const [refreshTick, setRefreshTick] = useState(0);
  const chart = { left: 58, right: 610, top: 30, bottom: 244 };
  const safeTrend = trend?.length ? trend : [
    { label: "Week 1", value: 58 },
    { label: "Week 2", value: 66 },
    { label: "Week 3", value: 74 },
  ];
  const safeRadar = radar?.length ? radar.slice(0, 3) : [
    { label: "Consistency", value: 68 },
    { label: "Focus", value: 72 },
    { label: "Recovery", value: 64 },
  ];
  const xStep = safeTrend.length > 1 ? (chart.right - chart.left) / (safeTrend.length - 1) : 0;
  const points = safeTrend.map((item, index) => {
    const x = chart.left + index * xStep;
    const y = chart.bottom - (clampChartValue(item.value) / 100) * (chart.bottom - chart.top);
    return { ...item, x, y };
  });
  const pointString = points.map((item) => `${item.x},${item.y}`).join(" ");
  const areaPath = `M ${chart.left},${chart.bottom} L ${pointString} L ${chart.right},${chart.bottom} Z`;
  const radarCenter = { x: 160, y: 142 };
  const radarRadius = 92;
  const radarAngles = [-90, 30, 150];
  const radarGridPoint = (scale, index) => {
    const angle = (radarAngles[index] * Math.PI) / 180;
    return `${radarCenter.x + Math.cos(angle) * radarRadius * scale},${radarCenter.y + Math.sin(angle) * radarRadius * scale}`;
  };
  const radarPoint = (value, index) => {
    const angle = (radarAngles[index] * Math.PI) / 180;
    const radius = radarRadius * clampChartValue(value) / 100;
    return `${radarCenter.x + Math.cos(angle) * radius},${radarCenter.y + Math.sin(angle) * radius}`;
  };
  const animationKey = `${id}-analytics-${refreshTick}`;

  return (
    <section className="analytics-dashboard full-width" aria-label={title}>
      <div className="analytics-head">
        <div>
          <span className="eyebrow">Performance analytics</span>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <button type="button" onClick={() => setRefreshTick((current) => current + 1)}>Refresh metrics</button>
      </div>

      <div className="analytics-layout">
        <article className="analytics-card analytics-trend-card">
          <span className="analytics-kicker">Progress over time</span>
          <svg key={`${animationKey}-trend`} viewBox="0 0 660 310" role="img" className="area-analytics-chart">
            <title>{title} progress over time</title>
            <defs>
              <linearGradient id={`${id}-area`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#ff6f61" stopOpacity="0.68" />
                <stop offset="100%" stopColor="#ff6f61" stopOpacity="0.08" />
              </linearGradient>
            </defs>
            <g className="analytics-grid">
              {[0, 25, 50, 75, 100].map((value) => {
                const y = chart.bottom - (value / 100) * (chart.bottom - chart.top);
                return <line key={value} x1={chart.left} x2={chart.right} y1={y} y2={y} />;
              })}
              {points.map((point) => <line key={point.label} x1={point.x} x2={point.x} y1={chart.top} y2={chart.bottom} />)}
            </g>
            <g className="analytics-axis-labels">
              {[0, 25, 50, 75, 100].map((value) => {
                const y = chart.bottom - (value / 100) * (chart.bottom - chart.top);
                return <text key={value} x="28" y={y + 5}>{value}</text>;
              })}
              {points.map((point) => <text key={point.label} x={point.x} y="282">{point.label}</text>)}
            </g>
            <path className="analytics-area" d={areaPath} fill={`url(#${id}-area)`} />
            <polyline className="analytics-line" points={pointString} />
            <g className="analytics-points">
              {points.map((point) => <circle key={`${point.label}-point`} cx={point.x} cy={point.y} r="6" />)}
            </g>
          </svg>
        </article>

        <div className="analytics-side">
          <article className="analytics-card analytics-score-card">
            <span className="analytics-kicker">{scoreLabel}</span>
            <strong>{score}</strong>
            <p>{scoreDescription}</p>
          </article>

          <article className="analytics-card radar-card">
            <span className="analytics-kicker">Strengths vs weaknesses</span>
            <svg key={`${animationKey}-radar`} viewBox="0 0 320 260" role="img" className="radar-chart">
              <title>{title} strengths radar</title>
              {[0.25, 0.5, 0.75, 1].map((scale) => (
                <polygon
                  className="radar-grid"
                  key={scale}
                  points={safeRadar.map((_, index) => radarGridPoint(scale, index)).join(" ")}
                />
              ))}
              {safeRadar.map((_, index) => {
                const [x, y] = radarGridPoint(1, index).split(",");
                return <line className="radar-spoke" key={`spoke-${index}`} x1={radarCenter.x} x2={x} y1={radarCenter.y} y2={y} />;
              })}
              <polygon className="radar-fill" points={safeRadar.map((item, index) => radarPoint(item.value, index)).join(" ")} />
              <polygon className="radar-stroke" points={safeRadar.map((item, index) => radarPoint(item.value, index)).join(" ")} />
              <text x={radarCenter.x} y="30" textAnchor="middle">{safeRadar[0]?.label}</text>
              <text x="294" y="226" textAnchor="end">{safeRadar[1]?.label}</text>
              <text x="26" y="226">{safeRadar[2]?.label}</text>
            </svg>
          </article>
        </div>
      </div>
    </section>
  );
}

function BadgeGlyph({ icon }) {
  if (icon === "target") return <Target size={18} />;
  if (icon === "flame") return <Flame size={18} />;
  if (icon === "recover") return <RotateCcw size={18} />;
  if (icon === "level") return <Zap size={18} />;
  if (icon === "offline") return <ShieldCheck size={18} />;
  if (icon === "check") return <CheckSquare size={18} />;
  if (icon === "group") return <Users size={18} />;
  return <Trophy size={18} />;
}

function GamificationCenter({
  student,
  gamification,
  levelInfo,
  todayXp,
  dailyProgress,
  leaderboard,
  onSetDailyGoal,
}) {
  const [showRewards, setShowRewards] = useState(false);
  const [showFullLeaderboard, setShowFullLeaderboard] = useState(false);
  const earnedBadgeIds = new Set((gamification.badges || []).map((badge) => badge.id));
  const currentRank = leaderboard.find((item) => item.self)?.rank || leaderboard.length;
  const dailyGoal = Number(gamification.dailyGoal || 100);
  const visibleLeaderboard = showFullLeaderboard ? leaderboard : leaderboard.slice(0, 3);

  return (
    <section className="panel gamification-center full-width">
      <div className="section-title gamification-title">
        <div>
          <span className="eyebrow">Progress made simple</span>
          <h2><Trophy size={22} /> My Progress</h2>
        </div>
        <span className="mini-status">Rank #{currentRank} · {getStudentLabel(student)}</span>
      </div>

      <div className="game-overview-grid simple-progress-grid">
        <article className="level-core-card">
          <div className="level-ring" style={{ "--level-progress": `${levelInfo.progress}%` }}>
            <span>LVL</span>
            <strong>{levelInfo.level}</strong>
          </div>
          <div>
            <span>Total XP</span>
            <h3>{gamification.xp}</h3>
            <p>{levelInfo.remaining} XP to Level {levelInfo.level + 1}</p>
            <div className="game-progress"><span style={{ width: `${levelInfo.progress}%` }} /></div>
          </div>
        </article>

        <article className="game-stat-card today-xp-card">
          <Flame size={22} />
          <span>Today XP</span>
          <strong>{todayXp}</strong>
          <p>Earn XP by answering, explaining, saving, and focusing.</p>
        </article>

        <article className="game-stat-card goal-card">
          <Target size={22} />
          <span>Daily goal</span>
          <strong>{todayXp}/{dailyGoal} XP</strong>
          <div className="game-progress"><span style={{ width: `${dailyProgress}%` }} /></div>
        </article>
      </div>

      <div className="daily-goal-row">
        <span>Set goal</span>
        {[60, 100, 150].map((goal) => (
          <button className={dailyGoal === goal ? "active" : ""} key={goal} onClick={() => onSetDailyGoal(goal)}>
            {goal} XP
          </button>
        ))}
      </div>

      <div className="game-detail-grid simple-game-detail-grid">
        <article className="leaderboard-card">
          <div className="game-subhead">
            <h3><BarChart3 size={18} /> Class leaderboard</h3>
            <button onClick={() => setShowFullLeaderboard((value) => !value)}>
              {showFullLeaderboard ? "Show top 3" : "View all"}
            </button>
          </div>
          <div className="leaderboard-list">
            {visibleLeaderboard.map((entry) => (
              <div className={entry.self ? "leaderboard-row self" : "leaderboard-row"} key={entry.name}>
                <span>#{entry.rank}</span>
                <b>{entry.name}</b>
                <small>{showFullLeaderboard ? `${entry.xp} XP · ${entry.streak} day streak` : "Top learner"}</small>
              </div>
            ))}
          </div>
        </article>

        <article className="reward-toggle-card">
          <div>
            <span className="eyebrow">Rewards</span>
            <h3>Badges and recent rewards</h3>
            <p>Keep this folded unless the student wants to check achievements.</p>
          </div>
          <button onClick={() => setShowRewards((value) => !value)}>
            {showRewards ? "Hide rewards" : "View rewards"}
          </button>
        </article>
      </div>

      {showRewards && (
      <div className="game-detail-grid rewards-detail-grid">
        <article className="badge-board">
          <div className="game-subhead">
            <h3><Trophy size={18} /> Badges</h3>
            <span>{earnedBadgeIds.size}/{GAMIFICATION_BADGES.length}</span>
          </div>
          <div className="badge-grid">
            {GAMIFICATION_BADGES.map((badge) => {
              const earned = earnedBadgeIds.has(badge.id);
              return (
                <div className={earned ? "badge-card earned" : "badge-card locked"} key={badge.id}>
                  <BadgeGlyph icon={badge.icon} />
                  <b>{badge.title}</b>
                  <small>{earned ? "Unlocked" : badge.description}</small>
                </div>
              );
            })}
          </div>
        </article>

        <article className="reward-feed-card">
          <div className="game-subhead">
            <h3><Sparkles size={18} /> Recent rewards</h3>
            <span>live</span>
          </div>
          {(gamification.recentAwards || []).length ? (
            <div className="reward-feed-list">
              {gamification.recentAwards.map((award, index) => (
                <p key={`${award}-${index}`}>{award}</p>
              ))}
            </div>
          ) : (
            <div className="empty-reward-state">
              <p>Answer a question, complete a task, or save an offline lesson to start earning XP.</p>
            </div>
          )}
        </article>
      </div>
      )}
    </section>
  );
}

function makeFlashcards(question) {
  const conceptData = conceptLibrary[question.concept];
  return [
    { front: `What is ${question.concept}?`, back: conceptData?.analogy || "A concept that can be learned through examples." },
    { front: "Which formula or rule matters?", back: conceptData?.formula || question.formula },
    { front: "Real-life example", back: conceptData?.examples?.[0] || "Connect the idea to daily life." },
  ];
}

function makeQuizPrompt(question) {
  const conceptData = conceptLibrary[question.concept];
  return conceptData?.followUp || "Explain the concept in your own words.";
}

function getQuizOptions(question) {
  const wrongAnswers = question.misconceptionRules.map((rule) => rule.wrongAnswer);
  return [question.correctAnswer, ...wrongAnswers, "I am not sure"]
    .filter((item, index, array) => array.indexOf(item) === index)
    .slice(0, 4);
}

function getSavedLessons() {
  return readStoredArray(STORAGE_KEYS.lessons);
}

function pdfEscape(value) {
  return String(value)
    .replace(/[^\x20-\x7E]/g, "-")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function makeTextPdf(title, lines) {
  const safeLines = [title, "", ...lines].map((line) => pdfEscape(line).slice(0, 92));
  const content = [
    "BT",
    "/F1 18 Tf",
    "54 780 Td",
    `(${safeLines[0]}) Tj`,
    "/F1 11 Tf",
    ...safeLines.slice(1, 46).flatMap((line) => ["0 -18 Td", `(${line}) Tj`]),
    "ET",
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return pdf;
}

function downloadTextPdf(title, fileStem, lines) {
  const pdf = makeTextPdf(title, lines);
  downloadPdfString(pdf, `${fileStem.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`);
}

function downloadPdfString(pdf, fileName) {
  const blob = new Blob([pdf], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function makeOfflinePdfFile(id, label, title, description, fileStem, lines) {
  return {
    id,
    label,
    title,
    description,
    fileName: `${fileStem.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`,
    lines,
    pdf: makeTextPdf(title, lines),
    savedAt: new Date().toISOString(),
  };
}

function buildOfflineMaterialLines(concept, materialType, activeQuestion) {
  const conceptData = conceptLibrary[concept];
  const conceptQuestions = questions.filter((item) => item.concept === concept).slice(0, 4);
  const fallbackSteps = ["Read the question.", "Identify given values.", "Apply the rule.", "Check the answer."];
  const steps = conceptData?.steps || fallbackSteps;
  const examples = conceptData?.examples || ["Make one daily-life example for this concept."];
  const formula = conceptData?.formula || activeQuestion?.formula || "Use the matching rule.";

  if (materialType === "diagram") {
    return [
      "DIAGRAM PDF",
      `Concept: ${concept}`,
      `Core rule: ${formula}`,
      "",
      "Picture-like board:",
      ...(conceptData?.diagram || "Given facts -> Rule -> Solve -> Check").split("\n"),
      "",
      "Labels to remember:",
      `1. Key idea: ${conceptData?.analogy || "Connect the rule to a visual cue."}`,
      `2. Formula: ${formula}`,
      `3. Check: ${conceptData?.followUp || activeQuestion?.text?.en || "Explain the answer."}`,
      "",
      "How to use offline:",
      "Trace the diagram with your finger, say each label aloud, then solve one question.",
    ];
  }

  if (materialType === "mindmap") {
    return [
      "MIND MAP PDF",
      `${concept}`,
      `|- Meaning: ${conceptData?.analogy || "Understand the concept in simple words."}`,
      `|- Rule: ${formula}`,
      `|- Story: ${conceptData?.story || "Connect this concept with a real situation."}`,
      `|- Mistake watch: Do not skip the given facts before choosing the rule.`,
      `|- Quick check: ${conceptData?.followUp || activeQuestion?.text?.en || "Try one practice question."}`,
      "",
      "Revision loop:",
      "1. Read the center idea.",
      "2. Cover the branches and recall them.",
      "3. Teach the idea to a friend in 30 seconds.",
      "4. Retry tomorrow without looking.",
    ];
  }

  if (materialType === "revision") {
    return [
      "OFFLINE REVISION CARD",
      `Goal: Revise ${concept} without internet.`,
      `Formula / rule: ${formula}`,
      "",
      "Story explanation:",
      conceptData?.story || "Start with a familiar daily-life situation.",
      "",
      "Steps:",
      ...steps.map((step, index) => `${index + 1}. ${step}`),
      "",
      "Examples:",
      ...examples.slice(0, 4).map((example, index) => `${index + 1}. ${example}`),
      "",
      "One-minute check:",
      conceptData?.followUp || activeQuestion?.text?.en || "Explain the concept in your own words.",
    ];
  }

  return [
    "OFFLINE WORKSHEET",
    `Concept: ${concept}`,
    "Solve first. Check later with the AI tutor when online.",
    "",
    ...conceptQuestions.flatMap((item, index) => [
      `${index + 1}. ${item.text?.en || item.formula}`,
      "   Answer: ____________________",
      "   Confidence 1-5: ____________",
    ]),
    "",
    "Explain-back box:",
    "I used this rule because: ______________________________________________",
    "My likely mistake was: _________________________________________________",
    "",
    "Self-check:",
    `Formula / method: ${formula}`,
    `Model answer for current question: ${activeQuestion?.correctAnswer || "Check the concept rule."}`,
  ];
}

function getOfflineMaterials(concept, activeQuestion) {
  return [
    {
      id: "diagram",
      label: "Diagram PDF",
      title: `${concept} visual board`,
      description: "Picture-style concept explanation with labels and formula cues.",
      lines: buildOfflineMaterialLines(concept, "diagram", activeQuestion),
    },
    {
      id: "mindmap",
      label: "Mind Map PDF",
      title: `${concept} memory map`,
      description: "Core idea, formula, story, mistake watch, and revision loop.",
      lines: buildOfflineMaterialLines(concept, "mindmap", activeQuestion),
    },
    {
      id: "revision",
      label: "Revision Card",
      title: `${concept} quick revision`,
      description: "Formula, story, steps, examples, and one-minute check.",
      lines: buildOfflineMaterialLines(concept, "revision", activeQuestion),
    },
    {
      id: "worksheet",
      label: "Worksheet PDF",
      title: `${concept} practice worksheet`,
      description: "Practice questions with confidence and explain-back boxes.",
      lines: buildOfflineMaterialLines(concept, "worksheet", activeQuestion),
    },
  ];
}

function downloadOfflineMaterial(concept, material, activeQuestion) {
  const title = `${concept} ${material.label}`;
  downloadTextPdf(title, `${concept}-${material.id}`, material.lines || buildOfflineMaterialLines(concept, material.id, activeQuestion));
}

function downloadOfflineKit(concept, activeQuestion) {
  const kitLines = getOfflineMaterials(concept, activeQuestion).flatMap((material) => [
    "",
    `===== ${material.label.toUpperCase()} =====`,
    "",
    ...material.lines,
  ]);
  downloadTextPdf(`${concept} Complete Offline Study Kit`, `${concept}-offline-study-kit`, kitLines);
}

function getConceptRevisionLines(concept) {
  const conceptData = conceptLibrary[concept];
  const resources = getConceptResources(concept);
  return [
    `Goal: ${resources.goal}`,
    `Formula / rule: ${conceptData?.formula || "Choose the matching rule."}`,
    "",
    "Story explanation:",
    conceptData?.story || "Connect the concept to a simple daily-life example.",
    "",
    "Steps:",
    ...(conceptData?.steps || ["Read the question.", "Identify given values.", "Apply the rule.", "Check the answer."]),
    "",
    "Examples:",
    ...(conceptData?.examples || []).slice(0, 4),
    "",
    "Quick check:",
    conceptData?.followUp || "Explain the concept in your own words.",
    "",
    "Offline study method:",
    "1. Read the story once.",
    "2. Cover the formula and explain it aloud.",
    "3. Solve the quick check.",
    "4. Revisit mistakes after one day.",
  ];
}

function getNcertOfflineLines(concept, activeQuestion, book) {
  const conceptData = conceptLibrary[concept] || {};
  const resources = getConceptResources(concept);
  return [
    "NCERT LOCAL STUDY PDF",
    `Concept: ${concept}`,
    `Source chapter: ${book?.chapter || "NCERT chapter reference"}`,
    `Class level: ${book?.className || "Student reference"}`,
    "",
    "This local copy is prepared from the app's built-in concept library so students can revise without opening Drive.",
    "",
    `Core rule: ${conceptData.formula || activeQuestion?.formula || resources.formula}`,
    "",
    "NCERT-style explanation:",
    conceptData.story || "Read the concept, connect it with a daily-life example, and solve one short question.",
    "",
    "Important steps:",
    ...(conceptData.steps || ["Read the question.", "Write the rule.", "Substitute values.", "Check the answer."]),
    "",
    "Examples to remember:",
    ...(conceptData.examples || []).slice(0, 4),
    "",
    "Practice question:",
    activeQuestion?.text?.en || conceptData.followUp || "Solve one quick check question from this topic.",
    "",
    "Offline note:",
    "The online NCERT Drive link remains in Learning Lab. This local PDF is for no-internet revision inside Offline Mode.",
  ];
}

function makeOfflineLessonData(targetQuestion, detection, lessonId = makeLocalId("lesson")) {
  const conceptData = conceptLibrary[targetQuestion.concept];
  return {
    id: lessonId,
    questionId: targetQuestion.id,
    concept: targetQuestion.concept,
    difficulty: targetQuestion.difficulty,
    misconception: detection?.type || "Ready for revision",
    severity: detection?.severity || "Low",
    savedStatus: "Offline Ready",
    suggestion: detection?.reason || `Revise ${targetQuestion.concept} with the visual card and one quick practice question.`,
    visual: buildVisualExplanation(targetQuestion),
    example: conceptData?.examples?.[0] || "Use one real-life example to revise.",
  };
}

function buildOfflinePack(targetQuestion, detection, book) {
  const concept = targetQuestion.concept;
  const materials = getOfflineMaterials(concept, targetQuestion);
  const materialFiles = materials.map((material) =>
    makeOfflinePdfFile(
      material.id,
      material.label,
      material.title,
      material.description,
      `${concept}-${material.id}`,
      material.lines || buildOfflineMaterialLines(concept, material.id, targetQuestion)
    )
  );
  const ncertFile = makeOfflinePdfFile(
    "ncert",
    "NCERT PDF",
    `${concept} NCERT local PDF`,
    "Cached local NCERT-style reference for no-internet revision.",
    `${concept}-ncert-local`,
    getNcertOfflineLines(concept, targetQuestion, book)
  );
  const revisionSheet = makeOfflinePdfFile(
    "revision-sheet",
    "Revision Sheet",
    `${concept} offline revision sheet`,
    "Story, formula, steps, examples, and quick check.",
    `${concept}-revision-sheet`,
    getConceptRevisionLines(concept)
  );

  return {
    concept,
    questionId: targetQuestion.id,
    createdAt: new Date().toISOString(),
    status: "Offline Ready: NCERT + Worksheets + Visuals saved",
    files: [ncertFile, ...materialFiles, revisionSheet],
    lesson: makeOfflineLessonData(targetQuestion, detection, `lesson-pack-${targetQuestion.id}`),
    visual: buildVisualExplanation(targetQuestion),
  };
}

function downloadConceptPdf(concept) {
  const lines = getConceptRevisionLines(concept);
  downloadTextPdf(`${concept} Offline Revision Sheet`, `${concept}-revision`, lines);
}

function getOfflineAssistantReply(message, question, result, profile) {
  const topic = detectAssistantTopic(message);
  const intent = detectAssistantIntent(message);
  const gap = detectLearningGapFromMessage(message, result, profile);
  const conceptData = conceptLibrary[question.concept];
  const remediation = makeRemediation(question, profile, false);
  const mistakeContext = result
    ? `Your latest gap: ${result.detection.type}. Reason: ${result.detection.reason}`
    : "No latest mistake yet.";

  if (intent === "example") {
    return `Offline AI Mode\nDetected gap: ${gap.type}\nWhy: ${gap.reason}\nTopic: ${topic}\nIntent: example\n\nExamples for ${question.concept}:\n- ${conceptData.examples.slice(0, 3).join("\n- ")}\n\nFollow-up: Which example feels closest to your daily life?`;
  }

  if (intent === "practice") {
    return `Offline AI Mode\nDetected gap: ${gap.type}\nWhy: ${gap.reason}\nTopic: ${topic}\nIntent: practice\n\nTry this: ${remediation.followUp}\n\nThink-aloud feedback rule: if your answer is wrong, I will show the likely wrong step and a friendlier retry.\n\nFollow-up: Tell me your answer with confidence from 1 to 5.`;
  }

  if (intent === "solve") {
    return `Offline AI Mode\nDetected gap: ${gap.type}\nWhy: ${gap.reason}\nTopic: ${topic}\nIntent: solve\n\nUse: ${question.formula}\nMethod: ${conceptData.steps.join(" ")}\n\nExam technique: write formula, substitute values, calculate, then check units.\n\nFollow-up: Which step did you find hardest?`;
  }

  if (intent === "doubt") {
    return `Offline AI Mode\nDetected gap: ${gap.type}\nWhy: ${gap.reason}\nTopic: ${topic}\nIntent: doubt\n\n${mistakeContext}\nQuick fix: ${remediation.short}\nVisual:\n${remediation.visual}\n\nFollow-up: Can you explain why this formula fits the question?`;
  }

  return `Offline AI Mode\nDetected gap: ${gap.type}\nWhy: ${gap.reason}\nTopic: ${topic}\nIntent: explain\n\n${remediation.short}\nAnalogy: ${remediation.analogy}\nVisual:\n${remediation.visual}\n\nQuality standard: I will use simple language, visual support, immediate feedback, and safe offline fallback.\n\nFollow-up: Explain it back like you are teaching your junior.`;
}

function buildTeacherSummary(responses) {
  const counts = responses.reduce((acc, item) => {
    const type = item.detection?.type || "Unknown";
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});
  const topType = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || "None";
  const conceptualGroup = responses.filter((item) =>
    ["Conceptual misunderstanding", "Dangerous misconception", "Partial understanding"].includes(item.detection?.type)
  );
  const proceduralGroup = responses.filter((item) => item.detection?.type === "Procedural mistake");
  const offlineCount = new Set(responses.filter((item) => item.loginType === "offline").map((item) => item.student_id)).size;
  const onlineCount = new Set(responses.filter((item) => item.loginType === "online").map((item) => item.student_id)).size;

  let suggestion = "Collect a few responses, then revise the most common gap with one visual and one local example.";
  if (topType === "Procedural mistake") {
    suggestion = "Revise formula selection and operation choice using worked board examples.";
  } else if (topType === "Conceptual misunderstanding" || topType === "Dangerous misconception") {
    suggestion = "Revise multiplication vs division with a visual demo before giving formulas.";
  } else if (topType === "Language comprehension gap") {
    suggestion = "Pre-teach English concept words with local-language bridges.";
  }

  return { counts, topType, conceptualGroup, proceduralGroup, offlineCount, onlineCount, suggestion };
}

function severityClass(severity = "Low") {
  return severity.toLowerCase();
}

function masteryStage(result, explainResult) {
  if (!result) return 1;
  if (!explainResult) return 3;
  return explainResult.weak ? 4 : 5;
}

const speechLangByCode = {
  en: "en-IN",
  hi: "hi-IN",
  kn: "kn-IN",
  ta: "ta-IN",
  te: "te-IN",
  mr: "mr-IN",
  bn: "bn-IN",
  ml: "ml-IN",
  hinglish: "en-IN",
};

const spokenNumberMap = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

function normalizeSpeechAnswer(transcript) {
  const cleaned = transcript
    .toLowerCase()
    .replace(/^(my answer is|answer is|the answer is|it is|it's|equals|equal to)\s+/i, "")
    .replace(/[,.!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const numeric = cleaned.match(/-?\d+(\.\d+)?/);
  if (numeric) return numeric[0];

  const tokens = cleaned.split(" ").filter(Boolean);
  let total = 0;
  let foundNumber = false;
  for (const token of tokens) {
    if (token === "and") continue;
    if (token === "hundred") {
      total = Math.max(total, 1) * 100;
      foundNumber = true;
      continue;
    }
    if (spokenNumberMap[token] === undefined) {
      return cleaned;
    }
    total += spokenNumberMap[token];
    foundNumber = true;
  }
  return foundNumber ? String(total) : cleaned;
}

export default function App() {
  const [screen, setScreen] = useState("student");
  const [activeStudentNav, setActiveStudentNav] = useState("dashboard");
  const [activeProductivityNav, setActiveProductivityNav] = useState("planner");
  const [language, setLanguage] = useState(() => localStorage.getItem(STORAGE_KEYS.language) || "en");
  const [questionId, setQuestionId] = useState(() =>
    questions.find((item) => item.concept === "Resistance" && item.difficulty === "Easy")?.id || questions[0].id
  );
  const [answer, setAnswer] = useState("");
  const [selectedOption, setSelectedOption] = useState("");
  const [voiceStatus, setVoiceStatus] = useState("");
  const [listening, setListening] = useState(false);
  const [cameraStatus, setCameraStatus] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraProofOpen, setCameraProofOpen] = useState(false);
  const [cameraCheckIn, setCameraCheckIn] = useState(() => makeCameraCheckIn());
  const [confidence, setConfidence] = useState(3);
  const [attemptSequence, setAttemptSequence] = useState(1);
  const [result, setResult] = useState(null);
  const [explainBack, setExplainBack] = useState("");
  const [explainResult, setExplainResult] = useState(null);
  const [masteryRound, setMasteryRound] = useState(1);
  const [responses, setResponses] = useState([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [student, setStudent] = useState(() => {
    const savedStudent = localStorage.getItem("gapbridge_student");
    if (!savedStudent) return null;
    const parsedStudent = JSON.parse(savedStudent);
    const rollNo = normalizeRollNo(parsedStudent.rollNo || parsedStudent.name || parsedStudent.email?.split("@")[0]);
    return rollNo
      ? { ...parsedStudent, rollNo, name: parsedStudent.name || `Roll ${rollNo}` }
      : parsedStudent;
  });
  const [authMode, setAuthMode] = useState("login");
  const [loginRollNo, setLoginRollNo] = useState("");
  const [loginClass, setLoginClass] = useState("Class 10");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    {
      sender: "ai",
      mode: "offline",
      text: "Offline AI Mode\nAsk me to explain, solve, give examples, clear doubts, or give practice.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [tasks, setTasks] = useState(() => readStoredArray(STORAGE_KEYS.tasks, defaultDemoTasks));
  const [taskForm, setTaskForm] = useState(defaultTaskForm);
  const [taskFilter, setTaskFilter] = useState("Pending");
  const [taskFeedback, setTaskFeedback] = useState("");
  const [studyPlan, setStudyPlan] = useState(() =>
    readStoredArray(STORAGE_KEYS.planner, [
      { id: "plan-1", day: "Mon", subject: "Math", topic: "Practice weak concepts", minutes: 45, mode: "Deep focus", energy: "High" },
      { id: "plan-2", day: "Wed", subject: "Science", topic: "Visual revision", minutes: 40, mode: "Revision", energy: "Medium" },
    ])
  );
  const [planForm, setPlanForm] = useState({ day: "Mon", subject: "Math", topic: "", minutes: 45, mode: "Deep focus", energy: "Medium" });
  const [planFeedback, setPlanFeedback] = useState("");
  const [plannerMode, setPlannerMode] = useState("simple");
  const [learningPatternOpen, setLearningPatternOpen] = useState(false);
  const initialFocusSession = useMemo(() => readFocusSession(), []);
  const [focusTopic, setFocusTopic] = useState(initialFocusSession.topic);
  const [focusMode, setFocusMode] = useState(initialFocusSession.mode);
  const [focusSeconds, setFocusSeconds] = useState(initialFocusSession.seconds);
  const [focusPlanSeconds, setFocusPlanSeconds] = useState(initialFocusSession.plannedSeconds);
  const [focusRunning, setFocusRunning] = useState(false);
  const [roomCode, setRoomCode] = useState("GB-108");
  const [groupSubject, setGroupSubject] = useState("Math");
  const [groupDuration, setGroupDuration] = useState("45 minutes");
  const [groupMode, setGroupMode] = useState("Doubt Clinic");
  const [groupPrompt, setGroupPrompt] = useState("Peer teacher explains first, AI checks only after.");
  const [groupDoubt, setGroupDoubt] = useState("");
  const [roomStarted, setRoomStarted] = useState(false);
  const [groupFlowStep, setGroupFlowStep] = useState(0);
  const [activeSpeaker, setActiveSpeaker] = useState(0);
  const [groupMembers, setGroupMembers] = useState(() => groupRoleTemplates.map(makeGroupMember));
  const [groupLog, setGroupLog] = useState(() => [
    makeGroupEvent("system", "Doubt Clinic ready. Start the room to capture a doubt, assign roles, check misconception, and create a teacher-ready exit ticket."),
  ]);
  const [groupEvidence, setGroupEvidence] = useState(() => ({
    doubt: "",
    peerExplanation: "",
    misconceptionCheck: "",
    consensus: "Not voted yet",
    confidenceBefore: 2,
    confidenceAfter: 2,
    exitTicket: "",
  }));
  const [syncStatus, setSyncStatus] = useState("Offline attempts are safe on this device. Sync sends them to the backend and teacher dashboard when available.");
  const [activeVisual, setActiveVisual] = useState(null);
  const [activeOfflineMode, setActiveOfflineMode] = useState("diagram");
  const [offlineSaveFeedback, setOfflineSaveFeedback] = useState("");
  const [savedLessons, setSavedLessons] = useState(() => getSavedLessons());
  const [offlinePacks, setOfflinePacks] = useState(() => normalizeOfflinePackMetas(readStoredObject(STORAGE_KEYS.offlinePacks, {})));
  const [offlineManagerOpen, setOfflineManagerOpen] = useState(false);
  const [bulkOfflinePreparing, setBulkOfflinePreparing] = useState(false);
  const [bulkOfflineStatus, setBulkOfflineStatus] = useState("");
  const [offlineStorageInfo, setOfflineStorageInfo] = useState({ indexedBytes: 0, browserUsage: 0, browserQuota: 0, records: [] });
  const [offlineViewer, setOfflineViewer] = useState(null);
  const [offlineViewerUrl, setOfflineViewerUrl] = useState("");
  const [ncertDriveLink, setNcertDriveLink] = useState(() => localStorage.getItem(STORAGE_KEYS.ncertDrive) || DEFAULT_NCERT_DRIVE_URL);
  const [ncertStatus, setNcertStatus] = useState("");
  const [onlineQuestionLoading, setOnlineQuestionLoading] = useState(false);
  const [onlineQuestionStatus, setOnlineQuestionStatus] = useState("");
  const [onlineQuestionNote, setOnlineQuestionNote] = useState("");
  const [onlineQuestions, setOnlineQuestions] = useState([]);
  const [gamification, setGamification] = useState(() => readGamificationProfile(student));
  const [teacherFilter, setTeacherFilter] = useState("All");
  const videoRef = useRef(null);
  const cameraCanvasRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const recognitionRef = useRef(null);

  const t = translations[language] || translations.en;
  const question = questions.find((item) => item.id === questionId) || questions[0];
  const activeLearningSubject =
    learningSubjects.find((subject) => subject.topics.includes(question.concept)) || learningSubjects[1];
  const activeSubjectTopics = activeLearningSubject.topics.filter((topic) =>
    questions.some((item) => item.concept === topic)
  );
  const questionText = localizedQuestionText(question, language);
  const quizOptions = getQuizOptions(question);
  const currentVisual = useMemo(() => ({
    ...buildVisualExplanation(question),
    concept: question.concept,
    difficulty: question.difficulty,
    formula: question.formula,
    story: conceptLibrary[question.concept]?.story || "This concept becomes easier when you connect it to a daily-life example.",
  }), [question]);
  const currentResources = useMemo(() => getConceptResources(question.concept), [question.concept]);
  const profile = useMemo(() => buildCognitiveProfile(responses, student), [responses, student]);
  const teacher = useMemo(() => buildTeacherSummary(responses), [responses]);
  const remediation = makeRemediation(question, profile, explainResult?.weak && masteryRound > 1);
  const stage = masteryStage(result, explainResult);
  const ownResponses = responses.filter((item) => item.student_id === student?.id);
  const latestResponses = ownResponses.slice(-3).reverse();
  const learningEvidenceReady = ownResponses.length >= 3;
  const learningPendingLabel = "Not enough data yet";
  const conceptClarityLabel = learningEvidenceReady ? `${profile.conceptClarity}%` : learningPendingLabel;
  const retentionLabel = learningEvidenceReady ? profile.retentionPattern.status : learningPendingLabel;
  const learningStyleLabel = learningEvidenceReady ? profile.learningStyle : learningPendingLabel;
  const confidenceHealthLabel = learningEvidenceReady ? `${profile.confidenceHealth}% healthy` : learningPendingLabel;
  const weakAreaLabel = learningEvidenceReady ? profile.recurringErrorType : learningPendingLabel;
  const learningInsightLabel = learningEvidenceReady ? profile.insights[0] : "Answer at least 3 questions to build a reliable learning pattern.";
  const learningModeOnline = student?.loginType === "online" && online;
  const aiModeLabel = learningModeOnline ? "Online AI Mode" : "Offline AI Mode";
  const offlineModeActive = student?.loginType === "offline" || !online;
  const offlineMaterials = useMemo(() => getOfflineMaterials(question.concept, question), [question]);
  const currentNcertBook = useMemo(() => getNcertBookResource(question.concept, ncertDriveLink), [question.concept, ncertDriveLink]);
  const currentOfflinePack = offlinePacks[question.concept];
  const offlinePackCurrent = isOfflinePackCurrent(currentOfflinePack);
  const offlinePackList = useMemo(() => Object.values(offlinePacks || {}), [offlinePacks]);
  const offlinePackBytes = offlinePackList.reduce((sum, pack) => sum + Number(pack.sizeBytes || 0), 0);
  const offlinePackFileCount = offlinePackList.reduce((sum, pack) => sum + Number(pack.fileCount || 0), 0);
  const class10PreparedPacks = offlinePackList.filter(
    (pack) => class10OfflineConceptSet.has(pack.concept) && isOfflinePackCurrent(pack)
  );
  const class10PreparedPackCount = class10PreparedPacks.length;
  const class10PreparedFileCount = class10PreparedPacks.reduce((sum, pack) => sum + Number(pack.fileCount || 0), 0);
  const allClass10OfflineReady = class10PreparedPackCount === class10OfflineConceptTotal;
  const class10OfflineReadyLabel = `Offline Ready: ${class10PreparedPackCount}/${class10OfflineConceptTotal} concepts saved`;
  const offlineReadyLabel = currentOfflinePack
    ? offlinePackCurrent
      ? currentOfflinePack.status
      : "Update available: refresh this offline pack"
    : "Prepare pack to save NCERT + Worksheets + Visuals";
  const currentPackDateLabel = currentOfflinePack ? formatCacheDate(currentOfflinePack.updatedAt) : "Not prepared yet";
  const adaptiveResponses =
    result && !responses.some((item) => item.id === result.id) ? [...responses, result] : responses;
  const nextAdaptiveQuestion = result ? chooseNextQuestion(question, adaptiveResponses) : question;
  const currentConceptQuestions = questions.filter((item) => item.concept === question.concept);
  const latestConceptAttempt = ownResponses.filter((item) => item.concept === question.concept).slice(-1)[0];
  const todayDate = useMemo(() => getTodayDate(), []);
  const taskStats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((task) => task.status === "Completed").length;
    const overdue = tasks.filter((task) => task.dueDate < todayDate && task.status !== "Completed").length;
    const completionRate = total ? Math.round((completed / total) * 100) : 0;
    const actualTime = tasks.reduce((sum, task) => sum + Number(task.actual || 0), 0);
    const estimatedTime = tasks.reduce((sum, task) => sum + Number(task.estimate || 0), 0);
    return { total, completed, overdue, completionRate, actualTime, estimatedTime };
  }, [tasks, todayDate]);
  const todayLabel = useMemo(
    () => new Date(`${todayDate}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
    [todayDate]
  );
  const lastStudiedLabel = `${activeLearningSubject.label} / ${question.concept}`;
  const class10BankLabel = `${class10Stats.mathsConcepts + class10Stats.scienceConcepts} Class 10 concepts | ${class10Stats.questions} questions`;
  const pendingTaskStatuses = taskStatuses.filter((status) => status !== "Completed");
  const visibleTasks = tasks.filter((task) => {
    if (taskFilter === "All") return true;
    if (taskFilter === "Pending") return task.status !== "Completed";
    if (taskFilter === "Today") return task.dueDate === todayDate && task.status !== "Completed";
    if (taskFilter === "Overdue") return task.dueDate < todayDate && task.status !== "Completed";
    return task.status === taskFilter;
  });
  const taskColumnsToShow = taskStatuses.includes(taskFilter)
    ? [taskFilter]
    : taskFilter === "All"
      ? taskStatuses
      : taskFilter === "Pending"
        ? pendingTaskStatuses
        : taskFilter === "Overdue"
      ? taskStatuses.filter((status) => visibleTasks.some((task) => task.status === status))
      : pendingTaskStatuses;
  const plannerSummary = useMemo(
    () =>
      weekDays.map((day) => {
        const items = studyPlan.filter((item) => item.day === day);
        const minutes = items.reduce((sum, item) => sum + Number(item.minutes || 0), 0);
        const next = items[0];
        return {
          day,
          items,
          minutes,
          next,
          mode: next?.mode || "Open slot",
          energy: next?.energy || "Balanced",
          intensity: minutes >= 90 ? "Heavy load" : minutes >= 45 ? "Good rhythm" : items.length ? "Light touch" : "Open slot",
        };
      }),
    [studyPlan]
  );
  const simplePlannerBuckets = useMemo(() => {
    const todayShort = new Date(`${todayDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "short" });
    const todayIndex = Math.max(0, weekDays.indexOf(todayShort));
    const tomorrowIndex = (todayIndex + 1) % weekDays.length;
    const laterDays = Array.from({ length: weekDays.length - 2 }, (_, offset) => weekDays[(todayIndex + 2 + offset) % weekDays.length]);
    const buildBucket = ({ label, days, emptyTopic, actionDay }) => {
      const items = studyPlan.filter((item) => days.includes(item.day));
      const minutes = items.reduce((sum, item) => sum + Number(item.minutes || 0), 0);
      return {
        label,
        dayLabel: label === "Later" ? "Next days" : days[0],
        items,
        minutes,
        next: items[0],
        emptyTopic,
        actionDay,
      };
    };

    return [
      buildBucket({
        label: "Today",
        days: [weekDays[todayIndex]],
        emptyTopic: "Add one short revision block.",
        actionDay: weekDays[todayIndex],
      }),
      buildBucket({
        label: "Tomorrow",
        days: [weekDays[tomorrowIndex]],
        emptyTopic: "Keep one easy session ready.",
        actionDay: weekDays[tomorrowIndex],
      }),
      buildBucket({
        label: "Later",
        days: laterDays,
        emptyTopic: "Save bigger chapters for later.",
        actionDay: laterDays[0] || weekDays[todayIndex],
      }),
    ];
  }, [studyPlan, todayDate]);
  const plannerStats = useMemo(() => {
    const totalMinutes = studyPlan.reduce((sum, item) => sum + Number(item.minutes || 0), 0);
    const activeDays = new Set(studyPlan.map((item) => item.day)).size;
    const nextSession = studyPlan[0];
    const balance =
      totalMinutes >= 360 ? "Intense week" : totalMinutes >= 180 ? "Balanced week" : totalMinutes > 0 ? "Build momentum" : "Plan first session";
    return { totalMinutes, activeDays, nextSession, balance };
  }, [studyPlan]);
  const visibleTeacherResponses = responses.filter((item) => {
    if (teacherFilter === "All") return true;
    if (teacherFilter === "Unsynced") return !item.synced;
    if (teacherFilter === "Offline") return item.loginType === "offline";
    if (teacherFilter === "Online") return item.loginType === "online";
    return true;
  });
  const teacherCameraCheckIns = visibleTeacherResponses.filter((item) => item.cameraCheckIn?.reviewState === "Teacher review needed");
  const timeUseScore = taskStats.estimatedTime
    ? Math.min(100, Math.round((taskStats.actualTime / taskStats.estimatedTime) * 100))
    : taskStats.actualTime ? 80 : 35;
  const productivityScore = Math.round(
    clampChartValue(taskStats.completionRate * 0.48 + Math.min(timeUseScore, 100) * 0.28 + (taskStats.overdue ? 8 : 24))
  );
  const productivityTrend = [
    { label: "Week 1", value: Math.max(36, productivityScore - 18) },
    { label: "Week 2", value: Math.max(42, productivityScore - 8) },
    { label: "Week 3", value: Math.max(48, productivityScore) },
  ];
  const productivityRadar = [
    { label: "Planning", value: Math.max(35, Math.min(96, plannerStats.activeDays * 18 + 20)) },
    { label: "Execution", value: Math.max(30, taskStats.completionRate) },
    { label: "Focus", value: Math.max(38, Math.min(100, timeUseScore)) },
  ];
  const teacherScore = Math.round(clampChartValue(profile.conceptClarity * 0.56 + profile.confidenceHealth * 0.24 + Math.min(responses.length * 8, 20)));
  const teacherTrend = [
    { label: "Batch 1", value: Math.max(28, teacherScore - 20) },
    { label: "Batch 2", value: Math.max(34, teacherScore - 9) },
    { label: "Now", value: Math.max(40, teacherScore) },
  ];
  const teacherRadar = [
    { label: "Clarity", value: Math.max(28, profile.conceptClarity) },
    { label: "Confidence", value: Math.max(35, profile.confidenceHealth) },
    { label: "Recovery", value: Math.max(30, 100 - Math.min(90, teacher.conceptualGroup.length * 18 + teacher.proceduralGroup.length * 10)) },
  ];
  const todayGameKey = getLocalDayKey();
  const todayXp = Number(gamification.dailyXp?.[todayGameKey] || 0);
  const levelInfo = getLevelInfo(gamification.xp);
  const dailyProgress = Math.min(100, Math.round((todayXp / Number(gamification.dailyGoal || 100)) * 100));
  const completedTaskCount = tasks.filter((task) => task.status === "Completed").length;
  const groupActionCount = groupLog.filter((event) => event.type !== "system").length;
  const gamificationContext = {
    totalAttempts: ownResponses.length,
    savedLessonCount: savedLessons.length,
    completedTaskCount,
    groupActionCount,
  };
  const leaderboard = useMemo(() => buildLeaderboard(student, gamification), [student, gamification]);

  async function refreshResponses() {
    const data = await getResponses();
    const sorted = data.sort((a, b) => Number(a.sequence || 0) - Number(b.sequence || 0));
    setResponses(sorted);
    const currentProfile = buildCognitiveProfile(sorted, student);
    await saveProfile(currentProfile);
  }

  useEffect(() => {
    let active = true;

    async function loadInitialResponses() {
      const data = await getResponses();
      if (!active) return;
      const sorted = data.sort((a, b) => Number(a.sequence || 0) - Number(b.sequence || 0));
      setResponses(sorted);
    }

    loadInitialResponses();

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user && !localStorage.getItem("gapbridge_student")) {
        const fallbackRollNo = normalizeRollNo(user.email?.split("@")[0] || "ONLINE-ROLL");
        setStudent({
          id: user.uid,
          rollNo: fallbackRollNo,
          name: `Roll ${fallbackRollNo}`,
          email: user.email,
          className: "Online Class",
          language: "en",
          loginType: "online",
        });
      }
    });

    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  useEffect(() => {
    if (student?.loginType === "offline") {
      const updated = { ...student, language };
      localStorage.setItem("gapbridge_student", JSON.stringify(updated));
    }
    localStorage.setItem(STORAGE_KEYS.language, language);
  }, [language, student]);

  useEffect(() => {
    saveStoredArray(STORAGE_KEYS.tasks, tasks);
  }, [tasks]);

  useEffect(() => {
    saveStoredArray(STORAGE_KEYS.planner, studyPlan);
  }, [studyPlan]);

  useEffect(() => {
    saveStoredArray(STORAGE_KEYS.lessons, savedLessons);
  }, [savedLessons]);

  useEffect(() => {
    saveStoredObject(STORAGE_KEYS.offlinePacks, offlinePacks);
    refreshOfflineStorageInfo();
  }, [offlinePacks]);

  useEffect(() => {
    if (!offlineViewer?.pdf) {
      setOfflineViewerUrl("");
      return undefined;
    }
    const url = URL.createObjectURL(new Blob([offlineViewer.pdf], { type: "application/pdf" }));
    setOfflineViewerUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [offlineViewer]);

  useEffect(() => {
    if (student) {
      setGamification(readGamificationProfile(student));
    }
  }, [student?.id]);

  useEffect(() => {
    if (student) {
      saveStoredObject(getGamificationKey(student), gamification);
    }
  }, [gamification, student?.id]);

  useEffect(() => {
    if (!student) return;
    setGamification((current) => {
      const next = advanceGamification(current, { xp: 0, context: gamificationContext });
      return next.badges.length === current.badges.length ? current : next;
    });
  }, [student?.id, ownResponses.length, savedLessons.length, completedTaskCount, groupActionCount]);

  useEffect(() => {
    if (!focusRunning) return undefined;
    const timer = window.setInterval(() => {
      setFocusSeconds((seconds) => {
        if (seconds <= 1) {
          setFocusRunning(false);
          setGamification((current) =>
            advanceGamification(current, {
              xp: XP_RULES.focusSession,
              reason: "for finishing a focus session",
              context: gamificationContext,
            })
          );
          return 0;
        }
        return seconds - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [focusRunning]);

  useEffect(() => () => {
    recognitionRef.current?.stop?.();
    window.speechSynthesis?.cancel?.();
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  function grantGamificationReward(event) {
    setGamification((current) =>
      advanceGamification(current, {
        ...event,
        context: {
          ...gamificationContext,
          ...(event.context || {}),
        },
      })
    );
  }

  function setDailyGoal(goal) {
    setGamification((current) => ({
      ...normalizeGamification(current),
      dailyGoal: Number(goal),
      recentAwards: [`Daily goal set to ${goal} XP`, ...(current.recentAwards || [])].slice(0, 5),
    }));
  }

  function resetPractice(nextQuestion = question) {
    stopVoiceInput();
    setQuestionId(nextQuestion.id);
    setAnswer("");
    setSelectedOption("");
    setVoiceStatus("");
    setCameraStatus("");
    setCameraProofOpen(false);
    setCameraCheckIn(makeCameraCheckIn());
    setConfidence(3);
    setExplainBack("");
    setExplainResult(null);
    setResult(null);
    setMasteryRound(1);
    setOnlineQuestions([]);
    setOnlineQuestionNote("");
    setOnlineQuestionStatus("");
    setAttemptSequence((value) => value + 1);
    setScreen("student");
  }

  function captureVoiceDemo() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceStatus("Voice recognition is not supported in this browser. Use Chrome/Edge or type your answer.");
      return;
    }

    stopVoiceInput();
    const recognition = new SpeechRecognition();
    recognition.lang = speechLangByCode[language] || "en-IN";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
      setVoiceStatus("Listening... speak your answer clearly.");
    };
    recognition.onresult = (event) => {
      const results = Array.from(event.results);
      const finalTranscript = results
        .filter((resultItem) => resultItem.isFinal)
        .map((resultItem) => resultItem[0]?.transcript || "")
        .join(" ")
        .trim();
      const interimTranscript = results
        .map((resultItem) => resultItem[0]?.transcript || "")
        .join(" ")
        .trim();
      if (!finalTranscript) {
        if (interimTranscript) setVoiceStatus(`Listening: "${interimTranscript}"`);
        return;
      }
      handleVoiceTranscript(finalTranscript);
    };
    recognition.onerror = (event) => {
      setListening(false);
      const reason = event.error === "not-allowed" ? "Microphone permission was blocked." : `Voice error: ${event.error}.`;
      setVoiceStatus(`${reason} You can still type the answer.`);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
  }

  function stopVoiceInput() {
    recognitionRef.current?.stop?.();
    recognitionRef.current = null;
    setListening(false);
  }

  function speakTutorText(text, status = "Tutor voice is speaking.") {
    if (!window.speechSynthesis) {
      setVoiceStatus("Read-aloud is not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const message = new SpeechSynthesisUtterance(text);
    message.lang = speechLangByCode[language] || "en-IN";
    message.rate = 0.9;
    message.pitch = 1;
    window.speechSynthesis.speak(message);
    setVoiceStatus(status);
  }

  function speakTutorPrompt() {
    speakTutorText(`${questionText}. ${question.formula ? `Hint: ${question.formula}` : ""}`, "Tutor voice is reading the question and hint.");
  }

  function speakTutorHint() {
    const conceptData = conceptLibrary[question.concept];
    const hint = `${question.concept}. ${conceptData?.story || "Connect the question to a daily-life example."} Use this rule: ${question.formula}.`;
    speakTutorText(hint, "Tutor voice is reading a concept hint.");
  }

  function getSpokenConfidence(text) {
    const match = text.match(/confidence\s*(is|level|as|to)?\s*(one|two|three|four|five|[1-5])/i);
    if (!match) return null;
    const normalized = normalizeSpeechAnswer(match[2]);
    const value = Number(normalized);
    return value >= 1 && value <= 5 ? value : null;
  }

  async function handleVoiceTranscript(transcript) {
    const lower = transcript.toLowerCase();
    const confidenceValue = getSpokenConfidence(lower);
    if (confidenceValue) {
      setConfidence(confidenceValue);
      setVoiceStatus(`Heard: "${transcript}". Confidence set to ${confidenceValue}/5.`);
      speakTutorText(`Confidence set to ${confidenceValue} out of 5.`, "Tutor confirmed confidence.");
      return;
    }

    const optionMatch = lower.match(/(?:choose|select|option)\s*(one|two|three|four|1|2|3|4)/);
    if (optionMatch) {
      const optionIndex = Number(normalizeSpeechAnswer(optionMatch[1])) - 1;
      const chosenOption = quizOptions[optionIndex];
      if (chosenOption) {
        setSelectedOption(chosenOption);
        setAnswer(chosenOption === "I am not sure" ? "" : chosenOption);
        setVoiceStatus(`Heard: "${transcript}". Selected option ${optionIndex + 1}: ${chosenOption}.`);
        speakTutorText(`Option ${optionIndex + 1} selected.`, "Tutor confirmed option selection.");
        return;
      }
    }

    if (/(read|repeat).*(question|problem)/.test(lower)) {
      speakTutorPrompt();
      return;
    }

    if (/(hint|clue|formula|rule)/.test(lower)) {
      speakTutorHint();
      return;
    }

    if (/(explain|example|why|doubt|confused|teach|simple words)/.test(lower)) {
      setVoiceStatus(`Heard tutor request: "${transcript}". AI is preparing a spoken explanation.`);
      await runAssistantTurn(transcript, { speak: true });
      return;
    }

    if (/(check|submit|diagnose|run diagnosis|verify)/.test(lower)) {
      setVoiceStatus(`Heard: "${transcript}". Running diagnosis on the current answer.`);
      await submitAnswer();
      return;
    }

    const normalized = normalizeSpeechAnswer(transcript);
    setAnswer(normalized);
    setSelectedOption("");
    setConfidence((value) => Math.max(Number(value), 4));
    setVoiceStatus(`Heard: "${transcript}" -> answer field updated to "${normalized}". You can say "check my answer" next.`);
  }

  async function startCameraCheckIn() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus("Camera is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      cameraStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraOn(true);
      setCameraProofOpen(true);
      setCameraCheckIn((old) => ({
        ...old,
        status: "Live preview",
        reviewState: old.evidence ? "Teacher review needed" : "Capture evidence before submitting",
      }));
      setCameraStatus("Camera is active. Show your notebook, face-to-face explanation, or diagram working.");
    } catch (error) {
      setCameraOn(false);
      setCameraCheckIn((old) => ({ ...old, status: "Camera unavailable" }));
      setCameraStatus("Camera permission was blocked or no camera was found.");
    }
  }

  function stopCameraCheckIn() {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
    setCameraCheckIn((old) => ({
      ...old,
      status: old.evidence ? "Evidence captured" : "Stopped",
    }));
    setCameraStatus("Camera check-in stopped.");
  }

  function captureCameraEvidence() {
    const video = videoRef.current;
    if (!cameraOn || !video || !video.videoWidth) {
      setCameraStatus("Start the camera first, then capture the notebook or explanation frame.");
      return;
    }

    const canvas = cameraCanvasRef.current || document.createElement("canvas");
    const width = Math.min(720, video.videoWidth);
    const height = Math.round((width / video.videoWidth) * video.videoHeight);
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, width, height);
    const evidence = canvas.toDataURL("image/jpeg", 0.76);
    const capturedAt = new Date().toLocaleString();
    const summary = `${question.concept}: ${cameraCheckIn.purpose}. ${cameraCheckIn.teacherQuestion || "Teacher should review the student's visible working and confidence."}`;

    setCameraCheckIn((old) => ({
      ...old,
      evidence,
      capturedAt,
      status: "Evidence captured",
      reviewState: "Teacher review needed",
      summary,
    }));
    setCameraStatus("Snapshot captured locally. It will attach to the next diagnosis for teacher review.");
    if (!cameraCheckIn.evidence) {
      grantGamificationReward({
        xp: XP_RULES.cameraCheckIn,
        reason: "for creating a teacher camera check-in",
        concept: question.concept,
        context: { totalAttempts: ownResponses.length },
      });
    }
  }

  function clearCameraEvidence() {
    setCameraCheckIn(makeCameraCheckIn());
    setCameraStatus("Camera check-in evidence cleared.");
    setCameraProofOpen(false);
  }

  function openNcertBook() {
    window.open(currentNcertBook.url, "_blank", "noopener,noreferrer");
    setNcertStatus(
      ncertDriveLink
        ? "Opening attached NCERT chapter Drive."
        : "Opening official NCERT textbook page. Attach your downloaded Drive link for one-click offline book access."
    );
  }

  function attachNcertDriveLink() {
    const nextLink = window.prompt("Paste the downloaded NCERT book Drive link:", ncertDriveLink);
    if (nextLink === null) return;
    const cleanedLink = nextLink.trim();
    if (!cleanedLink) {
      localStorage.setItem(STORAGE_KEYS.ncertDrive, DEFAULT_NCERT_DRIVE_URL);
      setNcertDriveLink(DEFAULT_NCERT_DRIVE_URL);
      setNcertStatus("NCERT chapter Drive restored to the default shared folder.");
      return;
    }
    if (!/^https?:\/\//i.test(cleanedLink)) {
      setNcertStatus("Please paste a valid Drive or web link starting with http:// or https://.");
      return;
    }
    localStorage.setItem(STORAGE_KEYS.ncertDrive, cleanedLink);
    setNcertDriveLink(cleanedLink);
    setNcertStatus("NCERT Drive book attached. Students can open it from Learning Lab.");
  }

  async function generateOnlinePracticeQuestions() {
    if (onlineQuestionLoading) return;

    if (!online) {
      setOnlineQuestionStatus("Internet is not available. Use the saved Class 10 question bank and offline packs.");
      return;
    }

    setOnlineQuestionLoading(true);
    setOnlineQuestionStatus("Asking Grok to create fresh NCERT-style practice questions...");
    setOnlineQuestionNote("");

    try {
      const response = await fetch(`${API_URL}/ai/grok-questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: activeLearningSubject.label,
          concept: question.concept,
          chapter: currentNcertBook.chapter,
          difficulty: question.difficulty,
          current_question: questionText,
          formula: question.formula,
          ncert_reference: `${currentNcertBook.className} | ${currentNcertBook.chapter}`,
          language,
          count: 3,
        }),
      });
      if (!response.ok) throw new Error("Grok question endpoint failed");
      const data = await response.json();
      const generated = Array.isArray(data.questions) ? data.questions : [];

      setOnlineQuestions(generated);
      setOnlineQuestionNote(data.teacherNote || "");
      setOnlineQuestionStatus(
        generated.length
          ? `Grok generated ${generated.length} extra question${generated.length === 1 ? "" : "s"} from this NCERT topic.`
          : data.warning || "Grok is not configured yet. The local Class 10 question bank still works."
      );
    } catch {
      setOnlineQuestions([]);
      setOnlineQuestionStatus("Online AI is unreachable right now. The built-in Class 10 question bank still works offline.");
    } finally {
      setOnlineQuestionLoading(false);
    }
  }

  async function refreshOfflineStorageInfo() {
    try {
      const records = await getAllOfflinePackRecords();
      const estimate = await navigator.storage?.estimate?.();
      setOfflineStorageInfo({
        records: records.map((record) => record.meta || makeOfflinePackMeta(record)),
        indexedBytes: records.reduce((sum, record) => sum + estimatePackBytes(record), 0),
        browserUsage: estimate?.usage || 0,
        browserQuota: estimate?.quota || 0,
      });
    } catch {
      setOfflineStorageInfo((old) => ({ ...old, records: [] }));
    }
  }

  async function prepareOfflinePack(targetQuestion = question, options = {}) {
    const existingMeta = offlinePacks[targetQuestion.concept];
    if (!options.force && isOfflinePackCurrent(existingMeta)) {
      const existingPack = await getOfflinePackRecord(targetQuestion.concept);
      if (existingPack?.files?.length) {
        setOfflineSaveFeedback(`${targetQuestion.concept} is already offline ready. No download needed.`);
        setNcertStatus(`${targetQuestion.concept} pack reused from IndexedDB. Last prepared: ${formatCacheDate(existingMeta.updatedAt)}.`);
        return existingPack;
      }
    }

    const packBook = options.book || getNcertBookResource(targetQuestion.concept, ncertDriveLink);
    const packDetection = options.detection === undefined ? latestConceptAttempt?.detection : options.detection;
    const pack = buildOfflinePack(targetQuestion, packDetection, packBook);
    const meta = await saveOfflinePackRecord(pack, existingMeta);
    setOfflinePacks((old) => ({ ...old, [targetQuestion.concept]: meta }));
    setSavedLessons((old) => [pack.lesson, ...old.filter((item) => item.questionId !== targetQuestion.id)].slice(0, 8));
    setOfflineSaveFeedback(`${meta.status}. Saved once; future logins reuse this local cache.`);
    setNcertStatus(`${meta.status}. Stored in IndexedDB for offline viewing. Last prepared: ${formatCacheDate(meta.updatedAt)}.`);
    refreshOfflineStorageInfo();
    return pack;
  }

  async function prepareAllClass10OfflinePacks() {
    if (bulkOfflinePreparing) return;

    setBulkOfflinePreparing(true);
    setOfflineManagerOpen(true);
    setOfflineSaveFeedback("");
    setBulkOfflineStatus(`Preparing 0/${class10OfflineConceptTotal} Class 10 concepts...`);
    setNcertStatus(`Preparing Class 10 offline packs: 0/${class10OfflineConceptTotal} saved.`);

    const nextMetas = { ...offlinePacks };
    let savedCount = 0;
    let reusedCount = 0;

    try {
      for (const concept of class10OfflineConcepts) {
        const targetQuestion =
          questions.find((item) => item.concept === concept && item.difficulty === "Easy") ||
          questions.find((item) => item.concept === concept);

        if (!targetQuestion) continue;

        const existingMeta = nextMetas[concept];
        if (isOfflinePackCurrent(existingMeta)) {
          const existingPack = await getOfflinePackRecord(concept);
          if (existingPack?.files?.length) {
            reusedCount += 1;
            savedCount += 1;
          } else {
            const pack = buildOfflinePack(targetQuestion, null, getNcertBookResource(concept, ncertDriveLink));
            nextMetas[concept] = await saveOfflinePackRecord(pack, existingMeta);
            savedCount += 1;
          }
        } else {
          const pack = buildOfflinePack(targetQuestion, null, getNcertBookResource(concept, ncertDriveLink));
          nextMetas[concept] = await saveOfflinePackRecord(pack, existingMeta);
          savedCount += 1;
        }

        if (savedCount % 8 === 0 || savedCount === class10OfflineConceptTotal) {
          setOfflinePacks({ ...nextMetas });
          setBulkOfflineStatus(`Preparing ${savedCount}/${class10OfflineConceptTotal} Class 10 concepts...`);
          setNcertStatus(`Preparing Class 10 offline packs: ${savedCount}/${class10OfflineConceptTotal} saved.`);
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }

      setOfflinePacks(nextMetas);
      setBulkOfflineStatus(`Offline Ready: ${class10OfflineConceptTotal}/${class10OfflineConceptTotal} concepts saved`);
      setOfflineSaveFeedback(`Offline Ready: ${class10OfflineConceptTotal}/${class10OfflineConceptTotal} concepts saved. Students can now view packs from IndexedDB without internet.`);
      setNcertStatus(`Offline Ready: ${class10OfflineConceptTotal}/${class10OfflineConceptTotal} concepts saved. ${reusedCount} existing pack${reusedCount === 1 ? "" : "s"} reused from IndexedDB.`);
      await refreshOfflineStorageInfo();
    } catch {
      setBulkOfflineStatus("Bulk offline preparation stopped. Existing saved packs are still safe.");
      setNcertStatus("Could not finish preparing all Class 10 packs. Existing IndexedDB packs are still safe.");
    } finally {
      setBulkOfflinePreparing(false);
    }
  }

  async function updateOfflinePack(targetQuestion = question) {
    const existingMeta = offlinePacks[targetQuestion.concept];
    if (isOfflinePackCurrent(existingMeta)) {
      const existingPack = await getOfflinePackRecord(targetQuestion.concept);
      if (existingPack?.files?.length) {
        setNcertStatus(`No update needed. ${targetQuestion.concept} is already on pack version ${OFFLINE_PACK_VERSION}.`);
        return existingPack;
      }
    }
    return prepareOfflinePack(targetQuestion, { force: true });
  }

  async function getOrPrepareOfflinePack(targetQuestion = question) {
    const cached = await getOfflinePackRecord(targetQuestion.concept);
    if (cached?.files?.length && isOfflinePackCurrent(cached.meta)) {
      return cached;
    }
    return prepareOfflinePack(targetQuestion, { force: true });
  }

  function getPackFile(pack, fileId) {
    return pack?.files?.find((file) => file.id === fileId);
  }

  async function viewOfflinePackFile(fileId) {
    const pack = await getOrPrepareOfflinePack(question);
    const file = getPackFile(pack, fileId);
    if (!file) return;
    setOfflineViewer({ ...file, concept: pack.concept });
    setNcertStatus(`Viewing ${file.title} from IndexedDB. No internet needed.`);
  }

  async function downloadOfflinePackFile(fileId) {
    const pack = await getOrPrepareOfflinePack(question);
    const file = getPackFile(pack, fileId);
    if (!file) return;
    downloadPdfString(file.pdf, file.fileName);
    setNcertStatus(`${file.title} downloaded from the prepared offline pack.`);
  }

  async function downloadPreparedOfflinePack() {
    const pack = await getOrPrepareOfflinePack(question);
    const lines = pack.files.flatMap((file) => [
      "",
      `===== ${file.label.toUpperCase()} =====`,
      "",
      ...file.lines,
    ]);
    downloadTextPdf(`${pack.concept} Prepared Offline Pack`, `${pack.concept}-prepared-offline-pack`, lines);
    setNcertStatus(`${pack.concept} prepared offline pack downloaded.`);
  }

  async function viewOfflineMaterial(material) {
    await viewOfflinePackFile(material.id);
  }

  async function downloadOfflineMaterialFromPack(material) {
    await downloadOfflinePackFile(material.id);
  }

  async function clearCurrentOfflinePack() {
    if (!currentOfflinePack) {
      setNcertStatus("No offline pack has been prepared for this concept yet.");
      return;
    }
    if (!window.confirm(`Clear the local offline pack for ${question.concept}? This removes saved PDFs/resources from this browser only.`)) return;
    await deleteOfflinePackRecord(question.concept);
    setOfflinePacks((old) => {
      const next = { ...old };
      delete next[question.concept];
      return next;
    });
    if (offlineViewer?.concept === question.concept) setOfflineViewer(null);
    setNcertStatus(`${question.concept} offline pack cleared from this browser.`);
    refreshOfflineStorageInfo();
  }

  async function clearAllOfflinePacksFromBrowser() {
    if (!offlinePackList.length) {
      setNcertStatus("No prepared offline packs to clear.");
      return;
    }
    if (!window.confirm("Clear all offline packs from this browser? This removes local PDFs/resources but keeps the app code unchanged.")) return;
    await clearOfflinePackRecords();
    setOfflinePacks({});
    setOfflineViewer(null);
    setNcertStatus("All offline packs cleared from this browser.");
    refreshOfflineStorageInfo();
  }

  function selectConcept(concept) {
    const nextQuestion = questions.find((item) => item.concept === concept) || questions[0];
    resetPractice(nextQuestion);
  }

  function selectDifficulty(concept, difficulty) {
    const nextQuestion =
      questions.find((item) => item.concept === concept && item.difficulty === difficulty) ||
      questions.find((item) => item.concept === concept) ||
      question;
    resetPractice(nextQuestion);
  }

  function openVisualDemo(targetQuestion = question) {
    const visual = buildVisualExplanation(targetQuestion);
    setActiveVisual({
      ...visual,
      concept: targetQuestion.concept,
      difficulty: targetQuestion.difficulty,
      formula: targetQuestion.formula,
      story: conceptLibrary[targetQuestion.concept]?.story || "This concept becomes easier when you connect it to a daily-life example.",
    });
  }

  function saveOfflineLesson(targetQuestion = question, detection = latestConceptAttempt?.detection) {
    const lesson = makeOfflineLessonData(targetQuestion, detection);
    setSavedLessons((old) => [lesson, ...old.filter((item) => item.questionId !== targetQuestion.id)].slice(0, 8));
    setOfflineSaveFeedback(`${targetQuestion.concept} lesson saved for offline revision.`);
    grantGamificationReward({
      xp: XP_RULES.savedLesson,
      reason: "for saving an offline lesson",
      badgeIds: savedLessons.length + 1 >= 3 ? ["offline-collector"] : [],
      context: { savedLessonCount: Math.min(8, savedLessons.length + 1) },
    });
  }

  function viewSavedLesson(lesson) {
    const savedQuestion = questions.find((item) => item.id === lesson.questionId) || question;
    setQuestionId(savedQuestion.id);
    setActiveVisual({
      ...lesson.visual,
      concept: lesson.concept,
      difficulty: lesson.difficulty,
      formula: savedQuestion.formula,
      story: conceptLibrary[lesson.concept]?.story || lesson.suggestion,
    });
  }

  function addTask() {
    if (!taskForm.title.trim()) {
      setTaskFeedback("Add a task title first.");
      return;
    }
    const checklist = taskForm.checklistText
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((title) => ({ id: makeLocalId("check"), title, done: false }));

    setTasks((old) => [
      {
        ...taskForm,
        id: makeLocalId("task"),
        title: taskForm.title.trim(),
        progress: Number(taskForm.progress),
        estimate: Number(taskForm.estimate),
        actual: Number(taskForm.actual),
        checklist,
        createdAt: "local-demo",
      },
      ...old,
    ]);
    setTaskFeedback(`Task "${taskForm.title.trim()}" added to ${taskForm.status}.`);
    setTaskForm(defaultTaskForm);
  }

  function updateTask(taskId, updates) {
    const previousTask = tasks.find((task) => task.id === taskId);
    const startedTask = updates.status === "In Progress" && previousTask?.status !== "In Progress";
    const completedTask = updates.status === "Completed" && previousTask?.status !== "Completed";

    setTasks((old) =>
      old.map((task) => {
        if (task.id !== taskId) return task;
        const next = { ...task, ...updates };
        if (updates.status === "Completed") next.progress = 100;
        return next;
      })
    );
    setTaskFeedback("Task updated.");
    if (startedTask) {
      grantGamificationReward({
        xp: XP_RULES.taskStart,
        reason: "for starting a study task",
      });
    }
    if (completedTask) {
      grantGamificationReward({
        xp: XP_RULES.taskComplete,
        reason: "for completing a task",
        badgeIds: completedTaskCount + 1 >= 3 ? ["task-closer"] : [],
        context: { completedTaskCount: completedTaskCount + 1 },
      });
    }
  }

  function toggleChecklist(taskId, checklistId) {
    setTasks((old) =>
      old.map((task) => {
        if (task.id !== taskId) return task;
        const checklist = task.checklist.map((item) =>
          item.id === checklistId ? { ...item, done: !item.done } : item
        );
        const doneCount = checklist.filter((item) => item.done).length;
        const progress = checklist.length ? Math.round((doneCount / checklist.length) * 100) : task.progress;
        return { ...task, checklist, progress, status: progress === 100 ? "Completed" : task.status };
      })
    );
  }

  function deleteTask(taskId) {
    setTasks((old) => old.filter((task) => task.id !== taskId));
    setTaskFeedback("Task deleted.");
  }

  function addPlanItem(options = {}) {
    if (!planForm.topic.trim()) {
      setPlanFeedback("Enter a topic before adding it to the planner.");
      return;
    }
    const nextPlanItem = {
      ...planForm,
      id: makeLocalId("plan"),
      minutes: Math.max(1, Math.round(Number(planForm.minutes) || 25)),
    };
    setStudyPlan((old) => [nextPlanItem, ...old]);
    if (options.startNow) {
      startPlannedSession(nextPlanItem);
    } else {
      setPlanFeedback(`${nextPlanItem.subject} planned for ${nextPlanItem.day}.`);
    }
    setPlanForm({ day: "Mon", subject: "Math", topic: "", minutes: 45, mode: "Deep focus", energy: "Medium" });
  }

  function planForDay(day) {
    setPlanForm((old) => ({
      ...old,
      day,
      topic: old.topic || "Revise one weak concept",
      minutes: old.minutes || 45,
      mode: old.mode || "Revision",
      energy: old.energy || "Medium",
    }));
    setPlanFeedback(`Ready to plan a focused session for ${day}.`);
  }

  function startPlannedSession(item) {
    const plannedMode = getFocusModeFromPlan(item.mode);
    const plannedSeconds = getPlannedFocusSeconds(item.minutes, plannedMode);
    const plannedTopic = `${item.subject}: ${item.topic}`;
    setFocusTopic(plannedTopic);
    setFocusMode(plannedMode);
    setFocusSeconds(plannedSeconds);
    setFocusPlanSeconds(plannedSeconds);
    setFocusRunning(false);
    saveFocusSession(plannedTopic, plannedMode, plannedSeconds, plannedSeconds);
    setPlanFeedback(`Focus timer opened for ${item.topic} (${Math.round(plannedSeconds / 60)} min).`);
    setActiveProductivityNav("focus");
    setScreen("productivity");
  }

  function usePlannerPreset(mode, minutes, topic) {
    setPlanForm((old) => ({
      ...old,
      mode,
      minutes,
      topic: old.topic || topic,
    }));
    setPlanFeedback(`${mode} preset loaded.`);
  }

  function resetFocus(mode = focusMode, options = {}) {
    setFocusMode(mode);
    setFocusRunning(false);
    if (options.keepPlanned && focusPlanSeconds) {
      setFocusSeconds(focusPlanSeconds);
      saveFocusSession(focusTopic, mode, focusPlanSeconds, focusPlanSeconds);
      return;
    }
    const presetSeconds = getFocusPresetSeconds(mode);
    setFocusPlanSeconds(null);
    setFocusSeconds(presetSeconds);
    saveFocusSession(focusTopic, mode, presetSeconds, null);
  }

  function addVisualToMessage(index) {
    setChatMessages((old) =>
      old.map((message, messageIndex) =>
        messageIndex === index ? { ...message, visual: buildVisualExplanation(question) } : message
      )
    );
  }

  function addTutorCard(type) {
    const flashcards = makeFlashcards(question);
    const cards = {
      mindmap: {
        title: `${question.concept} Mind Map`,
        text: `Main idea -> Formula -> Real-life example -> Common mistake -> Practice`,
        points: ["Main idea", conceptLibrary[question.concept]?.formula || question.formula, conceptLibrary[question.concept]?.examples?.[0] || "Daily-life example", "Correct the common mistake", "Try one practice question"],
      },
      flashcards: {
        title: `${question.concept} Flashcards`,
        text: "Tap through these revision cards before practice.",
        points: flashcards.map((card) => `${card.front}: ${card.back}`),
      },
      quiz: {
        title: "Quick Quiz",
        text: makeQuizPrompt(question),
        points: ["Answer in one line", "Add confidence 1-5", "AI gives immediate feedback"],
      },
      audio: {
        title: "Audio Script",
        text: "Read this slowly like a local-language voice note.",
        points: [makeRemediation(question, profile).short, "Pause after every step", "Repeat the analogy once"],
      },
    };
    setChatMessages((old) => [...old, { sender: "ai", mode: "offline", text: cards[type].text, studyTool: cards[type] }]);
  }

  function startStudyRoom() {
    const evidence = makeInitialGroupEvidence(question, questionText, profile, teacher);
    setRoomStarted(true);
    setGroupFlowStep(0);
    setActiveSpeaker(0);
    setGroupMembers(groupRoleTemplates.map(makeGroupMember));
    setGroupDoubt(groupDoubt.trim() || evidence.doubt);
    setGroupEvidence(evidence);
    setGroupPrompt("Peer teacher explains first, AI checks only after.");
    setGroupLog([
      makeGroupEvent("system", `${roomCode} is live in ${groupMode} mode for ${groupSubject}. Duration: ${groupDuration}.`),
      makeGroupEvent("doubt", `Focus: ${question.concept}. First task: name the exact confusing step before anyone gives the answer.`),
    ]);
    grantGamificationReward({
      xp: XP_RULES.groupAction,
      reason: "for starting group study",
      context: { groupActionCount: groupActionCount + 1 },
    });
  }

  function pushGroupEvent(type, text) {
    setGroupLog((old) => [...old.slice(-9), makeGroupEvent(type, text)]);
  }

  function createFreshRoomCode() {
    const nextCode = makeRoomCode();
    setRoomCode(nextCode);
    setRoomStarted(false);
    setGroupFlowStep(0);
    setGroupEvidence({
      doubt: "",
      peerExplanation: "",
      misconceptionCheck: "",
      consensus: "Not voted yet",
      confidenceBefore: 2,
      confidenceAfter: 2,
      exitTicket: "",
    });
    setGroupLog([makeGroupEvent("system", `New Doubt Clinic code created: ${nextCode}. Start room when your group is ready.`)]);
  }

  function copyRoomCode() {
    navigator.clipboard?.writeText(roomCode);
    pushGroupEvent("system", `Room code ${roomCode} copied. Share it with your group members.`);
  }

  function rotateSpeaker() {
    if (!roomStarted) startStudyRoom();
    const nextSpeaker = (activeSpeaker + 1) % groupMembers.length;
    setActiveSpeaker(nextSpeaker);
    setGroupFlowStep((step) => Math.max(step, 1));
    const member = groupMembers[nextSpeaker];
    pushGroupEvent("turn", `${member.label} is now ${member.role}. Mission: ${member.mission}`);
    grantGamificationReward({
      xp: XP_RULES.groupAction,
      reason: "for rotating peer teaching",
      context: { groupActionCount: groupActionCount + 1 },
    });
  }

  function captureGroupDoubt() {
    if (!roomStarted) startStudyRoom();
    const doubt = groupDoubt.trim() || `We are stuck on ${question.concept}: ${questionText}`;
    setGroupFlowStep(0);
    setGroupEvidence((old) => ({ ...old, doubt }));
    pushGroupEvent("doubt", `Pinned doubt: ${doubt}`);
  }

  function assignGroupRoles() {
    if (!roomStarted) startStudyRoom();
    setGroupFlowStep(1);
    setGroupMembers(groupRoleTemplates.map(makeGroupMember));
    pushGroupEvent("roles", "Roles assigned: Doubt Owner, Peer Teacher, Misconception Checker, and Evidence Recorder. Every member must produce one piece of evidence.");
  }

  function peerTeachRound() {
    if (!roomStarted) startStudyRoom();
    const conceptData = conceptLibrary[question.concept] || {};
    const explanation = `${groupMembers[1]?.label || "Peer Teacher"} explains: ${conceptData.analogy || remediation.analogy} Rule to test: ${conceptData.formula || question.formula}.`;
    setGroupFlowStep(2);
    setActiveSpeaker(1);
    setGroupEvidence((old) => ({ ...old, peerExplanation: explanation }));
    pushGroupEvent("peer", explanation);
    grantGamificationReward({
      xp: XP_RULES.groupAction,
      reason: "for peer teaching",
      context: { groupActionCount: groupActionCount + 1 },
    });
  }

  function runAiFacilitator() {
    if (!roomStarted) startStudyRoom();
    const check = `${result?.detection?.type || profile.recurringErrorType || "Likely misconception"}: ${result?.detection?.reason || remediation.short}`;
    setGroupFlowStep(3);
    setActiveSpeaker(2);
    setGroupEvidence((old) => ({ ...old, misconceptionCheck: check }));
    pushGroupEvent("ai", `AI misconception check: ${check}`);
    grantGamificationReward({
      xp: XP_RULES.groupAction,
      reason: "for using the AI facilitator",
      context: { groupActionCount: groupActionCount + 1 },
    });
  }

  function launchGroupQuiz() {
    if (!roomStarted) startStudyRoom();
    setGroupFlowStep(4);
    setGroupEvidence((old) => ({
      ...old,
      consensus: "Group vote running: each learner answers privately, then explains one reason.",
      confidenceAfter: Math.max(Number(old.confidenceAfter || 2), Number(old.confidenceBefore || 2) + 1),
    }));
    pushGroupEvent("quiz", `Consensus check: ${makeQuizPrompt(question)} Everyone answers once before discussion. Recorder notes which reason convinced the group.`);
    grantGamificationReward({
      xp: XP_RULES.groupAction,
      reason: "for launching a group quiz",
      context: { groupActionCount: groupActionCount + 1 },
    });
  }

  function summarizeGroupStudy() {
    if (!roomStarted) startStudyRoom();
    setGroupFlowStep(5);
    const exitTicket =
      `Exit ticket: Doubt - ${groupEvidence.doubt || groupDoubt || questionText}. ` +
      `Correct rule - ${conceptLibrary[question.concept]?.formula || question.formula}. ` +
      `Next task - ${nextAdaptiveQuestion.concept} ${displayDifficulty(nextAdaptiveQuestion.difficulty)} practice.`;
    setGroupEvidence((old) => ({
      ...old,
      consensus: `Agreed method: ${conceptLibrary[question.concept]?.formula || question.formula}`,
      exitTicket,
      confidenceAfter: Math.max(Number(old.confidenceAfter || 2), 4),
    }));
    pushGroupEvent(
      "summary",
      `${exitTicket} Teacher signal: ${teacher.topType !== "None" ? teacher.topType : profile.recurringErrorType}.`
    );
    grantGamificationReward({
      xp: XP_RULES.groupAction,
      reason: "for summarizing group study",
      badgeIds: groupActionCount + 1 >= 3 ? ["group-captain"] : [],
      context: { groupActionCount: groupActionCount + 1 },
    });
  }

  function endStudyRoom() {
    setRoomStarted(false);
    setGroupFlowStep(0);
    pushGroupEvent("system", `Room ${roomCode} paused. Exit ticket and evidence stay here for teacher review or later sync.`);
  }

  async function handleOnlineAuth() {
    if (!online) {
      alert("Please connect to the internet to log in. Offline Mode is available inside ShikshaSetu after entry.");
      return;
    }
    const rollNo = normalizeRollNo(loginRollNo);
    if (!rollNo || !loginEmail.trim() || !loginPassword.trim()) {
      alert("Please enter roll no, email, and password.");
      return;
    }

    try {
      setAuthLoading(true);
      const userCredential =
        authMode === "signup"
          ? await createUserWithEmailAndPassword(auth, loginEmail.trim(), loginPassword)
          : await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
      const user = userCredential.user;
      const onlineStudent = {
        id: makeRollStudentId("online", rollNo, loginClass),
        authUid: user.uid,
        rollNo,
        name: `Roll ${rollNo}`,
        email: user.email,
        className: loginClass,
        language,
        loginType: "online",
      };
      localStorage.setItem("gapbridge_student", JSON.stringify(onlineStudent));
      setStudent(onlineStudent);
    } catch (error) {
      alert(error.message);
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    const activeStudentId = student?.id;
    if (activeStudentId) {
      const hasCameraPackets = responses.some((item) => item.student_id === activeStudentId && item.cameraCheckIn);
      if (hasCameraPackets && window.confirm("Remove this student's saved camera snapshots before logout?")) {
        await clearCameraEvidenceFromResponses((item) => item.student_id === activeStudentId);
        await refreshResponses();
      }
    }
    stopCameraCheckIn();
    setCameraCheckIn(makeCameraCheckIn());
    setCameraProofOpen(false);
    setCameraStatus("");
    localStorage.removeItem("gapbridge_student");
    if (student?.loginType === "online") {
      try {
        await signOut(auth);
      } catch (error) {
        console.log(error);
      }
    }
    setStudent(null);
    setLoginRollNo("");
    setLoginClass("Class 10");
    setLoginEmail("");
    setLoginPassword("");
    setScreen("student");
  }

  async function clearTeacherCameraPackets() {
    if (!window.confirm("Clear saved camera snapshots from the visible teacher review packets? Learning attempts will remain.")) return;
    await clearCameraEvidenceFromResponses((item) => visibleTeacherResponses.some((visible) => visible.id === item.id));
    await refreshResponses();
    setCameraStatus("");
  }

  async function submitAnswer() {
    const timeTaken = selectedOption ? 6 : Math.max(5, Math.min(60, cleanAnswer(answer).length + 3));
    const finalAnswer = selectedOption || answer;
    const explanationEvaluation = explainBack.trim() ? evaluateExplainBack(explainBack, question, language) : null;
    const detection = detectMisconception(question, finalAnswer, Number(confidence), timeTaken);
    if (explanationEvaluation) {
      setExplainResult(explanationEvaluation);
    }
    const response = {
      id: makeLocalId("attempt"),
      student_id: student?.id || makeRollStudentId("offline", "DEMO-108", "Class 10"),
      rollNo: getStudentRollNo(student),
      studentName: getStudentLabel(student),
      className: student?.className || "Class 10",
      loginType: student?.loginType || "offline",
      language,
      concept: question.concept,
      difficulty: question.difficulty,
      question: questionText,
      answer: finalAnswer,
      correctAnswer: question.correctAnswer,
      correctMethod: question.formula,
      confidence: Number(confidence),
      timeTaken,
      isCorrect: isCorrectAnswer(question, finalAnswer),
      detection,
      explainBackText: explainBack,
      explainBackQuality: explanationEvaluation?.quality || "",
      explainBackLanguageConfusion: Boolean(explanationEvaluation?.languageConfusion),
      cameraCheckIn: cameraCheckIn.evidence || cameraCheckIn.teacherQuestion
        ? {
            ...cameraCheckIn,
            concept: question.concept,
            question: questionText,
            confidence: Number(confidence),
          }
        : null,
      cognitiveProfile: profile,
      synced: false,
      createdAt: "Saved locally",
      isoTime: String(attemptSequence),
      sequence: attemptSequence,
    };

    await saveResponse(response);
    await refreshResponses();
    setResult(response);
    setScreen("feedback");
    const previousConceptRun = gamification.conceptRuns?.[question.concept];
    const recoveredConcept = response.isCorrect && previousConceptRun?.lastCorrect === false;
    const attemptXp =
      XP_RULES.answerAttempt +
      (response.isCorrect ? XP_RULES.correctAnswer : 0) +
      (response.difficulty === "Hard" ? XP_RULES.hardBonus : 0) +
      (recoveredConcept ? XP_RULES.recovery : 0);
    grantGamificationReward({
      xp: attemptXp,
      reason: response.isCorrect ? "for a correct diagnosis answer" : "for practicing honestly",
      concept: question.concept,
      isCorrect: response.isCorrect,
      context: { totalAttempts: ownResponses.length + 1 },
    });
    setChatMessages((old) => [
      ...old,
      {
        sender: "ai",
        mode: "offline",
        text: `Offline AI Mode\nDetected: ${detection.type}\nReason: ${detection.reason}\nAsk "why am I wrong" or "explain with analogy".`,
      },
    ]);
  }

  async function submitExplainBack() {
    const evaluation = evaluateExplainBack(explainBack, question, language);
    setExplainResult(evaluation);

    if (result) {
      const updatedResponse = {
        ...result,
        explainBackText: explainBack,
        explainBackQuality: evaluation.quality,
        explainBackLanguageConfusion: evaluation.languageConfusion,
        synced: false,
      };
      await saveResponse(updatedResponse);
      setResult(updatedResponse);
      await refreshResponses();
    }

    if (evaluation.weak) {
      setMasteryRound((round) => round + 1);
    } else {
      grantGamificationReward({
        xp: XP_RULES.explainBack,
        reason: "for completing explain-back mastery",
      });
    }
  }

  async function syncOfflineData() {
    setSyncStatus("Checking IndexedDB for offline attempts and learning profile...");
    const data = await getResponses();
    const unsynced = data.filter((item) => !item.synced);
    const profileToSync = buildCognitiveProfile(data, student);

    if (!unsynced.length) {
      setSyncStatus("Everything is already synced. Teacher dashboard has the latest available learning data.");
    }

    for (const item of unsynced) {
      try {
        setSyncStatus(`Syncing ${unsynced.length} offline attempt${unsynced.length === 1 ? "" : "s"} to the backend...`);
        const response = await fetch(`${API_URL}/responses`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            student_id: item.student_id,
            student_name: item.rollNo ? `Roll No ${item.rollNo}` : item.studentName,
            class_name: item.className,
            login_type: item.loginType,
            language: item.language,
            concept: item.concept,
            difficulty: item.difficulty,
            question: item.question,
            student_answer: item.answer,
            correct_answer: item.correctAnswer,
            correct_method: item.correctMethod,
            confidence_level: Number(item.confidence),
            detected_error_type: item.detection.type,
            severity: item.detection.severity,
            reason: item.detection.reason,
            divergence: item.detection.divergence,
            explain_back_text: item.explainBackText,
            explain_back_quality: item.explainBackQuality,
            language_confusion: item.explainBackLanguageConfusion,
            cognitive_profile: profileToSync,
          }),
        });
        if (!response.ok) throw new Error("Sync failed");
        await saveResponse({ ...item, synced: true });
    } catch {
      setSyncStatus("Backend is unavailable. Offline data is still safe in IndexedDB and can be synced later.");
      return;
      }
    }

    try {
      await fetch(`${API_URL}/profiles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileToSync),
      });
    } catch (error) {
      console.log("Profile sync skipped", error);
    }

    await refreshResponses();
    setSyncStatus(`Sync completed. ${unsynced.length} attempt${unsynced.length === 1 ? "" : "s"} and the current Learning DNA profile are ready for teacher review.`);
  }

  async function runAssistantTurn(userText, options = {}) {
    const cleanText = userText.trim();
    if (!cleanText || assistantLoading) return;

    setChatMessages((old) => [...old, { sender: "student", text: cleanText, inputMode: options.voice ? "voice" : "text" }]);
    setAssistantLoading(true);

    let reply = getOfflineAssistantReply(cleanText, question, result, profile);
    let mode = "offline";

    if (student?.loginType === "online" && online) {
      try {
        const response = await fetch(`${API_URL}/ai/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: cleanText,
            language,
            student,
            current_concept: question.concept,
            current_question: questionText,
            latest_mistake: result?.detection || null,
            cognitive_profile: profile,
            offline_fallback: reply,
          }),
        });
        if (!response.ok) throw new Error("AI backend failed");
        const data = await response.json();
        reply = data.reply || reply;
        mode = data.mode || "online";
      } catch {
        reply = `Online AI failed, using offline fallback.\n\n${reply}`;
      }
    }

    setChatMessages((old) => [...old, { sender: "ai", mode, text: reply }]);
    setAssistantLoading(false);
    if (options.speak) {
      speakTutorText(reply.replace(/\n+/g, ". "), "Tutor voice answered your spoken doubt.");
    }
  }

  async function sendAssistantMessage() {
    const userText = chatInput.trim();
    if (!userText || assistantLoading) return;

    setChatInput("");
    await runAssistantTurn(userText);
  }

  if (!student) {
    return (
      <div className="login-page">
        <section className="login-card login-shell">
          <div className="login-showcase">
            <div className="login-identity">
              <div className="login-logo terminal-logo">
                <img className="site-logo-img" src="/gapbridge-ai-logo.jpeg" alt="ShikshaSetu logo" />
              </div>
              <span className="terminal-kicker login-brand-name">ShikshaSetu</span>
            </div>
            <h1>You don't have to be great to start, but you have to start to be great.</h1>
            <p className="login-value-copy">
              Practice questions, find mistakes, learn visually, and keep studying with saved offline packs.
            </p>
            <div className="login-mission-quotes" aria-label="ShikshaSetu learning quote">
              <blockquote>"Education is not the learning of facts, but the training of the mind to think."<br />— Albert Einstein</blockquote>
            </div>
            <div className="feature-row terminal-feature-row">
              <span><Activity size={15} /> Misconception scan</span>
              <span><Bot size={15} /> Visual AI tutor</span>
              <span><ShieldCheck size={15} /> Offline recovery</span>
            </div>
            <p className="login-offline-note"><ShieldCheck size={15} /> Offline packs stay saved in this browser after preparation.</p>
          </div>
          <div className="login-access">
            <div className="access-head">
              <div>
                <span className="terminal-kicker">Welcome back</span>
                <h2>Student Login</h2>
              </div>
              <span className={online ? "access-status online" : "access-status offline"}>{online ? "Online" : "Offline"}</span>
            </div>

          <div className="segmented access-tabs compact-tabs">
            <button className={authMode === "login" ? "active" : ""} onClick={() => setAuthMode("login")}>
              Login
            </button>
            <button className={authMode === "signup" ? "active" : ""} onClick={() => setAuthMode("signup")}>
              Signup
            </button>
          </div>
          <input value={loginRollNo} onChange={(event) => setLoginRollNo(event.target.value)} placeholder="Roll number" />
          <div className="fixed-class-field" aria-label="Class 10 fixed login class">
            <span>Class</span>
            <strong>{loginClass}</strong>
          </div>
          <input value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} placeholder="Email" />
          <input type="password" value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} placeholder="Password" />
          <button className="magenta-cta" onClick={handleOnlineAuth} disabled={authLoading}>
            {authLoading ? "Please wait..." : authMode === "signup" ? "Create Account" : "Login"}
          </button>
          <p className="small">Login once, then use Offline Mode inside ShikshaSetu for saved lessons and resources.</p>
          </div>
        </section>
      </div>
    );
  }

  const activePageTitle =
    screen === "assistant"
      ? "AI Tutor Chatbot"
      : screen === "productivity"
        ? activeProductivityNav === "focus" ? "Pomodoro Timer" : activeProductivityNav === "tasks" ? "Task Tracker" : "Study Planner"
        : screen === "group"
          ? "Group Study Room"
          : screen === "myProgress"
            ? "My Progress"
            : screen === "teacher"
              ? "Analytics"
              : screen === "feedback"
                ? "Misconception / Gap Detection"
                : activeStudentNav === "learning"
                  ? "Learning Lab"
                  : activeStudentNav === "offline"
                    ? "Offline Mode"
                    : activeStudentNav === "resources" ? "Resources" : "Dashboard";
  const activePageSubtitle =
    screen === "assistant"
      ? "Ask anything. Get clarity. Grow better."
      : screen === "productivity"
        ? activeProductivityNav === "focus" ? "Start focused study blocks with a clean timer." : activeProductivityNav === "tasks" ? "Track, prioritize, and complete your study work." : "Plan your day in simple or advanced mode."
        : screen === "group"
          ? "Learn together. Grow together."
          : screen === "myProgress"
            ? "XP, goals, badges, leaderboard, and your learning pattern in one simple place."
            : screen === "teacher"
              ? "Deeper review for teacher/class patterns, misconceptions, productivity, and Learning DNA."
              : screen === "feedback"
                ? "We do not just check answers. We understand your thinking."
                : activeStudentNav === "learning"
                  ? "Practice, diagnose gaps, and recover with guided tools."
                  : activeStudentNav === "offline"
                    ? "Learn anytime, anywhere. No internet required."
                    : activeStudentNav === "resources" ? "Your all-in-one learning library." : "Good morning. Let us continue your learning journey.";
  const resourceModeOffline = activeStudentNav === "offline" || offlineModeActive;

  return (
    <div className="app">
      <aside className="app-sidebar" aria-label="Primary navigation">
        <div className="brand">
          <div className="brand-mark">
            <img className="site-logo-img" src="/gapbridge-ai-logo.jpeg" alt="ShikshaSetu logo" />
          </div>
          <div>
            <h1>ShikshaSetu</h1>
            <p>Comprehension-First Learning System</p>
          </div>
        </div>

        <nav className="tabs">
          <button className={screen === "student" && activeStudentNav === "dashboard" ? "tab-active" : ""} onClick={() => { setActiveStudentNav("dashboard"); setScreen("student"); }}><LayoutDashboard size={16} /> Dashboard</button>
          <button className={screen === "feedback" || (screen === "student" && activeStudentNav === "learning") ? "tab-active" : ""} onClick={() => { setActiveStudentNav("learning"); setScreen("student"); }}><Target size={16} /> Learning Lab</button>
          <button className={screen === "assistant" ? "tab-active" : ""} onClick={() => setScreen("assistant")}><Bot size={16} /> AI Tutor Chatbot</button>
          <button className={screen === "productivity" && activeProductivityNav === "planner" ? "tab-active" : ""} onClick={() => { setActiveProductivityNav("planner"); setScreen("productivity"); }}><CalendarDays size={16} /> Study Planner</button>
          <button className={screen === "productivity" && activeProductivityNav === "tasks" ? "tab-active" : ""} onClick={() => { setActiveProductivityNav("tasks"); setTaskFilter("Pending"); setScreen("productivity"); }}><CheckSquare size={16} /> Task Tracker</button>
          <button className={screen === "productivity" && activeProductivityNav === "focus" ? "tab-active" : ""} onClick={() => { setActiveProductivityNav("focus"); setScreen("productivity"); }}><TimerReset size={16} /> Pomodoro Timer</button>
          <button className={screen === "group" ? "tab-active" : ""} onClick={() => setScreen("group")}><Users size={16} /> Group Study</button>
          <button className={screen === "student" && activeStudentNav === "offline" ? "tab-active" : ""} onClick={() => { setActiveStudentNav("offline"); setScreen("student"); }}><WifiOff size={16} /> Offline Mode</button>
          <button className={screen === "student" && activeStudentNav === "resources" ? "tab-active" : ""} onClick={() => { setActiveStudentNav("resources"); setScreen("student"); }}><BookOpen size={16} /> Resources</button>
          <button className={screen === "myProgress" ? "tab-active" : ""} onClick={() => setScreen("myProgress")}><Trophy size={16} /> My Progress</button>
          <button className={screen === "teacher" ? "tab-active" : ""} onClick={() => setScreen("teacher")}><BarChart3 size={16} /> Analytics</button>
          <button className="sync-tab" onClick={syncOfflineData}><Zap size={16} /> Sync</button>
        </nav>

        <div className="sidebar-card">
          <span>You're doing great</span>
          <strong>{learningEvidenceReady ? `${profile.conceptClarity}% clarity` : learningPendingLabel}</strong>
          <p>{learningEvidenceReady ? `${profile.retentionPattern.status} retention` : "Learning pattern starts after 3 attempts"} with {aiModeLabel} support.</p>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="page-heading">
            <h1>{activePageTitle}</h1>
            <p>{activePageSubtitle}</p>
          </div>

          <div className="right-actions">
            <span className="student-chip">{getStudentLabel(student)} ({student.loginType})</span>
            <select value={language} onChange={(event) => setLanguage(event.target.value)} aria-label="Language">
              {languageOptions.map((item) => <option value={item.code} key={item.code}>{item.label}</option>)}
            </select>
            <div className="status">{learningModeOnline ? <Wifi size={18} /> : <WifiOff size={18} />}{learningModeOnline ? "Online" : "Offline"}</div>
            <button className="danger" onClick={handleLogout}><LogOut size={16} /> Logout</button>
          </div>
        </header>

      {!(screen === "productivity" && activeProductivityNav === "focus") &&
        !(screen === "student" && activeStudentNav === "dashboard") &&
        screen !== "myProgress" && (
      <section className="command-strip">
        <div className={`metric-card ${learningEvidenceReady ? "" : "metric-pending"}`}>
          <span>Concept clarity</span>
          <strong>{conceptClarityLabel}</strong>
        </div>
        <div className={`metric-card ${learningEvidenceReady ? "" : "metric-pending"}`}>
          <span>Retention</span>
          <strong>{retentionLabel}</strong>
        </div>
        <div className={`metric-card ${learningEvidenceReady ? "" : "metric-pending"}`}>
          <span>Learning style</span>
          <strong>{learningStyleLabel}</strong>
        </div>
        <div className="metric-card">
          <span>AI safety</span>
          <strong>{aiModeLabel}</strong>
        </div>
      </section>
      )}

      {screen === "student" && activeStudentNav === "dashboard" && (
        <main className="dashboard-grid">
          <section className="dashboard-focus-card full-width quick-dashboard-hero">
            <div>
              <span className="eyebrow">Continue learning</span>
              <h2>{question.concept}</h2>
              <p>Today: {todayLabel}. Current concept: {question.concept}. Last studied: {lastStudiedLabel}.</p>
            </div>
            <div className="dashboard-focus-actions">
              <button className="primary-action" onClick={() => { setActiveStudentNav("learning"); setScreen("student"); }}>
                <PlayCircle size={16} /> Start practice
              </button>
            </div>
          </section>

          <section className="panel dashboard-summary-card quick-overview-card">
            <div className="section-title">
              <div>
                <span className="eyebrow">Offline status</span>
                <h2><WifiOff size={20} /> Offline Ready</h2>
              </div>
            </div>
            <p>{class10OfflineReadyLabel}</p>
            <small>Works without internet after preparation. Resources are saved in this browser with IndexedDB offline cache.</small>
            <button onClick={() => { setActiveStudentNav("offline"); setScreen("student"); }}>
              <ShieldCheck size={16} /> Open Offline Mode
            </button>
          </section>

          <section className="panel dashboard-summary-card quick-overview-card">
            <div className="section-title">
              <div>
                <span className="eyebrow">My Progress</span>
                <h2><Trophy size={20} /> Small summary</h2>
              </div>
            </div>
            <div className="dashboard-mini-list">
              <article>
                <span>XP today</span>
                <strong>{todayXp}</strong>
              </article>
              <article>
                <span>Daily goal</span>
                <strong>{todayXp}/{Number(gamification.dailyGoal || 100)}</strong>
              </article>
              <article>
                <span>Attempts</span>
                <strong>{ownResponses.length}</strong>
              </article>
            </div>
            <button onClick={() => setScreen("myProgress")}><Trophy size={16} /> Open My Progress</button>
          </section>
        </main>
      )}

      {screen === "student" && activeStudentNav !== "dashboard" && (
        <main className={`student-layout ${activeStudentNav === "learning" ? "learning-lab-layout" : ""}`}>
          {activeStudentNav === "learning" ? (
          <section className="panel learning-course-panel full-width">
            <div className="section-title">
              <div>
                <span className="eyebrow">Today: {todayLabel}</span>
                <h2><BookOpen size={20} /> Choose your course</h2>
              </div>
              <span className="mini-status">{class10BankLabel}</span>
            </div>
            <p className="small">Last studied: {lastStudiedLabel}</p>
            <div className="course-card-row">
              {learningSubjects.map((subject) => (
                <button
                  className={activeLearningSubject.id === subject.id ? "active" : ""}
                  key={subject.id}
                  onClick={() => selectConcept(subject.topics[0])}
                >
                  <span>{subject.label}</span>
                  <b>{subject.topics.length} topics</b>
                </button>
              ))}
            </div>
            <div className="topic-chip-grid learning-topic-row">
              {activeSubjectTopics.map((topic) => (
                <button
                  className={question.concept === topic ? "active" : ""}
                  key={topic}
                  onClick={() => selectConcept(topic)}
                >
                  {topic}
                </button>
              ))}
            </div>
          </section>
          ) : (
          <section className="practice-hero">
            <div className="hero-copy">
              <span className="eyebrow">Adaptive practice lab</span>
              <h2>{question.concept}</h2>
              <p>{questionText}</p>
              <div className="hero-tags hero-actions">
                {difficultyOrder.map((difficulty) => (
                  <button
                    className={`pill difficulty-action ${question.difficulty === difficulty ? "active-difficulty" : difficulty.toLowerCase()}`}
                    key={difficulty}
                    onClick={() => selectDifficulty(question.concept, difficulty)}
                    disabled={!currentConceptQuestions.some((item) => item.difficulty === difficulty)}
                  >
                    <Gauge size={14} /> {displayDifficulty(difficulty)}
                  </button>
                ))}
                <button className="pill visual-target-action" onClick={() => openVisualDemo(question)}>
                  <Target size={14} /> AR / Visual Target
                </button>
                <button className="pill offline-save-action" onClick={() => saveOfflineLesson(question, latestConceptAttempt?.detection)}>
                  <ShieldCheck size={14} /> Save Offline
                </button>
              </div>
              {offlineSaveFeedback && <p className="hero-feedback">{offlineSaveFeedback}</p>}
            <div className="concept-picker subject-concept-picker">
              <label>Subject</label>
              <div className="subject-switcher">
                {learningSubjects.map((subject) => (
                  <button
                    className={activeLearningSubject.id === subject.id ? "active" : ""}
                    key={subject.id}
                    onClick={() => selectConcept(subject.topics[0])}
                  >
                    {subject.label}
                  </button>
                ))}
              </div>
              <label>Sub topic</label>
              <div className="topic-chip-grid">
                {activeSubjectTopics.map((topic) => (
                  <button
                    className={question.concept === topic ? "active" : ""}
                    key={topic}
                    onClick={() => selectConcept(topic)}
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </div>
          </div>
            <div className="formula-tile">
              <span>Correct method</span>
              <strong>{question.formula}</strong>
            </div>
          </section>
          )}

          {activeStudentNav === "learning" && (
          <section className="panel learning-ncert-panel full-width">
            <div className="section-title">
              <div>
                <span className="eyebrow">Step 1: Read NCERT</span>
                <h2><BookOpen size={20} /> NCERT reference first</h2>
              </div>
              <span className="mini-status">Read before answering</span>
            </div>
            <div className="ncert-ai-layout">
              <div className="learning-ncert-card">
                <div>
                  <span>{currentNcertBook.sourceLabel}</span>
                  <b>{currentNcertBook.title}</b>
                  <p>{currentNcertBook.className} | {currentNcertBook.chapter}. Refer the book, then answer the question in your own words.</p>
                </div>
                <div className="learning-ncert-actions">
                  <button onClick={openNcertBook}><BookOpen size={16} /> Open NCERT Drive</button>
                  <button className="voice-demo-btn" onClick={attachNcertDriveLink}><Plus size={16} /> Attach Drive</button>
                </div>
              </div>
              <div className="online-ai-question-card">
                <div className="interaction-card-title">
                  <Bot size={18} />
                  <span>Grok online question generator</span>
                </div>
                <p>Use this only when internet is available. The normal practice question and offline packs still work without it.</p>
                <button onClick={generateOnlinePracticeQuestions} disabled={onlineQuestionLoading || !online}>
                  <Sparkles size={16} /> {onlineQuestionLoading ? "Generating..." : "Generate from NCERT topic"}
                </button>
                {onlineQuestionStatus && <p className="online-ai-status">{onlineQuestionStatus}</p>}
                {onlineQuestionNote && <small>{onlineQuestionNote}</small>}
              </div>
            </div>
            {onlineQuestions.length > 0 && (
              <div className="online-question-list">
                {onlineQuestions.map((item, index) => (
                  <article key={`${item.question}-${index}`}>
                    <span>AI Question {index + 1}</span>
                    <b>{item.question}</b>
                    {item.hint && <small>Hint: {item.hint}</small>}
                    <div className="online-question-options">
                      {(item.options || []).map((option) => (
                        <em key={option}>{option}</em>
                      ))}
                    </div>
                    <details>
                      <summary>Check answer</summary>
                      <small>{item.answer}</small>
                    </details>
                  </article>
                ))}
              </div>
            )}
            <div className="learning-flow-steps" aria-label="Learning Lab practice order">
              <span><BookOpen size={15} /> 1. Read NCERT</span>
              <span><CheckSquare size={15} /> 2. Try question</span>
              <span><Brain size={15} /> 3. Explain thinking</span>
              <span><Activity size={15} /> 4. Run diagnosis</span>
            </div>
            {ncertStatus && <p className="success ncert-status"><BookOpen size={16} /> {ncertStatus}</p>}
          </section>
          )}

          {activeStudentNav === "resources" && (
          <section className="panel visual-preview-panel full-width">
            <div className="section-title">
              <div>
                <span className="eyebrow">AI visual explanation</span>
                <h2><Sparkles size={20} /> Image + story learning board</h2>
              </div>
              <button onClick={() => openVisualDemo(question)}><Target size={16} /> Open large visual</button>
            </div>
            <p className="small">Generated for the current question so the concept is explained with a picture-like board, story, formula, and quick reference.</p>
            <div className="inline-visual-preview">
              <VisualInfographic visual={currentVisual} />
            </div>
          </section>
          )}

          {(activeStudentNav === "resources" || activeStudentNav === "offline") && (
          <section className="panel resource-pack-panel full-width">
            <div className="section-title">
              <div>
                <span className="eyebrow">{resourceModeOffline ? "Offline materials active" : "Video + offline revision"}</span>
                <h2><BookOpen size={20} /> {question.concept} Resource Pack</h2>
              </div>
              {resourceModeOffline ? (
                <div className="offline-pack-actions">
                  <button className="primary-action" onClick={() => prepareOfflinePack(question)}>
                    <ShieldCheck size={16} /> {currentOfflinePack ? "Use Saved Pack" : "Prepare Offline Pack"}
                  </button>
                  <button className="voice-demo-btn" onClick={() => updateOfflinePack(question)}>
                    <RotateCcw size={16} /> Update if needed
                  </button>
                  <button className="voice-demo-btn" onClick={() => setOfflineManagerOpen((open) => !open)}>
                    <Gauge size={16} /> Manage storage
                  </button>
                  <button className="voice-demo-btn" onClick={prepareAllClass10OfflinePacks} disabled={bulkOfflinePreparing}>
                    <ShieldCheck size={16} /> {bulkOfflinePreparing ? "Preparing all..." : "Prepare All Class 10"}
                  </button>
                </div>
              ) : (
                <button onClick={() => downloadConceptPdf(question.concept)}><FileDown size={16} /> Download PDF</button>
              )}
            </div>
            {resourceModeOffline ? (
              <div className="offline-mode-banner">
                <div>
                  <span><ShieldCheck size={16} /> Saved in this browser</span>
                  <h3>Works without internet after preparation</h3>
                  <p>{class10OfflineReadyLabel}. NCERT local PDFs, visual boards, memory maps, worksheets, lesson cards, and revision sheets are kept in the IndexedDB offline cache for this browser.</p>
                  <div className="offline-cache-meta">
                    <small>Last prepared: {currentPackDateLabel}</small>
                    <small>Current topic files: {currentOfflinePack?.fileCount || 0}</small>
                    <small>All Class 10 saved: {class10PreparedPackCount}/{class10OfflineConceptTotal} concepts</small>
                    <small>Total saved resources: {class10PreparedFileCount || offlinePackFileCount} ({formatStorageSize(offlineStorageInfo.indexedBytes || offlinePackBytes)})</small>
                  </div>
                </div>
                <div className="offline-banner-actions">
                  <div className="offline-all-pack-summary">
                    <span>IndexedDB offline cache</span>
                    <strong>{bulkOfflineStatus || class10OfflineReadyLabel}</strong>
                  </div>
                  <button onClick={prepareAllClass10OfflinePacks} disabled={bulkOfflinePreparing}>
                    <ShieldCheck size={16} /> {bulkOfflinePreparing ? "Preparing..." : allClass10OfflineReady ? "Check all packs" : "Prepare all Class 10"}
                  </button>
                  <button onClick={() => prepareOfflinePack(question)}>
                    <ShieldCheck size={16} /> {currentOfflinePack ? "Check saved pack" : "Prepare pack"}
                  </button>
                  <button onClick={() => updateOfflinePack(question)}>
                    <RotateCcw size={16} /> Update only if changed
                  </button>
                </div>
              </div>
            ) : (
              <p className="small">{currentResources.goal}</p>
            )}
            {resourceModeOffline && offlineManagerOpen && (
              <div className="offline-manager-panel">
                <div className="section-title">
                  <div>
                    <span className="eyebrow">Saved in this browser</span>
                    <h2><Gauge size={20} /> IndexedDB Offline Cache</h2>
                  </div>
                  <button className="voice-demo-btn" onClick={refreshOfflineStorageInfo}>Refresh size</button>
                </div>
                <div className="offline-storage-grid">
                  <article className={allClass10OfflineReady ? "offline-full-ready" : ""}>
                    <span>Class 10 offline</span>
                    <strong>{class10PreparedPackCount}/{class10OfflineConceptTotal}</strong>
                    <small>{allClass10OfflineReady ? "All concepts ready" : "Maths + Science concepts saved"}</small>
                  </article>
                  <article>
                    <span>Prepared packs</span>
                    <strong>{offlinePackList.length}</strong>
                    <small>{offlinePackList.length ? "Ready on this browser" : "No packs saved yet"}</small>
                  </article>
                  <article>
                    <span>IndexedDB resources</span>
                    <strong>{formatStorageSize(offlineStorageInfo.indexedBytes || offlinePackBytes)}</strong>
                    <small>PDFs, visual boards, worksheets, maps</small>
                  </article>
                  <article>
                    <span>Browser storage used</span>
                    <strong>{formatStorageSize(offlineStorageInfo.browserUsage || 0)}</strong>
                    <small>{offlineStorageInfo.browserQuota ? `${formatStorageSize(offlineStorageInfo.browserQuota)} available quota` : "Quota unavailable"}</small>
                  </article>
                </div>
                {bulkOfflineStatus && <p className="success offline-bulk-status"><ShieldCheck size={16} /> {bulkOfflineStatus}</p>}
                <div className="offline-pack-list">
                  {offlinePackList.length ? offlinePackList.map((pack) => (
                    <article key={pack.concept}>
                      <div>
                        <span>{isOfflinePackCurrent(pack) ? "Current" : "Update needed"}</span>
                        <b>{pack.concept}</b>
                        <small>{pack.fileCount || 0} files - {formatStorageSize(pack.sizeBytes || 0)} - {formatCacheDate(pack.updatedAt)}</small>
                      </div>
                    </article>
                  )) : (
                    <p className="small">Click Prepare Offline Pack once to cache resources here.</p>
                  )}
                </div>
                <div className="offline-manager-actions">
                  <button className="voice-demo-btn" onClick={prepareAllClass10OfflinePacks} disabled={bulkOfflinePreparing}>
                    <ShieldCheck size={16} /> {bulkOfflinePreparing ? "Preparing all..." : "Prepare all Class 10 packs"}
                  </button>
                  <button className="voice-demo-btn" onClick={clearCurrentOfflinePack}>
                    <Trash2 size={16} /> Clear current pack
                  </button>
                  <button className="voice-demo-btn" onClick={clearAllOfflinePacksFromBrowser}>
                    <Trash2 size={16} /> Clear all packs
                  </button>
                </div>
              </div>
            )}
            <div className="resource-pack-grid">
              {resourceModeOffline ? (
                <>
                  <div className="offline-studio-wrap">
                    <OfflineLearningStudio
                      question={question}
                      visual={currentVisual}
                      materials={offlineMaterials}
                      activeMode={activeOfflineMode}
                      setActiveMode={setActiveOfflineMode}
                      onDownloadMaterial={downloadOfflineMaterialFromPack}
                      onViewMaterial={viewOfflineMaterial}
                      onDownloadKit={downloadPreparedOfflinePack}
                      onSaveLesson={() => saveOfflineLesson(question, latestConceptAttempt?.detection)}
                    />
                  </div>
                  {offlineMaterials.map((material) => (
                    <article
                      className={`resource-card pdf-resource offline-material-card ${material.id} ${activeOfflineMode === material.id ? "selected" : ""}`}
                      key={material.id}
                    >
                      {material.id === "mindmap" ? <Brain size={22} /> : material.id === "worksheet" ? <CheckSquare size={22} /> : <FileDown size={22} />}
                      <span>{material.label}</span>
                      <b>{material.title}</b>
                      <small>{material.description}</small>
                      <div className="resource-card-actions">
                        <button onClick={() => { setActiveOfflineMode(material.id); viewOfflineMaterial(material); }}><BookOpen size={15} /> View Offline</button>
                        <button onClick={() => { setActiveOfflineMode(material.id); downloadOfflineMaterialFromPack(material); }}><FileDown size={15} /> Download</button>
                      </div>
                    </article>
                  ))}
                  <article className={`resource-card ncert-book-card ncert-local-card ${currentOfflinePack ? "selected" : ""}`}>
                    <BookOpen size={22} />
                    <span>{currentOfflinePack ? "Cached NCERT PDF" : "NCERT PDF"}</span>
                    <b>{question.concept} NCERT local PDF</b>
                    <small>{currentOfflinePack ? "Saved in browser storage for offline viewing." : "Prepare the pack once to cache this inside the website."}</small>
                    <div className="resource-card-actions">
                      <button onClick={() => viewOfflinePackFile("ncert")}><BookOpen size={15} /> View Offline</button>
                      <button onClick={() => downloadOfflinePackFile("ncert")}><FileDown size={15} /> Download</button>
                    </div>
                  </article>
                  <article className="resource-card revision-sheet-card">
                    <FileDown size={22} />
                    <span>Revision Sheet</span>
                    <b>{question.concept} offline sheet</b>
                    <small>Story, formula, steps, examples, and quick check from the prepared pack.</small>
                    <div className="resource-card-actions">
                      <button onClick={() => viewOfflinePackFile("revision-sheet")}><BookOpen size={15} /> View Offline</button>
                      <button onClick={() => downloadOfflinePackFile("revision-sheet")}><FileDown size={15} /> Download</button>
                    </div>
                  </article>
                </>
              ) : (
                <>
                  {currentResources.playlist.map((item) => (
                    <a
                      className="resource-card video-resource"
                      href={youtubeSearchUrl(item.query)}
                      key={item.title}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <PlayCircle size={22} />
                      <span>YouTube playlist</span>
                      <b>{item.title}</b>
                      <small>Online mode opens curated video results for this concept</small>
                    </a>
                  ))}
                  <button className="resource-card pdf-resource" onClick={() => downloadConceptPdf(question.concept)}>
                    <FileDown size={22} />
                    <span>Offline PDF</span>
                    <b>{question.concept} revision sheet</b>
                    <small>Story, formula, steps, examples, and quick check</small>
                  </button>
                </>
              )}
            </div>
            {ncertStatus && <p className="success ncert-status"><BookOpen size={16} /> {ncertStatus}</p>}
            {resourceModeOffline && offlineViewer && (
              <div className="offline-viewer-panel">
                <div className="section-title">
                  <div>
                    <span className="eyebrow">Viewing from browser storage</span>
                    <h2><BookOpen size={20} /> {offlineViewer.title}</h2>
                  </div>
                  <button className="voice-demo-btn" onClick={() => setOfflineViewer(null)}>Close viewer</button>
                </div>
                {offlineViewerUrl ? (
                  <iframe src={offlineViewerUrl} title={offlineViewer.title} />
                ) : (
                  <pre>{offlineViewer.lines?.join("\n")}</pre>
                )}
              </div>
            )}
            {resourceModeOffline && (
              <div className="offline-benefit-row">
                <span><ShieldCheck size={15} /> Works without internet after preparation</span>
                <span><BookOpen size={15} /> Saved in this browser</span>
                <span><Brain size={15} /> IndexedDB offline cache</span>
                <span><Activity size={15} /> {class10OfflineReadyLabel}</span>
              </div>
            )}
          </section>
          )}

          {activeStudentNav === "learning" && (
          <section className="panel answer-panel">
            <div className="section-title">
              <h2><GraduationCap size={22} /> Step 2: Try question</h2>
              <span className="mini-status">Read &rarr; Try &rarr; Explain &rarr; Diagnose</span>
            </div>
            <div className="question-box">
              <div className="current-question-card">
                <span>Current Question</span>
                <h3>{questionText}</h3>
                <p>{question.formula}</p>
                <div className="hero-tags hero-actions compact-question-actions">
                  {difficultyOrder.map((difficulty) => (
                    <button
                      className={`pill difficulty-action ${question.difficulty === difficulty ? "active-difficulty" : difficulty.toLowerCase()}`}
                      key={difficulty}
                      onClick={() => selectDifficulty(question.concept, difficulty)}
                      disabled={!currentConceptQuestions.some((item) => item.difficulty === difficulty)}
                    >
                      <Gauge size={14} /> {displayDifficulty(difficulty)}
                    </button>
                  ))}
                </div>
              </div>
              <input value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Enter your answer, e.g. 10" />
              <div className="quiz-options">
                {quizOptions.map((option) => (
                  <button
                    className={selectedOption === option ? "option-selected" : ""}
                    key={option}
                    onClick={() => {
                      setSelectedOption(option);
                      setAnswer(option === "I am not sure" ? "" : option);
                    }}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <label>{t.confidence}: <b>{confidence}/5</b></label>
              <input type="range" min="1" max="5" value={confidence} onChange={(event) => setConfidence(event.target.value)} />
              <div className="practice-explain-box">
                <div>
                  <span>Step 3: Explain your thinking</span>
                  <b>Write why you chose this answer.</b>
                  <p>One or two lines is enough. This helps diagnosis understand your actual thinking, not only the final answer.</p>
                </div>
                <textarea
                  value={explainBack}
                  onChange={(event) => setExplainBack(event.target.value)}
                  placeholder="Example: I used this formula because..."
                />
              </div>
              <button className="primary-action" onClick={submitAnswer}>
                Step 4: Run diagnosis <ArrowRight size={18} />
              </button>
              <div className="practice-tool-shortcuts" aria-label="Small learning tools">
                <button className="voice-demo-btn" onClick={captureVoiceDemo} disabled={listening}>
                  <Mic size={16} /> Voice
                </button>
                <button className="voice-demo-btn" onClick={() => setCameraProofOpen((open) => !open)}>
                  <Camera size={16} /> Camera
                </button>
                <button className="voice-demo-btn" onClick={() => openVisualDemo(question)}>
                  <Target size={16} /> Visual
                </button>
              </div>
              <div className="interaction-grid practice-tools-row">
                <div className="interaction-card voice-card">
                  <div className="interaction-card-title">
                    <Mic size={18} />
                    <span>Voice tutor</span>
                  </div>
                  <p>Speak an answer or command. Try: "give hint", "explain this", "set confidence three", "choose option two", or "check my answer".</p>
                  <div className="interaction-actions">
                    <button className={`voice-demo-btn ${listening ? "listening" : ""}`} onClick={captureVoiceDemo} disabled={listening}>
                      <Mic size={16} /> {listening ? "Listening" : "Start voice"}
                    </button>
                    <button className="voice-demo-btn" onClick={stopVoiceInput} disabled={!listening}>
                      Stop
                    </button>
                    <button className="voice-demo-btn" onClick={speakTutorPrompt}>
                      <Volume2 size={16} /> Read question
                    </button>
                    <button className="voice-demo-btn" onClick={speakTutorHint}>
                      <Brain size={16} /> Speak hint
                    </button>
                  </div>
                  <div className="voice-command-grid" aria-label="Voice command examples">
                    <button onClick={() => runAssistantTurn("Explain this in simple words", { speak: true })}>Explain</button>
                    <button onClick={() => runAssistantTurn("Give me a local example", { speak: true })}>Example</button>
                    <button onClick={() => runAssistantTurn("Why was my answer wrong?", { speak: true })}>Why wrong?</button>
                    <button onClick={() => setVoiceStatus("Say: answer 24, set confidence 3, choose option 2, give hint, explain this, or check my answer.")}>Commands</button>
                  </div>
                  {voiceStatus && <p className="success interaction-status"><Mic size={16} /> {voiceStatus}</p>}
                </div>

                <div className="interaction-card visual-tool-card">
                  <div className="interaction-card-title">
                    <Target size={18} />
                    <span>Visual explanation</span>
                  </div>
                  <p>Open the concept as a picture-like board after trying the question.</p>
                  <div className="interaction-actions">
                    <button className="voice-demo-btn" onClick={() => openVisualDemo(question)}>
                      <Target size={16} /> Open visual
                    </button>
                  </div>
                  <div className="camera-review-strip">
                    <span>{question.concept}</span>
                    <b>{currentVisual.quickReference?.[0] || question.formula}</b>
                  </div>
                </div>

                <div className="interaction-card camera-card">
                  <div className="interaction-card-title">
                    <Camera size={18} />
                    <span>Teacher camera evidence</span>
                  </div>
                  <p>Capture a notebook frame or face-to-face explanation so the teacher sees the actual thinking, not only the final answer.</p>
                  <button className="voice-demo-btn camera-proof-toggle" onClick={() => setCameraProofOpen((open) => !open)}>
                    <Camera size={16} /> {cameraProofOpen || cameraOn || cameraCheckIn.evidence ? "Hide camera proof" : "Open camera proof"}
                  </button>
                  {(cameraProofOpen || cameraOn || cameraCheckIn.evidence || cameraCheckIn.teacherQuestion) && (
                  <>
                  <div className="camera-checkin-controls">
                    <label>
                      Check-in purpose
                      <select
                        value={cameraCheckIn.purpose}
                        onChange={(event) => setCameraCheckIn((old) => ({ ...old, purpose: event.target.value }))}
                      >
                        <option>Show notebook working</option>
                        <option>Explain my answer aloud</option>
                        <option>Show diagram or model</option>
                        <option>Ask teacher to review a doubt</option>
                      </select>
                    </label>
                    <label>
                      Teacher note
                      <input
                        value={cameraCheckIn.teacherQuestion}
                        onChange={(event) => setCameraCheckIn((old) => ({ ...old, teacherQuestion: event.target.value }))}
                        placeholder="What should the teacher check?"
                      />
                    </label>
                  </div>
                  <div className={`camera-frame ${cameraOn ? "active" : ""}`}>
                    <video ref={videoRef} autoPlay playsInline muted aria-label="Camera preview" />
                    {!cameraOn && <span>Camera preview</span>}
                  </div>
                  <canvas ref={cameraCanvasRef} className="camera-canvas" aria-hidden="true" />
                  {cameraCheckIn.evidence && (
                    <div className="camera-evidence-preview">
                      <img src={cameraCheckIn.evidence} alt="Captured teacher check-in evidence" />
                      <div>
                        <b>Teacher review packet ready</b>
                        <small>{cameraCheckIn.capturedAt}</small>
                      </div>
                    </div>
                  )}
                  <div className="interaction-actions">
                    <button className="voice-demo-btn" onClick={startCameraCheckIn} disabled={cameraOn}>
                      <Video size={16} /> Start camera
                    </button>
                    <button className="voice-demo-btn" onClick={captureCameraEvidence} disabled={!cameraOn}>
                      <Camera size={16} /> Capture proof
                    </button>
                    <button className="voice-demo-btn" onClick={stopCameraCheckIn} disabled={!cameraOn}>
                      Stop
                    </button>
                    <button className="voice-demo-btn" onClick={clearCameraEvidence} disabled={!cameraCheckIn.evidence && !cameraCheckIn.teacherQuestion}>
                      Clear
                    </button>
                  </div>
                  <div className="camera-review-strip">
                    <span>{cameraCheckIn.status}</span>
                    <b>{cameraCheckIn.reviewState}</b>
                  </div>
                  </>
                  )}
                  {cameraStatus && <p className="success interaction-status"><Camera size={16} /> {cameraStatus}</p>}
                </div>
              </div>
            </div>
          </section>
          )}

          {activeStudentNav === "learning" && (
          <aside className="panel dna-panel learning-pattern-panel">
            <div className="section-title compact-panel-title">
              <button
                className="pattern-title-action"
                aria-controls="learning-pattern-details"
                aria-expanded={learningPatternOpen}
                onClick={() => setLearningPatternOpen((open) => !open)}
              >
                <Activity size={20} /> <span>My Learning Pattern</span>
              </button>
              <button
                className="voice-demo-btn"
                aria-controls="learning-pattern-details"
                aria-expanded={learningPatternOpen}
                onClick={() => setLearningPatternOpen((open) => !open)}
              >
                {learningPatternOpen ? "Hide details" : "View details"}
              </button>
            </div>
            <div className="learning-pattern-summary">
              <div className="pattern-score-card">
                <div className="score-ring">{learningEvidenceReady ? `${profile.conceptClarity}%` : "--"}</div>
                <div>
                  <span>Concept clarity</span>
                  <div className="dna-meter"><span style={{ width: learningEvidenceReady ? `${profile.conceptClarity}%` : "0%" }} /></div>
                </div>
              </div>
              <div className="pattern-signal">
                <span>Confidence</span>
                <b>{confidenceHealthLabel}</b>
              </div>
              <div className="pattern-signal">
                <span>Weak area</span>
                <b>{weakAreaLabel}</b>
              </div>
            </div>
            <div className="insight-box">
              <p>{learningInsightLabel}</p>
            </div>
            {learningPatternOpen && (
              <div className="learning-pattern-details" id="learning-pattern-details">
                <p><b>Learning style:</b> {learningStyleLabel}</p>
                <p><b>Retention:</b> {learningEvidenceReady ? profile.retentionPattern.insight : learningPendingLabel}</p>
                <p><b>Recent correctness:</b> {learningEvidenceReady ? profile.recentCorrectness : learningPendingLabel}</p>
                <p><b>Updated:</b> {profile.updatedAt}</p>
              </div>
            )}
          </aside>
          )}

          {activeStudentNav === "learning" && (
          <aside className="panel recent-panel">
            <h2><RotateCcw size={20} /> Recent Attempts</h2>
            {latestResponses.length === 0 ? (
              <p className="small">No attempts yet. Your first answer starts the mastery loop.</p>
            ) : (
              latestResponses.map((item) => (
                <div className="mini-attempt" key={item.id}>
                  <span>{item.concept}</span>
                  <b>{item.isCorrect ? "Correct" : item.detection.type}</b>
                </div>
              ))
            )}
          </aside>
          )}

          {activeStudentNav === "offline" && (
          <aside className="panel recent-panel">
            <h2><ShieldCheck size={20} /> Offline Lesson Cards</h2>
            {savedLessons.length === 0 ? (
              <div className="empty-lesson-state">
                <p>No saved lessons yet.</p>
                <button onClick={() => saveOfflineLesson(question, latestConceptAttempt?.detection)}>
                  <ShieldCheck size={16} /> Save current lesson
                </button>
              </div>
            ) : (
              <div className="lesson-history-list">
                {savedLessons.slice(0, 4).map((lesson) => (
                  <article className="lesson-history-card" key={lesson.id}>
                    <div>
                      <b>{lesson.concept}</b>
                      <span>{displayDifficulty(lesson.difficulty)} · {lesson.savedStatus}</span>
                    </div>
                    <p><b>Gap:</b> {lesson.misconception}</p>
                    <p>{lesson.suggestion}</p>
                    <button onClick={() => viewSavedLesson(lesson)}>View saved lesson</button>
                  </article>
                ))}
              </div>
            )}
          </aside>
          )}
        </main>
      )}

      {activeVisual && (
        <section className="visual-demo-overlay">
          <div className="visual-demo-card">
            <div className="section-title">
              <div>
                <span className="eyebrow">AR / Visual learning demo</span>
                <h2>{activeVisual.concept}</h2>
              </div>
              <button onClick={() => setActiveVisual(null)}>Close</button>
            </div>
            <p className="tag">{displayDifficulty(activeVisual.difficulty)} lesson · AI visual board generated from concept data</p>
            <VisualInfographic visual={activeVisual} />
          </div>
        </section>
      )}

      {screen === "productivity" && (
        <main className="grid productivity-grid">
          {activeProductivityNav !== "focus" && (
          <section className="teacher-hero full-width productivity-hero">
            <div>
              <span className="eyebrow">Student productivity system</span>
              <h2><LayoutDashboard size={26} /> {activeProductivityNav === "focus" ? "Pomodoro timer" : activeProductivityNav === "tasks" ? "Task tracker" : "Study planner"}</h2>
              <p>
                {activeProductivityNav === "focus"
                  ? "Pick Pomodoro, Deep Work, or Revision Sprint and protect one clean study block."
                  : activeProductivityNav === "tasks"
                    ? "Add tasks, update progress, and finish study work on time."
                    : "Build a simple weekly plan first, then open advanced details only when needed."}
              </p>
            </div>
            <div className="teacher-stats">
              {activeProductivityNav === "planner" && plannerMode === "simple" && (
                <>
                  <button onClick={() => setPlannerMode("simple")}><strong>Simple</strong><span>Easy plan</span></button>
                  <button onClick={() => addPlanItem({ startNow: true })}><strong>Start</strong><span>Add & start</span></button>
                </>
              )}
              {activeProductivityNav === "planner" && plannerMode === "advanced" && (
                <>
                  <button onClick={() => setPlannerMode("simple")}><strong>{plannerStats.activeDays}/7</strong><span>Active days</span></button>
                  <button onClick={() => setPlannerMode("advanced")}><strong>{plannerStats.totalMinutes}m</strong><span>Weekly load</span></button>
                  <button onClick={() => setPlannerMode("simple")}><strong>{plannerMode === "simple" ? "Easy" : "Full"}</strong><span>Planner mode</span></button>
                  <button onClick={() => planForDay("Mon")}><strong>Plan</strong><span>Next session</span></button>
                </>
              )}
              {activeProductivityNav === "tasks" && (
                <>
                  <button onClick={() => setTaskFilter("Pending")}><strong>{tasks.filter((task) => task.status !== "Completed").length}</strong><span>Pending</span></button>
                  <button onClick={() => setTaskFilter("Today")}><strong>{tasks.filter((task) => task.dueDate === todayDate && task.status !== "Completed").length}</strong><span>Today</span></button>
                  <button onClick={() => setTaskFilter("Overdue")}><strong>{taskStats.overdue}</strong><span>Overdue</span></button>
                  <button onClick={() => setTaskFilter("Completed")}><strong>{taskStats.completionRate}%</strong><span>Completion</span></button>
                </>
              )}
              {activeProductivityNav === "focus" && (
                <>
                  <button onClick={() => resetFocus("Pomodoro")}><strong>25m</strong><span>Pomodoro</span></button>
                  <button onClick={() => resetFocus("Deep Work")}><strong>50m</strong><span>Deep Work</span></button>
                  <button onClick={() => resetFocus("Revision Sprint")}><strong>15m</strong><span>Revision</span></button>
                  <button onClick={() => setFocusRunning((running) => !running)}><strong>{focusRunning ? "Pause" : "Start"}</strong><span>Timer</span></button>
                </>
              )}
            </div>
          </section>
          )}

          {activeProductivityNav === "tasks" && (
          <section className="panel task-entry-panel">
            <h2><Plus size={20} /> Quick Task Entry</h2>
            <div className="task-form">
              <input value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} placeholder="Task title" />
              <textarea value={taskForm.description} onChange={(event) => setTaskForm({ ...taskForm, description: event.target.value })} placeholder="Description or goal" />
              <div className="form-row">
                <input type="date" value={taskForm.dueDate} onChange={(event) => setTaskForm({ ...taskForm, dueDate: event.target.value })} />
                <select value={taskForm.priority} onChange={(event) => setTaskForm({ ...taskForm, priority: event.target.value })}>
                  {priorities.map((item) => <option key={item}>{item}</option>)}
                </select>
              </div>
              <div className="form-row">
                <input type="number" min="0" value={taskForm.estimate} onChange={(event) => setTaskForm({ ...taskForm, estimate: event.target.value })} placeholder="Estimated hours" />
                <input type="number" min="0" value={taskForm.actual} onChange={(event) => setTaskForm({ ...taskForm, actual: event.target.value })} placeholder="Actual hours" />
              </div>
              <input value={taskForm.checklistText} onChange={(event) => setTaskForm({ ...taskForm, checklistText: event.target.value })} placeholder="Subtasks separated by comma" />
              <button className="primary-action" onClick={addTask}><Plus size={18} /> Add task</button>
              {taskFeedback && <p className="success">{taskFeedback}</p>}
            </div>
          </section>
          )}

          {activeProductivityNav === "planner" && (
          <section className="panel smart-planner-panel student-friendly-planner">
            <div className="section-title planner-heading">
              <div>
                <span className="eyebrow">Simple weekly plan</span>
                <h2 className="no-wrap-heading"><CalendarDays size={20} /> Smart Study Planner</h2>
              </div>
              <div className="planner-mode-tools">
                <div className="segmented planner-mode-toggle" aria-label="Planner mode">
                  <button className={plannerMode === "simple" ? "active" : ""} onClick={() => setPlannerMode("simple")}>Simple</button>
                  <button className={plannerMode === "advanced" ? "active" : ""} onClick={() => setPlannerMode("advanced")}>Advanced</button>
                </div>
                {plannerMode === "advanced" && (
                  <div className="planner-vitals">
                    <span><b>{plannerStats.totalMinutes}m</b> Weekly load</span>
                    <span><b>{plannerStats.activeDays}/7</b> Active days</span>
                    <span><b>{plannerStats.balance}</b> Balance</span>
                  </div>
                )}
              </div>
            </div>

            {plannerMode === "advanced" && (
            <div className="planner-strategy-row">
              <button onClick={() => usePlannerPreset("Deep focus", 45, "Study one hard topic")}>Hard topic</button>
              <button onClick={() => usePlannerPreset("Revision", 25, "Revise what you learned yesterday")}>Quick revision</button>
              <button onClick={() => usePlannerPreset("Practice test", 35, "Solve a short timed practice set")}>Practice test</button>
              <button onClick={() => usePlannerPreset("Doubt clearing", 20, "Clear one doubt with AI")}>Clear doubt</button>
            </div>
            )}

            <div className={`planner-compose ${plannerMode === "simple" ? "simple-compose" : "advanced-compose"}`}>
              {plannerMode === "advanced" && (
              <label>
                <span>When?</span>
                <select value={planForm.day} onChange={(event) => setPlanForm({ ...planForm, day: event.target.value })}>
                  {weekDays.map((day) => <option key={day}>{day}</option>)}
                </select>
              </label>
              )}
              <label>
                <span>{plannerMode === "simple" ? "What subject?" : "Subject"}</span>
                <input value={planForm.subject} onChange={(event) => setPlanForm({ ...planForm, subject: event.target.value })} placeholder="Math, Science, English..." />
              </label>
              <label className="planner-topic-field">
                <span>{plannerMode === "simple" ? "What topic?" : "What to study?"}</span>
                <input value={planForm.topic} onChange={(event) => setPlanForm({ ...planForm, topic: event.target.value })} placeholder="Chapter, weak topic, homework, or test goal" />
              </label>
              {plannerMode === "advanced" && (
                <label>
                  <span>Study type</span>
                  <select value={planForm.mode} onChange={(event) => setPlanForm({ ...planForm, mode: event.target.value })}>
                    <option>Deep focus</option>
                    <option>Revision</option>
                    <option>Practice test</option>
                    <option>Doubt clearing</option>
                    <option>Light reading</option>
                  </select>
                </label>
              )}
              {plannerMode === "advanced" && (
                <label>
                  <span>Energy</span>
                  <select value={planForm.energy} onChange={(event) => setPlanForm({ ...planForm, energy: event.target.value })}>
                    <option>Low</option>
                    <option>Medium</option>
                    <option>High</option>
                  </select>
                </label>
              )}
              <label>
                <span>How long?</span>
                <input type="number" min="10" step="5" value={planForm.minutes} onChange={(event) => setPlanForm({ ...planForm, minutes: event.target.value })} />
              </label>
              <button className="planner-add-action" onClick={() => addPlanItem({ startNow: plannerMode === "simple" })}>
                <Plus size={16} /> {plannerMode === "simple" ? "Add & start" : "Add to plan"}
              </button>
            </div>

            {planFeedback && <p className="success planner-feedback">{planFeedback}</p>}

            {plannerMode === "advanced" && (
            <div className="planner-guidance">
              <div><Target size={18} /><b>Start easy</b><span>Pick one topic and one clear goal.</span></div>
              <div><Clock3 size={18} /><b>Keep it short</b><span>25-45 minutes is enough for most sessions.</span></div>
              <div><Brain size={18} /><b>Repeat later</b><span>Revise once tomorrow so it sticks.</span></div>
            </div>
            )}

            {plannerMode === "simple" ? (
              <div className="simple-plan-board">
                {simplePlannerBuckets.map((bucket) => (
                  <div className={`simple-plan-card ${bucket.next ? "has-plan" : "open-day"}`} key={bucket.label}>
                    <div className="simple-plan-top">
                      <span>{bucket.label}</span>
                      <small>{bucket.dayLabel}</small>
                    </div>
                    {bucket.next ? (
                      <>
                        <b>{bucket.next.subject}</b>
                        <p>{bucket.next.topic}</p>
                        <em>{bucket.next.minutes} min</em>
                      </>
                    ) : (
                      <>
                        <b>No session yet</b>
                        <p>{bucket.emptyTopic}</p>
                        <em>0 min</em>
                      </>
                    )}
                    <button
                      className="study-start-action"
                      onClick={() => (bucket.next ? startPlannedSession(bucket.next) : planForDay(bucket.actionDay))}
                    >
                      {bucket.next ? "Start" : "Plan"}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="study-plan-board smart-study-board">
                {plannerSummary.map((dayPlan) => (
                  <div className={`study-day-card smart-day-card ${dayPlan.items.length ? "has-plan" : "open-day"}`} key={dayPlan.day}>
                    <div className="study-day-top">
                      <b>{dayPlan.day}</b>
                      <small>{dayPlan.minutes}m</small>
                    </div>
                    <div className="day-load-meter"><span style={{ width: `${Math.min(100, dayPlan.minutes)}%` }} /></div>
                    <strong>{dayPlan.intensity}</strong>
                    {dayPlan.next ? (
                      <>
                        <span>{dayPlan.next.mode || dayPlan.mode}</span>
                        <p><b>{dayPlan.next.subject}</b> - {dayPlan.next.topic}</p>
                        <em className="energy-chip">{dayPlan.next.energy || dayPlan.energy} energy</em>
                      </>
                    ) : (
                      <>
                        <span>Study block</span>
                        <p><b>Plan next</b> - Add one focused revision, test, or doubt-clearing block.</p>
                        <em className="energy-chip">Balanced energy</em>
                      </>
                    )}
                    <div className="study-day-bottom">
                      <em>{dayPlan.items.length} session{dayPlan.items.length === 1 ? "" : "s"}</em>
                      <button onClick={() => planForDay(dayPlan.day)}>Plan</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          )}

          {activeProductivityNav === "tasks" && (
          <section className="panel full-width">
            <div className="section-title tracker-title-row">
              <h2><CheckSquare size={20} /> Task Progress Tracker</h2>
              <span className="mini-status">Showing: {taskFilter}</span>
            </div>
            <div className="tracker-filter-row">
              {["Pending", "Today", "All", ...taskStatuses, "Overdue"].map((filter) => (
                <button className={taskFilter === filter ? "filter-active" : ""} key={filter} onClick={() => setTaskFilter(filter)}>
                  {filter}
                </button>
              ))}
            </div>
            <div className={`kanban-board ${taskColumnsToShow.length === 1 ? "single-status-board" : ""}`}>
              {taskColumnsToShow.length === 0 && (
                <div className="empty-column wide-empty">No tasks match this filter yet.</div>
              )}
              {taskColumnsToShow.map((status) => (
                <div className="kanban-column" key={status}>
                  <h3>{status}</h3>
                  {visibleTasks.filter((task) => task.status === status).map((task) => (
                    <article className={`task-card priority-${task.priority.toLowerCase()}`} key={task.id}>
                      <div className="task-card-head">
                        <input value={task.title} onChange={(event) => updateTask(task.id, { title: event.target.value })} />
                        <button className="icon-danger" onClick={() => deleteTask(task.id)} aria-label="Delete task"><Trash2 size={16} /></button>
                      </div>
                      <textarea value={task.description} onChange={(event) => updateTask(task.id, { description: event.target.value })} />
                      <div className="form-row">
                        <select value={task.status} onChange={(event) => updateTask(task.id, { status: event.target.value })}>
                          {taskStatuses.map((item) => <option key={item}>{item}</option>)}
                        </select>
                        <select value={task.priority} onChange={(event) => updateTask(task.id, { priority: event.target.value })}>
                          {priorities.map((item) => <option key={item}>{item}</option>)}
                        </select>
                      </div>
                      <div className="quick-task-actions">
                        <button onClick={() => updateTask(task.id, { status: "In Progress", progress: Math.max(task.progress, 35) })}>Start</button>
                        <button onClick={() => updateTask(task.id, { status: "Blocked" })}>Block</button>
                        <button onClick={() => updateTask(task.id, { status: "Completed", progress: 100 })}>Complete</button>
                      </div>
                      <div className="progress-line">
                        <span style={{ width: `${task.progress}%` }} />
                      </div>
                      <div className="task-meta">
                        <span>Due {task.dueDate}</span>
                        <span>{task.progress}%</span>
                        <span>{task.actual}h / {task.estimate}h</span>
                      </div>
                      <input type="range" min="0" max="100" value={task.progress} onChange={(event) => updateTask(task.id, { progress: Number(event.target.value) })} />
                      <div className="checklist">
                        {(task.checklist || []).map((item) => (
                          <label key={item.id}>
                            <input type="checkbox" checked={item.done} onChange={() => toggleChecklist(task.id, item.id)} />
                            {item.title}
                          </label>
                        ))}
                      </div>
                      <textarea value={task.notes} onChange={(event) => updateTask(task.id, { notes: event.target.value })} placeholder="Notes / comments / reminders" />
                    </article>
                  ))}
                  {visibleTasks.filter((task) => task.status === status).length === 0 && (
                    <div className="empty-column">No {status.toLowerCase()} tasks in this filter.</div>
                  )}
                </div>
              ))}
            </div>
          </section>
          )}

          {activeProductivityNav === "focus" && (
          <section className="panel focus-technique-panel">
            <h2><TimerReset size={20} /> Pomodoro Timer</h2>
            <p className="tag">Studying: {focusTopic || question.concept}</p>
            {focusPlanSeconds && (
              <p className="small focus-plan-note">Planner duration: {Math.round(focusPlanSeconds / 60)} min</p>
            )}
            <div className="timer-display">{String(Math.floor(focusSeconds / 60)).padStart(2, "0")}:{String(focusSeconds % 60).padStart(2, "0")}</div>
            <div className="timer-modes">
              {["Pomodoro", "Deep Work", "Revision Sprint"].map((mode) => (
                <button className={focusMode === mode ? "tab-active" : ""} key={mode} onClick={() => resetFocus(mode)}>{mode}</button>
              ))}
            </div>
            <button className="primary-action" onClick={() => setFocusRunning((running) => !running)}>
              <Clock3 size={18} /> {focusRunning ? "Pause focus" : "Start focus"}
            </button>
            <button className="focus-reset-action" onClick={() => resetFocus(focusMode, { keepPlanned: true })}>
              <RotateCcw size={18} /> Reset
            </button>
          </section>
          )}

        </main>
      )}

      {screen === "assistant" && (
        <main className="assistant-layout">
          <section className="panel assistant-panel">
          <div className="section-title">
            <h2><Bot size={22} /> {t.aiAssistant}</h2>
            <span className="pill ai-pill">{aiModeLabel}</span>
          </div>
          <p className="tag">Current concept: {question.concept}</p>
          <div className="ai-toolbelt">
            <button onClick={() => addTutorCard("mindmap")}>Mind map</button>
            <button onClick={() => addTutorCard("flashcards")}>Flashcards</button>
            <button onClick={() => addTutorCard("quiz")}>Quiz me</button>
            <button onClick={() => addTutorCard("audio")}>Audio script</button>
          </div>
          <div className="chat-box">
            {chatMessages.map((message, index) => (
              <div key={`${message.sender}-${index}`} className={message.sender === "ai" ? "chat-message ai" : "chat-message student"}>
                <b>{message.sender === "ai" ? `AI${message.mode ? ` (${message.mode})` : ""}` : getStudentLabel(student)}:</b>
                {message.studyTool ? (
                  <div className="study-tool-card">
                    <h3>{message.studyTool.title}</h3>
                    <p>{message.studyTool.text}</p>
                    <div className="study-tool-points">
                      {message.studyTool.points.map((point) => <span key={point}>{point}</span>)}
                    </div>
                  </div>
                ) : (
                  <pre>{message.text}</pre>
                )}
                {message.sender === "ai" && (
                  <button className="visual-btn" onClick={() => addVisualToMessage(index)}>
                    Show me visually
                  </button>
                )}
                {message.visual && (
                  <div className="visual-card">
                    <b>{message.visual.title}</b>
                    <span>{message.visual.format}</span>
                    <pre>{message.visual.body}</pre>
                  </div>
                )}
              </div>
            ))}
            {assistantLoading && <div className="chat-message ai"><b>AI:</b><pre>Thinking...</pre></div>}
          </div>
          <div className="chat-input-row">
            <input
              value={chatInput}
              onChange={(event) => setChatInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") sendAssistantMessage();
              }}
              placeholder="Ask any doubt..."
            />
            <button onClick={sendAssistantMessage} disabled={assistantLoading}><Send size={16} /> Send</button>
          </div>
          </section>
          <div className="context-box">
            <h3>Try asking</h3>
            <p>Explain this in simple words</p>
            <p>Give me a local example</p>
            <p>Why was my answer wrong?</p>
            <p>Ask me one practice question</p>
          </div>
        </main>
      )}

      {screen === "feedback" && result && (
        <main className="grid feedback-grid simple-feedback-grid">
          <div className="feedback-return-bar full-width">
            <button className="voice-demo-btn" onClick={() => { setActiveStudentNav("learning"); resetPractice(question); }}>
              <ArrowLeft size={16} /> Back to Student Practice
            </button>
          </div>
          <section className={`diagnosis-banner full-width severity-${severityClass(result.detection.severity)}`}>
            <div>
              <span className="eyebrow">What went wrong</span>
              <h2>{result.detection.type}</h2>
              <p>{result.detection.reason}</p>
            </div>
            <div className="diagnosis-score">
              <span>Severity</span>
              <strong>{result.detection.severity}</strong>
            </div>
          </section>

          <section className="panel diagnosis-summary-card">
            <h2><Target size={20} /> What went wrong</h2>
            <p><b>Your answer:</b> {result.answer || "Blank"}</p>
            <p><b>Correct answer:</b> {result.correctAnswer}</p>
            <p><b>Wrong step:</b> {result.detection.divergence}</p>
            {result.detection.flags?.map((flag) => <span className="warning-chip" key={flag}>{flag}</span>)}
          </section>

          <section className="panel diagnosis-summary-card">
            <h2><CheckCircle2 size={20} /> Correct thinking</h2>
            <p><b>Correct method:</b> {result.correctMethod}</p>
            <p>{remediation.short}</p>
            <pre className="visual">{remediation.visual}</pre>
            <p><b>Analogy:</b> {remediation.analogy}</p>
          </section>

          <section className="panel diagnosis-summary-card retry-question-card">
            <h2><RotateCcw size={20} /> One retry question</h2>
            <p><b>Try next:</b> {localizedQuestionText(nextAdaptiveQuestion, language)}</p>
            <p><b>Level:</b> {displayDifficulty(nextAdaptiveQuestion.difficulty)}</p>
            <div className="diagnosis-action-row">
              <button className="voice-demo-btn" onClick={() => { setActiveStudentNav("learning"); resetPractice(question); }}>
                <ArrowLeft size={16} /> Back to Practice
              </button>
              <button className="primary-action" onClick={() => { setActiveStudentNav("learning"); resetPractice(nextAdaptiveQuestion); }}>
                Try Next Question <ArrowRight size={16} />
              </button>
            </div>
          </section>

          <details className="panel explain-back-compact full-width">
            <summary><Brain size={18} /> Explain-back practice</summary>
            <p>{t.explainPrompt}</p>
            <textarea value={explainBack} onChange={(event) => setExplainBack(event.target.value)} placeholder="Type explanation here..." />
            <button className="primary-action" onClick={submitExplainBack}>{t.evaluate}</button>
            {explainResult && (
              <div className="result">
                <p><b>Quality:</b> {explainResult.quality}</p>
                <p>{explainResult.feedback}</p>
                <p><b>Missing ideas:</b> {explainResult.missing.join(", ") || "None"}</p>
                {explainResult.languageConfusion && <p className="warning"><Languages size={16} /> {t.languageWarning}</p>}
                {explainResult.weak ? (
                  <p className="small">Mastery loop: repeat remediation with a simpler explanation, then explain again.</p>
                ) : (
                  <p className="success"><CheckCircle2 size={16} /> Mastery loop complete. Move to the next question.</p>
                )}
              </div>
            )}
          </details>
        </main>
      )}

      {screen === "group" && (
        <main className="grid group-study-grid">
          <section className="teacher-hero full-width">
            <div>
              <span className="eyebrow">Peer recovery mode</span>
              <h2><Users size={26} /> Doubt Clinic: group study with evidence</h2>
              <p>Turn group study into a recovery system: one exact doubt, four student roles, one misconception check, one confidence vote, and one teacher-ready exit ticket.</p>
            </div>
            <div className="diagnosis-score">
              <span>{roomStarted ? "Live room" : "Room code"}</span>
              <strong>{roomCode}</strong>
            </div>
          </section>

          <section className="panel group-control-panel">
            <h2><Plus size={20} /> Create Recovery Room</h2>
            <input value={roomCode} onChange={(event) => setRoomCode(event.target.value.toUpperCase())} placeholder="Room code" />
            <div className="form-row">
              <select value={groupMode} onChange={(event) => setGroupMode(event.target.value)}>
                <option>Doubt Clinic</option>
                <option>Peer Teach-Back</option>
                <option>Exam Rescue</option>
                <option>Concept Debate</option>
              </select>
              <select value={groupSubject} onChange={(event) => setGroupSubject(event.target.value)}>
                <option>Math</option>
                <option>Science</option>
                <option>Coding</option>
                <option>Exam Prep</option>
              </select>
            </div>
            <div className="form-row">
              <select value={groupDuration} onChange={(event) => setGroupDuration(event.target.value)}>
                <option>25 minutes</option>
                <option>45 minutes</option>
                <option>60 minutes</option>
              </select>
              <input value={groupDoubt} onChange={(event) => setGroupDoubt(event.target.value)} placeholder="Exact doubt, e.g. where do we divide by resistance?" />
            </div>
            <div className="group-actions">
              <button onClick={createFreshRoomCode}><RotateCcw size={16} /> New code</button>
              <button onClick={copyRoomCode}><ShieldCheck size={16} /> Copy code</button>
              <button className="primary-action" onClick={roomStarted ? endStudyRoom : startStudyRoom}>
                <Users size={18} /> {roomStarted ? "Pause room" : "Start room"}
              </button>
            </div>
            {roomStarted && (
              <div className="success room-live">
                <Users size={16} /> Study room is live. Current role: {groupMembers[activeSpeaker]?.role}.
              </div>
            )}
          </section>

          <section className="panel group-control-panel">
            <h2><Bot size={20} /> Recovery Actions</h2>
            <select value={groupPrompt} onChange={(event) => setGroupPrompt(event.target.value)}>
              <option>Peer teacher explains first, AI checks only after.</option>
              <option>Doubt owner must say the confusing step in one sentence.</option>
              <option>Checker compares the method with the formula.</option>
              <option>Recorder writes confidence before and after.</option>
              <option>Everyone gives one reason before the final answer.</option>
            </select>
            <div className="group-card">
              <b>Current facilitation rule</b>
              <p>{groupPrompt}</p>
            </div>
            <div className="group-actions">
              <button onClick={captureGroupDoubt}><Target size={16} /> Pin doubt</button>
              <button onClick={assignGroupRoles}><Users size={16} /> Assign roles</button>
              <button onClick={peerTeachRound}><Volume2 size={16} /> Peer teach</button>
              <button onClick={runAiFacilitator}><Bot size={16} /> Check gap</button>
              <button onClick={launchGroupQuiz}><PlayCircle size={16} /> Consensus vote</button>
              <button onClick={summarizeGroupStudy}><CheckCircle2 size={16} /> Exit ticket</button>
            </div>
            <div className="group-card">
              <b>Why this is significant</b>
              <p>Students do not simply chat. They produce evidence: the exact doubt, peer explanation, misconception check, confidence movement, and next recovery task.</p>
            </div>
          </section>

          <section className="panel">
            <h2><Users size={20} /> Roles & Accountability</h2>
            <div className="group-member-list">
              {groupMembers.map((member, index) => (
                <div className={index === activeSpeaker ? "group-member-card active" : "group-member-card"} key={member.id}>
                  <span>{index + 1}</span>
                  <b>{member.role}</b>
                  <small>{member.label}: {member.mission}</small>
                  <em>{member.evidence}</em>
                </div>
              ))}
            </div>
            <button className="primary-action" onClick={rotateSpeaker}><Users size={16} /> Rotate active role</button>
          </section>

          <section className="panel sync-bridge-panel">
            <h2><Zap size={20} /> Sync Learning Data</h2>
            <p><b>Why it matters:</b> group study becomes useful only when it creates evidence. Sync sends the exit ticket, confidence shift, and likely misconception to the teacher dashboard.</p>
            <p>Teachers can then form recovery groups, choose the next mini lesson, and see whether peer learning actually improved understanding.</p>
            <div className="sync-flow">
              <span>Doubt Clinic evidence</span>
              <ArrowRight size={16} />
              <span>Backend API</span>
              <ArrowRight size={16} />
              <span>Teacher dashboard</span>
            </div>
            <p className="sync-status">{syncStatus}</p>
            <button className="primary-action" onClick={syncOfflineData}><Zap size={18} /> Sync now</button>
          </section>

          <section className="panel full-width">
            <h2><Flame size={20} /> Meaningful Group Study Flow</h2>
            <div className="pipeline group-pipeline">
              {groupFlowSteps.map((item, index) => (
                <div className={groupFlowStep >= index ? "pipe-step active group-flow-step" : "pipe-step group-flow-step"} key={item.label}>
                  <span>{index + 1}</span>
                  <b>{item.label}</b>
                  <small>{item.goal}</small>
                  <em>{item.output}</em>
                </div>
              ))}
            </div>
          </section>

          <section className="panel full-width group-evidence-panel">
            <div className="section-title">
              <h2><CheckSquare size={20} /> Group Evidence Board</h2>
              <span className="mini-status">Teacher-ready</span>
            </div>
            <div className="group-evidence-grid">
              <article>
                <span>Shared doubt</span>
                <p>{groupEvidence.doubt || "Start the room and pin the exact doubt."}</p>
              </article>
              <article>
                <span>Peer explanation</span>
                <p>{groupEvidence.peerExplanation || "Peer teacher explains before AI reveals the correction."}</p>
              </article>
              <article>
                <span>Misconception signal</span>
                <p>{groupEvidence.misconceptionCheck || "AI/checker compares the peer method with the correct method."}</p>
              </article>
              <article>
                <span>Confidence shift</span>
                <p>{groupEvidence.confidenceBefore}/5 → {groupEvidence.confidenceAfter}/5</p>
              </article>
              <article className="wide-evidence-card">
                <span>Exit ticket</span>
                <p>{groupEvidence.exitTicket || "Final summary will appear after the exit-ticket step."}</p>
              </article>
            </div>
          </section>

          <section className="panel full-width group-live-board">
            <div className="section-title">
              <h2><Activity size={20} /> Live Discussion Board</h2>
              <span className="mini-status">{roomStarted ? "Live" : "Paused"}</span>
            </div>
            <div className="group-log">
              {groupLog.map((event) => (
                <article className={`group-event ${event.type}`} key={event.id}>
                  <span>{event.time}</span>
                  <b>{event.type}</b>
                  <p>{event.text}</p>
                </article>
              ))}
            </div>
          </section>
        </main>
      )}

      {screen === "myProgress" && (
        <main className="grid my-progress-page">
          <GamificationCenter
            student={student}
            gamification={gamification}
            levelInfo={levelInfo}
            todayXp={todayXp}
            dailyProgress={dailyProgress}
            leaderboard={leaderboard}
            onSetDailyGoal={setDailyGoal}
          />

          <section className="panel my-progress-stats">
            <div className="section-title">
              <div>
                <span className="eyebrow">Today</span>
                <h2><Activity size={20} /> Learning activity</h2>
              </div>
              <button onClick={() => { setActiveStudentNav("learning"); setScreen("student"); }}>
                <PlayCircle size={16} /> Practice now
              </button>
            </div>
            <div className="dashboard-mini-list">
              <article>
                <span>Attempts</span>
                <strong>{ownResponses.length}</strong>
              </article>
              <article>
                <span>Saved lessons</span>
                <strong>{savedLessons.length}</strong>
              </article>
              <article>
                <span>Completed tasks</span>
                <strong>{taskStats.completed}</strong>
              </article>
            </div>
          </section>

          <section className="panel dna-panel learning-pattern-panel my-progress-pattern">
            <div className="section-title compact-panel-title">
              <button
                className="pattern-title-action"
                aria-controls="my-progress-learning-pattern-details"
                aria-expanded={learningPatternOpen}
                onClick={() => setLearningPatternOpen((open) => !open)}
              >
                <Activity size={20} /> <span>My Learning Pattern</span>
              </button>
              <button
                className="voice-demo-btn"
                aria-controls="my-progress-learning-pattern-details"
                aria-expanded={learningPatternOpen}
                onClick={() => setLearningPatternOpen((open) => !open)}
              >
                {learningPatternOpen ? "Hide details" : "View details"}
              </button>
            </div>
            <div className="learning-pattern-summary">
              <div className="pattern-score-card">
                <div className="score-ring">{learningEvidenceReady ? `${profile.conceptClarity}%` : "--"}</div>
                <div>
                  <span>Concept clarity</span>
                  <div className="dna-meter"><span style={{ width: learningEvidenceReady ? `${profile.conceptClarity}%` : "0%" }} /></div>
                </div>
              </div>
              <div className="pattern-signal">
                <span>Confidence</span>
                <b>{confidenceHealthLabel}</b>
              </div>
              <div className="pattern-signal">
                <span>Weak area</span>
                <b>{weakAreaLabel}</b>
              </div>
            </div>
            <div className="insight-box">
              <p>{learningInsightLabel}</p>
            </div>
            {learningPatternOpen && (
              <div className="learning-pattern-details" id="my-progress-learning-pattern-details">
                <p><b>Learning style:</b> {learningStyleLabel}</p>
                <p><b>Retention:</b> {learningEvidenceReady ? profile.retentionPattern.insight : learningPendingLabel}</p>
                <p><b>Recent correctness:</b> {learningEvidenceReady ? profile.recentCorrectness : learningPendingLabel}</p>
                <p><b>Updated:</b> {profile.updatedAt}</p>
              </div>
            )}
          </section>

          <section className="panel recent-panel my-progress-recent">
            <div className="section-title compact-panel-title">
              <h2><RotateCcw size={20} /> Recent Attempts</h2>
              <button onClick={() => { setActiveStudentNav("learning"); setScreen("student"); }}>
                Open lab
              </button>
            </div>
            {latestResponses.length === 0 ? (
              <p className="small">No attempts yet. Your first answer starts the mastery loop.</p>
            ) : (
              latestResponses.map((item) => (
                <div className="mini-attempt" key={item.id}>
                  <span>{item.concept}</span>
                  <b>{item.isCorrect ? "Correct" : item.detection.type}</b>
                </div>
              ))
            )}
          </section>
        </main>
      )}

      {screen === "teacher" && (
        <main className="grid">
          <section className="teacher-hero full-width">
            <div>
              <span className="eyebrow">Deep review page</span>
              <h2><Users size={24} /> Analytics: class learning patterns</h2>
              <p>{teacher.suggestion} Filter: {teacherFilter}</p>
            </div>
            <div className="teacher-stats">
              <button onClick={() => setTeacherFilter("All")}><strong>{responses.length}</strong><span>Responses</span></button>
              <button onClick={() => setTeacherFilter("Unsynced")}><strong>{responses.filter((item) => !item.synced).length}</strong><span>Unsynced</span></button>
              <button onClick={() => setTeacherFilter("Offline")}><strong>{teacher.offlineCount}</strong><span>Offline</span></button>
              <button onClick={() => setTeacherFilter("Online")}><strong>{teacher.onlineCount}</strong><span>Online</span></button>
            </div>
          </section>

          <PerformanceAnalytics
            id="teacher"
            title="Teacher Dashboard Analytics"
            subtitle="Track class readiness, misconception recovery, confidence health, and concept clarity over recent attempts."
            score={teacherScore}
            scoreLabel="Class readiness score"
            scoreDescription={`${responses.length} responses analysed. Top gap: ${teacher.topType}. Confidence health: ${profile.confidenceHealth}%.`}
            trend={teacherTrend}
            radar={teacherRadar}
          />

          <PerformanceAnalytics
            id="productivity-progress"
            title="Productivity Insights"
            subtitle="Track planning readiness, pending tasks, focus time, and recovery strength from the Progress tab."
            score={productivityScore}
            scoreLabel="Readiness score"
            scoreDescription={`${taskStats.completionRate}% completion, ${taskStats.actualTime}h actual / ${taskStats.estimatedTime}h estimated, ${taskStats.overdue} overdue.`}
            trend={productivityTrend}
            radar={productivityRadar}
          />

          <section className="panel">
            <h2><BarChart3 size={20} /> Top Misconceptions</h2>
            {Object.keys(teacher.counts).length === 0 ? (
              <p>No student data yet.</p>
            ) : (
              Object.entries(teacher.counts).map(([type, count]) => <p key={type}><b>{type}</b>: {count}</p>)
            )}
          </section>

          <section className="panel highlight">
            <h2>Learning DNA Summary</h2>
            <div className="dna-meter">
              <span style={{ width: learningEvidenceReady ? `${profile.conceptClarity}%` : "0%" }} />
            </div>
            <p><b>Concept clarity:</b> {conceptClarityLabel}</p>
            <p><b>Retention:</b> {learningEvidenceReady ? profile.retentionPattern.insight : learningPendingLabel}</p>
            <p><b>Learning style:</b> {learningStyleLabel}</p>
            <p><b>Recurring error:</b> {weakAreaLabel}</p>
            <p><b>Confidence health:</b> {confidenceHealthLabel}</p>
            {profile.insights.map((item) => <p key={item}>- {item}</p>)}
          </section>

          <section className="panel">
            <h2>Student Groups</h2>
            <p><b>Conceptual group:</b> {teacher.conceptualGroup.length} responses</p>
            <p><b>Procedural group:</b> {teacher.proceduralGroup.length} responses</p>
            <p><b>Auto suggestion:</b> {teacher.suggestion}</p>
          </section>

          <section className="panel full-width teacher-camera-panel">
            <div className="section-title">
              <h2><Camera size={20} /> Teacher Camera Check-ins</h2>
              <div className="camera-review-actions">
                <span className="mini-status">{teacherCameraCheckIns.length} review packet{teacherCameraCheckIns.length === 1 ? "" : "s"}</span>
                {teacherCameraCheckIns.length > 0 && (
                  <button className="camera-clear-action" onClick={clearTeacherCameraPackets}>
                    <Trash2 size={15} /> Clear camera packets
                  </button>
                )}
              </div>
            </div>
            <p className="small">Students can attach a notebook snapshot or explanation frame to the diagnosis, so review is based on visible thinking evidence.</p>
            {teacherCameraCheckIns.length === 0 ? (
              <div className="empty-camera-review">
                <Camera size={24} />
                <p>No camera evidence submitted yet. Ask students to capture their working before running diagnosis.</p>
              </div>
            ) : (
              <div className="teacher-camera-grid">
                {teacherCameraCheckIns.slice(-6).reverse().map((item) => (
                  <article className="teacher-camera-card" key={`${item.id}-camera`}>
                    {item.cameraCheckIn.evidence ? (
                      <img src={item.cameraCheckIn.evidence} alt={`${item.concept} camera check-in`} />
                    ) : (
                      <div className="camera-evidence-missing"><Camera size={22} /> Note only</div>
                    )}
                    <div className="camera-packet-info">
                      <span className="camera-packet-kicker">Image information</span>
                      <b className="camera-packet-title">{item.concept} - {item.cameraCheckIn.purpose}</b>
                      <div className="camera-packet-meta">
                        <div>
                          <span>Student</span>
                          <strong>{item.rollNo ? `Roll No ${item.rollNo}` : item.studentName}</strong>
                        </div>
                        <div>
                          <span>Evidence</span>
                          <strong>{item.cameraCheckIn.evidence ? "Camera snapshot" : "Teacher note only"}</strong>
                        </div>
                        <div>
                          <span>Captured</span>
                          <strong>{item.cameraCheckIn.capturedAt || "Attached to diagnosis"}</strong>
                        </div>
                        <div>
                          <span>Confidence</span>
                          <strong>{item.confidence}/5</strong>
                        </div>
                      </div>
                      <p className="camera-packet-note">{item.cameraCheckIn.teacherQuestion || item.cameraCheckIn.summary || "No teacher note added."}</p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="panel full-width">
            <h2>Recent Responses</h2>
            {visibleTeacherResponses.length === 0 && <p>No responses match this filter yet.</p>}
            {visibleTeacherResponses.slice(-8).reverse().map((item) => (
              <div className="response" key={item.id}>
                <p><b>{item.rollNo ? `Roll No ${item.rollNo}` : item.studentName}</b> - {item.concept} ({displayDifficulty(item.difficulty)})</p>
                <p>Answer: {item.answer || "Blank"} | Correct: {item.correctAnswer} | Confidence: {item.confidence}/5</p>
                <p>Detected: {item.detection.type} | Severity: {item.detection.severity}</p>
                <p>Explain-back: {item.explainBackQuality || "Not attempted"} | Login: {item.loginType} | Synced: {item.synced ? "Yes" : "No"}</p>
                {item.cameraCheckIn?.reviewState === "Teacher review needed" && (
                  <p className="camera-response-note"><Camera size={14} /> Camera check-in: {item.cameraCheckIn.purpose} - {item.cameraCheckIn.teacherQuestion || "visual evidence attached"}</p>
                )}
              </div>
            ))}
          </section>
        </main>
      )}
      </div>
    </div>
  );
}
