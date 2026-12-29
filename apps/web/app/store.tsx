'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Message, ReactionType, Station, User } from '@chili/shared';
import {
  listStations,
  listMessages,
  listMessagesForStations,
  listAllPublicMessages,
  createMessage,
  listAllMessages,
  listMessageById,
  listMessagesByAuthor,
  listMessagesByIds,
  listUsers,
  toggleMessageReaction,
} from '@chili/db';

export type Screen = 'map' | 'wall' | 'admin';
export type WallMode = 'city' | 'all';

export interface DeepLink {
  messageId?: string;
  stationId?: string;
  username?: string;
  all?: boolean;
}

export interface SubmitMessageInput {
  body: string;
  mood: string;
  rating: number;
  cityTag: string;
  stationId?: string;
  image?: string;
  images?: string[];
  imageThumbs?: string[];
  parentId?: string | null;
}

interface AppContextValue {
  booted: boolean;
  screen: Screen;
  setScreen: (s: Screen) => void;

  stations: Station[];
  refreshStations: () => Promise<void>;

  curStation: Station | null;
  curCityStations: Station[];
  curSwitchStations: Station[];
  selectedCity: string | null;
  selectedShowId: string | null;
  selectCityGroup: (cityName: string | null, showId?: string | null) => void;
  selectShow: (showId: string | null) => void;
  openWall: (s: Station) => void;
  openCityWall: (s: Station, cityStations: Station[], switchStations?: Station[]) => void;
  backToMap: () => void;
  wallMode: WallMode;
  openAllWall: () => Promise<void>;
  clearReplyTarget: () => void;
  authorView: string | null;
  openAuthorView: (username: string) => Promise<void>;

  messages: Message[];
  refreshMessages: () => Promise<void>;
  loadMoreMessages: () => Promise<void>;
  messagesHasMore: boolean;
  messagesLoading: boolean;
  messagesLoadingMore: boolean;
  toggleReaction: (messageId: string, type: ReactionType) => Promise<void>;
  sortNew: boolean;
  toggleSort: () => void;

  user: User | null;
  login: (name: string, password?: string) => Promise<void>;
  logout: () => void;

  toast: string;
  showToast: (t: string) => void;
  submitMessage: (input: SubmitMessageInput) => Promise<void>;
  replyTarget: Message | null;
  openReplyComposer: (message: Message) => void;
  openAdmin: () => Promise<void>;
  footprintStationIds: string[];
  myStationIds: string[];
  myDiaryCount: number;
  highlightMessageId: string | null;
  highlightAuthor: string | null;
  clearHighlight: () => void;

  // modals
  loginOpen: boolean;
  setLoginOpen: (b: boolean) => void;
  composerOpen: boolean;
  setComposerOpen: (b: boolean) => void;
  lightbox: string | null;
  setLightbox: (s: string | null) => void;
  shareOpen: boolean;
  setShareOpen: (b: boolean) => void;
  shareMode: 'page' | 'footprint' | 'message';
  shareTargetMessage: Message | null;
  openShareCard: (mode: 'page' | 'footprint' | 'message', message?: Message | null) => void;
  closeShareCard: () => void;

  // admin data
  allMsgs: Message[];
  users: User[];
  refreshAdmin: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);
const VISITOR_KEY = 'chilichill_visitor_id';
const FOOTPRINT_KEY = 'chilichill_footprint_station_ids';
const MESSAGE_PAGE_SIZE = 30;

function getVisitorId() {
  if (typeof window === 'undefined') return '';
  const existing = localStorage.getItem(VISITOR_KEY);
  if (existing) return existing;
  const next = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  localStorage.setItem(VISITOR_KEY, next);
  return next;
}

