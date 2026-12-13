'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  findMessageUsers,
  getDirectMessages,
  getMyDirectConversations,
  requestDirectConversation,
  respondToDirectConversation,
  sendDirectMessage,
} from '@/lib/directMessageActions';
import { characterCount, DIRECT_MESSAGE_MAX } from '@/lib/textChecks';
import styles from './MessagesClient.module.css';

type ConversationStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED';
type Conversation = {
  id: number;
  name: string;
  status: ConversationStatus;
  incomingRequest: boolean;
  preview: string;
  latestAt: string | null;
  unread: number;
};
type Person = { id: number; name: string };
type Message = { id: number; mine: boolean; body: string; createdAt: string };

const clockTime = (value: string) => new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default function MessagesClient() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadedConversationId, setLoadedConversationId] = useState<number | null>(null);
  const [conversationName, setConversationName] = useState('');
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [conversationError, setConversationError] = useState('');
  const [busy, setBusy] = useState(false);
  const selected = useMemo(() => conversations.find((item) => item.id === selectedId) ?? null, [conversations, selectedId]);
  const messageLength = characterCount(draft);
  const shownMessages = selected?.status === 'ACCEPTED' && loadedConversationId === selectedId ? messages : [];
  const shownName = loadedConversationId === selectedId ? conversationName : selected?.name ?? '';

  const refreshInbox = useCallback(async () => {
    const result = await getMyDirectConversations();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError('');
    setConversations(result.value.conversations);
    setSelectedId((current) => current ?? result.value.conversations[0]?.id ?? null);
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const result = await getMyDirectConversations();
      if (!active) return;
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError('');
      setConversations(result.value.conversations);
      setSelectedId((current) => current ?? result.value.conversations[0]?.id ?? null);
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, 15_000);
    window.addEventListener('focus', load);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, []);

  useEffect(() => {
    if (!selectedId || selected?.status !== 'ACCEPTED') {
      return undefined;
    }
    let active = true;
    const load = async () => {
      const result = await getDirectMessages(selectedId);
      if (!active) return;
      if (!result.ok) {
        setConversationError(result.error);
        return;
      }
      setConversationError('');
      setLoadedConversationId(selectedId);
      setConversationName(result.value.name);
      setMessages(result.value.messages);
      void refreshInbox();
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, 5_000);
    window.addEventListener('focus', load);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, [refreshInbox, selected?.name, selected?.status, selectedId]);

  const search = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const result = await findMessageUsers({ query });
    if (!result.ok) {
      setError(result.error);
      setPeople([]);
      return;
    }
    setPeople(result.value);
  };

  const startConversation = async (person: Person) => {
    setBusy(true);
    setError('');
    const result = await requestDirectConversation(person.id);
    if (!result.ok) setError(result.error);
    else {
      setSelectedId(result.value.id);
      await refreshInbox();
    }
    setBusy(false);
  };

  const answerRequest = async (conversationId: number, accept: boolean) => {
    setBusy(true);
    setError('');
    const result = await respondToDirectConversation(conversationId, accept);
    if (!result.ok) setError(result.error);
    else {
      if (accept) setSelectedId(conversationId);
      else if (selectedId === conversationId) setSelectedId(null);
      await refreshInbox();
    }
    setBusy(false);
  };

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedId) return;
    setBusy(true);
    setConversationError('');
    const result = await sendDirectMessage(selectedId, draft);
    if (!result.ok) setConversationError(result.error);
    else {
      setDraft('');
      const updated = await getDirectMessages(selectedId);
      if (updated.ok) {
        setConversationName(updated.value.name);
        setMessages(updated.value.messages);
        await refreshInbox();
      } else setConversationError(updated.error);
    }
    setBusy(false);
  };

  return (
    <main className={styles.page}>
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Stay connected</p>
          <h1>Messages</h1>
          <p>Find a carpooler by their public name. New conversations need the recipient’s approval.</p>
        </div>
        <form className={styles.search} onSubmit={search}>
          <label htmlFor="message-search">Find people</label>
          <div className={styles.searchRow}>
            <input
              id="message-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search public names"
              maxLength={40}
            />
            <button type="submit" disabled={!query.trim()}>Search</button>
          </div>
          <span className={styles.hint}>Search first names or a surname initial. Email and full surnames are not searchable.</span>
        </form>
      </header>

      {error && <p className={styles.error} role="alert">{error}</p>}

      <div className={styles.columns}>
        <aside className={styles.sidebar} aria-label="Your conversations">
          <section aria-labelledby="people-heading">
            <h2 id="people-heading">People</h2>
            {people.length === 0
              ? <p className={styles.muted}>Search by name to start a conversation.</p>
              : (
                <ul className={styles.people}>
                  {people.map((person) => (
                    <li key={person.id}>
                      <span>{person.name}</span>
                      <button type="button" onClick={() => startConversation(person)} disabled={busy}>
                        Message
                      </button>
                    </li>
                  ))}
                </ul>
              )}
          </section>

          <section aria-labelledby="inbox-heading">
            <h2 id="inbox-heading">Inbox</h2>
            {conversations.length === 0
              ? <p className={styles.muted}>Your conversations and invitations will appear here.</p>
              : (
                <ul className={styles.inbox}>
                  {conversations.map((conversation) => (
                    <li key={conversation.id}>
                      <button
                        type="button"
                        className={`${styles.conversation} ${selectedId === conversation.id ? styles.selected : ''}`}
                        onClick={() => setSelectedId(conversation.id)}
                        aria-pressed={selectedId === conversation.id}
                      >
                        <span className={styles.personName}>{conversation.name}</span>
                        <span className={styles.preview}>
                          {conversation.incomingRequest
                            ? 'Wants to start a conversation'
                            : conversation.status === 'PENDING'
                              ? 'Waiting for approval'
                              : conversation.status === 'DECLINED'
                                ? 'Request declined'
                                : conversation.preview || 'No messages yet'}
                        </span>
                        {conversation.unread > 0 && <span className={styles.unread}>{conversation.unread}</span>}
                      </button>
                      {conversation.incomingRequest && (
                        <div className={styles.requestActions}>
                          <button type="button" onClick={() => answerRequest(conversation.id, true)} disabled={busy}>Accept</button>
                          <button type="button" onClick={() => answerRequest(conversation.id, false)} disabled={busy}>Decline</button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
          </section>
        </aside>

        <section className={styles.chat} aria-label="Conversation">
          {!selected && <p className={styles.empty}>Choose a conversation or find someone to message.</p>}
          {selected?.status === 'PENDING' && (
            <div className={styles.empty}>
              <h2>{selected.incomingRequest ? `${selected.name} wants to message you` : `Request sent to ${selected.name}`}</h2>
              <p>{selected.incomingRequest ? 'Accept the request to start exchanging messages.' : 'You can chat once they approve your request.'}</p>
              {selected.incomingRequest && (
                <div className={styles.requestActions}>
                  <button type="button" onClick={() => answerRequest(selected.id, true)} disabled={busy}>Accept request</button>
                  <button type="button" onClick={() => answerRequest(selected.id, false)} disabled={busy}>Decline</button>
                </div>
              )}
            </div>
          )}
          {selected?.status === 'DECLINED' && (
            <p className={styles.empty}>This conversation request was declined. You can send a new request from search.</p>
          )}
          {selected?.status === 'ACCEPTED' && (
            <>
              <header className={styles.chatHeader}>
                <div>
                  <p className={styles.eyebrow}>Direct conversation</p>
                  <h2>{shownName || selected.name}</h2>
                </div>
              </header>
              <ol className={styles.messages} aria-live="polite">
                {shownMessages.length === 0 && <li className={styles.empty}>Say aloha and start the conversation.</li>}
                {shownMessages.map((message) => (
                  <li key={message.id} className={message.mine ? styles.mine : styles.theirs}>
                    <p>{message.body}</p>
                    <time dateTime={message.createdAt}>{clockTime(message.createdAt)}</time>
                  </li>
                ))}
              </ol>
              {conversationError && <p className={styles.error} role="alert">{conversationError}</p>}
              <form className={styles.composer} onSubmit={send}>
                <label htmlFor="direct-message">Message</label>
                <textarea
                  id="direct-message"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  rows={2}
                  aria-describedby="message-count"
                />
                <div className={styles.composerFooter}>
                  <span id="message-count" className={messageLength > DIRECT_MESSAGE_MAX ? styles.overLimit : ''}>
                    {messageLength}/{DIRECT_MESSAGE_MAX}
                  </span>
                  <button type="submit" disabled={busy || !draft.trim() || messageLength > DIRECT_MESSAGE_MAX}>
                    Send
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
