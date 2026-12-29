'use client';

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { fmtTime } from '@chili/ui';
import type { Message, ReactionType, Station } from '@chili/shared';
import { useApp, type WallMode } from '../store';
import { MascotSprite } from './MascotSprite';
import { shortVenueName } from './TourMap';

const MOOD_FILTERS = ['全部', '燃', '破防', '心动', '梦幻'] as const;
type MoodFilter = (typeof MOOD_FILTERS)[number];

export function cleanMoodLabel(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/u, '')
    .trim();
}

function shortDate(dateStr?: string): string {
  if (!dateStr) return '';
  const match = dateStr.match(/(\d{2}-\d{2})$/);
  return match ? match[1] : dateStr;
}

interface MessageCardProps {
  message: Message;
  isReply?: boolean;
  highlight?: boolean;
  flashed?: boolean;
  highlightMessageId?: string | null;
  highlightAuthor?: string | null;
  wallMode: WallMode;
  stationById: Map<string, Station>;
  onLightbox: (url: string) => void;
  onReply: (message: Message) => void;
  onReaction: (messageId: string, type: ReactionType) => void;
  onShare?: (message: Message) => void;
}

const MessageCard = memo(function MessageCard({
  message,
  isReply = false,
  highlight = false,
  flashed = false,
  highlightMessageId = null,
  highlightAuthor = null,
  wallMode,
  stationById,
  onLightbox,
  onReply,
  onReaction,
  onShare,
}: MessageCardProps) {
  const images = message.images?.length ? message.images : (message.image ? [message.image] : []);
  const thumbs = message.imageThumbs ?? [];
  const station = message.stationId ? stationById.get(message.stationId) : undefined;
  const moodLabel = cleanMoodLabel(message.mood);

  const metaParts: string[] = [];
  if (station) {
    metaParts.push(station.cityName);
    if (station.venue) metaParts.push(shortVenueName(station.venue));
  } else if (message.cityTag) {
    metaParts.push(message.cityTag);
  }
  const metaText = metaParts.join(' · ') || '巡演现场';

  const avatarTone = message.official ? 'official-av' : `t${Math.abs(message.avatar || 0) % 4}`;
  const gridClass = images.length === 1 ? 'g1' : images.length === 2 ? 'g2' : 'g3';

  return (
    <article
      data-msg-id={message.id}
      className={`${isReply ? 'reply-card' : 'd-card'} ${message.official ? 'official' : ''} ${highlight ? 'highlight' : ''} ${flashed ? 'flash' : ''}`}
    >
      <div className="d-head">
        <div className="d-author">
          <div className={`d-av ${avatarTone}`} aria-hidden="true">
            {message.author.slice(0, 1)}
          </div>
          <div className="d-author-text">
            <b>
              {message.author}
              {message.official && <span className="official-badge">官方</span>}
            </b>
            <small>{metaText}</small>
          </div>
        </div>
        <div className="d-right">
          {moodLabel && <span className={`d-mood m-${moodLabel}`}>{moodLabel}</span>}
          <span className="d-stars" aria-label={`评分 ${message.rating} 星`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <span key={n} className={n <= message.rating ? undefined : 'off'}>★</span>
            ))}
          </span>
        </div>
      </div>

      <div className="d-body">{message.body}</div>

      {images.length > 0 && (
        <div className={`d-photos ${gridClass}`}>
          {images.map((image, index) => (
            <button
              key={`${image}-${index}`}
              type="button"
              className="d-pbtn"
              onClick={() => onLightbox(image)}
              aria-label="查看大图"
            >
              <img
                src={thumbs[index] || image}
                alt=""
                loading="lazy"
                decoding="async"
              />
            </button>
          ))}
        </div>
      )}

      <div className="d-foot">
        <span className="d-date">{fmtTime(message.createdAt)}</span>
        <div className="d-acts">
          {!isReply && (
            <button
              type="button"
              className="react-btn"
              onClick={() => onReply(message)}
              aria-label="回复"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              <span>{message.replies?.length ?? 0}</span>
            </button>
          )}
          <button
            type="button"
            className={`react-btn ${message.viewerLiked ? 'on' : ''}`}
            onClick={() => onReaction(message.id, 'like')}
            aria-label="点赞"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
            </svg>
            <span>{message.likesCount ?? 0}</span>
          </button>
          <button
            type="button"
            className={`react-btn ${message.viewerHearted ? 'on' : ''}`}
            onClick={() => onReaction(message.id, 'heart')}
            aria-label="比心"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
            <span>{message.heartsCount ?? 0}</span>
          </button>
          {!isReply && onShare && (
            <button
              type="button"
              className="react-btn"
              onClick={() => onShare(message)}
              aria-label="生成分享卡"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {!isReply && Boolean(message.replies?.length) && (
        <div className="reply-list">
          {message.replies!.map((reply) => (
            <MessageCard
              key={reply.id}
              message={reply}
              isReply
              highlight={highlightMessageId === reply.id || (Boolean(highlightAuthor) && reply.author === highlightAuthor)}
              highlightMessageId={highlightMessageId}
              highlightAuthor={highlightAuthor}
              wallMode={wallMode}
              stationById={stationById}
              onLightbox={onLightbox}
              onReply={onReply}
              onReaction={onReaction}
            />
          ))}
        </div>
      )}
    </article>
  );
});

