"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, MessagesSquare, Search, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

type Thread = {
  id: number;
  name: string;
  project: string;
  workerId: number | null;
  unread: boolean;
  preview: string;
  updated: string;
};
type Message = {
  id: number;
  senderId: number | null;
  name: string;
  body: string;
  time: string;
  deleted: boolean;
  attachments: string[];
};
type History = { items: Message[]; currentPage: number };
const date = (value: string) =>
  Number.isFinite(Date.parse(value))
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(value))
    : "";
const problem = (e: unknown) =>
  e instanceof Error ? e.message : "Koneksi terganggu.";
const merged = (a: Message[], b: Message[]) =>
  [...new Map([...a, ...b].map((m) => [m.id, m])).values()].sort(
    (a, b) => a.id - b.id,
  );

function usePoll(load: () => Promise<void>) {
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let loading = false;
    async function tick() {
      if (!active || loading) return;
      clearTimeout(timer);
      loading = true;
      try {
        if (!document.hidden) await load();
      } finally {
        loading = false;
        if (active) timer = setTimeout(tick, 15000);
      }
    }
    void tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);
}

function Conversation({ thread, back }: { thread: Thread; back: () => void }) {
  const [items, setItems] = useState<Message[] | null>(null);
  const [oldestPage, setOldestPage] = useState<number | null>(null);

  const [older, setOlder] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sendError, setSendError] = useState("");
  const lock = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const base = `/chat/threads/${thread.id}/messages`;
  const load = useCallback(async () => {
    try {
      const res = await api<History>(base);
      setItems((old) => merged(old || [], res.items));
      setOldestPage((old) => Math.min(old ?? res.currentPage, res.currentPage));
      setError("");
    } catch (e) {
      setError(problem(e));
    }
  }, [base]);
  usePoll(load);
  useEffect(() => {
    if (stick.current && end.current)
      end.current.scrollTop = end.current.scrollHeight;
  }, [items]);
  async function previous() {
    if (!oldestPage || oldestPage <= 1) return;
    setOlder(true);
    const el = end.current,
      height = el?.scrollHeight || 0;
    try {
      const res = await api<History>(base + "?page=" + (oldestPage - 1));
      stick.current = false;
      setItems((old) => merged(res.items, old || []));

      setOldestPage(res.currentPage);
      setError("");
      requestAnimationFrame(() => {
        if (el) el.scrollTop += el.scrollHeight - height;
      });
    } catch (e) {
      setError(problem(e));
    } finally {
      setOlder(false);
    }
  }
  async function send() {
    if (lock.current || !draft.trim()) return;
    lock.current = true;
    setSending(true);
    setSendError("");
    try {
      const msg = await api<Message>(base, "POST", { body: draft.trim() });
      stick.current = true;
      setItems((old) => merged(old || [], [msg]));
      setDraft("");
    } catch (e) {
      setSendError(problem(e) + " Periksa riwayat sebelum mencoba lagi.");
      void load();
    } finally {
      lock.current = false;
      setSending(false);
    }
  }
  return (
    <section
      className="chat-conversation"
      aria-label={"Percakapan dengan " + thread.name}
    >
      <header>
        <button
          type="button"
          className="chat-back"
          onClick={back}
          aria-label="Kembali ke daftar chat"
        >
          <ArrowLeft />
        </button>
        <div>
          <strong>{thread.name}</strong>
          {thread.project && <small>{thread.project}</small>}
        </div>
      </header>
      {error && (
        <p role="alert" className="chat-error">
          {error} <button onClick={load}>Coba lagi</button>
        </p>
      )}
      <div
        className="chat-history"
        ref={end}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        {oldestPage !== null && oldestPage > 1 && (
          <Button variant="outline" onClick={previous} disabled={older}>
            Pesan sebelumnya
          </Button>
        )}
        {!items && !error && <p role="status">Memuat pesan…</p>}
        {items?.length === 0 && <p>Belum ada pesan.</p>}
        {items?.map((m) => (
          <article
            key={m.id}
            className={
              "chat-bubble" +
              (m.senderId !== null && m.senderId === thread.workerId
                ? " mine"
                : "")
            }
          >
            <strong>{m.name}</strong>
            <p>{m.deleted ? "Pesan dihapus" : m.body}</p>
            {m.attachments.map((a, i) => (
              <p key={i}>Lampiran · {a}</p>
            ))}
            <time dateTime={m.time}>{date(m.time)}</time>
          </article>
        ))}
      </div>
      {sendError && (
        <p className="chat-error" role="alert">
          {sendError}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <textarea
          rows={2}
          aria-label="Isi balasan"
          placeholder="Tulis balasan…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={4000}
          disabled={sending}
        />
        <Button type="submit" disabled={!draft.trim() || sending || !items}>
          <Send size={18} />
          {sending ? "Mengirim…" : "Kirim"}
        </Button>
      </form>
    </section>
  );
}

export function ChatPanel() {
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const read = () =>
      setSelected(
        Number(new URLSearchParams(location.search).get("thread")) || null,
      );
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  function open(id: number | null) {
    history.pushState(null, "", id ? "/chat?thread=" + id : "/chat");
    setSelected(id);
  }
  const load = useCallback(async () => {
    try {
      const rows = await api<Thread[]>("/chat/threads");
      setThreads(
        rows.sort(
          (a, b) => (Date.parse(b.updated) || 0) - (Date.parse(a.updated) || 0),
        ),
      );
      setError("");
    } catch (e) {
      setError(problem(e));
    }
  }, []);
  usePoll(load);
  const active = threads?.find((t) => t.id === selected);
  const rows = threads?.filter((t) =>
    (t.name + " " + t.project)
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  return (
    <>
      <div className={"chat-inbox" + (active ? " chat-open" : "")}>
        <section className="chat-list" aria-label="Daftar percakapan">
          <label>
            <Search size={18} />
            <input
              aria-label="Cari nama atau proyek"
              placeholder="Cari nama atau proyek"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </label>
          {error && (
            <p className="chat-error" role="alert">
              {error} <button onClick={load}>Coba lagi</button>
            </p>
          )}
          {!threads && !error && <p role="status">Memuat percakapan…</p>}
          {rows?.length === 0 && (
            <p>
              {filter ? "Percakapan tidak ditemukan." : "Belum ada percakapan."}
            </p>
          )}
          {rows?.map((t) => (
            <button
              type="button"
              key={t.id}
              aria-pressed={t.id === selected}
              onClick={() => open(t.id)}
            >
              <span className="chat-avatar" aria-hidden="true">
                {t.name.slice(0, 1).toUpperCase()}
              </span>
              <span>
                <strong>{t.name}</strong>
                <small>{t.project || "Percakapan umum"}</small>
                <small>{t.preview}</small>
                {t.unread && <b>Belum dibaca</b>}
              </span>
            </button>
          ))}
        </section>
        {active ? (
          <Conversation
            key={active.id}
            thread={active}
            back={() => open(null)}
          />
        ) : (
          <div className="chat-empty">
            <MessagesSquare size={32} />
            <p>Pilih percakapan untuk membaca pesan.</p>
          </div>
        )}
      </div>
    </>
  );
}
