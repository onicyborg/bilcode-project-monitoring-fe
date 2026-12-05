"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  MessagesSquare,
  Search,
  Send,
  Paperclip,
  Ellipsis,
  X,
  Camera,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

import { AttachmentCard, uploadFile, type ChatFile } from "./chat-files";
import { useChatLive } from "./chat-live";

type Thread = {
  id: number;
  name: string;
  project: string;
  projectId?: number;
  deadline?: string;
  progress?: number;
  docs?: ChatFile[];
  milestones?: string[];
  names?: string[];
  workerName: string;
  clientReadAt: string;
  muted: boolean;
  archived: boolean;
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
  files?: ChatFile[];
  edited: boolean;
  pinned: boolean;
  reactions: string[];
  reply: { name: string; body: string } | null;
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

function Conversation({
  thread,
  back,
  refreshThreads,
}: {
  thread: Thread;
  back: () => void;
  refreshThreads: () => Promise<void>;
}) {
  const [items, setItems] = useState<Message[] | null>(null);
  const [oldestPage, setOldestPage] = useState<number | null>(null);

  const [older, setOlder] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sendError, setSendError] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const tickets = useRef(new Map<File, { ticket: string; time: number }>());
  const picker = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState("");
  const [reply, setReply] = useState<Message | null>(null);
  const [edit, setEdit] = useState<Message | null>(null);
  const [editText, setEditText] = useState("");
  const [tools, setTools] = useState(false);
  const [media, setMedia] = useState<ChatFile[] | null>(null);
  const [percent, setPercent] = useState(thread.progress ?? 0);
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Message[] | null>(null);
  const [working, setWorking] = useState(false);
  const lock = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const pages = useRef(new Map<number, number>());
  const base = `/chat/threads/${thread.id}/messages`;
  const load = useCallback(async () => {
    try {
      const res = await api<History>(base);
      for (const m of res.items) pages.current.set(m.id, res.currentPage);
      setItems((old) => merged(old || [], res.items));
      setOldestPage((old) => Math.min(old ?? res.currentPage, res.currentPage));
      setError("");
    } catch (e) {
      setError(problem(e));
    }
  }, [base]);
  usePoll(load);
  const { typing, whisper } = useChatLive(
    thread.id,
    thread.workerId,
    thread.workerName,
    load,
  );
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
      for (const m of res.items) pages.current.set(m.id, res.currentPage);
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
  function select(list: FileList | null) {
    if (!list) return;
    const next = Array.from(list);
    const oversized = next.find(
      (f) =>
        !f.size ||
        f.size >
          (f.type.startsWith("image/")
            ? 5
            : f.type.startsWith("video/")
              ? 100
              : 10) *
            1048576,
    );
    if (oversized || files.length + next.length > 12) {
      setSendError(
        oversized
          ? "Ukuran berkas tidak sesuai. Gambar maksimal 5 MB, video 100 MB, dan dokumen 10 MB."
          : "Maksimal 12 lampiran per pesan.",
      );
      return;
    }
    setFiles((prev) => [...new Set([...prev, ...next])]);
    setSendError("");
  }
  async function action(fn: () => Promise<unknown>) {
    if (working) return;
    setWorking(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(problem(e));
    } finally {
      setWorking(false);
    }
  }
  async function changeMessage(
    m: Message,
    method: string,
    suffix = "",
    body?: unknown,
  ) {
    await api("/chat/messages/" + m.id + suffix, method, body);
    if (method === "DELETE")
      setItems((old) =>
        (old || []).map((row) =>
          row.id === m.id
            ? {
                ...row,
                deleted: true,
                reply: null,
                attachments: [],
                files: [],
                reactions: [],
                body: "",
              }
            : row,
        ),
      );
    const page = pages.current.get(m.id);
    if (page) {
      const res = await api<History>(base + "?page=" + page);
      setItems((old) => merged(old || [], res.items));
    }
    setMatches(null);
    await load();
  }
  async function send() {
    if (lock.current || (!draft.trim() && !files.length)) return;
    lock.current = true;
    setSending(true);
    setSendError("");
    let posting = false;
    try {
      const refs: string[] = [];
      for (const [index, file] of files.entries()) {
        setProgress(`Mengunggah ${index + 1}/${files.length}…`);
        let stored = tickets.current.get(file);
        if (!stored || Date.now() - stored.time > 55 * 60000) {
          stored = {
            ticket: await uploadFile(thread.id, file),
            time: Date.now(),
          };
          tickets.current.set(file, stored);
        }
        refs.push(stored.ticket);
      }
      posting = true;
      setProgress("Mengirim…");
      const msg = await api<Message>(base, "POST", {
        ...(draft.trim() ? { body: draft.trim() } : {}),
        ...(refs.length ? { files: refs } : {}),
        ...(reply ? { reply_to_id: reply.id } : {}),
      });
      stick.current = true;
      setItems((old) => merged(old || [], [msg]));
      setDraft("");
      setFiles([]);
      setReply(null);
      tickets.current.clear();
      void refreshThreads();
    } catch (e) {
      setSendError(
        problem(e) +
          (posting
            ? " Periksa riwayat sebelum mencoba lagi."
            : " Pesan belum dikirim."),
      );
      if (posting) void load();
    } finally {
      lock.current = false;
      setSending(false);
      setProgress("");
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
        <button
          className="room-tools-button"
          aria-label="Alat percakapan"
          aria-expanded={tools}
          onClick={() => setTools(!tools)}
        >
          <Ellipsis />
        </button>
      </header>
      {tools && (
        <section className="room-tools" aria-label="Alat percakapan">
          <div>
            <button
              disabled={working}
              onClick={() =>
                action(async () => {
                  await api(`/chat/threads/${thread.id}/read`, "POST");
                  await refreshThreads();
                })
              }
            >
              Tandai dibaca
            </button>
            <button
              disabled={working}
              onClick={() =>
                action(async () => {
                  await api(`/chat/threads/${thread.id}/mute`, "POST");
                  await refreshThreads();
                })
              }
            >
              {thread.muted ? "Aktifkan suara" : "Bisukan"}
            </button>
            <button
              disabled={working}
              onClick={() =>
                action(async () =>
                  setMedia(
                    media
                      ? null
                      : await api<ChatFile[]>(
                          `/chat/threads/${thread.id}/media`,
                        ),
                  ),
                )
              }
            >
              Galeri media
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void action(async () =>
                setMatches(
                  await api<Message[]>(
                    `/chat/threads/${thread.id}/search?q=${encodeURIComponent(query.trim())}`,
                  ),
                ),
              );
            }}
          >
            <input
              aria-label="Cari dalam percakapan"
              placeholder="Cari pesan…"
              maxLength={200}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button disabled={!query.trim() || working}>Cari</button>
          </form>
          <details className="room-actions">
            <summary>Pintasan pesan</summary>
            <div>
              <button
                onClick={() => {
                  setDraft(
                    (text) =>
                      text +
                      "\n" +
                      (thread.milestones?.length ? thread.milestones : [""])
                        .map((t) => "- [ ] " + t)
                        .join("\n"),
                  );
                  setTools(false);
                }}
              >
                Checklist
              </button>
              {thread.docs?.length ? (
                <button
                  onClick={() => {
                    setDraft((text) =>
                      [
                        text,
                        "Dokumentasi proyek",
                        ...thread.docs!.map((f) => f.name + " · " + f.url),
                      ]
                        .filter(Boolean)
                        .join("\n"),
                    );
                    setTools(false);
                  }}
                >
                  Sisipkan dokumentasi
                </button>
              ) : null}
              {thread.names?.map((name, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setDraft((d) => d + " @" + name + " ");
                    setTools(false);
                  }}
                >
                  @{name}
                </button>
              ))}
            </div>
            {thread.projectId && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(async () => {
                    await api(`/chat/threads/${thread.id}/progress`, "POST", {
                      progress: percent,
                      note: note.trim() || undefined,
                    });
                    setDraft((d) =>
                      [d, `Progres proyek diperbarui ke ${percent}%.`, note]
                        .filter(Boolean)
                        .join(" "),
                    );
                    setTools(false);
                    await refreshThreads();
                  });
                }}
              >
                <label>
                  Progres (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={percent}
                    onChange={(e) => setPercent(Number(e.target.value))}
                  />
                </label>
                <input
                  aria-label="Catatan progres"
                  value={note}
                  maxLength={1000}
                  placeholder="Catatan"
                  onChange={(e) => setNote(e.target.value)}
                />
                <button disabled={working}>Simpan progres proyek</button>
              </form>
            )}
            {thread.deadline && (
              <small>Deadline proyek · {thread.deadline.slice(0, 10)}</small>
            )}
          </details>
          {matches && (
            <div>
              {matches.length === 0
                ? "Pesan tidak ditemukan."
                : matches.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        setReply(m);
                        setTools(false);
                      }}
                    >
                      {m.name} · {m.body || "Lampiran"} · Balas
                    </button>
                  ))}
            </div>
          )}
          {media && (
            <div>
              {media.length === 0
                ? "Belum ada lampiran."
                : media.map((a, i) => <AttachmentCard key={i} file={a} />)}
            </div>
          )}
        </section>
      )}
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
        {items?.some((m) => m.pinned && !m.deleted) && (
          <div className="room-pins">
            {items
              .filter((m) => m.pinned && !m.deleted)
              .slice(-3)
              .map((m) => (
                <button
                  key={m.id}
                  onClick={() =>
                    document
                      .getElementById("room-message-" + m.id)
                      ?.scrollIntoView({ block: "nearest" })
                  }
                >
                  Disematkan · {(m.body || "Lampiran").slice(0, 60)}
                </button>
              ))}
          </div>
        )}
        {oldestPage !== null && oldestPage > 1 && (
          <Button variant="outline" onClick={previous} disabled={older}>
            Pesan sebelumnya
          </Button>
        )}
        {!items && !error && <p role="status">Memuat pesan…</p>}
        {items?.length === 0 && <p>Belum ada pesan.</p>}
        {items?.map((m) => (
          <article
            id={"room-message-" + m.id}
            key={m.id}
            className={
              "chat-bubble" +
              (m.senderId !== null && m.senderId === thread.workerId
                ? " mine"
                : "")
            }
          >
            <strong>{m.name}</strong>
            {m.reply && !m.deleted && (
              <blockquote>
                {m.reply.name} · {m.reply.body}
              </blockquote>
            )}
            {(m.body || m.deleted) && (
              <p>{m.deleted ? "Pesan dihapus" : m.body}</p>
            )}
            {(m.files || m.attachments).map((a, i) => (
              <AttachmentCard key={i} file={a} />
            ))}
            <time dateTime={m.time}>
              {m.pinned ? "Disematkan · " : ""}
              {date(m.time)}
              {m.edited ? " · Diedit" : ""}
              {m.senderId === thread.workerId &&
              Date.parse(thread.clientReadAt) >= Date.parse(m.time)
                ? " · Dibaca"
                : ""}
            </time>
            {!m.deleted && (
              <>
                <div className="room-reactions">
                  {[...new Set(m.reactions)].map((emoji) => (
                    <button
                      key={emoji}
                      disabled={working}
                      onClick={() =>
                        action(() =>
                          changeMessage(m, "POST", "/reactions", { emoji }),
                        )
                      }
                    >
                      {emoji} {m.reactions.filter((r) => r === emoji).length}
                    </button>
                  ))}
                </div>
                <details className="room-actions">
                  <summary>Aksi pesan</summary>
                  <div>
                    <button disabled={sending} onClick={() => setReply(m)}>
                      Balas
                    </button>
                    <button
                      disabled={working}
                      onClick={() =>
                        action(() => changeMessage(m, "POST", "/pin"))
                      }
                    >
                      {m.pinned ? "Lepas sematan" : "Sematkan"}
                    </button>
                    {["👍", "❤️", "😂", "🎉", "🙏", "😮"].map((emoji) => (
                      <button
                        key={emoji}
                        aria-label={"Reaksi " + emoji}
                        disabled={working}
                        onClick={() =>
                          action(() =>
                            changeMessage(m, "POST", "/reactions", { emoji }),
                          )
                        }
                      >
                        {emoji}
                      </button>
                    ))}
                    {thread.workerId && m.senderId === thread.workerId && (
                      <>
                        {Date.now() - Date.parse(m.time) < 900000 && (
                          <button
                            onClick={() => {
                              setEdit(m);
                              setEditText(m.body);
                            }}
                          >
                            Edit
                          </button>
                        )}
                        <button
                          disabled={working}
                          onClick={() => {
                            if (confirm("Hapus pesan ini dari Bilcode?"))
                              void action(() => changeMessage(m, "DELETE"));
                          }}
                        >
                          Hapus
                        </button>
                      </>
                    )}
                  </div>
                </details>
              </>
            )}
          </article>
        ))}
      </div>
      {sendError && (
        <p className="chat-error" role="alert">
          {sendError}
        </p>
      )}
      {edit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void action(async () => {
              await changeMessage(edit, "PUT", "", { body: editText.trim() });
              setEdit(null);
            });
          }}
        >
          <textarea
            aria-label="Edit pesan"
            maxLength={4000}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
          />
          <button disabled={!editText.trim() || working}>Simpan</button>
          <button type="button" onClick={() => setEdit(null)}>
            Batal
          </button>
        </form>
      )}
      {reply && (
        <div className="room-context">
          Membalas {reply.name} · {(reply.body || "Lampiran").slice(0, 80)}{" "}
          <button
            aria-label="Batalkan balasan"
            onClick={() => setReply(null)}
            disabled={sending}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {files.length > 0 && (
        <div className="room-selection">
          {files.map((f, i) => (
            <div key={i}>
              <Paperclip size={14} />
              <span>{f.name}</span>
              <button
                type="button"
                aria-label={"Hapus lampiran " + f.name}
                disabled={sending}
                onClick={() => {
                  tickets.current.delete(f);
                  setFiles(files.filter((_, n) => n !== i));
                }}
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
      {typing && (
        <small className="room-context">{typing} sedang mengetik…</small>
      )}
      <input
        ref={picker}
        hidden
        type="file"
        multiple
        onChange={(e) => {
          select(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={camera}
        hidden
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          select(e.target.files);
          e.target.value = "";
        }}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <button
          className="room-icon"
          type="button"
          disabled={sending}
          aria-label="Tambah lampiran"
          onClick={() => picker.current?.click()}
        >
          <Paperclip />
        </button>
        <button
          className="room-icon room-camera"
          type="button"
          disabled={sending}
          aria-label="Ambil foto"
          onClick={() => camera.current?.click()}
        >
          <Camera />
        </button>
        <textarea
          rows={2}
          aria-label="Isi balasan"
          placeholder="Tulis balasan…"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            whisper();
          }}
          maxLength={4000}
          disabled={sending}
        />
        <Button
          type="submit"
          disabled={(!draft.trim() && !files.length) || sending || !items}
        >
          <Send size={18} />
          {sending ? progress || "Mengirim…" : "Kirim"}
        </Button>
      </form>
    </section>
  );
}

export function ChatPanel() {
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [view, setView] = useState("active");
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
  const rows = threads
    ?.filter((t) =>
      view === "archive"
        ? t.archived
        : view === "unread"
          ? t.unread
          : !t.archived,
    )
    .filter((t) =>
      (t.name + " " + t.project)
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
    );
  return (
    <>
      <div
        className={
          "chat-inbox" +
          (active ? " chat-open" : "") +
          (active?.project ? " chat-with-context" : "")
        }
      >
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
          <div className="room-filters">
            {[
              ["active", "Aktif"],
              ["unread", "Belum dibaca"],
              ["archive", "Arsip"],
            ].map(([id, label]) => (
              <button
                key={id}
                aria-pressed={view === id}
                onClick={() => setView(id)}
              >
                {label}
              </button>
            ))}
          </div>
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
          <>
            <Conversation
              key={active.id}
              thread={active}
              back={() => open(null)}
              refreshThreads={load}
            />
            {active.project && (
              <aside
                className="chat-project-context"
                aria-label="Konteks proyek"
              >
                <h2>Proyek terkait</h2>
                <strong>{active.project}</strong>
                <dl>
                  {active.deadline && (
                    <div>
                      <dt>Deadline</dt>
                      <dd>{active.deadline.slice(0, 10)}</dd>
                    </div>
                  )}
                  {typeof active.progress === "number" && (
                    <div>
                      <dt>Progres</dt>
                      <dd>{active.progress}%</dd>
                    </div>
                  )}
                </dl>
                {Boolean(active.docs?.length) && (
                  <>
                    <h3>Dokumen proyek</h3>
                    {active.docs?.map((file) => (
                      <AttachmentCard key={file.url} file={file} />
                    ))}
                  </>
                )}
              </aside>
            )}
          </>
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
