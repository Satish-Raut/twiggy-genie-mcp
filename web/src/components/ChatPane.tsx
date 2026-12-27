import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  api,
  streamChat,
  type CartView,
  type ChatItem,
  type OrderView,
  type ToolTrace,
  type UserProfile,
} from '../api';
import { MarkdownMessage } from './MarkdownMessage';

interface ChatPaneProps {
  user: UserProfile;
  messages: ChatItem[];
  setMessages: React.Dispatch<React.SetStateAction<ChatItem[]>>;
  onCartUpdate: (cart: CartView) => void;
  onOrderUpdate: (order: OrderView) => void;
}

const ToolTraceGroup: React.FC<{ traces: ToolTrace[] }> = ({ traces }) => {
  const [expanded, setExpanded] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const totalMs = traces.reduce((acc, t) => acc + (t.duration_ms || 0), 0);
  const hasError = traces.some((t) => t.is_error);
  const running = traces.some((t) => t.duration_ms === undefined);

  return (
    <div className="mb-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
          hasError
            ? 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100/70'
            : running
              ? 'bg-orange-50 border-orange-200 text-orange-700'
              : 'bg-zinc-100 border-zinc-200 text-zinc-600 hover:bg-zinc-200/70'
        }`}
      >
        <Wrench className="w-3.5 h-3.5" />
        <span>
          {running
            ? `Running ${traces.length} step${traces.length > 1 ? 's' : ''}...`
            : `${traces.length} MCP step${traces.length > 1 ? 's' : ''} completed (${totalMs}ms)`}
        </span>
        {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
      </button>

      {expanded && (
        <div className="mt-2 space-y-1.5 rounded-xl bg-zinc-50 border border-zinc-200 p-2.5">
          {traces.map((trace) => {
            const isOpen = openId === trace.id;
            return (
              <div key={trace.id} className="rounded-lg bg-white border border-zinc-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : trace.id)}
                  className="w-full px-3 py-2 flex items-center justify-between text-xs hover:bg-zinc-50 transition"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-zinc-800">{trace.tool}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        trace.duration_ms === undefined
                          ? 'bg-zinc-100 text-zinc-600'
                          : trace.is_error
                            ? 'bg-red-100 text-red-700'
                            : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {trace.duration_ms === undefined ? 'running' : trace.is_error ? 'blocked' : 'ok'}
                    </span>
                  </div>
                  {trace.duration_ms !== undefined && (
                    <span className="text-zinc-500 font-mono">{trace.duration_ms}ms</span>
                  )}
                </button>
                {isOpen && (
                  <div className="px-3 py-2 border-t border-zinc-100 bg-zinc-50 text-[12px] font-mono text-zinc-600 space-y-1 max-h-48 overflow-auto custom-scroll">
                    <div>
                      <span className="font-semibold text-zinc-800">args:</span> {JSON.stringify(trace.args)}
                    </div>
                    {trace.result !== undefined && (
                      <div className="break-all">
                        <span className="font-semibold text-zinc-800">result:</span>{' '}
                        {JSON.stringify(trace.result).slice(0, 800)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ChatPane: React.FC<ChatPaneProps> = ({ user, messages, setMessages, onCartUpdate, onOrderUpdate }) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [mealPeriod, setMealPeriod] = useState('Meal');
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [liveStatus, setLiveStatus] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .suggestions()
      .then((res) => {
        setSuggestions(res.prompts);
        setMealPeriod(res.meal_period);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessage = async (
    textOverride?: string,
    approval?: { confirmationId?: string; highValueConfirmed?: boolean },
  ) => {
    const content = (textOverride ?? input).trim();
    if (!content || sending) return;
    setInput('');
    setLiveStatus('');
    setSending(true);

    const userMsg: ChatItem = { id: `u_${Date.now()}`, role: 'user', content };
    const assistantId = `a_${Date.now()}`;
    const assistantMsg: ChatItem = { id: assistantId, role: 'assistant', content: '', toolTraces: [] };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, assistantMsg]);
    const previousPreview = [...messages].reverse().find((message) => message.pendingConfirmationId);
    const orderApproval = approval || (previousPreview
      ? {
          confirmationId: previousPreview.pendingConfirmationId,
          highValueConfirmed: previousPreview.requiresHighValueConfirm,
        }
      : {});

    let finalReply = '';

    await streamChat(
      nextHistory.map((m) => ({ role: m.role, content: m.content })),
      {
        onToken: (chunk) => {
          setLiveStatus('');
          finalReply += chunk;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + chunk } : m)),
          );
        },
        onStatus: (msg) => {
          setLiveStatus(msg);
        },
        onToolCall: (tc) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, toolTraces: [...(m.toolTraces || []), tc] } : m,
            ),
          );
        },
        onToolResult: (tc) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    toolTraces: (m.toolTraces || []).map((existing) => (existing.id === tc.id ? tc : existing)),
                  }
                : m,
            ),
          );
        },
        onCartUpdate,
        onOrderUpdate: (order) => {
          onOrderUpdate(order);
          setMessages((prev) =>
            prev.map((message) =>
              message.pendingConfirmationId === order.confirmation_id
                ? { ...message, pendingConfirmationId: undefined }
                : message,
            ),
          );
        },
        onDone: (meta) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    latencyMs: meta.latency_ms,
                    pendingConfirmationId: meta.pending_confirmation_id,
                    requiresHighValueConfirm: meta.requires_high_value_confirm,
                  }
                : m,
            ),
          );
          if (speakReplies && 'speechSynthesis' in window && finalReply) {
            const utter = new SpeechSynthesisUtterance(finalReply.replace(/[*|#`_]/g, '').slice(0, 320));
            window.speechSynthesis.speak(utter);
          }
        },
        onError: (msg) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: `Something went wrong: ${msg}` } : m)),
          );
        },
      },
      orderApproval,
    );

    setSending(false);
  };

  const toggleVoice = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;
    if (!SpeechRec) return;
    if (listening) {
      setListening(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput(transcript);
        sendMessage(transcript);
      }
    };
    rec.start();
  };

  return (
    <div className="surface-card rounded-2xl flex flex-col h-[calc(100vh-128px)] overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between bg-white">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-zinc-900">Order with Genie</h2>
            <p className="text-[13px] text-zinc-500 flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
              {user.diet.charAt(0).toUpperCase() + user.diet.slice(1)}
              {user.allergens.length > 0 ? ` • Avoiding ${user.allergens.join(', ')}` : ''} • {user.city}
            </p>
          </div>
        </div>
        <button
          onClick={() => setSpeakReplies((s) => !s)}
          title="Read replies aloud"
          className={`p-2.5 rounded-xl border transition ${
            speakReplies
              ? 'bg-orange-50 border-orange-300 text-orange-600'
              : 'bg-zinc-50 border-zinc-200 text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100'
          }`}
        >
          {speakReplies ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto custom-scroll p-6 space-y-5 bg-[#FAF9F7]">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto py-8">
            <h3 className="font-display text-3xl font-extrabold text-zinc-900 tracking-tight">
              Hungry? Tell us what you’re craving for {mealPeriod.toLowerCase()}.
            </h3>
            <p className="text-[15px] text-zinc-600 mt-3 leading-relaxed">
              Type or speak in English or Hinglish. We automatically respect your diet, block allergens, and ask before
              placing every order.
            </p>

            <div className="grid sm:grid-cols-2 gap-3 mt-8 w-full">
              {suggestions.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => sendMessage(prompt)}
                  className="text-left p-4 rounded-xl bg-white hover:bg-orange-50/60 border border-zinc-200 hover:border-orange-300 text-[14px] font-medium text-zinc-700 transition shadow-sm"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={
                  m.role === 'user'
                    ? 'max-w-[78%] bg-orange-600 text-white rounded-2xl rounded-br-sm px-5 py-3 shadow-sm'
                    : 'max-w-[92%] w-full sm:w-auto bg-white border border-zinc-200 text-zinc-800 rounded-2xl rounded-bl-sm px-5 py-4 shadow-sm'
                }
              >
                {m.role === 'assistant' && m.toolTraces && m.toolTraces.length > 0 && (
                  <ToolTraceGroup traces={m.toolTraces} />
                )}

                {m.content ? (
                  <MarkdownMessage content={m.content} inverted={m.role === 'user'} />
                ) : (
                  <div className="flex items-center gap-2 text-[14px] text-zinc-500 py-1">
                    <span className="w-2 h-2 rounded-full bg-orange-500 animate-bounce" />
                    <span className="w-2 h-2 rounded-full bg-orange-400 animate-bounce [animation-delay:120ms]" />
                    <span className="w-2 h-2 rounded-full bg-orange-300 animate-bounce [animation-delay:240ms]" />
                    <span className="ml-1">{liveStatus || 'Finding the best options for you...'}</span>
                  </div>
                )}

                {m.role === 'assistant' && m.pendingConfirmationId && (
                  <div className="mt-4 pt-3 border-t border-zinc-100 flex flex-wrap items-center gap-2.5">
                    <button
                      onClick={() =>
                        sendMessage(
                          m.requiresHighValueConfirm
                            ? 'Yes, I explicitly confirm this high-value order total above ₹2,000. Please place the order.'
                            : 'Yes, confirm and place the order.',
                          {
                            confirmationId: m.pendingConfirmationId,
                            highValueConfirmed: m.requiresHighValueConfirm,
                          },
                        )
                      }
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[14px] font-semibold inline-flex items-center gap-2 transition shadow-sm"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      {m.requiresHighValueConfirm ? 'Confirm High-Value Order' : 'Yes, Place Order'}
                    </button>
                    <button
                      onClick={() => sendMessage('Wait, let me change my cart.')}
                      className="px-4 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-[14px] font-medium transition"
                    >
                      Edit cart
                    </button>
                  </div>
                )}

                {m.role === 'assistant' && m.latencyMs !== undefined && (
                  <p className="text-[12px] text-zinc-400 mt-3">
                    Answered in {(m.latencyMs / 1000).toFixed(1)}s
                  </p>
                )}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="p-4 border-t border-zinc-200 bg-white flex items-center gap-2.5"
      >
        <button
          type="button"
          onClick={toggleVoice}
          title="Speak your order"
          className={`p-3 rounded-xl border transition shrink-0 ${
            listening
              ? 'bg-red-50 border-red-300 text-red-600 animate-pulse'
              : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100'
          }`}
        >
          {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder='Try "spicy veg under ₹300" or "make it two"...'
          disabled={sending}
          className="flex-1 bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 text-[15px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-100 transition"
        />

        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="brand-btn px-4 py-3 rounded-xl inline-flex items-center gap-2 text-[14px] font-semibold disabled:opacity-40 shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
};
