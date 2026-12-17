"use client";

import React, {
  useState,
  useRef,
  useEffect,
  useMemo,
  useCallback,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Sparkles,
  ArrowUp,
  Plus,
  Search,
  Loader2,
  Copy,
  Check,
  RotateCw,
  Compass,
  Anchor,
  Ship,
  MapPin,
  CarTaxiFrontIcon,
  ArrowDown,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar } from "@/components/ui/avatar";
import { Spinner } from "@/components/ui/spinner";

import NoticeCarousel, {
  Notice,
  noticeStyles,
} from "./notice-carousel";
import MarkdownMessage from "./markdown-message";
import { MessageSkeleton } from "./message-skeleton";

import {
  appendMessage,
  createMessageId,
  deleteConversation,
  getChatState,
  saveConversationId,
  type StoredMessage,
} from "@/lib/chatStorage";

/* =========================================================
   TYPES
========================================================= */

type Message = StoredMessage;

interface ChatV5Props {
  notices: Notice[];
  onMapLinkClick?: (href: string) => void;
  className?: string;
}

interface StreamEvent {
  type?: string;
  delta?: string;
  tool?: string;
  query?: string;
  message?: string;
  conversationId?: string;
  model?: string;
  provider?: string;
  toolCalls?: number;
}

type MessageRowProps = {
  message: Message;
  index: number;
  isLastAssistant: boolean;
  loading: boolean;
  copiedIndex: number | null;
  onCopy: (text: string, index: number) => void;
  onRetry: () => void;
  onMapLinkClick?: (href: string) => void;
};

/* =========================================================
   HELPERS
========================================================= */

