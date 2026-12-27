"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { formatCoordinates, type MapPin } from "@/lib/pin";
import { formatRelativeTimestamp } from "@/lib/joinMe";
import type { PassportStamp } from "@/lib/stamps";
import {
  EMPTY_LOCAL_DMS,
  EMPTY_SAVED_MAP_FLAGS,
  EMPTY_SAVED_PIN_IDS,
  buildRegionStamp,
  buildSavedNoteFromPin,
  getDispatchThreadKey,
  getSenderInitials,
  groupDispatchesIntoThreads,
  markDirectMessagesRead,
  readLocalDirectMessages,
  readLocalSavedMapFlags,
  readLocalSavedPinIds,
  sendDirectMessage,
  subscribeLocalDirectMessages,
  subscribeLocalSavedPins,
  toggleSavedNoteOnMap,
  type DirectMessageRow,
  type InboxDispatchItem,
  type InboxPeerSummary,
  type InboxTab,
  type InboxThreadMessage,
  type LiveChatMessage,
  type LiveChatPeer,
  type SavedPinnerNote,
} from "@/lib/inboxData";
import { StampsGrid } from "@/components/StampsGrid";
import {
  ArrowBackIcon,
  CloseIcon,
  DoneAllIcon,
  EditSquareIcon,
  PushPinIcon,
  ReplyIcon,
  SearchIcon,
  SendIcon,
  ShareIcon,
} from "@/components/FieldIcons";

