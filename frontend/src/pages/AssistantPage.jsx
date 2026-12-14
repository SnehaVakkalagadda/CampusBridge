import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Bot,
  ClipboardCheck,
  FileCheck2,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { api } from '../api/client';
import QuickExitButton from '../components/QuickExitButton';
import SafetyNetLine from '../components/SafetyNetLine';
import { PriorityBadge, TriageLevelBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

const SAMPLE_PROMPTS = [
  'My fee reimbursement is verified on portal but not credited yet. Who can help?',
  'Discrete Math Unit 3 notes and lab manual are missing before exam!',
  'How do I prepare for 1st year C programming lab viva?',
  'Feeling overwhelmed and anxious before exams, need someone to talk to',
  'Fees katte last date entha? (Telugu/Casual)',
  'Scholarship paisa kab aayega? (Hindi/Casual)',
];

export default function AssistantPage() {
  const { user, showToast } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: "Hi! I'm the CampusBridge Triage Assistant. Write in everyday language (English, casual Hindi, or Telugu phrases work too). I'll check approved college documents first, and if needed, prepare a clean routing summary so you don't have to repeat your story.",
      triage: null,
    },
  ]);
  const endRef = useRef(null);
  const initialHandled = useRef(false);

  const sendMessage = async (textToSend) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;

    setMessages((prev) => [...prev, { sender: 'user', text: clean }]);
    setInput('');
    setSending(true);
    try {
      const res = await api.assistantChat(
        clean,
        user?.student_profile?.branch || 'CSE',
        user?.student_profile?.year || 1
      );
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: res.needs_clarification ? res.clarifying_question : res.reply,
          triage: res,
          originalQuestion: clean,
        },
      ]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (location.state?.initialPrompt && !initialHandled.current) {
      initialHandled.current = true;
      sendMessage(location.state.initialPrompt);
    }
  }, [location.state]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleVoice = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast('Voice input is not supported in this browser; please type naturally.', 'info');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.start();
  };

  const handleAction = (action, triage, originalQuestion) => {
    if (action.action === 'navigate') {
      navigate(action.path);
    } else if (action.action === 'route_query') {
      navigate('/ask-privately', {
        state: {
          prefill: {
            title: originalQuestion?.slice(0, 100) || triage.concise_summary,
            description: originalQuestion || triage.concise_summary,
            category_slug: action.category_slug || triage.category_slug,
            priority: action.priority || triage.priority,
            is_anonymous: triage.is_sensitive,
          },
        },
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Quick Support Chat
          </h1>
          <p className="text-sm text-slate-600">
            Understands English, Hindi, and Telugu phrases, checks safety first, and cites approved campus sources.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/support-navigator"
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            Talk to a person instead
          </Link>
          <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
            <Sparkles className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
            <span>Rules engine (offline demo mode)</span>
          </div>
          <QuickExitButton />
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Chat Column */}
        <div className="lg:col-span-8 glass-card flex flex-col h-[72vh] min-h-[520px] overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex gap-3 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.sender === 'bot' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white mt-1">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div className={`max-w-[88%] space-y-3 ${msg.sender === 'user' ? 'items-end' : ''}`}>
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                      msg.sender === 'user'
                        ? 'bg-navy-900 text-white rounded-br-sm'
                        : 'bg-slate-100/90 text-slate-800 rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {/* Safety / Crisis Panel if imminent */}
                  {msg.triage?.safety?.level === 'imminent' && (
                    <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 space-y-3">
                      <div className="flex items-center gap-2 text-rose-900 font-bold text-sm">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
                        <span>Immediate confidential support is available right now</span>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2 text-xs">
                        {(msg.triage.crisis_contacts || []).map((c, cIdx) => (
                          <div key={cIdx} className="rounded-xl border border-rose-200 bg-white p-3">
                            <div className="font-bold text-navy-900 flex items-center gap-1.5">
                              <PhoneCall className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
                              {c.name}
                            </div>
                            <div className="mt-1 font-semibold text-rose-800">{c.contact}</div>
                            <div className="text-[11px] text-slate-600">{c.hours}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Structured Triage Routing Result Card */}
                  {msg.triage && !msg.triage.needs_clarification && msg.triage?.safety?.level !== 'imminent' && (
                    <div className="rounded-2xl border border-teal-200 bg-white p-4 shadow-soft space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <TriageLevelBadge level={msg.triage.triage_level} />
                        <PriorityBadge priority={msg.triage.priority} />
                      </div>

                      <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100">
                          <span className="text-slate-500 block">Detected Category</span>
                          <span className="font-bold text-navy-900">{msg.triage.category_name}</span>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-100">
                          <span className="text-slate-500 block">Recommended Destination</span>
                          <span className="font-bold text-teal-700">{msg.triage.destination}</span>
                        </div>
                      </div>

                      <div className="rounded-xl bg-teal-50/50 border border-teal-100 p-3 text-xs">
                        <div className="font-bold text-teal-900 mb-0.5">
                          Concise Staff Summary (No Repeating Yourself)
                        </div>
                        <p className="text-slate-700">{msg.triage.concise_summary}</p>
                      </div>

                      {msg.triage.official_sources?.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-navy-900">
                            <FileCheck2 className="h-3.5 w-3.5 text-teal-600" />
                            Approved College Sources
                          </div>
                          {msg.triage.official_sources.map((src) => (
                            <div
                              key={src.id}
                              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2 font-semibold text-navy-900">
                                <span>{src.title}</span>
                                <span className="text-[11px] text-teal-700">{src.source_code}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.triage.matched_resources?.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-navy-900">
                            <BookOpen className="h-3.5 w-3.5 text-sky-600" />
                            Matching Academic Resources
                          </div>
                          {msg.triage.matched_resources.map((r) => (
                            <div
                              key={r.id}
                              className="flex items-center justify-between rounded-xl border border-sky-100 bg-sky-50/50 px-3 py-2 text-xs"
                            >
                              <div>
                                <div className="font-semibold text-navy-900">{r.title}</div>
                                <div className="text-[11px] text-slate-500">
                                  {r.department} · Year {r.year} · {r.resource_type}
                                </div>
                              </div>
                              <button
                                onClick={() => navigate('/resources')}
                                className="text-xs font-bold text-sky-700 hover:underline"
                              >
                                Open
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.triage.matched_faqs?.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-xs font-bold text-indigo-900">
                            Peer Senior FAQs (Separate from Official Rules)
                          </div>
                          {msg.triage.matched_faqs.map((f) => (
                            <div
                              key={f.id}
                              className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 text-xs text-indigo-950"
                            >
                              {f.title}
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.triage.office_checklists?.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                            <ClipboardCheck className="h-3.5 w-3.5 text-amber-600" />
                            Before Visiting In Person — Required Documents
                          </div>
                          {msg.triage.office_checklists.map((chk) => (
                            <div
                              key={chk.id}
                              className="rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2.5 text-xs space-y-1"
                            >
                              <div className="font-bold text-navy-900">
                                {chk.visit_purpose}{' '}
                                <span className="font-normal text-slate-600">
                                  ({chk.office_counter})
                                </span>
                              </div>
                              <ul className="list-disc pl-4 text-[11px] text-slate-700 space-y-0.5">
                                {chk.required_documents.map((docItem, dIdx) => (
                                  <li key={dIdx}>{docItem}</li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        {msg.triage.suggested_actions?.map((act, aIdx) => (
                          <button
                            key={aIdx}
                            onClick={() => handleAction(act, msg.triage, msg.originalQuestion)}
                            className={aIdx === 0 ? 'btn-primary text-xs py-2' : 'btn-secondary text-xs py-2'}
                          >
                            {act.label}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        ))}
                      </div>

                      <SafetyNetLine />
                    </div>
                  )}
                </div>

                {msg.sender === 'user' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-white mt-1">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500 pl-11">
                <span className="h-2 w-2 rounded-full bg-teal-500 animate-bounce" />
                Analyzing intent &amp; checking approved college docs...
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="border-t border-slate-200 bg-white p-3 sm:p-4 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={handleVoice}
              title="Voice Question"
              aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
              className={`rounded-xl border p-2.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                listening
                  ? 'border-rose-300 bg-rose-50 text-rose-600 animate-pulse'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
            </button>
            <label htmlFor="assistant-chat-input" className="sr-only">
              Type your question
            </label>
            <input
              id="assistant-chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything naturally (English, Hindi, or Telugu phrases)..."
              className="input-field flex-1"
            />
            <button type="submit" disabled={sending || !input.trim()} className="btn-primary" aria-label="Send message">
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>

        {/* Right Guardrails & Sample Prompts */}
        <div className="lg:col-span-4 space-y-4">
          <div className="glass-card p-5 space-y-3">
            <h2 className="text-sm font-bold text-navy-900">Try Sample Student Queries</h2>
            <p className="text-xs text-slate-500">
              Click any prompt to see live triage classification, source citations, and routing:
            </p>
            <div className="space-y-2">
              {SAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => sendMessage(prompt)}
                  className="w-full text-left rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50/60 transition"
                >
                  “{prompt}”
                </button>
              ))}
            </div>
          </div>

          <div className="glass-card p-5 space-y-2.5 bg-teal-50/40 border-teal-200/70">
            <div className="flex items-center gap-2 text-xs font-bold text-teal-900">
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              Responsible AI &amp; Policy Guardrails
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
              <li>Never invents college rules, fee waivers, or exam dates.</li>
              <li>Always cites approved circulars or routes to human staff.</li>
              <li>Urgent wellbeing &amp; medical needs bypass normal queues.</li>
              <li>Private conversations are never used for model training.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
