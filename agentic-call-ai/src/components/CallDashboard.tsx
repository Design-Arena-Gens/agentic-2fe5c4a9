"use client";

import { useMemo, useState, useCallback, useRef, useEffect } from "react";
import {
  AgentKnowledge,
  AgentContext,
  AgentResponse,
  CallStage,
  TranscriptEntry,
  createInitialContext,
  defaultKnowledge,
  generateAgentTurn,
  generateCallSummary,
} from "@/lib/agent";

type CallStatus = "new" | "in-progress" | "completed";

interface CallQueueItem {
  id: string;
  callerName: string;
  phone: string;
  intentHint: string;
  summary: string;
  status: CallStatus;
  transcript: TranscriptEntry[];
  context: AgentContext;
  startedAt?: number;
  updatedAt?: number;
}

const queueSeed: Array<Omit<CallQueueItem, "transcript" | "context">> = [
  {
    id: "call-emma",
    callerName: "Emma Brooks",
    phone: "720-555-2014",
    intentHint: "A/C not cooling",
    summary: "Existing plan member asking for urgent same-day appointment.",
    status: "new",
    startedAt: undefined,
    updatedAt: undefined,
  },
  {
    id: "call-luis",
    callerName: "Luis Ortega",
    phone: "303-555-9921",
    intentHint: "Wants maintenance plan info",
    summary: "Prospect from spring home show seeking pricing & availability.",
    status: "new",
    startedAt: undefined,
    updatedAt: undefined,
  },
  {
    id: "call-maya",
    callerName: "Maya Chen",
    phone: "970-555-4460",
    intentHint: "Follow-up on installation",
    summary: "Customer needs update on Monday install window and thermostat setup.",
    status: "new",
    startedAt: undefined,
    updatedAt: undefined,
  },
];

function makeEntry(
  sender: TranscriptEntry["sender"],
  text: string,
): TranscriptEntry {
  return {
    id: `${sender}-${crypto.randomUUID?.() ?? Math.random().toString(16).slice(2)}`,
    sender,
    text,
    timestamp: Date.now(),
  };
}

const statusStyles: Record<CallStatus, string> = {
  "new": "bg-amber-500/10 text-amber-500",
  "in-progress": "bg-emerald-500/10 text-emerald-500",
  "completed": "bg-sky-500/10 text-sky-500",
};