export function MessageWall() {
  const {
    stations,
    curStation,
    curCityStations,
    selectedCity,
    selectedShowId,
    selectShow,
    messages,
    sortNew,
    toggleSort,
    wallMode,
    openAllWall,
    user,
    setLoginOpen,
    setLightbox,
    openShareCard,
    showToast,
    toggleReaction,
    openReplyComposer,
    highlightMessageId,
    highlightAuthor,
    authorView,
    loadMoreMessages,
    messagesHasMore,
    messagesLoading,
    messagesLoadingMore,
  } = useApp();

  const [moodFilter, setMoodFilter] = useState<MoodFilter>('全部');
  const [flashId, setFlashId] = useState<string | null>(null);
  const [mascotBubble, setMascotBubble] = useState('不知道看哪场？点我随便翻一篇');
  const [mascotSpeaking, setMascotSpeaking] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speakTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stationById = useMemo(
    () => new Map(stations.map((station) => [station.id, station])),
    [stations],
  );

  // Reset mood filter when changing city / show / scope
  useEffect(() => {
    setMoodFilter('全部');
  }, [wallMode, selectedCity, selectedShowId, authorView]);

  useEffect(() => {
    return () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
      if (speakTimer.current) clearTimeout(speakTimer.current);
    };
  }, []);

  const sorted = useMemo(
    () => [...messages].sort((a, b) => (sortNew ? b.createdAt - a.createdAt : a.createdAt - b.createdAt)),
    [messages, sortNew],
  );

  const filtered = useMemo(() => {
    if (moodFilter === '全部') return sorted;
    return sorted.filter((m) => cleanMoodLabel(m.mood) === moodFilter);
  }, [sorted, moodFilter]);

  useEffect(() => {
    const target = document.querySelector('#diary-wall-section .d-card.highlight, #diary-wall-section .reply-card.highlight');
    if (target) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [messages, highlightMessageId, highlightAuthor]);

  const startReply = (message: Message) => {
    if (!user) {
      showToast('请先登录');
      setLoginOpen(true);
      return;
    }
    openReplyComposer(message);
  };

  const handleMascotPick = () => {
    const pool = filtered.length ? filtered : sorted;
    if (!pool.length) {
      setMascotBubble('这一站还没有日记，点右上角写第一篇吧');
      setMascotSpeaking(true);
      if (speakTimer.current) clearTimeout(speakTimer.current);
      speakTimer.current = setTimeout(() => {
        setMascotSpeaking(false);
        setMascotBubble('不知道看哪场？点我随便翻一篇');
      }, 2400);
      return;
    }

    const pick = pool[Math.floor(Math.random() * pool.length)];
    const el = document.querySelector(`[data-msg-id="${CSS.escape(pick.id)}"]`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });

    setFlashId(pick.id);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashId(null), 1600);

    setMascotBubble(`翻到了 ${pick.author} 的那一晚`);
    setMascotSpeaking(true);
    if (speakTimer.current) clearTimeout(speakTimer.current);
    speakTimer.current = setTimeout(() => {
      setMascotSpeaking(false);
      setMascotBubble('不知道看哪场？点我随便翻一篇');
    }, 2400);
  };

  const activeCityName = selectedCity ?? curStation?.cityName ?? '';
  const isMultiShowCity = !authorView && wallMode === 'city' && curCityStations.length > 1;
  const activeShow = selectedShowId
    ? curCityStations.find((s) => s.id === selectedShowId) ?? curStation
    : curStation;

  let heading = '全站现场日记';
  let subtitle = '刚散场，或者还在戒断里？翻翻大家留下的现场日记';

  if (authorView) {
    heading = `${authorView} 的巡演足迹`;
    subtitle = `共 ${messages.length} 篇现场记录`;
  } else if (wallMode === 'city' && activeCityName) {
    heading = `${activeCityName}站现场日记`;
    if (isMultiShowCity && !selectedShowId) {
      subtitle = `共 ${curCityStations.length} 场演出，可按下方场次票根单独查看`;
    } else if (activeShow) {
      subtitle = `${activeShow.date} · ${activeShow.venue}`;
    }
  }

  return (
    <section className="feed-col" id="diary-wall-section" aria-label="现场日记">
      <div className="wall-head">
        <div className="wch-top">
          <div className="wch-titles">
            <h1>{heading}</h1>
            <p className="wch-sub">{subtitle}</p>
          </div>
          <div className="seg-px" role="group" aria-label="排序方式">
            <button
              type="button"
              className={sortNew ? 'on' : ''}
              onClick={() => { if (!sortNew) toggleSort(); }}
            >
              最新
            </button>
            <button
              type="button"
              className={!sortNew ? 'on' : ''}
              onClick={() => { if (sortNew) toggleSort(); }}
            >
              最早
            </button>
          </div>
        </div>

        {isMultiShowCity && (
          <div className="show-tabs" role="tablist" aria-label={`${activeCityName}演出场次`}>
            <button
              type="button"
              role="tab"
              aria-selected={selectedShowId === null}
              className={`show-tab ${selectedShowId === null ? 'on' : ''}`}
              onClick={() => selectShow(null)}
            >
              全部 {curCityStations.length} 场
            </button>
            {curCityStations.map((show) => (
              <button
                key={show.id}
                type="button"
                role="tab"
                aria-selected={selectedShowId === show.id}
                className={`show-tab ${selectedShowId === show.id ? 'on' : ''}`}
                onClick={() => selectShow(show.id)}
              >
                <span className="dt">{shortDate(show.date)}</span>
                <span>{shortVenueName(show.venue)}</span>
                {typeof show.count === 'number' && <span className="cnt">{show.count}</span>}
              </button>
            ))}
          </div>
        )}

        <div className="mood-pills" role="group" aria-label="按心情筛选">
          {MOOD_FILTERS.map((mood) => (
            <button
              key={mood}
              type="button"
              className={`mpill ${moodFilter === mood ? 'on' : ''}`}
              onClick={() => setMoodFilter(mood)}
            >
              {mood}
            </button>
          ))}
          {authorView && (
            <button type="button" className="mpill" onClick={() => void openAllWall()}>
              返回全站日记
            </button>
          )}
        </div>
      </div>

      {messagesLoading && filtered.length === 0 ? (
        <div className="empty-state">
          <MascotSprite size={44} />
          <div>正在翻开现场日记…</div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <MascotSprite size={44} />
          <div>
            {moodFilter !== '全部'
              ? `当前范围还没有「${moodFilter}」心情的日记`
              : '这一站还没有日记，刚散场的话来写下第一篇吧'}
          </div>
          {moodFilter !== '全部' && (
            <button type="button" className="btn-secondary" onClick={() => setMoodFilter('全部')}>
              查看全部心情
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="diary-stream">
            {filtered.map((message) => (
              <MessageCard
                key={message.id}
                message={message}
                highlight={highlightMessageId === message.id || (Boolean(highlightAuthor) && message.author === highlightAuthor)}
                flashed={flashId === message.id}
                highlightMessageId={highlightMessageId}
                highlightAuthor={highlightAuthor}
                wallMode={wallMode}
                stationById={stationById}
                onLightbox={setLightbox}
                onReply={startReply}
                onReaction={toggleReaction}
                onShare={(msg) => openShareCard('message', msg)}
              />
            ))}
          </div>

          {messagesHasMore && (
            <div className="load-more-row">
              <button
                type="button"
                className="btn-secondary"
                onClick={loadMoreMessages}
                disabled={messagesLoadingMore}
              >
                {messagesLoadingMore ? '加载中…' : '查看更多日记'}
              </button>
            </div>
          )}
        </>
      )}

      <div className={`mascot-dock ${mascotSpeaking ? 'speaking' : ''}`}>
        <div className="mascot-bubble" role="status" aria-live="polite">{mascotBubble}</div>
        <button
          type="button"
          className="mascot-btn"
          onClick={handleMascotPick}
          aria-label="随机翻看一篇现场日记"
          title="随机翻看一篇现场日记"
        >
          <MascotSprite size={40} />
        </button>
      </div>
    </section>
  );
}