function getFootprintStationIds() {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(FOOTPRINT_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function saveFootprintStationIds(ids: string[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(FOOTPRINT_KEY, JSON.stringify([...new Set(ids)]));
}

function findMessageById(messages: Message[], id: string): Message | null {
  for (const message of messages) {
    if (message.id === id) return message;
    const nested = message.replies ? findMessageById(message.replies, id) : null;
    if (nested) return nested;
  }
  return null;
}

function updateMessageById(messages: Message[], id: string, update: (message: Message) => Message): Message[] {
  return messages.map((message) => {
    if (message.id === id) return update(message);
    if (!message.replies?.length) return message;
    return { ...message, replies: updateMessageById(message.replies, id, update) };
  });
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}

export function AppProvider({ children, deepLink }: { children: ReactNode; deepLink?: DeepLink }) {
  const [booted, setBooted] = useState(false);
  const [screen, setScreen] = useState<Screen>('map');
  const [stations, setStations] = useState<Station[]>([]);
  const [curStation, setCurStation] = useState<Station | null>(null);
  const [curCityStations, setCurCityStations] = useState<Station[]>([]);
  const [curSwitchStations, setCurSwitchStations] = useState<Station[]>([]);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [selectedShowId, setSelectedShowId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messagesNextOffset, setMessagesNextOffset] = useState<number | null>(0);
  const [messagesHasMore, setMessagesHasMore] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesLoadingMore, setMessagesLoadingMore] = useState(false);
  const [wallMode, setWallMode] = useState<WallMode>('all');
  const [authorView, setAuthorView] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [sortNew, setSortNew] = useState(true);
  const [toast, setToast] = useState('');
  const [loginOpen, setLoginOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareMode, setShareMode] = useState<'page' | 'footprint' | 'message'>('page');
  const [shareTargetMessage, setShareTargetMessage] = useState<Message | null>(null);
  const [footprintStationIds, setFootprintStationIds] = useState<string[]>([]);
  const [allMsgs, setAllMsgs] = useState<Message[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [visitorId, setVisitorId] = useState('');
  const [myStationIds, setMyStationIds] = useState<string[]>([]);
  const [myDiaryCount, setMyDiaryCount] = useState(0);
  const [highlightMessageId, setHighlightMessageId] = useState<string | null>(null);
  const [highlightAuthor, setHighlightAuthor] = useState<string | null>(null);
  const deepLinkHandled = useRef(false);
  const messagesRef = useRef<Message[]>([]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  const hasMoreRef = useRef(messagesHasMore);
  useEffect(() => { hasMoreRef.current = messagesHasMore; });

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactionPending = useRef<Set<string>>(new Set());

  const showToast = useCallback((t: string) => {
    setToast(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 1800);
  }, []);

  const refreshStations = useCallback(async () => {
    const s = await listStations();
    setStations(s);
    setCurStation((prev) => (prev ? s.find((x) => x.id === prev.id) ?? null : null));
    setCurCityStations((prev) => (prev.length ? s.filter((station) => prev.some((item) => item.id === station.id)) : []));
    setCurSwitchStations((prev) => (prev.length ? s.filter((station) => prev.some((item) => item.id === station.id)) : []));
  }, []);

  const fetchMessagesPage = useCallback(async (offset: number, append: boolean) => {
    const opts = {
      visitorId: visitorId || undefined,
      limit: MESSAGE_PAGE_SIZE,
      offset,
      order: sortNew ? ('desc' as const) : ('asc' as const),
    };
    if (wallMode !== 'all' && !curStation && curCityStations.length === 0) {
      setMessages([]);
      setMessagesNextOffset(null);
      setMessagesHasMore(false);
      return;
    }

    let page;
    if (wallMode === 'all') {
      page = await listAllPublicMessages(opts);
    } else if (selectedShowId) {
      page = await listMessages(selectedShowId, opts);
    } else {
      const stationIds = curCityStations.length
        ? curCityStations.map((station) => station.id)
        : (curStation ? [curStation.id] : []);
      page = stationIds.length > 1
        ? await listMessagesForStations(stationIds, opts)
        : await listMessages(stationIds[0], opts);
    }

    setMessages((current) => {
      if (!append) return page.items;
      const seen = new Set(current.map((message) => message.id));
      return [...current, ...page.items.filter((message) => !seen.has(message.id))];
    });
    setMessagesNextOffset(page.nextOffset);
    setMessagesHasMore(page.hasMore);
  }, [curStation, curCityStations, selectedShowId, sortNew, visitorId, wallMode]);

  const refreshMessages = useCallback(async () => {
    setMessagesLoading(true);
    setMessagesNextOffset(0);
    try {
      await fetchMessagesPage(0, false);
    } finally {
      setMessagesLoading(false);
    }
  }, [fetchMessagesPage]);

  const loadMoreMessages = useCallback(async () => {
    if (messagesLoadingMore || !messagesHasMore || messagesNextOffset === null) return;
    setMessagesLoadingMore(true);
    try {
      await fetchMessagesPage(messagesNextOffset, true);
    } finally {
      setMessagesLoadingMore(false);
    }
  }, [fetchMessagesPage, messagesHasMore, messagesLoadingMore, messagesNextOffset]);

  const loadMoreRef = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => { loadMoreRef.current = loadMoreMessages; });

  // snappy boot
  useEffect(() => {
    const t = setTimeout(() => setBooted(true), 820);
    setVisitorId(getVisitorId());
    setFootprintStationIds(getFootprintStationIds());
    return () => clearTimeout(t);
  }, []);

  // load stations
  useEffect(() => { refreshStations(); }, [refreshStations]);

  // load messages whenever active scope or sort changes
  useEffect(() => {
    if (authorView) return;
    if (curStation || curCityStations.length > 0 || wallMode === 'all') {
      refreshMessages();
    }
  }, [curStation, curCityStations, selectedShowId, wallMode, sortNew, authorView, refreshMessages]);

  const selectCityGroup = useCallback((cityName: string | null, showId?: string | null) => {
    setAuthorView(null);
    if (!cityName) {
      setSelectedCity(null);
      setSelectedShowId(null);
      setWallMode('all');
      setCurStation(null);
      setCurCityStations([]);
      setCurSwitchStations([]);
      setScreen('map');
      return;
    }

    const cityShows = stations
      .filter((s) => s.cityName === cityName)
      .sort((a, b) => a.date.localeCompare(b.date));

    if (!cityShows.length) return;

    setSelectedCity(cityName);
    setWallMode('city');
    setCurCityStations(cityShows);
    setCurSwitchStations([]);

    if (showId) {
      const picked = cityShows.find((s) => s.id === showId) ?? cityShows[0];
      setCurStation(picked);
      setSelectedShowId(picked.id);
    } else if (cityShows.length === 1) {
      setCurStation(cityShows[0]);
      setSelectedShowId(cityShows[0].id);
    } else {
      // Multi-show city defaults to "全部 N 场"
      setCurStation(cityShows[0]);
      setSelectedShowId(null);
    }
    setScreen('wall');
  }, [stations]);

  const selectShow = useCallback((showId: string | null) => {
    if (!showId) {
      setSelectedShowId(null);
      return;
    }
    const found = curCityStations.find((s) => s.id === showId) ?? stations.find((s) => s.id === showId);
    if (found) {
      setCurStation(found);
      setSelectedCity(found.cityName);
      setSelectedShowId(found.id);
    }
  }, [curCityStations, stations]);

  const openWall = useCallback((s: Station) => {
    const cityShows = stations
      .filter((item) => item.cityName === s.cityName)
      .sort((a, b) => a.date.localeCompare(b.date));
    setAuthorView(null);
    setWallMode('city');
    setSelectedCity(s.cityName);
    setCurStation(s);
    setCurCityStations(cityShows.length ? cityShows : [s]);
    setSelectedShowId(s.id);
    setCurSwitchStations([]);
    setScreen('wall');
  }, [stations]);

  const openCityWall = useCallback((s: Station, cityStations: Station[], switchStations?: Station[]) => {
    const sorted = [...cityStations].sort((a, b) => a.date.localeCompare(b.date));
    setAuthorView(null);
    setWallMode('city');
    setSelectedCity(s.cityName);
    setCurStation(s);
    setCurCityStations(sorted.length ? sorted : [s]);
    setSelectedShowId(sorted.length > 1 ? null : s.id);
    setCurSwitchStations(switchStations ?? []);
    setScreen('wall');
  }, []);

  const backToMap = useCallback(() => {
    setAuthorView(null);
    setScreen('map');
  }, []);

  const openAllWall = useCallback(async () => {
    setAuthorView(null);
    setWallMode('all');
    setSelectedCity(null);
    setSelectedShowId(null);
    setCurStation(null);
    setCurCityStations([]);
    setCurSwitchStations([]);
    setScreen('wall');
  }, []);

  const login = useCallback(async (name: string, password?: string) => {
    const admin = name.toLowerCase() === 'admin';
    if (admin) {
      const response = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!response.ok && response.status !== 503) {
        showToast('管理员密码不正确');
        return;
      }
    }
    setUser({
      id: 'u' + Date.now(),
      username: name,
      role: admin ? 'admin' : 'fan',
      avatar: admin ? 0 : Math.floor(Math.random() * 5) + 1,
    });
    setLoginOpen(false);
    showToast('欢迎，' + name + (admin ? '（管理员）' : ''));
  }, [showToast]);

  const logout = useCallback(async () => {
    if (user?.role === 'admin') await fetch('/api/admin/auth', { method: 'DELETE' }).catch(() => undefined);
    setUser(null);
    showToast('已退出登录');
  }, [user, showToast]);

  const refreshMyStats = useCallback(async (username: string | null) => {
    if (!username) {
      setMyStationIds([]);
      setMyDiaryCount(0);
      return;
    }
    try {
      const all = await listMessagesByAuthor(username);
      const ids = new Set<string>();
      let count = 0;
      for (const message of all) {
        count++;
        if (message.stationId) ids.add(message.stationId);
      }
      setMyStationIds([...ids]);
      setMyDiaryCount(count);
    } catch {
      /* ignore */
    }
  }, []);

  const openAuthorView = useCallback(async (username: string) => {
    setAuthorView(username);
    setWallMode('all');
    setSelectedCity(null);
    setSelectedShowId(null);
    setCurStation(null);
    setCurCityStations([]);
    setCurSwitchStations([]);
    setScreen('wall');
    setMessagesLoading(true);
    try {
      const authored = await listMessagesByAuthor(username);
      const parentIds = [...new Set(authored.map((message) => message.parentId).filter((id): id is string => Boolean(id)))];
      const parents = parentIds.length ? await listMessagesByIds(parentIds) : [];
      const parentById = new Map(parents.map((message) => [message.id, message]));
      const rootMap = new Map<string, Message>();
      for (const message of authored) {
        if (message.parentId) {
          const parent = authored.find((item) => item.id === message.parentId) ?? parentById.get(message.parentId);
          if (parent) {
            const existing = rootMap.get(parent.id);
            if (existing) {
              existing.replies = [...(existing.replies ?? []), message];
            } else {
              rootMap.set(parent.id, { ...parent, replies: [message] });
            }
          }
        } else {
          const existing = rootMap.get(message.id);
          rootMap.set(message.id, existing ?? { ...message, replies: [] });
        }
      }
      const list = [...rootMap.values()].sort((a, b) => b.createdAt - a.createdAt);
      setMessages(list);
      setMessagesNextOffset(null);
      setMessagesHasMore(false);
    } finally {
      setMessagesLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMyStats(user?.username ?? null);
  }, [user, refreshMyStats]);

  const clearHighlight = useCallback(() => {
    setHighlightMessageId(null);
    setHighlightAuthor(null);
  }, []);

  useEffect(() => {
    if (deepLinkHandled.current || !deepLink) return;
    if ((deepLink.messageId || deepLink.stationId) && stations.length === 0) return;
    deepLinkHandled.current = true;
    const run = async () => {
      try {
        const ensureLoaded = async (targetIds: Set<string>) => {
          let guard = 0;
          while (guard < 20) {
            if ([...targetIds].every((id) => findMessageById(messagesRef.current, id))) return;
            if (!hasMoreRef.current && messagesRef.current.length > 0) return;
            const before = messagesRef.current.length;
            await loadMoreRef.current?.();
            const start = Date.now();
            while (Date.now() - start < 20000) {
              if (messagesRef.current.length !== before) break;
              if (hasMoreRef.current === false && messagesRef.current.length > 0) break;
              await new Promise((resolve) => setTimeout(resolve, 80));
            }
            if (messagesRef.current.length === before) return;
            guard++;
          }
        };

        if (deepLink.messageId) {
          try {
            const info = await listMessageById(deepLink.messageId);
            const station = info?.stationId
              ? stations.find((item) => item.id === info.stationId)
              : undefined;
            if (station) openWall(station);
            else await openAllWall();
            if (info) await ensureLoaded(new Set([info.id]));
          } catch {
            await openAllWall();
          }
          setHighlightMessageId(deepLink.messageId);
        } else if (deepLink.stationId) {
          const station = stations.find((item) => item.id === deepLink.stationId);
          if (station) openWall(station);
          else await openAllWall();
        } else if (deepLink.username) {
          try {
            await openAuthorView(deepLink.username);
            setHighlightAuthor(deepLink.username);
            const authored = await listMessagesByAuthor(deepLink.username);
            if (authored.length) {
              const cities = [...new Set(authored.map((message) => message.cityTag).filter(Boolean))].slice(0, 5).join(' / ');
              showToast(`找到了 ${deepLink.username} 的足迹${cities ? `：${cities}` : ''}`);
            } else {
              showToast(`还没有找到 ${deepLink.username} 的足迹`);
            }
          } catch {
            /* ignore */
          }
        } else if (deepLink.all) {
          await openAllWall();
        }
      } catch {
        /* ignore */
      }
    };
    run();
  }, [deepLink, stations, openWall, openAllWall, openAuthorView, showToast, loadMoreMessages]);

  const submitMessage = useCallback(async (input: SubmitMessageInput) => {
    if (!user) throw new Error('请先登录');
    const pickedStation = input.stationId
      ? stations.find((station) => station.id === input.stationId)
      : stations.find((station) => station.name === input.cityTag || station.cityName === input.cityTag);
    const stationId = input.stationId ?? pickedStation?.id ?? selectedShowId ?? curStation?.id ?? replyTarget?.stationId ?? '';
    if (!stationId && !input.parentId) throw new Error('请先选择场次');
    const targetStation = stations.find((s) => s.id === stationId);
    await createMessage({
      stationId,
      author: user.username,
      avatar: user.avatar,
      body: input.body,
      mood: input.mood,
      rating: input.rating,
      cityTag: input.cityTag || targetStation?.name || targetStation?.cityName || '',
      image: input.images?.[0] ?? input.image ?? '',
      images: input.images ?? (input.image ? [input.image] : []),
      imageThumbs: input.imageThumbs ?? [],
      parentId: input.parentId ?? null,
    });
    if (stationId) {
      setFootprintStationIds((current) => {
        const next = [...new Set([...current, stationId])];
        saveFootprintStationIds(next);
        return next;
      });
    }
    await refreshMyStats(user.username);
    await refreshMessages();
    await refreshStations();
    setComposerOpen(false);
    setReplyTarget(null);
    showToast('已发布');
  }, [user, curStation, selectedShowId, replyTarget, stations, refreshMessages, refreshStations, refreshMyStats, showToast]);

  const toggleReaction = useCallback(async (messageId: string, type: ReactionType) => {
    const pendingKey = messageId + ':' + type;
    if (reactionPending.current.has(pendingKey)) return;
    reactionPending.current.add(pendingKey);
    const activeVisitorId = visitorId || getVisitorId();
    if (!visitorId) setVisitorId(activeVisitorId);
    const target = findMessageById(messages, messageId);
    if (!target) { reactionPending.current.delete(pendingKey); return; }
    const likedKey = type === 'like' ? 'viewerLiked' : 'viewerHearted';
    const countKey = type === 'like' ? 'likesCount' : 'heartsCount';
    const wasOn = Boolean(target[likedKey]);
    setMessages((current) => updateMessageById(current, messageId, (message) => ({
      ...message,
      [likedKey]: !wasOn,
      [countKey]: Math.max(0, (message[countKey] ?? 0) + (wasOn ? -1 : 1)),
    })));
    try {
      const next = await toggleMessageReaction(messageId, type, activeVisitorId);
      setMessages((current) => updateMessageById(current, messageId, (message) => ({ ...message, ...next })));
    } catch {
      setMessages((current) => updateMessageById(current, messageId, () => target));
      showToast('互动失败，请重试');
    } finally {
      reactionPending.current.delete(pendingKey);
    }
  }, [messages, showToast, visitorId]);

  const openReplyComposer = useCallback((message: Message) => {
    setReplyTarget(message);
    setComposerOpen(true);
  }, []);

  const clearReplyTarget = useCallback(() => setReplyTarget(null), []);

  const refreshAdmin = useCallback(async () => {
    setAllMsgs(await listAllMessages());
    setUsers(await listUsers());
  }, []);

  const openAdmin = useCallback(async () => {
    if (!user || user.role !== 'admin') {
      showToast('请先以管理员身份登录');
      setLoginOpen(true);
      return;
    }
    setScreen('admin');
    await refreshAdmin();
  }, [user, showToast, refreshAdmin]);

  const toggleSort = useCallback(() => setSortNew((v) => !v), []);

  const value: AppContextValue = {
    booted, screen, setScreen,
    stations, refreshStations,
    curStation, curCityStations, curSwitchStations,
    selectedCity, selectedShowId, selectCityGroup, selectShow,
    openWall, openCityWall, backToMap, wallMode, openAllWall, clearReplyTarget, authorView, openAuthorView,
    messages, refreshMessages, loadMoreMessages, messagesHasMore, messagesLoading, messagesLoadingMore, toggleReaction, sortNew, toggleSort,
    user, login, logout,
    toast, showToast, submitMessage, replyTarget, openReplyComposer, openAdmin, footprintStationIds, myStationIds, myDiaryCount,
    highlightMessageId, highlightAuthor, clearHighlight,
    shareMode, shareTargetMessage,
    openShareCard: (mode: 'page' | 'footprint' | 'message', message?: Message | null) => {
      setShareMode(mode);
      setShareTargetMessage(mode === 'message' ? (message ?? null) : null);
      setShareOpen(true);
    },
    closeShareCard: () => {
      setShareOpen(false);
      setShareTargetMessage(null);
    },
    loginOpen, setLoginOpen, composerOpen, setComposerOpen,
    lightbox, setLightbox, shareOpen, setShareOpen,
    allMsgs, users, refreshAdmin,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