export function formatStreamedMarkdown(text: string): string {
  if (!text) return "";

  let formatted = text;

  // 1. Raw image URLs
  formatted = formatted.replace(
    /(?<!\]\()(https?:\/\/[^\s\)]+?\.(?:jpg|jpeg|png|webp|gif)(?:\?[^\s\)]*)?)/gi,
    (match) => `\n\n![Image](${match})\n\n`,
  );

  // 2. Raw URLs
  formatted = formatted.replace(
    /(?<!\]\(|!\[.*?\]\()(?<!href=")(https?:\/\/[^\s\)]+)(?!\))/gi,
    (match) => `[${match}](${match})`,
  );

  // 3. Phone numbers
  formatted = formatted.replace(
    /(?<!\[|\()(\+960\s?\d{7}\b)(?!\]|\))/gi,
    (match) => {
      const cleanNum = match.replace(/\s+/g, "");
      return `[${match}](tel:${cleanNum})`;
    },
  );

  // 4. Email addresses
  formatted = formatted.replace(
    /(?<!\[|\()([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b)(?!\]|\))/gi,
    (match) => `[${match}](mailto:${match})`,
  );

  return formatted;
}

const QUICK_PROMPTS = [
  {
    icon: Ship,
    title: "Speedboat Timings & Schedules",
    desc: "Daily departures & ferry routes",
  },
  {
    icon: MapPin,
    title: "Bikini Beach Location",
    desc: "Rules, access & map directions",
  },
  {
    icon: Anchor,
    title: "Excursions & Diving",
    desc: "Manta rays, surfing & fishing trips",
  },
  {
    icon: Compass,
    title: "Island Guesthouses",
    desc: "Local stays & contact details",
  },
  {
    icon: CarTaxiFrontIcon,
    title: "Can I get a buggy?",
    desc: "Island transport & buggy info",
  },
];

/* =========================================================
   MESSAGE ROW
========================================================= */

const MessageRow = React.memo(
  function MessageRow({
    message,
    index,
    isLastAssistant,
    loading,
    copiedIndex,
    onCopy,
    onRetry,
    onMapLinkClick,
  }: MessageRowProps) {
    const isUser = message.role === "user";

    return (
      <div
        className={`flex items-start gap-3 group ${
          isUser ? "justify-end" : "justify-start"
        }`}
      >
        {!isUser && (
          <div className="mt-0.5 hidden sm:flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
        )}

        {isUser ? (
          <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-br-sm bg-zinc-900 px-4 py-2.5 text-sm text-zinc-50 shadow-2xs dark:bg-zinc-100 dark:text-zinc-900">
            <p className="leading-relaxed whitespace-pre-wrap">
              {message.content}
            </p>
          </div>
        ) : (
          <div className="max-w-[95%] sm:max-w-[88%] space-y-1.5 w-full">
            <div className="py-1 text-sm leading-7 text-zinc-800 dark:text-zinc-200">
              {message.content ? (
                <MarkdownMessage
                  content={message.content}
                  onMapLinkClick={onMapLinkClick}
                />
              ) : (
                loading &&
                isLastAssistant && (
                  <div className="flex items-center gap-1.5 py-2 text-zinc-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 animate-bounce [animation-delay:-0.3s]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 animate-bounce [animation-delay:-0.15s]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 animate-bounce" />
                  </div>
                )
              )}
            </div>

            {message.content && (
              <div className="flex items-center gap-1 text-zinc-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => onCopy(message.content, index)}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-200 text-[11px] font-medium transition-colors"
                >
                  {copiedIndex === index ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Copied
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                {isLastAssistant && (
                  <button
                    type="button"
                    onClick={onRetry}
                    disabled={loading}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-200 text-[11px] font-medium transition-colors disabled:opacity-50"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  },
  (prev, next) =>
    prev.message === next.message &&
    prev.index === next.index &&
    prev.isLastAssistant === next.isLastAssistant &&
    prev.loading === next.loading &&
    prev.copiedIndex === next.copiedIndex &&
    prev.onCopy === next.onCopy &&
    prev.onRetry === next.onRetry &&
    prev.onMapLinkClick === next.onMapLinkClick,
);

MessageRow.displayName = "MessageRow";

/* =========================================================
   CHAT V5 COMPONENT
========================================================= */

export default function ChatV5({
  notices,
  onMapLinkClick,
  className,
}: ChatV5Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [toolStatus, setToolStatus] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(
    null,
  );
  const [showScrollButton, setShowScrollButton] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const placeholderIndexRef = useRef(0);
  const pendingAssistantUpdateRef = useRef<number | null>(null);
  const lastRenderedAssistantTextRef = useRef("");
  const shouldFollowScrollRef = useRef(true);

  const chatLimit = 20;

  /* =======================================================
     PLACEHOLDERS
  ======================================================= */

  const normalPlaceholders = useMemo(
    () => [
      "Ask anything about K. Guraidhoo...",
      "Guide me to my guesthouse.",
      "Guíame hasta mi casa de huéspedes.",
      "带我去我的旅馆。",
    ],
    [],
  );

  const limitReachedPlaceholders = useMemo(
    () => ["Message limit reached — start a new chat to continue"],
    [],
  );

  const placeholders = useMemo(
    () =>
      messages.length >= chatLimit
        ? limitReachedPlaceholders
        : normalPlaceholders,
    [messages.length, chatLimit, limitReachedPlaceholders, normalPlaceholders],
  );

  useEffect(() => {
    const interval = setInterval(() => {
      placeholderIndexRef.current =
        (placeholderIndexRef.current + 1) % placeholders.length;

      if (textareaRef.current) {
        textareaRef.current.placeholder =
          placeholders[placeholderIndexRef.current];
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [placeholders]);

  /* =======================================================
     INITIALIZE SESSION + LOCAL CHAT
  ======================================================= */

  useEffect(() => {
    let cancelled = false;

    async function initializeChat() {
      try {
        setHistoryLoading(true);

        const sessionResponse = await fetch("/api/session", {
          method: "GET",
          credentials: "include",
        });

        if (!sessionResponse.ok) {
          throw new Error("Failed to initialize chat session.");
        }

        const state = getChatState();

        if (cancelled) return;

        setMessages(
          state.messages.filter((m) => m.role !== "system"),
        );
        setConversationId(state.conversationId);
      } catch (error) {
        console.error("Failed to initialize chat:", error);
      } finally {
        if (!cancelled) {
          setHistoryLoading(false);
        }
      }
    }

    initializeChat();

    return () => {
      cancelled = true;
      abortControllerRef.current?.abort();
    };
  }, []);

  /* =======================================================
     AUTO SCROLL
  ======================================================= */

  const isNearBottom = useCallback((element: HTMLDivElement | null) => {
    if (!element) return true;
    const threshold = 140;
    const distance =
      element.scrollHeight - element.scrollTop - element.clientHeight;
    return distance <= threshold;
  }, []);

  useEffect(() => {
    const element = scrollViewportRef.current;
    if (!element) return;

    const handleScroll = () => {
      const near = isNearBottom(element);
      shouldFollowScrollRef.current = near;
      setShowScrollButton(!near && element.scrollHeight > element.clientHeight + 100);
    };

    handleScroll();
    element.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      element.removeEventListener("scroll", handleScroll);
    };
  }, [isNearBottom, historyLoading]);

  useEffect(() => {
    const element = scrollViewportRef.current;
    if (!element || !shouldFollowScrollRef.current) return;

    const behavior: ScrollBehavior = loading ? "auto" : "smooth";

    const frame = requestAnimationFrame(() => {
      const current = scrollViewportRef.current;
      if (!current) return;
      current.scrollTo({
        top: current.scrollHeight,
        behavior,
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [messages, toolStatus, loading]);

  const scrollToBottom = useCallback(() => {
    shouldFollowScrollRef.current = true;
    setShowScrollButton(false);
    scrollViewportRef.current?.scrollTo({
      top: scrollViewportRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, []);

  /* =======================================================
     SEND MESSAGE -> /api/chat/v5
  ======================================================= */

  const sendMessage = useCallback(
    async function sendMessage(customQuery?: string) {
      const query = (customQuery ?? input).trim();

      if (
        !query ||
        loading ||
        historyLoading ||
        messages.length >= chatLimit
      ) {
        return;
      }

      const userMessage: Message = {
        id: createMessageId(),
        role: "user",
        content: query,
        createdAt: Date.now(),
      };

      appendMessage(userMessage);
      setMessages((prev) => [...prev, userMessage]);

      const assistantMessageId = createMessageId();
      const assistantPlaceholder: Message = {
        id: assistantMessageId,
        role: "assistant",
        content: "",
        createdAt: Date.now(),
      };

      setMessages((prev) => [...prev, assistantPlaceholder]);
      setInput("");
      setLoading(true);
      setToolStatus(null);
      shouldFollowScrollRef.current = true;

      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }

      let fullResponseText = "";
      lastRenderedAssistantTextRef.current = "";

      const flushAssistantUpdate = () => {
        if (pendingAssistantUpdateRef.current !== null) {
          window.clearTimeout(pendingAssistantUpdateRef.current);
          pendingAssistantUpdateRef.current = null;
        }

        if (fullResponseText === lastRenderedAssistantTextRef.current) {
          return;
        }

        lastRenderedAssistantTextRef.current = fullResponseText;

        setMessages((prev) =>
          prev.map((message) =>
            message.id === assistantMessageId
              ? { ...message, content: fullResponseText }
              : message,
          ),
        );
      };

      const scheduleAssistantUpdate = () => {
        if (pendingAssistantUpdateRef.current !== null) return;

        pendingAssistantUpdateRef.current = window.setTimeout(() => {
          pendingAssistantUpdateRef.current = null;
          flushAssistantUpdate();
        }, 80);
      };

      let completed = false;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await fetch("/api/chat/v5", {
          method: "POST",
          credentials: "include",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Accept: "application/x-ndjson",
          },
          body: JSON.stringify({
            message: query,
            conversationId,
          }),
        });

        if (!res.ok) {
          const errorText = await res.text();
          console.error("API ERROR:", res.status, errorText);
          throw new Error(`API request failed: ${res.status}`);
        }

        if (!res.body) {
          throw new Error("No readable data stream available");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        const processLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) return;

          let event: StreamEvent;
          try {
            event = JSON.parse(trimmed) as StreamEvent;
          } catch (error) {
            console.error(
              "Failed to parse NDJSON line:",
              trimmed,
              error,
            );
            return;
          }

          if (event.type === "text" && typeof event.delta === "string") {
            fullResponseText += event.delta;
            scheduleAssistantUpdate();
            return;
          }

          if (event.type === "tool_start") {
            setToolStatus(
              event.query
                ? `Searching "${event.query}"...`
                : "Looking up local info...",
            );
            return;
          }

          if (event.type === "tool_end") {
            setToolStatus(null);
            return;
          }

          if (event.type === "done") {
            setToolStatus(null);
            flushAssistantUpdate();

            if (
              typeof event.conversationId === "string" &&
              event.conversationId
            ) {
              setConversationId(event.conversationId);
              saveConversationId(event.conversationId);
            }

            if (fullResponseText.trim()) {
              appendMessage({
                id: assistantMessageId,
                role: "assistant",
                content: formatStreamedMarkdown(fullResponseText),
                createdAt: Date.now(),
              });
            }

            completed = true;
            return;
          }

          if (event.type === "error") {
            const errorMessage =
              typeof event.message === "string"
                ? event.message
                : "AI streaming error";
            throw new Error(errorMessage);
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            processLine(line);
          }
        }

        buffer += decoder.decode();
        if (buffer.trim()) {
          processLine(buffer);
        }

        if (!completed) {
          throw new Error("AI response ended unexpectedly.");
        }
      } catch (error) {
        if (
          error instanceof DOMException &&
          error.name === "AbortError"
        ) {
          return;
        }

        console.error("Chat Error:", error);

        if (pendingAssistantUpdateRef.current !== null) {
          window.clearTimeout(pendingAssistantUpdateRef.current);
          pendingAssistantUpdateRef.current = null;
        }

        const fallbackMessage =
          "Something went wrong while connecting to the island AI. Please try again.";

        setMessages((prev) =>
          prev.map((message) =>
            message.id === assistantMessageId
              ? { ...message, content: fallbackMessage }
              : message,
          ),
        );
      } finally {
        if (pendingAssistantUpdateRef.current !== null) {
          window.clearTimeout(pendingAssistantUpdateRef.current);
          pendingAssistantUpdateRef.current = null;
        }

        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }

        setLoading(false);
        setToolStatus(null);
      }
    },
    [
      input,
      loading,
      historyLoading,
      messages.length,
      chatLimit,
      conversationId,
    ],
  );

  /* =======================================================
     COPY / RETRY / NEW CHAT
  ======================================================= */

  const handleCopy = useCallback((text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  }, []);

  const handleRetry = useCallback(() => {
    if (messages.length < 2 || loading) return;

    const lastUserMessage = [...messages]
      .reverse()
      .find((message) => message.role === "user");

    if (lastUserMessage) {
      sendMessage(lastUserMessage.content);
    }
  }, [messages, loading, sendMessage]);

  const handleNewChat = async () => {
    abortControllerRef.current?.abort();
    setLoading(true);

    try {
      deleteConversation();

      const sessionResponse = await fetch("/api/session?reset=true", {
        method: "GET",
        credentials: "include",
      });

      if (!sessionResponse.ok) {
        console.error("Failed to reset session cookie on server.");
      }

      setMessages([]);
      setConversationId(null);
      setInput("");
      setToolStatus(null);
      setShowScrollButton(false);

      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    } catch (error) {
      console.error("Error starting new chat:", error);
    } finally {
      setLoading(false);
    }
  };

  /* =======================================================
     INPUT HANDLERS
  ======================================================= */

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  function handleInput(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const target = e.target;
    setInput(target.value);
    target.style.height = "auto";
    target.style.height = `${Math.min(target.scrollHeight, 128)}px`;
  }

  /* =======================================================
     RENDER
  ======================================================= */

  const isLimitReached = messages.length >= chatLimit;

  return (
    <div
      className={`flex flex-col ${
        className ?? "h-dvh"
      } bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 font-sans antialiased overflow-hidden relative`}
    >
      {/* HEADER */}
      <header className="shrink-0 z-40 flex items-center justify-between border-b border-zinc-200/70 bg-white/80 px-4 md:px-8 py-3 backdrop-blur-xl dark:border-zinc-800/70 dark:bg-zinc-950/80">
        <div className="flex items-center gap-3">
          <Avatar className="h-9 w-9 shrink-0 select-none items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
            <Image
              alt="Explore Guraidhoo Logo"
              src="/web-app-manifest-512x512.png"
              width={100}
              height={100}
              className="rounded-lg object-cover"
            />
          </Avatar>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight leading-tight text-zinc-900 dark:text-zinc-100">
                Explore Guraidhoo
              </h1>
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-zinc-100 text-zinc-600 border border-zinc-200/80 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-800">
                AI Guide
              </span>
            </div>

            {notices?.length >= 1 ? (
              <p
                className={`text-[11px] font-medium flex items-center gap-1.5 mt-0.5 ${
                  noticeStyles[notices[0].type].text
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    noticeStyles[notices[0].type].color
                  } animate-pulse`}
                />
                Active {notices[0].type}
                <Link
                  className="underline hover:opacity-80 transition-opacity font-semibold ml-0.5"
                  href="/notice"
                >
                  View
                </Link>
              </p>
            ) : (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 mt-0.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                K. Guraidhoo Concierge
              </p>
            )}
          </div>
        </div>

        <Button
          disabled={historyLoading || loading}
          onClick={handleNewChat}
          variant="outline"
          size="sm"
          className="h-8 px-3 text-xs font-medium rounded-lg border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 transition-colors shadow-none"
        >
          {historyLoading ? (
            <Spinner className="h-3.5 w-3.5 mr-1.5" />
          ) : (
            <Plus className="h-3.5 w-3.5 mr-1.5 text-zinc-500 dark:text-zinc-400" />
          )}
          New chat
        </Button>
      </header>

      {/* MESSAGE FEED */}
      <div
        ref={scrollViewportRef}
        className="flex-1 w-full overflow-y-auto scroll-smooth scrollbar-none [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className="mx-auto max-w-2xl px-4 md:px-6 py-8 space-y-6">
          {historyLoading ? (
            <MessageSkeleton />
          ) : messages.length === 0 ? (
            <div className="w-full flex flex-col items-center justify-center text-center pt-8 md:pt-16 space-y-7">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-800 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                <Sparkles className="h-5 w-5" />
              </div>

              <div className="space-y-2 w-full max-w-md">
                {notices?.length >= 1 ? (
                  <div className="w-full">
                    <h2 className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-4 tracking-wider uppercase">
                      Announcements
                    </h2>
                    <NoticeCarousel notices={notices} />
                  </div>
                ) : (
                  <>
                    <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      How can I help you in Guraidhoo?
                    </h2>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Ask about speedboat schedules, guesthouses, bikini
                      beaches, excursions, or local dining.
                    </p>
                  </>
                )}
              </div>

              {/* QUICK PROMPTS */}
              <div className="flex flex-wrap items-center justify-center gap-2 w-full max-w-xl pt-1">
                {QUICK_PROMPTS.map((item, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => sendMessage(item.title)}
                    title={item.desc}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white hover:bg-zinc-100 border border-zinc-200/90 hover:border-zinc-300 text-xs font-medium text-zinc-700 hover:text-zinc-900 transition-colors dark:bg-zinc-900/60 dark:hover:bg-zinc-900 dark:border-zinc-800 dark:hover:border-zinc-700 dark:text-zinc-300 dark:hover:text-zinc-100 shadow-2xs"
                  >
                    <item.icon className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                    <span>{item.title}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg, i) => (
                <MessageRow
                  key={msg.id ?? `message-${i}`}
                  message={msg}
                  index={i}
                  isLastAssistant={
                    msg.role === "assistant" && i === messages.length - 1
                  }
                  loading={loading}
                  copiedIndex={copiedIndex}
                  onCopy={handleCopy}
                  onRetry={handleRetry}
                  onMapLinkClick={onMapLinkClick}
                />
              ))}

              {toolStatus && (
                <div className="flex items-center gap-2 sm:ml-10 text-xs text-zinc-500 dark:text-zinc-400">
                  <div className="inline-flex items-center gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 px-3 py-1.5">
                    <Search className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      {toolStatus}
                    </span>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
                  </div>
                </div>
              )}
            </>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* SCROLL TO BOTTOM BUTTON */}
      {showScrollButton && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-40">
          <button
            type="button"
            onClick={scrollToBottom}
            aria-label="Scroll to bottom"
            className="flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-sm backdrop-blur-md hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/95 dark:text-zinc-300 dark:hover:bg-zinc-800 transition-colors"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            <span>Latest</span>
          </button>
        </div>
      )}

      {/* COMPOSER */}
      <div className="shrink-0 z-40 px-4 pb-4 pt-2 bg-linear-to-t from-white via-white/95 to-transparent dark:from-zinc-950 dark:via-zinc-950/95 dark:to-transparent">
        <div className="mx-auto max-w-2xl">
          <div className="relative flex items-end rounded-2xl border border-zinc-200 bg-white shadow-xs focus-within:border-zinc-400 focus-within:ring-2 focus-within:ring-zinc-900/5 transition-all duration-150 dark:border-zinc-800 dark:bg-zinc-900 dark:focus-within:border-zinc-600 dark:focus-within:ring-zinc-100/5">
            <Textarea
              ref={textareaRef}
              value={input}
              placeholder={placeholders[0]}
              onFocus={() =>
                bottomRef.current?.scrollIntoView({ behavior: "smooth" })
              }
              onChange={handleInput}
              onKeyDown={onKeyDown}
              disabled={loading || isLimitReached || historyLoading}
              className="w-full min-h-12 max-h-32 resize-none border-0 bg-transparent py-3.5 pl-4 pr-13 text-base md:text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-0 focus-visible:ring-offset-0 dark:text-zinc-100 dark:placeholder:text-zinc-500"
              rows={1}
            />

            <div className="absolute right-2 bottom-2">
              <Button
                type="button"
                onClick={() => sendMessage()}
                disabled={
                  loading ||
                  !input.trim() ||
                  isLimitReached ||
                  historyLoading
                }
                size="icon"
                className="h-8 w-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 transition-colors disabled:opacity-25"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUp className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          <p className="text-center text-[11px] text-zinc-400 dark:text-zinc-500 mt-2">
            AI responses are based on K. Guraidhoo local knowledge.
          </p>
        </div>
      </div>
    </div>
  );
}
