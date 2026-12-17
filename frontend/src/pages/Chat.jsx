
import { useEffect, useRef, useState, useCallback } from 'react';
import api, { errMsg } from '../api';
import {
  Page,
  Avatar,
  Modal,
  Field,
  useToast,
  fmtTime,
  fmtDate,
  EmptyState,
} from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { getSocket } from '../socket';
import { downloadFile, fmtSize } from '../lib/files.js';

/* ---------------- Shared dashboard styling ---------------- */

const panelClass =
  'rounded-2xl border border-white/70 bg-white/75 shadow-[0_12px_35px_rgba(79,70,229,0.07)] backdrop-blur-xl';

const iconTile =
  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-200/70';

function SectionHeading({ icon, title, subtitle, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className={iconTile}>
          <Icon name={icon} size={18} />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-800">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>
          )}
        </div>
      </div>
      {action}
    </div>
  );
}

function ChatHero({ onlineCount, conversationCount }) {
  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 p-5 text-white shadow-[0_18px_45px_rgba(79,70,229,0.18)] sm:p-6">
      <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 right-1/3 h-48 w-48 rounded-full bg-fuchsia-300/20 blur-3xl" />
      <div className="pointer-events-none absolute right-10 top-8 hidden h-28 w-28 rounded-full border border-white/10 sm:block" />

      <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold tracking-wider text-indigo-50 backdrop-blur-md">
            <Icon name="message" size={14} />
            TEAM COMMUNICATION
          </div>
          <h2 className="mt-3 text-xl font-bold tracking-tight sm:text-2xl">
            Stay connected
          </h2>
          <p className="mt-1 max-w-lg text-sm leading-relaxed text-indigo-100">
            Keep conversations, teams and updates together in one workspace.
          </p>
        </div>

        <div className="flex gap-2">
          <div className="min-w-24 rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <Icon name="users" size={16} />
              <span className="text-xl font-bold tabular-nums">
                {conversationCount}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-indigo-100">Conversations</p>
          </div>
          <div className="min-w-24 rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.8)]" />
              <span className="text-xl font-bold tabular-nums">
                {onlineCount}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-indigo-100">Online now</p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Internal communication ---------------- */

export function Chat() {
  const toast = useToast();

  const [me, setMe] = useState(null);
  const [convs, setConvs] = useState([]);
  const [online, setOnline] = useState(new Set());
  const [active, setActive] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [dir, setDir] = useState(null);
  const [grp, setGrp] = useState(null);
  const [typing, setTyping] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);

  const endRef = useRef(null);
  const activeRef = useRef(null);
  activeRef.current = active;

  const loadConvs = useCallback(async () => {
    try {
      const { data } = await api.get('/chat/conversations');
      setMe(data.me);
      setOnline(new Set(data.online));
      setConvs(data.conversations);
      return data;
    } catch (e) {
      toast(errMsg(e), 'err');
      return null;
    }
  }, [toast]);

  useEffect(() => {
    loadConvs();
  }, [loadConvs]);

  const nameOf = (c) =>
    c.type === 'direct'
      ? c.members.find((m) => m._id !== me)?.name || 'Direct chat'
      : c.name;

  const peerOnline = (c) =>
    c.type === 'direct' &&
    online.has(c.members.find((m) => m._id !== me)?._id);

  const select = async (c) => {
    setActive(c);
    setMsgs([]);
    setTyping(false);
    setLoadingMessages(true);

    try {
      const { data } = await api.get(`/chat/${c._id}/messages`);
      setMsgs(data);

      if (c.unread) {
        await api.post(`/chat/${c._id}/read`);
        setConvs((cs) =>
          cs.map((x) =>
            x._id === c._id ? { ...x, unread: 0 } : x
          )
        );
      }
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setLoadingMessages(false);
    }
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs.length, active?._id]);

  useEffect(() => {
    const s = getSocket();
    if (!s) return;

    let tm;

    const onMsg = ({ conversation, message }) => {
      if (activeRef.current?._id === conversation) {
        setMsgs((m) => [...m, message]);
        api.post(`/chat/${conversation}/read`).catch(() => {});
        setConvs((cs) =>
          cs.map((x) =>
            x._id === conversation
              ? {
                  ...x,
                  lastMessage: {
                    text: message.text,
                    at: message.createdAt,
                  },
                }
              : x
          )
        );
      } else {
        loadConvs();
      }
    };

    const onPres = ({ user, online: on }) =>
      setOnline((o) => {
        const n = new Set(o);
        on ? n.add(user) : n.delete(user);
        return n;
      });

    const onRead = ({ conversation, user }) => {
      if (activeRef.current?._id === conversation) {
        setMsgs((m) =>
          m.map((x) => ({
            ...x,
            readBy: [...new Set([...(x.readBy || []), user])],
          }))
        );
      }
    };

    const onTyping = ({ conversation }) => {
      if (activeRef.current?._id === conversation) {
        setTyping(true);
        clearTimeout(tm);
        tm = setTimeout(() => setTyping(false), 2500);
      }
    };

    s.on('chat:message', onMsg);
    s.on('presence', onPres);
    s.on('chat:read', onRead);
    s.on('chat:typing', onTyping);
    s.on('chat:conversation', loadConvs);

    return () => {
      clearTimeout(tm);
      s.off('chat:message', onMsg);
      s.off('presence', onPres);
      s.off('chat:read', onRead);
      s.off('chat:typing', onTyping);
      s.off('chat:conversation', loadConvs);
    };
  }, [loadConvs]);

  const send = async (e) => {
    e.preventDefault();
    if ((!text.trim() && !files.length) || !active || sending) return;

    const fd = new FormData();
    fd.append('text', text);
    files.forEach((f) => fd.append('files', f));

    setSending(true);

    try {
      const { data } = await api.post(
        `/chat/${active._id}/messages`,
        fd
      );
      setMsgs((m) => [...m, data]);
      setText('');
      setFiles([]);
      loadConvs();
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setSending(false);
    }
  };

  const onType = (v) => {
    setText(v);
    if (active) {
      getSocket()?.emit('chat:typing', {
        conversation: active._id,
        members: active.members.map((m) => m._id),
      });
    }
  };

  const openDir = async () => {
    try {
      const { data } = await api.get('/chat/directory');
      setDir(data);
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const startDirect = async (uid) => {
    try {
      const { data } = await api.post('/chat/direct', { user: uid });
      setDir(null);
      const d = await loadConvs();
      if (d) {
        select(d.conversations.find((c) => c._id === data._id) || data);
      }
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const makeGroup = async (e) => {
    e.preventDefault();

    try {
      const { data } = await api.post('/chat/groups', grp);
      setGrp(null);
      const d = await loadConvs();
      if (d) {
        select(d.conversations.find((c) => c._id === data._id) || data);
      }
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const seen = (m) =>
    m.sender?._id === me &&
    active &&
    active.members
      .filter((u) => u._id !== me)
      .every((u) => (m.readBy || []).includes(u._id));

  const grouped = {
    channel: convs.filter((c) => c.type === 'channel'),
    group: convs.filter((c) => c.type === 'group'),
    direct: convs.filter((c) => c.type === 'direct'),
  };

  const onlineCount = online.size;
  const unreadCount = convs.reduce((sum, c) => sum + (c.unread || 0), 0);

  const Item = ({ c }) => (
    <button
      type="button"
      onClick={() => select(c)}
      className={`group flex w-full min-w-0 items-center gap-3 rounded-xl border p-2.5 text-left transition ${
        active?._id === c._id
          ? 'border-indigo-100 bg-gradient-to-r from-indigo-50 to-violet-50 shadow-sm'
          : 'border-transparent hover:border-slate-100 hover:bg-slate-50/80'
      }`}
    >
      <span className="relative shrink-0">
        <Avatar name={nameOf(c)} size={38} />
        {c.type === 'direct' && (
          <span
            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${
              peerOnline(c) ? 'bg-emerald-500' : 'bg-slate-300'
            }`}
          />
        )}
        {c.type !== 'direct' && (
          <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-md border border-white bg-indigo-100 text-indigo-600">
            <Icon
              name={c.type === 'channel' ? 'hash' : 'users'}
              size={9}
            />
          </span>
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-slate-700">
          {nameOf(c)}
        </span>
        <span className="mt-0.5 block truncate text-xs text-slate-400">
          {c.lastMessage?.text || 'No messages yet'}
        </span>
      </span>

      {c.unread > 0 && (
        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[10px] font-bold text-white shadow-sm">
          {c.unread}
        </span>
      )}
    </button>
  );

  return (
    <Page
      title="Messages"
      subtitle="Connect with colleagues and keep team conversations moving."
      actions={
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={openDir}>
            <Icon name="user-plus" size={16} />
            <span className="hidden sm:inline">New chat</span>
          </button>
          <button
            className="btn-primary"
            onClick={async () => {
              try {
                const { data } = await api.get('/chat/directory');
                setDir(null);
                setGrp({ name: '', members: [], users: data.users });
              } catch (e) {
                toast(errMsg(e), 'err');
              }
            }}
          >
            <Icon name="users" size={16} />
            New group
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <ChatHero
          onlineCount={onlineCount}
          conversationCount={convs.length}
        />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className={`${panelClass} flex items-center gap-3 p-3 sm:p-4`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Icon name="message" size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-lg font-bold tabular-nums text-slate-800">
                {convs.length}
              </div>
              <div className="text-[11px] font-medium text-slate-400">
                Conversations
              </div>
            </div>
          </div>

          <div className={`${panelClass} flex items-center gap-3 p-3 sm:p-4`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Icon name="users" size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-lg font-bold tabular-nums text-slate-800">
                {onlineCount}
              </div>
              <div className="text-[11px] font-medium text-slate-400">
                Online
              </div>
            </div>
          </div>

          <div className={`${panelClass} col-span-2 flex items-center gap-3 p-3 sm:col-span-1 sm:p-4`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <Icon name="bell" size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-lg font-bold tabular-nums text-slate-800">
                {unreadCount}
              </div>
              <div className="text-[11px] font-medium text-slate-400">
                Unread messages
              </div>
            </div>
          </div>
        </div>

        <div className={`${panelClass} overflow-hidden !p-0`}>
          <div className="grid h-[calc(100dvh-25rem)] min-h-[460px] grid-cols-1 md:grid-cols-[280px_minmax(0,1fr)]">
            {/* Conversation sidebar */}
            <aside
              className={`min-h-0 overflow-y-auto border-slate-100 bg-white/45 p-3 md:border-r ${
                active ? 'hidden md:block' : ''
              }`}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    Conversations
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Your team spaces
                  </p>
                </div>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Icon name="messages-square" size={16} />
                </span>
              </div>

              {[
                ['Channels', grouped.channel, 'hash'],
                ['Groups', grouped.group, 'users'],
                ['Direct messages', grouped.direct, 'user'],
              ].map(([heading, list, icon]) =>
                list.length > 0 ? (
                  <div key={heading} className="mb-4">
                    <div className="mb-1.5 flex items-center gap-2 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <Icon name={icon} size={12} />
                      {heading}
                      <span className="ml-auto">{list.length}</span>
                    </div>
                    <div className="space-y-1">
                      {list.map((c) => (
                        <Item key={c._id} c={c} />
                      ))}
                    </div>
                  </div>
                ) : null
              )}

              {!convs.length && (
                <div className="flex min-h-48 items-center justify-center">
                  <EmptyState
                    icon="message"
                    title="No conversations"
                    hint="Start a new chat with a colleague."
                  />
                </div>
              )}
            </aside>

            {/* Conversation area */}
            <section
              className={`flex min-h-0 min-w-0 flex-col bg-white/35 ${
                !active ? 'hidden md:flex' : ''
              }`}
            >
              {!active ? (
                <div className="m-auto max-w-xs px-5 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-200">
                    <Icon name="messages-square" size={28} />
                  </div>
                  <h3 className="mt-4 font-bold text-slate-700">
                    Your conversations
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-400">
                    Select a conversation to view messages or start a new chat.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 border-b border-slate-100 bg-white/70 px-3 py-3 sm:px-4">
                    <button
                      className="icon-btn md:hidden"
                      aria-label="Back to conversations"
                      onClick={() => setActive(null)}
                    >
                      <Icon name="chevron" className="rotate-180" />
                    </button>

                    <div className="relative shrink-0">
                      <Avatar name={nameOf(active)} size={40} />
                      {active.type === 'direct' && (
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${
                            peerOnline(active)
                              ? 'bg-emerald-500'
                              : 'bg-slate-300'
                          }`}
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-slate-800">
                        {nameOf(active)}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-400">
                        {active.type === 'direct' ? (
                          <>
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                peerOnline(active)
                                  ? 'bg-emerald-500'
                                  : 'bg-slate-300'
                              }`}
                            />
                            {peerOnline(active) ? 'Online' : 'Offline'}
                          </>
                        ) : (
                          <>
                            <Icon name="users" size={12} />
                            {active.members.length} members ·{' '}
                            {active.members.filter((m) =>
                              online.has(m._id)
                            ).length}{' '}
                            online
                          </>
                        )}
                        {typing && (
                          <span className="font-semibold text-indigo-500">
                            · typing…
                          </span>
                        )}
                      </div>
                    </div>

                    <span className="hidden rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-600 sm:inline-flex">
                      <Icon name="shield" size={11} className="mr-1" />
                      Workspace chat
                    </span>
                  </div>

                  <div className="flex-1 space-y-3 overflow-y-auto bg-gradient-to-b from-slate-50/70 to-indigo-50/20 p-3 sm:p-4">
                    {loadingMessages ? (
                      <div className="flex h-full items-center justify-center text-sm text-slate-400">
                        <Icon name="loader" size={17} className="mr-2 animate-spin" />
                        Loading messages…
                      </div>
                    ) : msgs.length === 0 ? (
                      <div className="flex h-full flex-col items-center justify-center text-center">
                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-indigo-400 shadow-sm">
                          <Icon name="message" size={22} />
                        </span>
                        <p className="mt-3 text-sm font-semibold text-slate-600">
                          Start the conversation
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          Send a message to get things moving.
                        </p>
                      </div>
                    ) : (
                      msgs.map((m, i) => {
                        const mine = m.sender?._id === me;
                        const showDay =
                          i === 0 ||
                          fmtDate(msgs[i - 1].createdAt) !==
                            fmtDate(m.createdAt);

                        return (
                          <div key={m._id}>
                            {showDay && (
                              <div className="my-3 text-center">
                                <span className="rounded-full border border-white bg-white/80 px-3 py-1 text-[10px] font-semibold text-slate-400 shadow-sm">
                                  {fmtDate(m.createdAt)}
                                </span>
                              </div>
                            )}

                            <div
                              className={`flex ${
                                mine ? 'justify-end' : 'justify-start'
                              }`}
                            >
                              <div
                                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 shadow-sm sm:max-w-[75%] ${
                                  mine
                                    ? 'rounded-br-md bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-indigo-200/60'
                                    : 'rounded-bl-md border border-white bg-white text-slate-700'
                                }`}
                              >
                                {!mine && active.type !== 'direct' && (
                                  <div className="mb-1 text-[11px] font-bold text-indigo-600">
                                    {m.sender?.name}
                                  </div>
                                )}

                                {m.text && (
                                  <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                                    {m.text}
                                  </div>
                                )}

                                {m.attachments?.map((a) => (
                                  <button
                                    key={a._id}
                                    type="button"
                                    className={`mt-2 flex max-w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs ${
                                      mine
                                        ? 'bg-white/15 text-white hover:bg-white/25'
                                        : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                    }`}
                                    onClick={() =>
                                      downloadFile(
                                        `/chat/messages/${m._id}/files/${a._id}`,
                                        a.originalName
                                      ).catch((e) => toast(errMsg(e), 'err'))
                                    }
                                  >
                                    <Icon name="paperclip" size={13} />
                                    <span className="max-w-40 truncate">
                                      {a.originalName}
                                    </span>
                                    <span className="shrink-0 opacity-70">
                                      {fmtSize(a.size)}
                                    </span>
                                    <Icon name="download" size={12} />
                                  </button>
                                ))}

                                <div
                                  className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                                    mine ? 'text-indigo-100' : 'text-slate-400'
                                  }`}
                                >
                                  {fmtTime(m.createdAt)}
                                  {mine && (
                                    <span title={seen(m) ? 'Read' : 'Delivered'}>
                                      {seen(m) ? '✓✓' : '✓'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={endRef} />
                  </div>

                  <form
                    onSubmit={send}
                    className="border-t border-slate-100 bg-white/80 p-3 sm:p-4"
                  >
                    {files.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-2">
                        {files.map((f, i) => (
                          <span
                            key={`${f.name}-${i}`}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-indigo-100 bg-indigo-50 px-2.5 py-1.5 text-xs text-indigo-700"
                          >
                            <Icon name="paperclip" size={12} />
                            <span className="max-w-40 truncate">{f.name}</span>
                            <button
                              type="button"
                              aria-label={`Remove ${f.name}`}
                              onClick={() =>
                                setFiles((old) =>
                                  old.filter((_, index) => index !== i)
                                )
                              }
                            >
                              <Icon name="x" size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-end gap-2">
                      <label
                        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
                        aria-label="Attach files"
                      >
                        <Icon name="paperclip" size={17} />
                        <input
                          type="file"
                          multiple
                          hidden
                          onChange={(e) => {
                            const selected = [...e.target.files];
                            if (files.length + selected.length > 5) {
                              toast('You can attach up to 5 files.', 'err');
                              e.target.value = '';
                              return;
                            }
                            setFiles((old) => [...old, ...selected]);
                            e.target.value = '';
                          }}
                        />
                      </label>

                      <input
                        className="input min-w-0 flex-1"
                        placeholder="Type a message…"
                        value={text}
                        onChange={(e) => onType(e.target.value)}
                        aria-label="Type a message"
                      />

                      <button
                        className="btn-primary flex h-10 w-10 shrink-0 items-center justify-center !px-0"
                        aria-label="Send message"
                        disabled={sending || (!text.trim() && !files.length)}
                      >
                        {sending ? (
                          <Icon name="loader" size={17} className="animate-spin" />
                        ) : (
                          <Icon name="send" size={17} />
                        )}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </section>
          </div>
        </div>
      </div>

      {dir && (
        <Modal title="Start a chat" onClose={() => setDir(null)}>
          <div className="mb-3 rounded-xl bg-indigo-50/70 p-3">
            <p className="text-xs text-indigo-700">
              <Icon name="users" size={13} className="mr-1 inline" />
              Choose a colleague to start a private conversation.
            </p>
          </div>
          <div className="max-h-96 space-y-1 overflow-y-auto">
            {dir.users.map((u) => (
              <button
                key={u._id}
                className="flex w-full items-center gap-3 rounded-xl border border-transparent p-2.5 text-left transition hover:border-indigo-100 hover:bg-indigo-50/70"
                onClick={() => startDirect(u._id)}
              >
                <Avatar name={u.name} size={36} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700">
                  {u.name}
                </span>
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    dir.online.includes(u._id)
                      ? 'bg-emerald-500'
                      : 'bg-slate-300'
                  }`}
                />
              </button>
            ))}
            {!dir.users.length && (
              <EmptyState
                icon="users"
                title="No colleagues found"
                hint="There are no available users to chat with."
              />
            )}
          </div>
        </Modal>
      )}

      {grp && (
        <Modal title="Create group chat" onClose={() => setGrp(null)}>
          <form onSubmit={makeGroup} className="space-y-4">
            <div className="rounded-xl bg-gradient-to-r from-indigo-50 to-violet-50 p-3">
              <div className="flex items-center gap-3">
                <span className={iconTile}>
                  <Icon name="users" size={18} />
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-800">
                    New team space
                  </p>
                  <p className="text-xs text-slate-500">
                    Create a group for your team.
                  </p>
                </div>
              </div>
            </div>

            <Field label="Group name">
              <input
                className="input"
                required
                maxLength={80}
                placeholder="e.g. Marketing Team"
                value={grp.name}
                onChange={(e) =>
                  setGrp({ ...grp, name: e.target.value })
                }
              />
            </Field>

            <Field label={`Members (${grp.members.length} selected)`}>
              <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/60 p-2">
                {grp.users.map((u) => (
                  <label
                    key={u._id}
                    className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm transition hover:bg-white"
                  >
                    <input
                      type="checkbox"
                      checked={grp.members.includes(u._id)}
                      onChange={(e) =>
                        setGrp({
                          ...grp,
                          members: e.target.checked
                            ? [...grp.members, u._id]
                            : grp.members.filter((x) => x !== u._id),
                        })
                      }
                    />
                    <Avatar name={u.name} size={28} />
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-700">
                      {u.name}
                    </span>
                  </label>
                ))}
              </div>
            </Field>

            <button
              className="btn-primary w-full justify-center"
              disabled={!grp.members.length || !grp.name.trim()}
            >
              <Icon name="users" size={16} />
              Create group
            </button>
          </form>
        </Modal>
      )}
    </Page>
  );
}