export function CallDashboard() {
  const [knowledge, setKnowledge] = useState<AgentKnowledge>(defaultKnowledge);
  const [calls, setCalls] = useState<CallQueueItem[]>(() =>
    queueSeed.map((call) => ({
      ...call,
      transcript: [],
      context: createInitialContext(),
    })),
  );
  const [activeCallId, setActiveCallId] = useState<string>(queueSeed[0]?.id ?? "");
  const [callerInput, setCallerInput] = useState("Hi, my air conditioner stopped cooling today and I need somebody out ASAP.");
  const [isProcessing, setIsProcessing] = useState(false);

  const transcriptRef = useRef<HTMLDivElement | null>(null);

  const activeCall = useMemo(
    () => calls.find((call) => call.id === activeCallId),
    [calls, activeCallId],
  );

  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [activeCall?.transcript.length]);

  const updateCall = useCallback(
    (callId: string, update: (prev: CallQueueItem) => CallQueueItem) => {
      setCalls((prev) => prev.map((call) => (call.id === callId ? update(call) : call)));
    },
    [],
  );

  const startCall = useCallback(() => {
    if (!activeCall) return;

    if (activeCall.status === "completed") return;

    updateCall(activeCall.id, (call) => {
      const context = { ...createInitialContext(), stage: "introduction" as CallStage };
      const welcomeMessage = `Thanks for calling ${knowledge.businessName}. This is your virtual scheduling agent speaking. How can I help you today?`;
      const transcript = call.transcript.length
        ? call.transcript
        : [makeEntry("agent", welcomeMessage)];
      return {
        ...call,
        status: "in-progress",
        startedAt: call.startedAt ?? Date.now(),
        updatedAt: Date.now(),
        context: { ...context, lastAgentMessage: welcomeMessage },
        transcript,
      };
    });
  }, [activeCall, knowledge, updateCall]);

  const resetCall = useCallback(() => {
    if (!activeCall) return;
    updateCall(activeCall.id, (call) => ({
      ...call,
      status: "new",
      transcript: [],
      context: createInitialContext(),
      startedAt: undefined,
      updatedAt: undefined,
    }));
  }, [activeCall, updateCall]);

  const processCallerMessage = useCallback(async () => {
    if (!activeCall || !callerInput.trim()) return;
    if (activeCall.status === "new") {
      startCall();
    }
    const text = callerInput.trim();
    setCallerInput("");
    setIsProcessing(true);

    updateCall(activeCall.id, (call) => {
      const callerEntry = makeEntry("caller", text);
      const transcript = [...call.transcript, callerEntry];
      const agentResult: AgentResponse = generateAgentTurn(
        text,
        call.context,
        transcript,
        knowledge,
      );
      const agentEntry = makeEntry("agent", agentResult.reply);

      return {
        ...call,
        status: agentResult.callShouldEnd ? "completed" : "in-progress",
        transcript: [...transcript, agentEntry],
        context: agentResult.updatedContext,
        updatedAt: Date.now(),
      };
    });

    setTimeout(() => setIsProcessing(false), 320);
  }, [activeCall, callerInput, knowledge, startCall, updateCall]);

  const completeCall = useCallback(() => {
    if (!activeCall) return;
    updateCall(activeCall.id, (call) => ({
      ...call,
      status: "completed",
      context: { ...call.context, stage: "completed" as CallStage },
      updatedAt: Date.now(),
    }));
  }, [activeCall, updateCall]);

  const callSummary = useMemo(() => {
    if (!activeCall) {
      return { headline: "No call selected", details: [], followUps: [] };
    }
    return generateCallSummary(activeCall.context, knowledge);
  }, [activeCall, knowledge]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 py-10 lg:flex-row">
        <aside className="flex w-full flex-col gap-4 rounded-2xl border border-white/10 bg-white/5 p-6 shadow-xl lg:w-80 lg:sticky lg:top-10 lg:h-fit">
          <header>
            <p className="text-sm uppercase tracking-[0.2em] text-slate-400">Call Queue</p>
            <h1 className="mt-2 text-2xl font-semibold">AI Agent Dispatch</h1>
            <p className="mt-2 text-sm text-slate-400">
              Select a caller to open an AI-guided workspace.
            </p>
          </header>
          <div className="flex flex-col gap-3">
            {calls.map((call) => (
              <button
                key={call.id}
                type="button"
                onClick={() => setActiveCallId(call.id)}
                className={`rounded-xl border border-white/10 bg-white/5 p-4 text-left transition hover:border-emerald-400/40 hover:bg-emerald-500/5 ${
                  call.id === activeCallId ? "ring-2 ring-emerald-400/60" : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[call.status]}`}>
                    {call.status === "new" && "Waiting"}
                    {call.status === "in-progress" && "Active"}
                    {call.status === "completed" && "Wrapped"}
                  </div>
                  <span className="text-xs text-slate-400">{call.phone}</span>
                </div>
                <h2 className="mt-3 text-lg font-semibold">{call.callerName}</h2>
                <p className="mt-1 text-sm text-emerald-300">{call.intentHint}</p>
                <p className="mt-2 text-sm text-slate-300">{call.summary}</p>
              </button>
            ))}
          </div>
        </aside>

        <main className="flex-1 space-y-6 rounded-2xl border border-white/10 bg-white/5 p-6 shadow-xl">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.2em] text-slate-400">Active Call</p>
              <h2 className="mt-2 text-3xl font-semibold">
                {activeCall ? `${activeCall.callerName} • ${activeCall.phone}` : "Select a call"}
              </h2>
              {activeCall && (
                <p className="mt-2 text-sm text-slate-300">
                  {activeCall.summary}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={startCall}
                className="rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-emerald-950 shadow hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-emerald-900 disabled:text-emerald-300"
                disabled={!activeCall || activeCall.status === "completed"}
              >
                {activeCall?.status === "in-progress" ? "Resume" : "Start Call"}
              </button>
              <button
                type="button"
                onClick={completeCall}
                className="rounded-full border border-white/20 px-5 py-2 text-sm font-semibold text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:border-white/10 disabled:text-slate-500"
                disabled={!activeCall || activeCall.status === "completed"}
              >
                Wrap Call
              </button>
              <button
                type="button"
                onClick={resetCall}
                className="rounded-full border border-red-500/40 px-5 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/10"
                disabled={!activeCall}
              >
                Reset
              </button>
            </div>
          </div>

          <section className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="flex h-[480px] flex-col rounded-xl border border-white/10 bg-slate-900/60">
              <header className="flex items-center justify-between border-b border-white/10 px-6 py-4">
                <div>
                  <h3 className="text-lg font-semibold">Real-time Transcript</h3>
                  <p className="text-sm text-slate-400">
                    AI assistant keeps the conversation on script, capturing intents & next steps.
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    activeCall ? statusStyles[activeCall.status] : "bg-slate-700 text-slate-300"
                  }`}
                >
                  {activeCall ? activeCall.status.toUpperCase() : "IDLE"}
                </span>
              </header>
              <div ref={transcriptRef} className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
                {activeCall?.transcript.length ? (
                  activeCall.transcript.map((entry) => (
                    <div
                      key={entry.id}
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow ${
                        entry.sender === "agent"
                          ? "ml-auto bg-emerald-400/20 text-emerald-100"
                          : entry.sender === "caller"
                            ? "bg-slate-800 text-slate-100"
                            : "mx-auto bg-slate-700 text-slate-100"
                      }`}
                    >
                      <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">
                        {entry.sender === "agent" ? "Agent" : entry.sender === "caller" ? "Caller" : "System"}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-base">{entry.text}</p>
                    </div>
                  ))
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-500">
                    Start the call to let the AI agent take over the conversation.
                  </div>
                )}
              </div>
              <footer className="border-t border-white/10 bg-slate-900/80 px-6 py-4">
                <form
                  className="flex flex-col gap-3 sm:flex-row"
                  onSubmit={(event) => {
                    event.preventDefault();
                    processCallerMessage();
                  }}
                >
                  <textarea
                    value={callerInput}
                    onChange={(event) => setCallerInput(event.target.value)}
                    placeholder="Type what the caller says..."
                    className="min-h-[60px] flex-1 rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400/60 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!callerInput.trim() || !activeCall || isProcessing}
                    className="h-fit rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-emerald-950 shadow hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-emerald-900 disabled:text-emerald-300"
                  >
                    {isProcessing ? "Thinking" : "Send as Caller"}
                  </button>
                </form>
              </footer>
            </div>

            <div className="flex h-[480px] flex-col gap-4 rounded-xl border border-white/10 bg-slate-900/60 p-6">
              <div>
                <h3 className="text-lg font-semibold">Agent Intelligence</h3>
                <p className="mt-1 text-sm text-slate-400">
                  Knowledge grounding and playbook powering the assistant.
                </p>
              </div>
              <div className="space-y-4 overflow-y-auto pr-2">
                <section className="rounded-lg border border-white/10 bg-slate-900/70 p-4">
                  <h4 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-300">
                    Brand Profile
                  </h4>
                  <p className="mt-2 text-base font-semibold">{knowledge.businessName}</p>
                  <p className="text-sm text-emerald-200">{knowledge.tagline}</p>
                  <p className="mt-2 text-xs text-slate-400">{knowledge.location}</p>
                </section>

                <section className="rounded-lg border border-white/10 bg-slate-900/70 p-4">
                  <h4 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-300">
                    Service Catalog
                  </h4>
                  <ul className="mt-3 space-y-3 text-sm text-slate-200">
                    {knowledge.services.map((service) => (
                      <li key={service.name} className="rounded-lg border border-white/10 bg-slate-950/40 p-3">
                        <p className="flex items-center justify-between text-base font-semibold text-emerald-200">
                          <span>{service.name}</span>
                          <span>{service.price}</span>
                        </p>
                        <p className="mt-1 text-xs uppercase tracking-[0.12em] text-slate-400">
                          {service.duration}
                        </p>
                        <p className="mt-2 text-sm text-slate-300">{service.description}</p>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-lg border border-white/10 bg-slate-900/70 p-4">
                  <h4 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-300">
                    Operating Hours
                  </h4>
                  <ul className="mt-2 space-y-1 text-sm text-slate-200">
                    {knowledge.hours.map((slot) => (
                      <li key={slot.label} className="flex items-center justify-between rounded-md bg-slate-950/40 px-3 py-2 text-xs uppercase tracking-[0.12em] text-slate-400">
                        <span>{slot.label}</span>
                        <span className="text-slate-200 normal-case tracking-normal">{slot.value}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-lg border border-white/10 bg-slate-900/70 p-4">
                  <h4 className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-300">
                    Policies & Promises
                  </h4>
                  <ul className="mt-3 space-y-2 text-sm text-slate-200">
                    {knowledge.policies.map((policy) => (
                      <li key={policy} className="relative pl-4 text-slate-300">
                        <span className="absolute left-0 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
                        {policy}
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-lg border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-200">
                  <p>Primary inbox: {knowledge.contactEmail}</p>
                  <p>Escalations: {knowledge.escalationContact}</p>
                </section>

                <section className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm text-slate-200">
                  <h4 className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-200">
                    Customize Agent Voice
                  </h4>
                  <div className="mt-3 space-y-3">
                    <label className="flex flex-col gap-1 text-xs uppercase tracking-[0.16em] text-emerald-200">
                      Business Name
                      <input
                        value={knowledge.businessName}
                        onChange={(event) =>
                          setKnowledge((prev) => ({ ...prev, businessName: event.target.value }))
                        }
                        className="rounded-lg border border-emerald-500/40 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 focus:border-emerald-300 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs uppercase tracking-[0.16em] text-emerald-200">
                      Tagline
                      <input
                        value={knowledge.tagline}
                        onChange={(event) =>
                          setKnowledge((prev) => ({ ...prev, tagline: event.target.value }))
                        }
                        className="rounded-lg border border-emerald-500/40 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 focus:border-emerald-300 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs uppercase tracking-[0.16em] text-emerald-200">
                      Contact Email
                      <input
                        value={knowledge.contactEmail}
                        onChange={(event) =>
                          setKnowledge((prev) => ({ ...prev, contactEmail: event.target.value }))
                        }
                        className="rounded-lg border border-emerald-500/40 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 focus:border-emerald-300 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs uppercase tracking-[0.16em] text-emerald-200">
                      Escalation Contact
                      <input
                        value={knowledge.escalationContact}
                        onChange={(event) =>
                          setKnowledge((prev) => ({ ...prev, escalationContact: event.target.value }))
                        }
                        className="rounded-lg border border-emerald-500/40 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 focus:border-emerald-300 focus:outline-none"
                      />
                    </label>
                  </div>
                </section>
              </div>
            </div>
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-6">
              <h3 className="text-lg font-semibold">Call Summary</h3>
              <p className="mt-1 text-sm text-slate-400">Live synopsis drafted automatically by the agent.</p>
              <div className="mt-4 space-y-2 text-sm text-slate-200">
                <p className="rounded-lg bg-emerald-500/10 px-4 py-3 font-semibold text-emerald-200">
                  {callSummary.headline}
                </p>
                {callSummary.details.length ? (
                  <ul className="space-y-2">
                    {callSummary.details.map((detail) => (
                      <li key={detail} className="rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2">
                        {detail}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500">Call hasn&apos;t started yet.</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-6">
              <h3 className="text-lg font-semibold">Next Actions</h3>
              <p className="mt-1 text-sm text-slate-400">
                Action items suggested by the automation for a human teammate.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-slate-200">
                {callSummary.followUps.length ? (
                  callSummary.followUps.map((item) => (
                    <li key={item} className="flex items-start gap-3 rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2">
                      <span className="mt-1 inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400"></span>
                      <span>{item}</span>
                    </li>
                  ))
                ) : (
                  <li className="rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-slate-500">
                    Pending call context before tasks are generated.
                  </li>
                )}
              </ul>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