interface InboxViewProps {
  currentUserId: string;
  currentUserName: string;
  currentUserAvatar: string;
  initialDispatches: InboxDispatchItem[];
  initialSavedNotes: SavedPinnerNote[];
  initialChatPeers: LiveChatPeer[];
  allPublicPins: MapPin[];
  stamps: PassportStamp[];
  initialTab?: InboxTab;
  initialPeerId?: string;
  initialComposeRecipientId?: string;
  locale?: string;
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatChatClock(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const isToday = isSameCalendarDay(d, now);
  const sameYear = d.getFullYear() === now.getFullYear();
  try {
    const timeStr = new Intl.DateTimeFormat(
      locale === "th" ? "th-TH" : "en-GB",
      {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      },
    ).format(d);

    if (isToday) return timeStr;

    const dateStr = new Intl.DateTimeFormat(
      locale === "th" ? "th-TH" : "en-GB",
      sameYear
        ? { day: "numeric", month: "short" }
        : { day: "numeric", month: "short", year: "numeric" },
    ).format(d);

    return `${dateStr} • ${timeStr}`;
  } catch {
    return isToday ? iso.slice(11, 16) : `${iso.slice(0, 10)} • ${iso.slice(11, 16)}`;
  }
}

function formatChatDayDivider(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  if (isSameCalendarDay(d, now)) {
    return locale === "th" ? "วันนี้" : "TODAY";
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameCalendarDay(d, yesterday)) {
    return locale === "th" ? "เมื่อวาน" : "YESTERDAY";
  }
  const sameYear = d.getFullYear() === now.getFullYear();
  try {
    return new Intl.DateTimeFormat(
      locale === "th" ? "th-TH" : "en-GB",
      sameYear
        ? { day: "numeric", month: "short" }
        : { day: "numeric", month: "short", year: "numeric" },
    )
      .format(d)
      .toUpperCase();
  } catch {
    return iso.slice(0, 10);
  }
}

function formatCompactDate(iso: string | null, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const diffMs = Date.now() - d.getTime();
  if (diffMs >= 0 && diffMs < 60_000) {
    return locale === "th" ? "เมื่อสักครู่" : "Just now";
  }
  if (diffMs >= 60_000 && diffMs < 3_600_000) {
    const mins = Math.floor(diffMs / 60_000);
    return locale === "th" ? `${mins} นาที` : `${mins}m ago`;
  }
  if (diffMs >= 3_600_000 && diffMs < 86_400_000) {
    const hrs = Math.floor(diffMs / 3_600_000);
    return locale === "th" ? `${hrs} ชม.` : `${hrs}h ago`;
  }
  if (diffMs >= 86_400_000 && diffMs < 7 * 86_400_000) {
    const days = Math.floor(diffMs / 86_400_000);
    return locale === "th" ? `${days} วัน` : `${days}d ago`;
  }
  try {
    return new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en-US", {
      day: "numeric",
      month: "short",
    }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

function AvatarCircle({
  src,
  name,
  initials,
  sizeClass = "h-8 w-8",
  toneClass = "bg-primary text-on-primary",
}: {
  src?: string;
  name: string;
  initials: string;
  sizeClass?: string;
  toneClass?: string;
}) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full font-label text-label-sm font-bold ${sizeClass} ${toneClass}`}
    >
      {src ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={src} alt={name} className="h-full w-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );
}

export default function InboxView({
  currentUserId,
  currentUserName,
  currentUserAvatar,
  initialDispatches,
  initialSavedNotes,
  initialChatPeers,
  allPublicPins,
  stamps,
  initialTab = "all",
  initialPeerId,
  initialComposeRecipientId,
  locale = "en",
}: InboxViewProps) {
  const t = useTranslations();
  const supabase = useMemo(() => createClient(), []);

  // Navigation / active tab
  const [tab, setTab] = useState<InboxTab>(initialTab);

  // Dispatches state
  const [sentDispatches, setSentDispatches] = useState<InboxDispatchItem[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [allMarkedRead, setAllMarkedRead] = useState(false);
  const [selectedDispatchId, setSelectedDispatchId] = useState<string | null>(
    initialDispatches[0]?.id ?? null,
  );
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [replyFeedback, setReplyFeedback] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  // Action toast (Mark all read, Mail sent, etc.)
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Write Mail composer state
  const [composeOpen, setComposeOpen] = useState(
    Boolean(initialComposeRecipientId),
  );
  const [composeRecipientId, setComposeRecipientId] = useState<string>(
    initialComposeRecipientId ?? initialChatPeers[0]?.id ?? "",
  );
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composePinId, setComposePinId] = useState<string | null>(null);
  const [sendingMail, setSendingMail] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);

  // Save Notes optimistic state
  const [savedMapOverrides, setSavedMapOverrides] = useState<
    Record<string, boolean>
  >({});
  const [copiedPinId, setCopiedPinId] = useState<string | null>(null);

  // Live Chat state
  const [chatSearch, setChatSearch] = useState("");
  const [chatFilter, setChatFilter] = useState<"all" | "online">("all");
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(
    initialPeerId ?? initialChatPeers[0]?.id ?? null,
  );
  const [liveSessionMessages, setLiveSessionMessages] = useState<
    LiveChatMessage[]
  >([]);
  const [clearedPeerUnreadIds, setClearedPeerUnreadIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // Referentially stable localStorage snapshots via React 19 useSyncExternalStore
  const getSavedPinIdsSnapshot = useCallback(
    () => readLocalSavedPinIds(currentUserId),
    [currentUserId],
  );
  const getSavedMapFlagsSnapshot = useCallback(
    () => readLocalSavedMapFlags(currentUserId),
    [currentUserId],
  );
  const getLocalDmsSnapshot = useCallback(
    () => readLocalDirectMessages(currentUserId),
    [currentUserId],
  );

  const localSavedPinIds = useSyncExternalStore(
    subscribeLocalSavedPins,
    getSavedPinIdsSnapshot,
    () => EMPTY_SAVED_PIN_IDS,
  );
  const localSavedMapFlags = useSyncExternalStore(
    subscribeLocalSavedPins,
    getSavedMapFlagsSnapshot,
    () => EMPTY_SAVED_MAP_FLAGS,
  );
  const localDms = useSyncExternalStore(
    subscribeLocalDirectMessages,
    getLocalDmsSnapshot,
    () => EMPTY_LOCAL_DMS,
  );

  // Lookup maps
  const pinById = useMemo(
    () => new Map(allPublicPins.map((p) => [p.id, p])),
    [allPublicPins],
  );
  const initialPeerById = useMemo(
    () => new Map(initialChatPeers.map((p) => [p.id, p])),
    [initialChatPeers],
  );

  // 1. Merged Save Notes (SSR + localStorage fallback + optimistic map flags)
  const mergedSavedNotes = useMemo<SavedPinnerNote[]>(() => {
    const byPinId = new Map<string, SavedPinnerNote>();
    for (const note of initialSavedNotes) {
      const override =
        note.pinId in savedMapOverrides
          ? savedMapOverrides[note.pinId]
          : note.pinId in localSavedMapFlags
            ? localSavedMapFlags[note.pinId]
            : note.savedToMap;
      byPinId.set(note.pinId, { ...note, savedToMap: override });
    }
    for (const pinId of localSavedPinIds) {
      if (byPinId.has(pinId)) continue;
      const pin = pinById.get(pinId);
      if (!pin) continue;
      const savedToMap =
        pinId in savedMapOverrides
          ? savedMapOverrides[pinId]
          : Boolean(localSavedMapFlags[pinId]);
      byPinId.set(pinId, buildSavedNoteFromPin(pin, pin.created_at, savedToMap));
    }
    return Array.from(byPinId.values()).sort((a, b) =>
      b.savedAt.localeCompare(a.savedAt),
    );
  }, [
    initialSavedNotes,
    localSavedPinIds,
    localSavedMapFlags,
    savedMapOverrides,
    pinById,
  ]);

  // Peer summary lookup for thread grouping (counterpart display metadata)
  const peerLookup = useMemo(() => {
    const map = new Map<string, InboxPeerSummary>();
    for (const peer of initialChatPeers) {
      map.set(peer.id, {
        displayName: peer.displayName,
        avatarUrl: peer.avatarUrl,
        initials: peer.initials,
      });
    }
    for (const item of initialDispatches) {
      if (
        !item.peerId ||
        item.peerId === currentUserId ||
        map.has(item.peerId)
      ) {
        continue;
      }
      const name = item.peerName || item.senderName;
      if (!name) continue;
      map.set(item.peerId, {
        displayName: name,
        avatarUrl: item.peerAvatar || item.senderAvatar || "",
        initials:
          item.peerInitials ||
          item.senderInitials ||
          getSenderInitials(name),
      });
    }
    for (const note of mergedSavedNotes) {
      const ownerId = note.pin.owner_id;
      if (!ownerId || ownerId === currentUserId || map.has(ownerId)) continue;
      map.set(ownerId, {
        displayName: note.pin.owner_display_name,
        avatarUrl: note.pin.owner_avatar_url,
        initials: getSenderInitials(note.pin.owner_display_name),
      });
    }
    return map;
  }, [initialChatPeers, initialDispatches, mergedSavedNotes, currentUserId]);

  // Helper to convert a DirectMessageRow into an InboxDispatchItem
  const buildDispatchFromDm = useCallback(
    (dm: DirectMessageRow): InboxDispatchItem => {
      const isMine = dm.sender_id === currentUserId;
      const peerId = isMine ? dm.recipient_id : dm.sender_id;
      const peer = initialPeerById.get(peerId);
      const peerSummary = peerLookup.get(peerId);
      const peerName =
        peerSummary?.displayName ?? peer?.displayName ?? t("Fallback.pinner");
      const peerAvatar = peerSummary?.avatarUrl ?? peer?.avatarUrl ?? "";
      const peerInitials =
        peerSummary?.initials ??
        peer?.initials ??
        getSenderInitials(peerName);
      const senderName = isMine ? currentUserName : peerName;
      const senderAvatar = isMine ? currentUserAvatar : peerAvatar;
      const attachedPin = dm.pin_id ? pinById.get(dm.pin_id) : undefined;
      const place = attachedPin
        ? [attachedPin.city, attachedPin.country].filter(Boolean).join(", ")
        : peer?.sharedPin?.place;
      const stampLabel = attachedPin
        ? `${t("Inbox.parAvion")} • ${buildRegionStamp(attachedPin.city, attachedPin.country)}`
        : `${t("Inbox.parAvion")} • ${buildRegionStamp(peer?.city, peer?.country)}`;

      return {
        id: `dm-${dm.id}`,
        category: "replies",
        kind: dm.channel === "mail" ? "direct_mail" : "direct_reply",
        senderId: dm.sender_id,
        senderName,
        senderAvatar,
        senderInitials: getSenderInitials(senderName),
        peerName,
        peerAvatar,
        peerInitials,
        subject:
          dm.subject ||
          (attachedPin?.title
            ? `Re: ${attachedPin.title}`
            : locale === "th"
              ? `จดหมายจาก ${peerName}`
              : `Dispatch with ${peerName}`),
        preview: dm.body.slice(0, 110),
        body: dm.body,
        createdAt: dm.created_at,
        isUnread: !isMine && !dm.read_at,
        stampLabel,
        photoUrl: attachedPin?.photo_url,
        coords: attachedPin
          ? formatCoordinates(attachedPin.lat, attachedPin.lng)
          : undefined,
        place,
        pinId: attachedPin?.id,
        peerId,
        dbMessageId: dm.id,
      };
    },
    [
      currentUserId,
      currentUserName,
      currentUserAvatar,
      initialPeerById,
      peerLookup,
      pinById,
      locale,
      t,
    ],
  );

  // 2. Merged & Threaded Dispatches (SSR + localStorage mail/reply + session sent/realtime + local-only saved notes)
  const allDispatches = useMemo<InboxDispatchItem[]>(() => {
    const rawItems: InboxDispatchItem[] = [];
    const seenSavedPinIds = new Set<string>();

    for (const item of initialDispatches) {
      rawItems.push(item);
      if (item.kind === "saved_note" && item.pinId) {
        seenSavedPinIds.add(item.pinId);
      }
    }

    for (const dm of localDms) {
      if (dm.channel !== "mail" && dm.channel !== "reply") continue;
      rawItems.push(buildDispatchFromDm(dm));
    }

    for (const item of sentDispatches) {
      rawItems.push(item);
    }

    for (const note of mergedSavedNotes) {
      if (seenSavedPinIds.has(note.pinId)) continue;
      const { pin } = note;
      const place = [pin.city, pin.country].filter(Boolean).join(", ");
      const subject =
        pin.title ||
        place ||
        (locale === "th" ? "โน้ตจากพินเนอร์" : "Saved Pinner Note");
      rawItems.push({
        id: `saved-${note.saveId}`,
        category: "saved-notes",
        kind: "saved_note",
        senderId: pin.owner_id,
        senderName: pin.owner_display_name,
        senderAvatar: pin.owner_avatar_url,
        senderInitials: getSenderInitials(pin.owner_display_name),
        subject,
        preview: (pin.notes || place || subject).slice(0, 110),
        body: pin.notes || place || subject,
        createdAt: note.savedAt,
        isUnread: false,
        stampLabel: note.regionStamp,
        photoUrl: pin.photo_url,
        coords: formatCoordinates(pin.lat, pin.lng),
        place,
        pinId: pin.id,
        peerId: pin.owner_id !== currentUserId ? pin.owner_id : undefined,
      });
    }

    return groupDispatchesIntoThreads(rawItems, currentUserId, peerLookup);
  }, [
    initialDispatches,
    localDms,
    sentDispatches,
    mergedSavedNotes,
    buildDispatchFromDm,
    peerLookup,
    locale,
    currentUserId,
  ]);

  const filteredDispatches = useMemo(() => {
    if (tab === "replies") {
      return allDispatches.filter((d) => d.category === "replies");
    }
    return allDispatches;
  }, [allDispatches, tab]);

  const activeDispatch = useMemo(() => {
    return (
      filteredDispatches.find((d) => d.id === selectedDispatchId) ??
      filteredDispatches[0] ??
      null
    );
  }, [filteredDispatches, selectedDispatchId]);

  // 3. Merged Live Chat Peers & Messages
  const mergedChatPeers = useMemo<LiveChatPeer[]>(() => {
    const localLiveByPeer = new Map<string, LiveChatMessage[]>();
    const addMsg = (msg: LiveChatMessage) => {
      const peerId = msg.isMine ? msg.recipientId : msg.senderId;
      const list = localLiveByPeer.get(peerId) ?? [];
      list.push(msg);
      localLiveByPeer.set(peerId, list);
    };

    for (const dm of localDms) {
      if (dm.channel !== "live_chat") continue;
      addMsg({
        id: dm.id,
        senderId: dm.sender_id,
        recipientId: dm.recipient_id,
        body: dm.body,
        createdAt: dm.created_at,
        readAt: dm.read_at,
        isMine: dm.sender_id === currentUserId,
      });
    }

    for (const msg of liveSessionMessages) {
      addMsg(msg);
    }

    return initialChatPeers.map((peer) => {
      const extras = localLiveByPeer.get(peer.id) ?? [];
      if (extras.length === 0 && !clearedPeerUnreadIds.has(peer.id) && !allMarkedRead) {
        return peer;
      }

      const byId = new Map<string, LiveChatMessage>();
      for (const m of peer.messages) byId.set(m.id, m);
      for (const m of extras) byId.set(m.id, m);

      const mergedMsgs = Array.from(byId.values()).sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt),
      );
      const lastMsgAt =
        mergedMsgs.length > 0
          ? mergedMsgs[mergedMsgs.length - 1].createdAt
          : peer.lastActivityAt;

      const extraUnread = extras.filter(
        (m) => !m.isMine && !m.readAt,
      ).length;
      const unreadCount =
        allMarkedRead || clearedPeerUnreadIds.has(peer.id)
          ? 0
          : peer.unreadCount + extraUnread;

      return {
        ...peer,
        messages: mergedMsgs,
        lastActivityAt: lastMsgAt,
        unreadCount,
      };
    });
  }, [
    initialChatPeers,
    localDms,
    liveSessionMessages,
    currentUserId,
    clearedPeerUnreadIds,
    allMarkedRead,
  ]);

  const onlinePeersCount = useMemo(
    () => mergedChatPeers.filter((p) => p.isOnline).length,
    [mergedChatPeers],
  );

  const visibleChatPeers = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    return mergedChatPeers.filter((peer) => {
      if (chatFilter === "online" && !peer.isOnline) return false;
      if (!q) return true;
      return (
        peer.displayName.toLowerCase().includes(q) ||
        peer.city.toLowerCase().includes(q) ||
        peer.country.toLowerCase().includes(q)
      );
    });
  }, [mergedChatPeers, chatSearch, chatFilter]);

  const activePeer = useMemo(() => {
    return (
      mergedChatPeers.find((p) => p.id === selectedPeerId) ??
      visibleChatPeers[0] ??
      mergedChatPeers[0] ??
      null
    );
  }, [mergedChatPeers, visibleChatPeers, selectedPeerId]);

  // Recipients list for Write Mail composer (all peers + saved note authors)
  const composeRecipients = useMemo(() => {
    const map = new Map<
      string,
      { id: string; displayName: string; place: string }
    >();
    for (const peer of mergedChatPeers) {
      map.set(peer.id, {
        id: peer.id,
        displayName: peer.displayName,
        place: [peer.city, peer.country].filter(Boolean).join(", "),
      });
    }
    for (const note of mergedSavedNotes) {
      const ownerId = note.pin.owner_id;
      if (!ownerId || ownerId === currentUserId || map.has(ownerId)) continue;
      map.set(ownerId, {
        id: ownerId,
        displayName: note.pin.owner_display_name,
        place: [note.pin.city, note.pin.country].filter(Boolean).join(", "),
      });
    }
    return Array.from(map.values());
  }, [mergedChatPeers, mergedSavedNotes, currentUserId]);

  // Supabase Realtime subscription for incoming direct_messages
  useEffect(() => {
    const channel = supabase
      .channel(`inbox-direct-messages-${currentUserId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
          filter: `recipient_id=eq.${currentUserId}`,
        },
        (payload) => {
          const row = payload.new as DirectMessageRow | undefined;
          if (!row || !row.id || !row.body) return;
          if (row.channel === "live_chat") {
            setLiveSessionMessages((prev) => {
              if (prev.some((m) => m.id === row.id)) return prev;
              return [
                ...prev,
                {
                  id: row.id,
                  senderId: row.sender_id,
                  recipientId: row.recipient_id,
                  body: row.body,
                  createdAt: row.created_at,
                  readAt: row.read_at,
                  isMine: false,
                },
              ];
            });
          } else {
            const incomingItem = buildDispatchFromDm(row);
            setSentDispatches((prev) => {
              if (prev.some((d) => d.dbMessageId === row.id)) return prev;
              return [incomingItem, ...prev];
            });
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, currentUserId, buildDispatchFromDm]);

  // Close Write Mail modal on Escape
  useEffect(() => {
    if (!composeOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setComposeOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [composeOpen]);

  // Keep chat scrolled to latest message when peer or message count changes
  const activePeerMsgCount = activePeer?.messages.length ?? 0;
  useEffect(() => {
    if (tab !== "live-chat") return;
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [tab, activePeer?.id, activePeerMsgCount]);

  // Tab switch helper with shallow URL sync
  function switchTab(nextTab: InboxTab, peerId?: string) {
    setTab(nextTab);
    setReplyFeedback(null);
    if (peerId) {
      setSelectedPeerId(peerId);
    }
    if (typeof window !== "undefined") {
      const params = new URLSearchParams();
      if (nextTab !== "all") params.set("tab", nextTab);
      if (nextTab === "live-chat" && peerId) params.set("pinner", peerId);
      const qs = params.toString();
      window.history.replaceState(null, "", qs ? `/inbox?${qs}` : "/inbox");
    }
  }

  function openComposeFor(
    recipientId?: string,
    subject = "",
    pinId: string | null = null,
  ) {
    setComposeRecipientId(
      recipientId || composeRecipients[0]?.id || "",
    );
    setComposeSubject(subject);
    setComposeBody("");
    setComposePinId(pinId);
    setComposeError(null);
    setComposeOpen(true);
  }

  const isDispatchUnread = useCallback(
    (item: InboxDispatchItem): boolean => {
      if (item.threadMessages && item.threadMessages.length > 0) {
        return item.threadMessages.some(
          (m) =>
            !m.isMine &&
            m.isUnread &&
            !readIds.has(m.id) &&
            !(m.dbMessageId && readIds.has(m.dbMessageId)),
        );
      }
      return item.isUnread && !readIds.has(item.id);
    },
    [readIds],
  );

  async function handleMarkAllRead() {
    setAllMarkedRead(true);
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const d of allDispatches) {
        next.add(d.id);
        if (d.dbMessageId) next.add(d.dbMessageId);
        if (d.threadMessages) {
          for (const m of d.threadMessages) {
            next.add(m.id);
            if (m.dbMessageId) next.add(m.dbMessageId);
          }
        }
      }
      return next;
    });
    showToast(t("Inbox.markedAllRead"));
    await markDirectMessagesRead(supabase, currentUserId);
  }

  function markDispatchRead(item: InboxDispatchItem) {
    if (!isDispatchUnread(item)) return;
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      if (item.dbMessageId) next.add(item.dbMessageId);
      if (item.threadMessages) {
        for (const m of item.threadMessages) {
          next.add(m.id);
          if (m.dbMessageId) next.add(m.dbMessageId);
        }
      }
      return next;
    });
    const hasDmMessages =
      Boolean(item.dbMessageId) ||
      Boolean(item.threadMessages?.some((m) => Boolean(m.dbMessageId)));
    if (hasDmMessages && item.peerId) {
      void markDirectMessagesRead(supabase, currentUserId, item.peerId);
    }
  }

  function handleSelectDispatch(item: InboxDispatchItem) {
    setSelectedDispatchId(item.id);
    setReplyFeedback(null);
    markDispatchRead(item);
  }

  async function handleQuickReply(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!activeDispatch || !trimmed) return;
    const replyPeerId =
      activeDispatch.peerId && activeDispatch.peerId !== currentUserId
        ? activeDispatch.peerId
        : undefined;
    if (!activeDispatch.postId && !replyPeerId) return;

    setSendingReply(true);
    setReplyFeedback(null);

    const nowIso = new Date().toISOString();

    if (activeDispatch.postId) {
      const { data, error } = await supabase
        .from("join_me_replies")
        .insert({
          post_id: activeDispatch.postId,
          user_id: currentUserId,
          body: trimmed,
          intent: "reply",
        })
        .select("id, created_at")
        .single();

      setSendingReply(false);
      if (error) {
        setReplyFeedback({ kind: "err", text: t("Inbox.sendError") });
        return;
      }

      const newDispatch: InboxDispatchItem = {
        id: `joinme-reply-${data?.id ?? Date.now()}`,
        category: "replies",
        kind: "join_me_reply",
        senderId: currentUserId,
        senderName: currentUserName,
        senderAvatar: currentUserAvatar,
        senderInitials: getSenderInitials(currentUserName),
        subject: activeDispatch.subject,
        preview: trimmed.slice(0, 110),
        body: trimmed,
        createdAt: data?.created_at ?? nowIso,
        isUnread: false,
        stampLabel: activeDispatch.stampLabel,
        photoUrl: activeDispatch.photoUrl,
        coords: activeDispatch.coords,
        place: activeDispatch.place,
        postId: activeDispatch.postId,
        peerId: replyPeerId,
      };

      markDispatchRead(activeDispatch);
      setSentDispatches((prev) => [newDispatch, ...prev]);
      setSelectedDispatchId(getDispatchThreadKey(newDispatch));
      setReplyText("");
      setReplyFeedback({ kind: "ok", text: t("Inbox.replyDispatched") });
      return;
    }

    if (replyPeerId) {
      const trimmedSubject = activeDispatch.subject.trim();
      const replySubject = /^re\s*:/i.test(trimmedSubject)
        ? trimmedSubject
        : `Re: ${trimmedSubject}`;

      const res = await sendDirectMessage(supabase, {
        senderId: currentUserId,
        recipientId: replyPeerId,
        subject: replySubject,
        body: trimmed,
        channel: "reply",
        pinId: activeDispatch.pinId ?? null,
      });

      setSendingReply(false);
      if (!res.ok || !res.message) {
        setReplyFeedback({ kind: "err", text: t("Inbox.sendError") });
        return;
      }

      const newDispatch = buildDispatchFromDm(res.message);
      markDispatchRead(activeDispatch);
      setSentDispatches((prev) => {
        if (prev.some((d) => d.dbMessageId === res.message?.id)) return prev;
        return [newDispatch, ...prev];
      });
      setSelectedDispatchId(getDispatchThreadKey(newDispatch));
      setReplyText("");
      setReplyFeedback({ kind: "ok", text: t("Inbox.replyDispatched") });
    }
  }

  async function handleSendComposeMail(e: React.FormEvent) {
    e.preventDefault();
    const cleanBody = composeBody.trim();
    if (!composeRecipientId || !cleanBody) return;

    setSendingMail(true);
    setComposeError(null);

    const res = await sendDirectMessage(supabase, {
      senderId: currentUserId,
      recipientId: composeRecipientId,
      subject: composeSubject.trim(),
      body: cleanBody,
      channel: "mail",
      pinId: composePinId,
    });

    setSendingMail(false);
    if (!res.ok || !res.message) {
      setComposeError(res.error || t("Inbox.sendError"));
      return;
    }

    const newItem = buildDispatchFromDm(res.message);
    setSentDispatches((prev) => {
      if (prev.some((d) => d.dbMessageId === res.message?.id)) return prev;
      return [newItem, ...prev];
    });
    setSelectedDispatchId(getDispatchThreadKey(newItem));
    setComposeOpen(false);
    setComposeSubject("");
    setComposeBody("");
    setComposePinId(null);
    if (tab !== "all" && tab !== "replies") {
      switchTab("all");
    }
    showToast(t("Inbox.mailSent"));
  }

  async function handleToggleSaveToMap(note: SavedPinnerNote) {
    const nextVal = !note.savedToMap;
    setSavedMapOverrides((prev) => ({ ...prev, [note.pinId]: nextVal }));

    const res = await toggleSavedNoteOnMap(
      supabase,
      currentUserId,
      note.pinId,
      nextVal,
    );
    if (!res.ok) {
      setSavedMapOverrides((prev) => ({ ...prev, [note.pinId]: !nextVal }));
    }
  }

  async function handleShareSavedNote(note: SavedPinnerNote) {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/?pin=${encodeURIComponent(note.pinId)}`
        : `/?pin=${encodeURIComponent(note.pinId)}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback if clipboard API blocked
    }
    setCopiedPinId(note.pinId);
    setTimeout(() => {
      setCopiedPinId((prev) => (prev === note.pinId ? null : prev));
    }, 2200);
  }

  function handleSelectPeer(peer: LiveChatPeer) {
    setSelectedPeerId(peer.id);
    setChatError(null);
    if (peer.unreadCount > 0) {
      setClearedPeerUnreadIds((prev) => new Set(prev).add(peer.id));
      void markDirectMessagesRead(supabase, currentUserId, peer.id);
    }
    if (typeof window !== "undefined") {
      window.history.replaceState(
        null,
        "",
        `/inbox?tab=live-chat&pinner=${encodeURIComponent(peer.id)}`,
      );
    }
  }

  async function handleSendLiveChat(e: React.FormEvent) {
    e.preventDefault();
    const cleanBody = chatInput.trim();
    if (!activePeer || !cleanBody) return;

    setSendingChat(true);
    setChatError(null);

    const tempId = `optimistic-chat-${Date.now()}`;
    const optimisticMsg: LiveChatMessage = {
      id: tempId,
      senderId: currentUserId,
      recipientId: activePeer.id,
      body: cleanBody,
      createdAt: new Date().toISOString(),
      readAt: null,
      isMine: true,
    };

    setLiveSessionMessages((prev) => [...prev, optimisticMsg]);
    setChatInput("");

    const res = await sendDirectMessage(supabase, {
      senderId: currentUserId,
      recipientId: activePeer.id,
      body: cleanBody,
      channel: "live_chat",
    });

    setSendingChat(false);
    if (!res.ok || !res.message) {
      setLiveSessionMessages((prev) => prev.filter((m) => m.id !== tempId));
      setChatInput(cleanBody);
      setChatError(t("Inbox.sendError"));
      return;
    }

    const savedMsg = res.message;
    setLiveSessionMessages((prev) =>
      prev.map((m) =>
        m.id === tempId
          ? {
              id: savedMsg.id,
              senderId: savedMsg.sender_id,
              recipientId: savedMsg.recipient_id,
              body: savedMsg.body,
              createdAt: savedMsg.created_at,
              readAt: savedMsg.read_at,
              isMine: true,
            }
          : m,
      ),
    );
  }

  const earnedStampsCount = useMemo(
    () => stamps.filter((s) => s.unlocked).length,
    [stamps],
  );

  // Dynamic header copy per tab
  const pinnedNoteText =
    tab === "replies"
      ? t("Inbox.tapeReplies")
      : tab === "saved-notes"
        ? t("Inbox.tapeSavedNotes")
        : tab === "stamps"
          ? t("Inbox.tapeStamps")
          : tab === "live-chat"
            ? t("Inbox.tapeLiveChat")
            : t("Inbox.tape");

  const stampText =
    tab === "saved-notes"
      ? t("Inbox.stampSavedNotes")
      : tab === "stamps"
        ? t("Stamps.stamp")
        : tab === "live-chat"
          ? t("Inbox.stampLiveChat")
          : t("Inbox.stamp");

  const pageTitle =
    tab === "replies"
      ? t("Inbox.titleReplies")
      : tab === "saved-notes"
        ? t("Inbox.titleSavedNotes")
        : tab === "stamps"
          ? t("Stamps.title")
          : tab === "live-chat"
            ? t("Inbox.titleLiveChat")
            : t("Inbox.title");

  const pageSubtitle =
    tab === "replies"
      ? t("Inbox.subtitleReplies")
      : tab === "saved-notes"
        ? t("Inbox.subtitleSavedNotes")
        : tab === "stamps"
          ? t("Stamps.subtitle")
          : tab === "live-chat"
            ? t("Inbox.subtitleLiveChat")
            : t("Inbox.subtitle");

  const showBackButton =
    tab === "saved-notes" || tab === "stamps" || tab === "live-chat";

  const folderTabs: Array<[InboxTab, string]> = [
    ["all", t("Inbox.tabAll")],
    ["replies", t("Inbox.tabReplies")],
    ["saved-notes", t("Inbox.tabSavedNotes")],
    ["stamps", t("Inbox.tabStamps")],
    ["live-chat", t("Inbox.tabLiveChat")],
  ];

  return (
    <section className="relative overflow-visible rounded-[8px] border border-outline bg-surface-card shadow-xl">
      {/* Top Airmail Stripe */}
      <div className="airmail-stripes h-2.5 w-full rounded-t-[8px]" />

      {/* Pinned Top Paper Note */}
      <div className="relative z-20 mx-gutter-md mt-gutter-md inline-block -rotate-2 border border-outline bg-surface-container-low px-gutter-md py-gutter-xs font-label text-label-md text-on-surface-variant shadow-md md:absolute md:-top-3 md:left-6 md:mx-0 md:mt-0">
        • {pinnedNoteText}
      </div>

      {/* Main Sheet Content */}
      <div className="flex flex-col gap-gutter-lg p-gutter-lg md:p-gutter-xl">
        {/* Back Link & Tilted Stamp Row */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-xs">
          {showBackButton ? (
            <button
              type="button"
              onClick={() => switchTab("all")}
              className="inline-flex items-center gap-gutter-xs font-label text-label-md uppercase tracking-wider text-on-surface-variant transition-colors hover:text-primary"
            >
              <ArrowBackIcon className="h-4 w-4" />
              {t("Inbox.backToInbox")}
            </button>
          ) : (
            <div />
          )}

          <div className="rotate-2 rounded-[2px] border-2 border-primary/80 bg-surface-card px-gutter-sm py-gutter-xs">
            <div className="border border-primary/50 px-gutter-sm py-0.5 font-label text-label-sm uppercase tracking-widest text-primary">
              {stampText}
            </div>
          </div>
        </div>

        {/* Title & Right Controls / Pill Row */}
        <div className="flex flex-wrap items-end justify-between gap-gutter-md">
          <div>
            <h1 className="font-display text-display-lg-mobile uppercase tracking-tight text-on-surface md:text-headline-lg">
              {pageTitle}
            </h1>
            <p className="mt-1 font-body text-body-md text-on-surface-variant">
              {pageSubtitle}
            </p>
          </div>

          {(tab === "all" || tab === "replies") && (
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-gutter-xs rounded-[4px] border border-outline bg-surface-container-low px-gutter-md py-gutter-xs font-title text-title-sm text-on-surface transition-colors hover:bg-surface-container"
              >
                <DoneAllIcon className="h-4 w-4 text-primary" />
                {t("Inbox.markAllRead")}
              </button>
              <button
                type="button"
                onClick={() => openComposeFor()}
                className="inline-flex items-center gap-gutter-xs rounded-[4px] bg-primary px-gutter-md py-gutter-xs font-title text-title-sm text-on-primary shadow-xs transition-opacity hover:opacity-95"
              >
                <EditSquareIcon className="h-4 w-4" />
                {t("Inbox.writeMail")}
              </button>
            </div>
          )}

          {tab === "stamps" && (
            <span className="inline-flex items-center gap-gutter-sm rounded-full border border-outline bg-accent-badge px-gutter-md py-gutter-xs font-label text-label-md uppercase tracking-wider text-on-accent-badge">
              <span className="h-2 w-2 rounded-full bg-primary" aria-hidden />
              {t("Stamps.collected", {
                earned: earnedStampsCount,
                total: stamps.length,
              })}
            </span>
          )}

          {tab === "live-chat" && (
            <span className="inline-flex items-center gap-gutter-sm rounded-full border border-outline bg-accent-badge px-gutter-md py-gutter-xs font-label text-label-md uppercase tracking-wider text-on-accent-badge">
              <span className="online-dot" aria-hidden />
              {t("Inbox.pinnersOnline", { count: onlinePeersCount })}
            </span>
          )}
        </div>

        {/* Toast Confirmation */}
        {toastMessage && (
          <div
            role="status"
            className="flex items-center justify-between gap-gutter-sm rounded-[4px] border border-outline bg-surface-container-low px-gutter-md py-gutter-xs font-label text-label-md text-verde"
          >
            <span>✓ {toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label={t("Modal.close")}
              className="text-on-surface-variant hover:text-on-surface"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* 5 Manila Folder Tabs */}
        <div
          role="tablist"
          aria-label="Inbox folders"
          className="flex items-end gap-gutter-xs overflow-x-auto border-b border-outline pt-gutter-xs"
        >
          {folderTabs.map(([key, label]) => {
            const isSelected = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => switchTab(key)}
                className={`-mb-px whitespace-nowrap rounded-t-[6px] border px-gutter-md py-gutter-sm font-title text-title-sm transition-colors ${
                  isSelected
                    ? "border-b-0 border-outline bg-surface-card text-on-surface"
                    : "border-outline bg-surface-container text-on-surface hover:bg-surface-container-high"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* TAB 1 & 2: ALL MAIL & REPLIES */}
        {(tab === "all" || tab === "replies") && (
          <div className="pt-gutter-xs">
            {filteredDispatches.length === 0 ? (
              <div className="rounded-[6px] border-2 border-dashed border-outline bg-surface-container-low/60 p-gutter-xl text-center">
                <p className="font-body text-body-md text-on-surface-variant">
                  {tab === "replies"
                    ? t("Inbox.emptyReplies")
                    : t("Inbox.empty")}
                </p>
                <div className="mt-gutter-md flex flex-wrap items-center justify-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => openComposeFor()}
                    className="inline-flex items-center gap-gutter-xs rounded-[6px] bg-primary px-gutter-md py-gutter-sm font-title text-title-sm text-on-primary shadow-[0_3px_0_#680200] transition-opacity hover:opacity-95"
                  >
                    <EditSquareIcon className="h-4 w-4" />
                    {t("Inbox.writeMail")}
                  </button>
                  <Link
                    href="/join-me"
                    className="inline-flex items-center rounded-[6px] border border-outline bg-surface-card px-gutter-md py-gutter-sm font-title text-title-sm text-on-surface hover:bg-surface-container"
                  >
                    {t("JoinMe.openBoard")}
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-12">
                {/* Left Column: Envelope Thread List */}
                <div className="flex flex-col gap-gutter-sm md:col-span-5">
                  {filteredDispatches.map((item) => {
                    const isSelected = activeDispatch?.id === item.id;
                    const isUnread = isDispatchUnread(item);
                    const threadCount = item.threadMessages?.length ?? 1;
                    const isConversational =
                      item.kind === "direct_mail" ||
                      item.kind === "direct_reply" ||
                      item.kind === "join_me_reply";
                    const latestIsMine =
                      isConversational && item.latestSenderId === currentUserId;
                    const avatarTone =
                      item.kind === "stamp"
                        ? "bg-secondary text-on-secondary"
                        : item.kind === "saved_note"
                          ? "bg-verde text-white"
                          : "bg-primary text-on-primary";

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectDispatch(item)}
                        className={`w-full rounded-[6px] p-gutter-md text-left transition-colors ${
                          isSelected
                            ? "border-2 border-primary bg-surface-container-low shadow-sm"
                            : "border border-outline bg-surface-card hover:bg-surface-container-low"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-gutter-sm">
                          <div className="flex min-w-0 items-center gap-gutter-sm">
                            <AvatarCircle
                              src={item.senderAvatar}
                              name={item.senderName}
                              initials={item.senderInitials}
                              sizeClass="h-8 w-8"
                              toneClass={avatarTone}
                            />
                            <span className="truncate font-title text-title-sm text-on-surface">
                              {item.senderName}
                            </span>
                            {isUnread && (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full bg-primary"
                                aria-label="Unread"
                              />
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {threadCount > 1 && (
                              <span
                                title={t("Inbox.threadCount", {
                                  count: threadCount,
                                })}
                                aria-label={t("Inbox.threadCount", {
                                  count: threadCount,
                                })}
                                className="shrink-0 rounded-full border border-outline bg-surface-container px-1.5 py-0.5 font-label text-label-sm tabular-nums leading-none text-on-surface-variant"
                              >
                                {threadCount}
                              </span>
                            )}
                            <time
                              suppressHydrationWarning
                              className="shrink-0 font-label text-label-sm tabular-nums text-on-surface-variant"
                            >
                              {formatCompactDate(item.createdAt, locale)}
                            </time>
                          </div>
                        </div>

                        <p className="mt-gutter-sm truncate font-title text-title-sm text-on-surface">
                          {item.subject}
                        </p>
                        <p className="mt-0.5 line-clamp-2 font-body text-body-sm text-on-surface-variant">
                          {latestIsMine && (
                            <span className="mr-1 font-label text-label-sm font-semibold text-primary">
                              {t("Inbox.youPrefix")}
                            </span>
                          )}
                          {item.preview}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Right Column: Double-Framed Open Dispatch Letter */}
                {activeDispatch &&
                  (() => {
                    const activeThreadMessages: InboxThreadMessage[] =
                      activeDispatch.threadMessages &&
                      activeDispatch.threadMessages.length > 0
                        ? activeDispatch.threadMessages
                        : [];
                    const originalMessage = activeThreadMessages[0] ?? null;
                    const replyMessages =
                      activeThreadMessages.length > 1
                        ? activeThreadMessages.slice(1)
                        : [];
                    const showOriginalMeta =
                      Boolean(originalMessage) &&
                      (replyMessages.length > 0 || originalMessage.isMine);
                    const canQuickReply =
                      Boolean(activeDispatch.postId) ||
                      (Boolean(activeDispatch.peerId) &&
                        activeDispatch.peerId !== currentUserId);

                    return (
                      <div className="md:col-span-7">
                        <div className="rounded-[2px] border-2 border-on-surface-variant bg-surface-container-low p-1">
                          <article className="flex flex-col gap-gutter-md border border-on-surface-variant bg-surface-card p-gutter-md md:p-gutter-lg">
                            {/* Letter Header */}
                            <div className="flex flex-wrap items-start justify-between gap-gutter-sm border-b border-dashed border-outline pb-gutter-md">
                              <div className="flex items-center gap-gutter-sm">
                                <AvatarCircle
                                  src={activeDispatch.senderAvatar}
                                  name={activeDispatch.senderName}
                                  initials={activeDispatch.senderInitials}
                                  sizeClass="h-10 w-10"
                                  toneClass={
                                    activeDispatch.kind === "stamp"
                                      ? "bg-secondary text-on-secondary"
                                      : "bg-primary text-on-primary"
                                  }
                                />
                                <div>
                                  <p className="font-title text-title-md text-on-surface">
                                    {activeDispatch.senderName}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1.5 font-label text-label-sm tabular-nums text-on-surface-variant">
                                    <time suppressHydrationWarning>
                                      {formatRelativeTimestamp(
                                        activeDispatch.createdAt,
                                        locale,
                                      )}
                                    </time>
                                    {activeThreadMessages.length > 1 && (
                                      <>
                                        <span aria-hidden>•</span>
                                        <span>
                                          {t("Inbox.threadCount", {
                                            count: activeThreadMessages.length,
                                          })}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <span className="-rotate-3 rounded-[2px] border border-primary/70 px-gutter-sm py-0.5 font-label text-label-sm uppercase tracking-wider text-primary">
                                {activeDispatch.stampLabel}
                              </span>
                            </div>

                            {/* Subject & Original Mail Body */}
                            <div>
                              <h2 className="font-headline text-headline-sm text-on-surface">
                                {activeDispatch.subject}
                              </h2>
                              {showOriginalMeta && originalMessage && (
                                <div className="mt-gutter-sm flex flex-wrap items-center justify-between gap-gutter-xs rounded-[6px] border border-outline/70 bg-surface-container-low/60 px-gutter-sm py-gutter-xs">
                                  <div className="flex min-w-0 items-center gap-gutter-xs">
                                    <AvatarCircle
                                      src={originalMessage.senderAvatar}
                                      name={originalMessage.senderName}
                                      initials={originalMessage.senderInitials}
                                      sizeClass="h-6 w-6"
                                      toneClass={
                                        originalMessage.isMine
                                          ? "bg-secondary text-on-secondary"
                                          : "bg-primary text-on-primary"
                                      }
                                    />
                                    <span className="font-label text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
                                      {t("Inbox.originalDispatchLabel")}
                                    </span>
                                    <span
                                      className="text-on-surface-variant/60"
                                      aria-hidden
                                    >
                                      •
                                    </span>
                                    <span className="truncate font-title text-title-sm text-on-surface">
                                      {originalMessage.senderName}
                                    </span>
                                    {originalMessage.isMine && (
                                      <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-label text-label-sm font-semibold leading-none text-primary">
                                        {t("Inbox.youLabel")}
                                      </span>
                                    )}
                                  </div>
                                  <time
                                    suppressHydrationWarning
                                    className="shrink-0 font-label text-label-sm tabular-nums text-on-surface-variant"
                                  >
                                    {formatRelativeTimestamp(
                                      originalMessage.createdAt,
                                      locale,
                                    )}
                                  </time>
                                </div>
                              )}
                              <p className="mt-gutter-sm whitespace-pre-wrap font-body text-body-md leading-relaxed text-on-surface-variant">
                                {originalMessage
                                  ? originalMessage.body
                                  : activeDispatch.body}
                              </p>
                            </div>

                            {/* Attached Polaroid Postcard Strip */}
                            {(activeDispatch.photoUrl ||
                              activeDispatch.coords ||
                              activeDispatch.place ||
                              activeDispatch.postId) && (
                              <div className="flex flex-wrap items-center justify-between gap-gutter-md rounded-[4px] border border-outline bg-surface-container-low p-gutter-sm">
                                <div className="flex min-w-0 items-center gap-gutter-md">
                                  {activeDispatch.photoUrl && (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      src={activeDispatch.photoUrl}
                                      alt={
                                        activeDispatch.place ||
                                        activeDispatch.subject
                                      }
                                      className="h-16 w-20 shrink-0 rounded-[2px] border border-outline object-cover"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <p className="font-label text-label-sm font-bold uppercase tracking-wider text-primary">
                                      {t("Inbox.attachedPostcard")}
                                    </p>
                                    {activeDispatch.coords && (
                                      <p className="mt-0.5 font-label text-label-sm font-semibold tabular-nums text-on-surface">
                                        {activeDispatch.coords}
                                      </p>
                                    )}
                                    {activeDispatch.place && (
                                      <p className="truncate font-body text-body-sm text-on-surface-variant">
                                        {activeDispatch.place}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                {activeDispatch.postId ? (
                                  <Link
                                    href={`/join-me/${activeDispatch.postId}`}
                                    className="shrink-0 rounded-[4px] border border-outline bg-surface-card px-gutter-sm py-gutter-xs font-label text-label-md uppercase tracking-wider text-on-surface transition-colors hover:border-primary hover:text-primary"
                                  >
                                    {t("Inbox.openThread")}
                                  </Link>
                                ) : activeDispatch.peerId ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      switchTab(
                                        "live-chat",
                                        activeDispatch.peerId,
                                      )
                                    }
                                    className="shrink-0 rounded-[4px] border border-outline bg-surface-card px-gutter-sm py-gutter-xs font-label text-label-md uppercase tracking-wider text-on-surface transition-colors hover:border-primary hover:text-primary"
                                  >
                                    {t("Inbox.openLiveChatWith")}
                                  </button>
                                ) : null}
                              </div>
                            )}

                            {/* Threaded Replies Tail (Chronological: oldest -> newest at bottom) */}
                            {replyMessages.length > 0 && (
                              <div className="flex flex-col gap-gutter-sm border-t border-dashed border-outline pt-gutter-md">
                                <p className="font-label text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
                                  {t("Inbox.repliesTrailHeading", {
                                    count: replyMessages.length,
                                  })}
                                </p>

                                <div className="space-y-gutter-sm border-l-2 border-dashed border-outline pl-gutter-md">
                                  {replyMessages.map((msg) => (
                                    <div
                                      key={msg.id}
                                      className={`rounded-[6px] border p-gutter-sm ${
                                        msg.isMine
                                          ? "border-primary/40 bg-surface-container-low"
                                          : "border-outline bg-surface-card"
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                                        <div className="flex min-w-0 items-center gap-gutter-xs">
                                          <AvatarCircle
                                            src={msg.senderAvatar}
                                            name={msg.senderName}
                                            initials={msg.senderInitials}
                                            sizeClass="h-7 w-7"
                                            toneClass={
                                              msg.isMine
                                                ? "bg-secondary text-on-secondary"
                                                : "bg-primary text-on-primary"
                                            }
                                          />
                                          <span className="truncate font-title text-title-sm text-on-surface">
                                            {msg.senderName}
                                          </span>
                                          {msg.isMine && (
                                            <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-label text-label-sm font-semibold leading-none text-primary">
                                              {t("Inbox.youLabel")}
                                            </span>
                                          )}
                                        </div>
                                        <time
                                          suppressHydrationWarning
                                          className="shrink-0 font-label text-label-sm tabular-nums text-on-surface-variant"
                                        >
                                          {formatCompactDate(
                                            msg.createdAt,
                                            locale,
                                          )}
                                        </time>
                                      </div>
                                      <p className="mt-gutter-xs whitespace-pre-wrap font-body text-body-md leading-relaxed text-on-surface">
                                        {msg.body}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Quick Reply Form */}
                            {canQuickReply && (
                              <form
                                onSubmit={handleQuickReply}
                                className="flex flex-col gap-gutter-sm border-t border-dashed border-outline pt-gutter-sm"
                              >
                                <label
                                  htmlFor="inbox-quick-reply"
                                  className="font-label text-label-md uppercase tracking-wider text-on-surface-variant"
                                >
                                  {t("Inbox.quickReplyLabel")}
                                </label>
                                <textarea
                                  id="inbox-quick-reply"
                                  rows={3}
                                  value={replyText}
                                  onChange={(e) => setReplyText(e.target.value)}
                                  placeholder={t("Inbox.quickReplyPlaceholder")}
                                  required
                                  className="lined-textarea w-full rounded-[4px] border border-outline px-gutter-md py-gutter-sm font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                                />

                                <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs">
                                  <span
                                    role="status"
                                    className={`font-label text-label-md ${
                                      replyFeedback?.kind === "err"
                                        ? "text-error"
                                        : "text-verde"
                                    }`}
                                  >
                                    {replyFeedback?.text ?? ""}
                                  </span>

                                  <button
                                    type="submit"
                                    disabled={sendingReply || !replyText.trim()}
                                    className="inline-flex items-center gap-gutter-xs rounded-[6px] bg-primary px-gutter-md py-gutter-sm font-label text-label-md uppercase tracking-wider text-on-primary shadow-[0_3px_0_#680200] transition-opacity hover:opacity-95 disabled:opacity-55"
                                  >
                                    <SendIcon className="h-4 w-4" />
                                    {sendingReply
                                      ? t("Inbox.sending")
                                      : t("Inbox.sendReply")}
                                  </button>
                                </div>
                              </form>
                            )}
                          </article>
                        </div>
                      </div>
                    );
                  })()}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SAVE NOTES */}
        {tab === "saved-notes" && (
          <div className="pt-gutter-xs">
            {mergedSavedNotes.length === 0 ? (
              <div className="rounded-[6px] border-2 border-dashed border-outline bg-surface-container-low/60 p-gutter-xl text-center">
                <h2 className="font-title text-title-lg text-on-surface">
                  {t("Inbox.emptySavedNotesTitle")}
                </h2>
                <p className="mx-auto mt-gutter-sm max-w-md font-body text-body-md text-on-surface-variant">
                  {t("Inbox.emptySavedNotesSubtitle")}
                </p>
                <Link
                  href="/"
                  className="mt-gutter-md inline-flex items-center rounded-[6px] bg-primary px-gutter-lg py-gutter-sm font-label text-label-md uppercase tracking-wider text-on-primary shadow-[0_3px_0_#680200] transition-opacity hover:opacity-95"
                >
                  {t("Inbox.exploreFeedCta")}
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-gutter-lg md:grid-cols-2">
                {mergedSavedNotes.map((note, idx) => {
                  const { pin } = note;
                  const stampClass =
                    idx % 2 === 0
                      ? "-rotate-2 border-primary/70 text-primary"
                      : "rotate-1 border-secondary/70 text-secondary";
                  const canReply =
                    Boolean(pin.owner_id) && pin.owner_id !== currentUserId;
                  const isCopied = copiedPinId === note.pinId;

                  return (
                    <article
                      key={note.pinId}
                      className="flex flex-col justify-between gap-gutter-md rounded-[6px] border border-outline bg-surface-card p-gutter-md shadow-sm"
                    >
                      <div className="flex flex-col gap-gutter-md">
                        {/* Author Row + Tilted Region Stamp */}
                        <div className="flex items-start justify-between gap-gutter-sm">
                          <div className="flex min-w-0 items-center gap-gutter-sm">
                            <AvatarCircle
                              src={pin.owner_avatar_url}
                              name={pin.owner_display_name}
                              initials={getSenderInitials(
                                pin.owner_display_name,
                              )}
                              sizeClass="h-9 w-9"
                              toneClass={
                                idx % 2 === 0
                                  ? "bg-primary text-on-primary"
                                  : "bg-secondary text-on-secondary"
                              }
                            />
                            <div className="min-w-0">
                              <p className="truncate font-title text-title-sm text-on-surface">
                                {pin.owner_display_name}
                              </p>
                              <time
                                suppressHydrationWarning
                                className="font-label text-label-sm tabular-nums text-on-surface-variant"
                              >
                                {formatCompactDate(note.savedAt, locale)}
                              </time>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 rounded-[2px] border px-gutter-sm py-0.5 font-label text-label-sm uppercase tracking-wider ${stampClass}`}
                          >
                            {note.regionStamp}
                          </span>
                        </div>

                        {/* Photo + Bottom-Left Coordinate Pill */}
                        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[2px] border border-outline bg-surface-container">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={pin.photo_url}
                            alt={pin.title || pin.city || note.regionStamp}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute bottom-2 left-2 rounded-[2px] border border-outline bg-surface-card/95 px-gutter-sm py-0.5 font-label text-label-sm tabular-nums text-on-surface shadow-xs">
                            {formatCoordinates(pin.lat, pin.lng)}
                          </span>
                        </div>

                        {/* Note Body */}
                        <div>
                          {pin.title && (
                            <h3 className="font-title text-title-md text-on-surface">
                              {pin.title}
                            </h3>
                          )}
                          <p className="mt-1 font-body text-body-md leading-relaxed text-on-surface">
                            {pin.notes ||
                              [pin.city, pin.country]
                                .filter(Boolean)
                                .join(", ")}
                          </p>
                        </div>
                      </div>

                      {/* Dashed Footer Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-t border-dashed border-outline-variant pt-gutter-sm">
                        <button
                          type="button"
                          onClick={() => handleToggleSaveToMap(note)}
                          aria-pressed={note.savedToMap}
                          className={`inline-flex items-center gap-gutter-xs rounded-[4px] px-gutter-sm py-gutter-xs font-title text-title-sm transition-colors ${
                            note.savedToMap
                              ? "bg-primary/12 text-primary"
                              : "text-on-surface hover:bg-surface-container-low"
                          }`}
                        >
                          <PushPinIcon className="h-4 w-4 text-primary" />
                          {note.savedToMap
                            ? t("Inbox.savedToMap")
                            : t("Inbox.saveToMap")}
                        </button>

                        <div className="flex items-center gap-gutter-sm">
                          <button
                            type="button"
                            onClick={() => handleShareSavedNote(note)}
                            className="inline-flex items-center gap-gutter-xs rounded-[4px] px-gutter-sm py-gutter-xs font-title text-title-sm text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-on-surface"
                          >
                            <ShareIcon className="h-4 w-4" />
                            {isCopied ? t("Inbox.linkCopied") : t("Inbox.share")}
                          </button>

                          {canReply && (
                            <button
                              type="button"
                              onClick={() =>
                                openComposeFor(
                                  pin.owner_id,
                                  `Re: ${pin.title || pin.city || note.regionStamp}`,
                                  pin.id,
                                )
                              }
                              className="inline-flex items-center gap-gutter-xs rounded-[4px] px-gutter-sm py-gutter-xs font-title text-title-sm text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-primary"
                            >
                              <ReplyIcon className="h-4 w-4" />
                              {t("Inbox.reply")}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: STAMPS */}
        {tab === "stamps" && (
          <div className="pt-gutter-xs">
            <StampsGrid stamps={stamps} locale={locale} />
          </div>
        )}

        {/* TAB 5: LIVE CHAT */}
        {tab === "live-chat" && (
          <div className="grid grid-cols-1 items-stretch gap-gutter-md pt-gutter-xs md:grid-cols-12">
            {/* Left Column: Search, Status Pills & Compact Pinners List */}
            <div className="flex flex-col gap-gutter-sm md:col-span-4">
              {/* Quick Search */}
              <div className="flex items-center gap-gutter-xs rounded-[6px] border border-outline bg-surface-container-low px-gutter-sm py-gutter-xs focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
                <SearchIcon className="h-4 w-4 shrink-0 text-on-surface-variant" />
                <input
                  type="search"
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder={t("Inbox.findPinnerPlaceholder")}
                  aria-label={t("Inbox.findPinnerPlaceholder")}
                  className="w-full border-0 bg-transparent p-0 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-0"
                />
              </div>

              {/* Status Filter Pills */}
              <div className="flex items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setChatFilter("all")}
                  className={`rounded-full border px-gutter-md py-1 font-label text-label-sm uppercase tracking-wider transition-colors ${
                    chatFilter === "all"
                      ? "border-primary bg-primary text-on-primary"
                      : "border-outline bg-surface-container-low text-on-surface hover:bg-surface-container"
                  }`}
                >
                  {t("Inbox.chatFilterAll", { count: mergedChatPeers.length })}
                </button>
                <button
                  type="button"
                  onClick={() => setChatFilter("online")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-gutter-md py-1 font-label text-label-sm uppercase tracking-wider transition-colors ${
                    chatFilter === "online"
                      ? "border-primary bg-primary text-on-primary"
                      : "border-outline bg-surface-container-low text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <span className="online-dot" aria-hidden />
                  {t("Inbox.chatFilterOnline", { count: onlinePeersCount })}
                </button>
              </div>

              {/* Compact Pinners List */}
              <div className="flex max-h-[500px] flex-col gap-gutter-xs overflow-y-auto pr-0.5">
                {visibleChatPeers.length === 0 ? (
                  <div className="rounded-[6px] border border-dashed border-outline bg-surface-container-low/60 p-gutter-md text-center font-body text-body-sm text-on-surface-variant">
                    {t("Inbox.emptyChatPeers")}
                  </div>
                ) : (
                  visibleChatPeers.map((peer) => {
                    const isSelected = activePeer?.id === peer.id;
                    return (
                      <button
                        key={peer.id}
                        type="button"
                        onClick={() => handleSelectPeer(peer)}
                        className={`flex w-full items-center justify-between gap-gutter-sm rounded-[6px] p-gutter-sm text-left transition-colors ${
                          isSelected
                            ? "border-2 border-primary bg-surface-container-low shadow-sm"
                            : "border border-outline bg-surface-card hover:bg-surface-container-low"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-gutter-sm">
                          <div className="relative shrink-0">
                            <AvatarCircle
                              src={peer.avatarUrl}
                              name={peer.displayName}
                              initials={peer.initials}
                              sizeClass="h-8 w-8"
                              toneClass="bg-secondary text-on-secondary"
                            />
                            {peer.isOnline && (
                              <span
                                className="online-dot absolute -bottom-0.5 -right-0.5 ring-2 ring-surface-card"
                                aria-hidden
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-title text-title-sm text-on-surface">
                              {peer.displayName}
                            </p>
                            <p className="truncate font-body text-body-sm text-on-surface-variant">
                              {peer.city || peer.country || "PinSnap"}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <time
                            suppressHydrationWarning
                            className="font-label text-label-sm tabular-nums text-on-surface-variant"
                          >
                            {formatCompactDate(peer.lastActivityAt, locale)}
                          </time>
                          {peer.unreadCount > 0 && (
                            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-label text-[10px] font-bold text-on-primary">
                              {peer.unreadCount}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Double-Framed Live Chat Window */}
            <div className="flex flex-col md:col-span-8">
              <div className="flex flex-1 flex-col rounded-[2px] border-2 border-on-surface-variant bg-surface-container-low p-1">
                <div className="flex min-h-[460px] flex-1 flex-col justify-between gap-gutter-md border border-on-surface-variant bg-surface-card p-gutter-md md:p-gutter-lg">
                  {!activePeer ? (
                    <div className="flex flex-1 items-center justify-center text-center font-body text-body-md text-on-surface-variant">
                      {t("Inbox.emptyChatSelect")}
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col gap-gutter-md">
                        {/* Chat Header */}
                        <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-dashed border-outline pb-gutter-sm">
                          <div className="flex min-w-0 items-center gap-gutter-sm">
                            <div className="relative shrink-0">
                              <AvatarCircle
                                src={activePeer.avatarUrl}
                                name={activePeer.displayName}
                                initials={activePeer.initials}
                                sizeClass="h-10 w-10"
                                toneClass="bg-secondary text-on-secondary"
                              />
                              {activePeer.isOnline && (
                                <span
                                  className="online-dot absolute -bottom-0.5 -right-0.5 ring-2 ring-surface-card"
                                  aria-hidden
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-title text-title-md text-on-surface">
                                {activePeer.displayName}
                              </p>
                              <p className="truncate font-body text-body-sm text-on-surface-variant">
                                {(() => {
                                  const place = [
                                    activePeer.city,
                                    activePeer.country,
                                  ]
                                    .filter(Boolean)
                                    .join(", ");
                                  if (activePeer.isOnline) {
                                    return place
                                      ? t("Inbox.statusOnlinePlace", { place })
                                      : t("Inbox.statusOnline");
                                  }
                                  return place
                                    ? t("Inbox.statusAwayPlace", { place })
                                    : t("Inbox.statusAway");
                                })()}
                              </p>
                            </div>
                          </div>

                          <span className="-rotate-2 rounded-[2px] border border-primary/70 px-gutter-sm py-0.5 font-label text-label-sm uppercase tracking-wider text-primary">
                            {t("Inbox.liveStampPrefix")} • {activePeer.stampCode}
                          </span>
                        </div>

                        {/* Shared Location Pin Strip */}
                        {activePeer.sharedPin && (
                          <div className="flex items-center gap-gutter-md rounded-[4px] border border-outline bg-surface-container-low p-gutter-sm">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={activePeer.sharedPin.photoUrl}
                              alt={activePeer.sharedPin.title}
                              className="h-12 w-16 shrink-0 rounded-[2px] border border-outline object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-label text-label-sm font-bold uppercase tracking-wider text-primary">
                                {t("Inbox.sharedPin")}
                              </p>
                              <p className="truncate font-title text-title-sm text-on-surface">
                                {activePeer.sharedPin.place ||
                                  activePeer.sharedPin.title}
                              </p>
                              <p className="font-label text-label-sm tabular-nums text-on-surface-variant">
                                {formatCoordinates(
                                  activePeer.sharedPin.lat,
                                  activePeer.sharedPin.lng,
                                )}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Message Thread */}
                      <div
                        ref={chatScrollRef}
                        className="flex max-h-[320px] flex-1 flex-col gap-gutter-sm overflow-y-auto py-gutter-xs pr-1"
                      >
                        {activePeer.messages.length === 0 ? (
                          <div className="my-auto rounded-[6px] border border-dashed border-outline bg-surface-container-low/50 p-gutter-lg text-center font-body text-body-sm text-on-surface-variant">
                            {t("Inbox.emptyChatMessages")}
                          </div>
                        ) : (
                          activePeer.messages.map((msg, idx) => {
                            const msgDate = new Date(msg.createdAt);
                            const prevMsg =
                              idx > 0 ? activePeer.messages[idx - 1] : null;
                            const prevDate = prevMsg
                              ? new Date(prevMsg.createdAt)
                              : null;
                            const showDateDivider =
                              !Number.isNaN(msgDate.getTime()) &&
                              (!prevDate ||
                                Number.isNaN(prevDate.getTime()) ||
                                !isSameCalendarDay(msgDate, prevDate));

                            return (
                              <div key={msg.id} className="flex flex-col">
                                {showDateDivider && (
                                  <div className="my-gutter-xs flex items-center gap-gutter-sm">
                                    <span className="h-px flex-1 border-t border-dashed border-outline" />
                                    <time
                                      suppressHydrationWarning
                                      className="rounded-full border border-outline bg-surface-container-low px-gutter-sm py-0.5 font-label text-label-sm uppercase tracking-wider tabular-nums text-on-surface-variant"
                                    >
                                      {formatChatDayDivider(
                                        msg.createdAt,
                                        locale,
                                      )}
                                    </time>
                                    <span className="h-px flex-1 border-t border-dashed border-outline" />
                                  </div>
                                )}
                                <div
                                  className={`flex flex-col ${
                                    msg.isMine ? "items-end" : "items-start"
                                  }`}
                                >
                                  <div
                                    className={`max-w-[82%] whitespace-pre-wrap rounded-[10px] px-gutter-md py-gutter-sm font-body text-body-md ${
                                      msg.isMine
                                        ? "bg-primary text-on-primary"
                                        : "border border-outline bg-surface-container-low text-on-surface"
                                    }`}
                                  >
                                    {msg.body}
                                  </div>
                                  <time
                                    suppressHydrationWarning
                                    className="mt-1 font-label text-label-sm tabular-nums text-on-surface-variant"
                                  >
                                    {formatChatClock(msg.createdAt, locale)}
                                  </time>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Live Message Composer */}
                      <div className="flex flex-col gap-gutter-xs border-t border-dashed border-outline pt-gutter-sm">
                        {chatError && (
                          <p className="font-label text-label-sm text-error">
                            {chatError}
                          </p>
                        )}
                        <form
                          onSubmit={handleSendLiveChat}
                          className="flex items-center gap-gutter-sm"
                        >
                          <input
                            type="text"
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder={t("Inbox.writeLiveMessagePlaceholder")}
                            aria-label={t("Inbox.writeLiveMessagePlaceholder")}
                            className="flex-1 rounded-[6px] border border-outline bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                          />
                          <button
                            type="submit"
                            disabled={sendingChat || !chatInput.trim()}
                            className="inline-flex shrink-0 items-center gap-gutter-xs rounded-[6px] bg-primary px-gutter-md py-gutter-sm font-label text-label-md uppercase tracking-wider text-on-primary shadow-[0_3px_0_#680200] transition-opacity hover:opacity-95 disabled:opacity-55"
                          >
                            <SendIcon className="h-4 w-4" />
                            {t("Inbox.sendLive")}
                          </button>
                        </form>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Write Mail Composer Modal */}
      {composeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="write-mail-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-gutter-md backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setComposeOpen(false);
          }}
        >
          <div className="w-full max-w-lg overflow-hidden rounded-[8px] border border-outline bg-surface-card shadow-2xl">
            <div className="airmail-stripes h-2 w-full" />
            <div className="p-gutter-lg">
              <div className="flex items-center justify-between gap-gutter-sm border-b border-dashed border-outline pb-gutter-sm">
                <h2
                  id="write-mail-modal-title"
                  className="font-headline text-headline-sm uppercase tracking-tight text-on-surface"
                >
                  {t("Inbox.composeTitle")}
                </h2>
                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  aria-label={t("Inbox.cancel")}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>

              {composeRecipients.length === 0 ? (
                <p className="py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
                  {t("Inbox.noRecipients")}
                </p>
              ) : (
                <form
                  onSubmit={handleSendComposeMail}
                  className="mt-gutter-md flex flex-col gap-gutter-md"
                >
                  <div>
                    <label
                      htmlFor="compose-recipient"
                      className="block font-label text-label-md uppercase tracking-wider text-on-surface-variant"
                    >
                      {t("Inbox.composeRecipient")}
                    </label>
                    <select
                      id="compose-recipient"
                      value={composeRecipientId}
                      onChange={(e) => setComposeRecipientId(e.target.value)}
                      required
                      className="mt-1 w-full rounded-[6px] border border-outline bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      <option value="" disabled>
                        {t("Inbox.composeRecipientPlaceholder")}
                      </option>
                      {composeRecipients.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.place
                            ? `${r.displayName} (${r.place})`
                            : r.displayName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="compose-subject"
                      className="block font-label text-label-md uppercase tracking-wider text-on-surface-variant"
                    >
                      {t("Inbox.composeSubject")}
                    </label>
                    <input
                      id="compose-subject"
                      type="text"
                      value={composeSubject}
                      onChange={(e) => setComposeSubject(e.target.value)}
                      placeholder={t("Inbox.composeSubjectPlaceholder")}
                      className="mt-1 w-full rounded-[6px] border border-outline bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="compose-body"
                      className="block font-label text-label-md uppercase tracking-wider text-on-surface-variant"
                    >
                      {t("Inbox.composeBody")}
                    </label>
                    <textarea
                      id="compose-body"
                      rows={4}
                      value={composeBody}
                      onChange={(e) => setComposeBody(e.target.value)}
                      placeholder={t("Inbox.composeBodyPlaceholder")}
                      required
                      className="lined-textarea mt-1 w-full rounded-[6px] border border-outline px-gutter-md py-gutter-sm font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  {composeError && (
                    <p className="font-label text-label-sm text-error">
                      {composeError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
                    <button
                      type="button"
                      onClick={() => setComposeOpen(false)}
                      className="rounded-[6px] border border-outline bg-surface-container-low px-gutter-md py-gutter-sm font-title text-title-sm text-on-surface transition-colors hover:bg-surface-container"
                    >
                      {t("Inbox.cancel")}
                    </button>
                    <button
                      type="submit"
                      disabled={
                        sendingMail ||
                        !composeRecipientId ||
                        !composeBody.trim()
                      }
                      className="inline-flex items-center gap-gutter-xs rounded-[6px] bg-primary px-gutter-md py-gutter-sm font-label text-label-md uppercase tracking-wider text-on-primary shadow-[0_3px_0_#680200] transition-opacity hover:opacity-95 disabled:opacity-55"
                    >
                      <SendIcon className="h-4 w-4" />
                      {sendingMail ? t("Inbox.sending") : t("Inbox.sendMail")}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