/* ---------------- AI HR assistant ---------------- */

export function Assistant() {
  const toast = useToast();

  const [log, setLog] = useState([
    {
      role: 'bot',
      text: 'Hi! Ask me about leave balance, payslips, attendance, your tasks or company policies.',
    },
  ]);

  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [gen, setGen] = useState(null);
  const [out, setOut] = useState(null);
  const [generating, setGenerating] = useState(false);

  const end = useRef(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' });
  }, [log.length]);

  const ask = async (e, text) => {
    e?.preventDefault();

    const msg = (text ?? q).trim();
    if (!msg || busy) return;

    setQ('');
    setLog((l) => [...l, { role: 'me', text: msg }]);
    setBusy(true);

    try {
      const { data } = await api.post('/ai/chat', {
        message: msg,
      });

      setLog((l) => [
        ...l,
        {
          role: 'bot',
          text: data.answer,
          sources: data.sources,
          engine: data.engine,
        },
      ]);
    } catch (er) {
      setLog((l) => [
        ...l,
        {
          role: 'bot',
          text: errMsg(er),
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const run = async (e) => {
    e.preventDefault();
    if (!gen || generating) return;

    setGenerating(true);

    try {
      const { data } = await api.post('/ai/generate', {
        kind: gen.kind,
        input: gen.input,
      });
      setOut(data);
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setGenerating(false);
    }
  };

  const TOOLS = [
    [
      'job_description',
      'Job description',
      'Create a structured role description.',
      'file',
      [
        ['title', 'Job title'],
        ['department', 'Department'],
        ['skills', 'Skills (comma separated)'],
        ['experience', 'Experience'],
      ],
    ],
    [
      'task_description',
      'Task description',
      'Prepare a clear task brief.',
      'check-square',
      [
        ['title', 'Task title'],
        ['context', 'Context'],
      ],
    ],
    [
      'performance_summary',
      'Performance summary',
      'Generate a summary of your performance.',
      'trending-up',
      [],
    ],
    [
      'hr_report',
      'Monthly HR report',
      'Generate a monthly HR report.',
      'chart',
      [],
    ],
  ];

  const suggestions = [
    ['calendar', 'How many leaves do I have left?'],
    ['wallet', 'Show my last payslip'],
    ['book', 'What is the leave policy?'],
    ['clock', 'My attendance this month'],
  ];

  return (
    <Page
      title="AI Assistant"
      subtitle="Get quick answers and generate useful HR documents."
    >
      <div className="space-y-5">
        {/* Hero */}
        <section className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 p-5 text-white shadow-[0_18px_45px_rgba(79,70,229,0.18)] sm:p-6">
          <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 right-1/3 h-48 w-48 rounded-full bg-fuchsia-300/20 blur-3xl" />

          <div className="relative flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/15 shadow-lg backdrop-blur-md sm:h-16 sm:w-16">
              <Icon name="sparkles" size={28} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold tracking-[0.18em] text-indigo-100">
                YOUR WORKPLACE COMPANION
              </div>
              <h2 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
                How can I help you today?
              </h2>
              <p className="mt-1 text-sm text-indigo-100">
                Ask questions or create documents with AI assistance.
              </p>
            </div>
          </div>

          <div className="relative mt-5 flex flex-wrap gap-2">
            {[
              ['message', 'HR questions'],
              ['file', 'Document generation'],
              ['shield', 'Policy guidance'],
            ].map(([icon, label]) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-indigo-50 backdrop-blur-md"
              >
                <Icon name={icon} size={13} />
                {label}
              </span>
            ))}
          </div>
        </section>

        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Chat panel */}
          <section className={`${panelClass} flex min-h-[520px] min-w-0 flex-col overflow-hidden`}>
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
              <SectionHeading
                icon="message"
                title="Ask the assistant"
                subtitle="Your HR and workplace questions"
              />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-600">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Ready
              </span>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto bg-gradient-to-b from-white/30 to-indigo-50/20 p-3 sm:p-5">
              {log.map((m, i) => (
                <div
                  key={i}
                  className={`flex items-end gap-2.5 ${
                    m.role === 'me' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {m.role !== 'me' && (
                    <span className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-200/60">
                      <Icon name="sparkles" size={15} />
                    </span>
                  )}

                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-3 shadow-sm sm:max-w-[82%] ${
                      m.role === 'me'
                        ? 'rounded-br-md bg-gradient-to-br from-indigo-600 to-violet-600 text-white'
                        : 'rounded-bl-md border border-white bg-white text-slate-700'
                    }`}
                  >
                    <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                      {m.text}
                    </div>

                    {m.sources?.length > 0 && (
                      <div className="mt-3 border-t border-slate-100/40 pt-2">
                        <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider opacity-60">
                          Sources
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {m.sources.map((s) => (
                            <span
                              key={s}
                              className={`rounded-lg px-2 py-1 text-[10px] font-medium ${
                                m.role === 'me'
                                  ? 'bg-white/15 text-white'
                                  : 'bg-indigo-50 text-indigo-600'
                              }`}
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {m.engine && (
                      <div
                        className={`mt-2 text-[10px] ${
                          m.role === 'me'
                            ? 'text-indigo-100'
                            : 'text-slate-400'
                        }`}
                      >
                        {m.engine === 'llm'
                          ? 'AI-generated response'
                          : 'Built-in response'}
                      </div>
                    )}
                  </div>

                  {m.role === 'me' && (
                    <span className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                      <Icon name="user" size={15} />
                    </span>
                  )}
                </div>
              ))}

              {busy && (
                <div className="flex items-end gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
                    <Icon name="sparkles" size={15} />
                  </span>
                  <div className="rounded-2xl rounded-bl-md border border-white bg-white px-4 py-3 text-xs text-slate-400 shadow-sm">
                    <span className="inline-flex items-center gap-2">
                      <Icon
                        name="loader"
                        size={14}
                        className="animate-spin text-indigo-500"
                      />
                      Thinking…
                    </span>
                  </div>
                </div>
              )}

              <div ref={end} />
            </div>

            {/* Suggested prompts */}
            <div className="border-t border-slate-100 bg-white/50 px-3 pt-3 sm:px-4">
              <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Icon name="lightbulb" size={12} />
                Suggested questions
              </div>

              <div className="flex gap-2 overflow-x-auto pb-3">
                {suggestions.map(([icon, label]) => (
                  <button
                    key={label}
                    type="button"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs font-medium text-indigo-700 transition hover:border-indigo-200 hover:bg-indigo-100"
                    onClick={() => ask(null, label)}
                    disabled={busy}
                  >
                    <Icon name={icon} size={13} />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Message input */}
            <form
              onSubmit={ask}
              className="flex items-center gap-2 border-t border-slate-100 bg-white p-3 sm:p-4"
            >
              <input
                className="input min-w-0 flex-1"
                placeholder="Ask anything about HR…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                maxLength={1000}
                aria-label="Ask the AI assistant"
              />
              <button
                className="btn-primary flex h-10 w-10 shrink-0 items-center justify-center !px-0"
                disabled={busy || !q.trim()}
                aria-label="Send question"
              >
                {busy ? (
                  <Icon name="loader" size={16} className="animate-spin" />
                ) : (
                  <Icon name="send" size={16} />
                )}
              </button>
            </form>
          </section>

          {/* Document generation panel */}
          <aside className={`${panelClass} h-fit overflow-hidden`}>
            <div className="border-b border-slate-100 p-4">
              <SectionHeading
                icon="sparkles"
                title="AI tools"
                subtitle="Generate workplace documents"
              />
            </div>

            <div className="space-y-2 p-3">
              {TOOLS.map(([kind, label, description, icon, fields]) => (
                <button
                  key={kind}
                  type="button"
                  className="group flex w-full items-center gap-3 rounded-xl border border-transparent bg-white/70 p-3 text-left transition hover:-translate-y-0.5 hover:border-indigo-100 hover:bg-indigo-50/60 hover:shadow-sm"
                  onClick={() => {
                    setOut(null);
                    setGen({
                      kind,
                      label,
                      fields,
                      input: {},
                    });
                  }}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-600 transition group-hover:from-indigo-500 group-hover:to-violet-600 group-hover:text-white">
                    <Icon name={icon} size={18} />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-slate-700">
                      {label}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-400">
                      {description}
                    </span>
                  </span>

                  <Icon
                    name="chevron"
                    size={16}
                    className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500"
                  />
                </button>
              ))}
            </div>

            <div className="m-3 rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-violet-50/70 p-3">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-700">
                <Icon name="info" size={14} />
                About AI generation
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Document generation uses an AI model when the administrator
                has configured an API key. Otherwise, built-in templates are
                used. Some tools require matching permissions.
              </p>
            </div>
          </aside>
        </div>
      </div>

      {gen && (
        <Modal title={gen.label} onClose={() => setGen(null)} wide>
          <div className="mb-4 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 via-violet-50 to-purple-50 p-4">
            <div className="flex items-center gap-3">
              <span className={iconTile}>
                <Icon name="sparkles" size={19} />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  Document details
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Provide the information needed to generate your document.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={run} className="space-y-3">
            {gen.fields.length > 0 ? (
              gen.fields.map(([k, label]) => (
                <Field key={k} label={label}>
                  <input
                    className="input"
                    value={gen.input[k] || ''}
                    onChange={(e) =>
                      setGen({
                        ...gen,
                        input: {
                          ...gen.input,
                          [k]: e.target.value,
                        },
                      })
                    }
                  />
                </Field>
              ))
            ) : (
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-sm text-slate-500">
                No additional details are required. Generate the document
                using your available account information.
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn-ghost justify-center"
                onClick={() => setGen(null)}
              >
                Cancel
              </button>
              <button
                className="btn-primary justify-center"
                disabled={generating}
              >
                {generating ? (
                  <Icon name="loader" size={15} className="animate-spin" />
                ) : (
                  <Icon name="sparkles" size={15} />
                )}
                {generating ? 'Generating…' : 'Generate document'}
              </button>
            </div>
          </form>

          {out && (
            <div className="mt-5 overflow-hidden rounded-2xl border border-emerald-100 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 bg-emerald-50/60 px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-700">
                  <Icon name="check-circle" size={17} />
                  Generated successfully
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-medium text-slate-400">
                    {out.engine === 'llm'
                      ? 'AI-generated'
                      : 'Template-generated'}
                  </span>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() =>
                      navigator.clipboard?.writeText(out.text)
                    }
                  >
                    <Icon name="copy" size={13} />
                    Copy
                  </button>
                </div>
              </div>

              <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words p-4 text-sm leading-relaxed text-slate-700">
                {out.text}
              </pre>
            </div>
          )}
        </Modal>
      )}
    </Page>
  );
}
