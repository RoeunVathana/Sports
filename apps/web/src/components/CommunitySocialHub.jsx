import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Heart, MessageCircle, Send, Plus, Trash2, Calendar, Clock, MapPin,
  Users, Search, CheckCircle2, Swords, Sparkles, Hash, X, Pencil
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api, fmtDate, isoDate } from '../lib/api.js';
import { ImagePicker, MediaThumb } from './ImagePicker.jsx';
import { PaginatedSection } from './Pagination.jsx';

const POST_KINDS = [
  { id: 'FIND_MATCH', label: '⚽ Find Match', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  { id: 'FIND_PLAYERS', label: '🙋 Find Players', badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  { id: 'RECAP', label: '🏆 Match Recap', badge: 'bg-amber-400/20 text-amber-300 border-amber-400/40' },
  { id: 'GENERAL', label: '💬 Club Talk', badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' }
];

const CHANNELS = [
  { id: 'find-match', label: 'find-match', desc: 'Find opponent teams & split pitch fees tonight' },
  { id: 'find-players', label: 'find-players', desc: 'Recruit goalkeepers, strikers & subs fast' },
  { id: 'general', label: 'general', desc: 'Sunny Sport Club lounge, tips & football talk' }
];

const QUICK_TAGS = ['9v9 Tonight 7PM', 'Need Opponent Team', 'Need 1 GK', 'Need 2 Players', 'Split Pitch 50/50'];

function kindMeta(kind) {
  return POST_KINDS.find((k) => k.id === kind) || POST_KINDS[0];
}

function relTime(iso) {
  if (!iso) return '';
  const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return fmtDate(iso);
}

export function CommunityFeed({ teams = [] }) {
  const { me, isStaff, addToast, confirmDialog, t } = useApp();
  const navigate = useNavigate();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterKind, setFilterKind] = useState('ALL');
  const [query, setQuery] = useState('');
  const [openComments, setOpenComments] = useState({});
  const [commentDrafts, setCommentDrafts] = useState({});
  const [composer, setComposer] = useState(null); // null | { item }
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const loadPosts = async () => {
    setLoading(true);
    try {
      const res = await api('/api/v1/community/posts');
      setPosts(res.posts || []);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadPosts(); }, [me?.id]);

  const openComposer = (item = null, presetKind = 'FIND_MATCH') => {
    if (!me) {
      addToast('Sign in to create a post or find a match.', 'info');
      navigate('/login');
      return;
    }
    setForm({
      kind: item?.kind || presetKind,
      title: item?.title || '',
      body: item?.body || '',
      image: item?.image || '',
      teamId: item?.teamId ? String(item.teamId) : '',
      format: item?.format || '9v9',
      matchDate: item?.matchDate || isoDate(),
      matchTime: item?.matchTime || '19:00',
      location: item?.location || 'Sunny Stadium 9v9 · Phnom Penh',
      skillLevel: item?.skillLevel || 'Friendly',
      spotsNeeded: item?.spotsNeeded ?? (presetKind === 'FIND_PLAYERS' ? 3 : 1),
      status: item?.status || 'OPEN'
    });
    setComposer({ item });
  };

  const savePost = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        teamId: form.teamId ? Number(form.teamId) : null,
        spotsNeeded: Number(form.spotsNeeded || 1)
      };
      if (composer?.item) {
        const res = await api(`/api/v1/community/posts/${composer.item.id}`, { method: 'PATCH', body: payload });
        setPosts((prev) => prev.map((p) => (p.id === composer.item.id ? res.post : p)));
        addToast('Post updated!', 'success');
      } else {
        const res = await api('/api/v1/community/posts', { method: 'POST', body: payload });
        setPosts((prev) => [res.post, ...prev]);
        addToast('Posted to Match Finder Feed!', 'success');
      }
      setComposer(null);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleLike = async (post) => {
    if (!me) { addToast('Sign in to like posts.', 'info'); navigate('/login'); return; }
    try {
      const res = await api(`/api/v1/community/posts/${post.id}/like`, { method: 'POST' });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, likedByMe: res.liked, likeCount: res.likeCount } : p)));
    } catch (err) { addToast(err.message, 'error'); }
  };

  const toggleJoin = async (post) => {
    if (!me) { addToast('Sign in to join or challenge a match.', 'info'); navigate('/login'); return; }
    try {
      const res = await api(`/api/v1/community/posts/${post.id}/join`, { method: 'POST', body: {} });
      addToast(
        res.joined
          ? (post.kind === 'FIND_MATCH' ? 'Match challenge sent! Coordinate in comments or chat.' : 'You joined this match squad!')
          : 'You left this match request.',
        res.joined ? 'success' : 'info'
      );
      await loadPosts();
    } catch (err) { addToast(err.message, 'error'); }
  };

  const toggleFilled = async (post) => {
    const next = post.status === 'OPEN' ? 'FILLED' : 'OPEN';
    try {
      const res = await api(`/api/v1/community/posts/${post.id}`, { method: 'PATCH', body: { status: next } });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? res.post : p)));
      addToast(`Marked post as ${next}.`, 'success');
    } catch (err) { addToast(err.message, 'error'); }
  };

  const deletePost = async (post) => {
    const ok = await confirmDialog({
      title: 'Delete Community Post',
      subtitle: post.title,
      message: 'Remove this post and all its comments permanently?',
      confirmText: 'Delete Post'
    });
    if (!ok) return;
    try {
      await api(`/api/v1/community/posts/${post.id}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      addToast('Post deleted.', 'success');
    } catch (err) { addToast(err.message, 'error'); }
  };

  const submitComment = async (e, postId) => {
    e.preventDefault();
    if (!me) { addToast('Sign in to reply.', 'info'); navigate('/login'); return; }
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    try {
      const res = await api(`/api/v1/community/posts/${postId}/comments`, { method: 'POST', body: { body: text } });
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, comments: [...(p.comments || []), res.comment] } : p)));
      setCommentDrafts((d) => ({ ...d, [postId]: '' }));
    } catch (err) { addToast(err.message, 'error'); }
  };

  const deleteComment = async (postId, commentId) => {
    try {
      await api(`/api/v1/community/comments/${commentId}`, { method: 'DELETE' });
      setPosts((prev) => prev.map((p) => (
        p.id === postId ? { ...p, comments: (p.comments || []).filter((c) => c.id !== commentId) } : p
      )));
    } catch (err) { addToast(err.message, 'error'); }
  };

  const filtered = posts.filter((p) => {
    if (filterKind !== 'ALL' && p.kind !== filterKind) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${p.title} ${p.body} ${p.location} ${p.authorName} ${p.format}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      {/* Quick Match-Finder Composer Strip */}
      <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-[#0e1b33] via-[#0d1629] to-[#0a1d24] border border-emerald-500/30 shadow-xl space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 font-black text-lg grid place-items-center shrink-0 shadow-glow">
              {(me?.displayName || '⚽')[0].toUpperCase()}
            </div>
            <div>
              <div className="font-black text-base text-white">Post a Match Request or Club Update</div>
              <div className="text-xs text-slate-400">Find opponent teams, recruit teammates, or share match highlights.</div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => openComposer(null, 'FIND_MATCH')}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-glow transition"
            >
              <Swords className="w-3.5 h-3.5" /> Find Match
            </button>
            <button
              type="button"
              onClick={() => openComposer(null, 'FIND_PLAYERS')}
              className="px-4 py-2 rounded-full bg-sky-500/20 hover:bg-sky-500 text-sky-200 hover:text-slate-950 border border-sky-400/40 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
            >
              <Users className="w-3.5 h-3.5" /> Find Players
            </button>
            <button
              type="button"
              onClick={() => openComposer(null, 'GENERAL')}
              className="px-4 py-2 rounded-full bg-white/10 hover:bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" /> New Post
            </button>
          </div>
        </div>
      </div>

      {/* Filter Pills + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setFilterKind('ALL')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition ${
              filterKind === 'ALL' ? 'bg-emerald-500 text-slate-950 shadow-glow' : 'bg-[#0d1629] border border-slate-800 text-slate-300 hover:border-emerald-500/50'
            }`}
          >
            All ({posts.length})
          </button>
          {POST_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setFilterKind(k.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition ${
                filterKind === k.id ? 'bg-emerald-500 text-slate-950 shadow-glow' : 'bg-[#0d1629] border border-slate-800 text-slate-300 hover:border-emerald-500/50'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search matches, players, pitch…"
            className="w-full pl-9 pr-3.5 py-2 rounded-full bg-[#0d1629] border border-slate-800 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Feed Cards with Pagination */}
      {loading ? (
        <div className="grid md:grid-cols-2 gap-5 animate-pulse">
          {[1, 2, 3, 4].map((n) => <div key={n} className="h-64 rounded-3xl bg-[#0d1629]" />)}
        </div>
      ) : !filtered.length ? (
        <div className="p-10 rounded-3xl bg-[#0d1629] border border-slate-800 text-center space-y-3">
          <div className="text-4xl">⚽</div>
          <p className="font-extrabold text-white">No posts yet for this filter</p>
          <p className="text-xs text-slate-400">Be the first to post a match challenge or recruit players!</p>
          <button
            type="button"
            onClick={() => openComposer(null, 'FIND_MATCH')}
            className="px-5 py-2 rounded-full bg-emerald-500 text-slate-950 text-xs font-black"
          >
            + Create First Post
          </button>
        </div>
      ) : (
        <PaginatedSection items={filtered} initialPageSize={6} resetKey={`${filterKind}|${query}`}>
          {(pagePosts) => (
            <div className="grid md:grid-cols-2 gap-5">
              {pagePosts.map((p) => {
                const km = kindMeta(p.kind);
                const isMatchPost = p.kind === 'FIND_MATCH' || p.kind === 'FIND_PLAYERS';
                const isMine = me && (Number(p.userId) === Number(me.id) || isStaff);
                const joinedCount = p.joins?.length || 0;
                const commentsOpen = Boolean(openComments[p.id]);

                return (
                  <article
                    key={p.id}
                    className="rounded-3xl bg-[#0b1325] border border-slate-800 hover:border-emerald-500/45 overflow-hidden shadow-xl flex flex-col justify-between transition"
                  >
                    <div className="p-5 space-y-3.5">
                      {/* Author & Badges */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-emerald-500 text-white font-black grid place-items-center shrink-0">
                            {(p.authorName || 'U')[0].toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-sm text-white truncate">{p.authorName}</span>
                              {p.teamName && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-bold text-emerald-300">
                                  <MediaThumb value={p.teamLogo} fallback="🛡️" className="w-3.5 h-3.5 rounded-full object-cover" />
                                  {p.teamName}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">@{p.authorUsername} · {relTime(p.createdAt)}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${km.badge}`}>
                            {t(km.label)}
                          </span>
                          {isMatchPost && (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              p.status === 'FILLED' ? 'bg-slate-800 text-slate-400' : 'bg-emerald-500/20 text-emerald-300'
                            }`}>
                              {p.status}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Title & Body */}
                      <div className="space-y-1.5">
                        <h3 className="font-black text-base sm:text-lg text-white leading-snug">{p.title}</h3>
                        {p.body && <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{p.body}</p>}
                      </div>

                      {/* Match Metadata Pill Strip */}
                      {isMatchPost && (
                        <div className="p-3 rounded-2xl bg-[#111c33] border border-slate-800/90 grid grid-cols-2 gap-2 text-xs">
                          <div className="flex items-center gap-1.5 text-slate-200 font-bold">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>{p.format} · {p.skillLevel}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-slate-200 font-bold">
                            <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            <span className="tabular">{joinedCount} / {p.spotsNeeded} Joined</span>
                          </div>
                          {(p.matchDate || p.matchTime) && (
                            <div className="flex items-center gap-1.5 text-slate-300">
                              <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span className="truncate">{p.matchDate || 'Flexible'} {p.matchTime ? `· ${p.matchTime}` : ''}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 text-slate-300 min-w-0">
                            <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span className="truncate">{p.location}</span>
                          </div>
                        </div>
                      )}

                      {/* Optional Photo */}
                      {p.image && (
                        <div className="rounded-2xl overflow-hidden border border-slate-800 max-h-72 bg-slate-950">
                          <img src={p.image} alt="" className="w-full h-full max-h-72 object-cover" />
                        </div>
                      )}

                      {/* Joined Players Chips */}
                      {joinedCount > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                          <span className="text-slate-500 font-bold">Joined:</span>
                          {p.joins.map((j) => (
                            <span key={j.userId} className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold">
                              ✓ {j.displayName}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Footer Action Bar + Comments */}
                    <div className="px-5 py-3.5 bg-[#080f1e] border-t border-slate-800/80 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => toggleLike(p)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
                              p.likedByMe
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                : 'bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${p.likedByMe ? 'fill-rose-400 text-rose-400' : ''}`} />
                            <span className="tabular">{p.likeCount}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setOpenComments((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-extrabold text-slate-300 inline-flex items-center gap-1.5 transition"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-sky-400" />
                            <span className="tabular">{p.comments?.length || 0}</span>
                          </button>

                          {isMatchPost && (
                            <button
                              type="button"
                              onClick={() => toggleJoin(p)}
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition ${
                                p.joinedByMe
                                  ? 'bg-emerald-500 text-slate-950 shadow'
                                  : 'bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {p.joinedByMe ? t('Joined ✓') : p.kind === 'FIND_MATCH' ? t('Challenge Match') : t("I'm In!")}
                            </button>
                          )}

                          {isMatchPost && (
                            <Link
                              to="/stadium"
                              className="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600 border border-indigo-500/35 text-indigo-200 hover:text-white text-xs font-bold transition"
                            >
                              {t('Book Pitch →')}
                            </Link>
                          )}
                        </div>

                        {isMine && (
                          <div className="flex items-center gap-1">
                            {isMatchPost && (
                              <button
                                type="button"
                                onClick={() => toggleFilled(p)}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-[11px] font-bold transition"
                              >
                                {p.status === 'OPEN' ? 'Mark Filled' : 'Reopen'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openComposer(p)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white transition"
                              title="Edit post"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePost(p)}
                              className="p-1.5 rounded-lg bg-red-600/15 hover:bg-red-600 text-red-300 hover:text-white transition"
                              title="Delete post"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Expandable Comments Thread */}
                      {commentsOpen && (
                        <div className="pt-2.5 border-t border-slate-800/80 space-y-2.5">
                          {(p.comments || []).length === 0 ? (
                            <p className="text-[11px] text-slate-500">No replies yet — start the conversation!</p>
                          ) : (
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                              {p.comments.map((c) => (
                                <div key={c.id} className="p-2.5 rounded-2xl bg-[#0e172a] border border-slate-800/80 flex items-start justify-between gap-2 text-xs">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <strong className="text-white">{c.authorName}</strong>
                                      <span className="text-[10px] text-slate-500">{relTime(c.createdAt)}</span>
                                    </div>
                                    <p className="text-slate-300 mt-0.5 break-words">{c.body}</p>
                                  </div>
                                  {me && (Number(c.userId) === Number(me.id) || isStaff) && (
                                    <button
                                      type="button"
                                      onClick={() => deleteComment(p.id, c.id)}
                                      className="p-1 rounded-lg text-slate-500 hover:text-red-400 shrink-0"
                                      title="Delete reply"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          <form onSubmit={(e) => submitComment(e, p.id)} className="flex gap-2">
                            <input
                              value={commentDrafts[p.id] || ''}
                              onChange={(e) => setCommentDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                              placeholder={me ? 'Write a reply, phone/Telegram, or position…' : 'Sign in to reply…'}
                              className="flex-1 rounded-full bg-slate-950 border border-slate-700 px-3.5 py-1.5 text-xs text-white outline-none focus:border-emerald-500"
                            />
                            <button
                              type="submit"
                              className="px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black inline-flex items-center gap-1 transition"
                            >
                              <Send className="w-3 h-3" /> Reply
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </PaginatedSection>
      )}

      {/* Create / Edit Post Modal */}
      {composer && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm grid place-items-center p-4" onClick={() => setComposer(null)}>
          <form
            onSubmit={savePost}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#0d172a] border border-emerald-500/40 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black">
                {composer.item ? 'Edit Community Post' : '⚽ Create Match Finder / Community Post'}
              </h2>
              <button type="button" onClick={() => setComposer(null)} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Kind Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {POST_KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, kind: k.id }))}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-extrabold transition ${
                    form.kind === k.id ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <input
              required
              minLength={2}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={form.kind === 'FIND_MATCH' ? 'e.g. Looking for 9v9 Opponent Tonight 7PM!' : 'Post headline…'}
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm font-bold"
            />

            <textarea
              rows={3}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              placeholder="Share pitch details, fee split, required positions, or contact info…"
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm"
            />

            {(form.kind === 'FIND_MATCH' || form.kind === 'FIND_PLAYERS') && (
              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2.5 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400 font-bold">Format</label>
                    <select value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })} className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 font-bold">
                      {['5v5', '7v7', '9v9', '11v11'].map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 font-bold">Skill Level</label>
                    <select value={form.skillLevel} onChange={(e) => setForm({ ...form, skillLevel: e.target.value })} className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 font-bold">
                      {['Friendly', 'Competitive', 'Pro', 'Beginner'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 font-bold">Date</label>
                    <input type="date" value={form.matchDate} onChange={(e) => setForm({ ...form, matchDate: e.target.value })} className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 font-bold" />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 font-bold">Kickoff Time</label>
                    <input type="time" value={form.matchTime} onChange={(e) => setForm({ ...form, matchTime: e.target.value })} className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 font-bold" />
                  </div>
                </div>
                <div className="grid sm:grid-cols-[1fr_110px] gap-2">
                  <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Stadium / Location" className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5" />
                  <input type="number" min="1" max="30" value={form.spotsNeeded} onChange={(e) => setForm({ ...form, spotsNeeded: e.target.value })} placeholder="Spots" className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 font-bold text-emerald-400" title="Number of teams or players needed" />
                </div>
              </div>
            )}

            {teams.length > 0 && (
              <select
                value={form.teamId || ''}
                onChange={(e) => setForm({ ...form, teamId: e.target.value })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-bold text-emerald-300"
              >
                <option value="">Tag your club team (optional)…</option>
                {teams.map((tm) => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
              </select>
            )}

            <ImagePicker label="Attach Photo (Optional · Crop supported)" value={form.image} onChange={(v) => setForm({ ...form, image: v })} fallback="📸" aspect="16:9" />

            <button disabled={saving} type="submit" className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black shadow-glow">
              {saving ? 'Publishing…' : composer.item ? 'Save Changes' : 'Publish to Community Feed'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export function CommunityLiveChat() {
  const { me, isStaff, addToast, t } = useApp();
  const navigate = useNavigate();
  const [channel, setChannel] = useState('find-match');
  const [messages, setMessages] = useState([]);
  const [onlineCount, setOnlineCount] = useState(1);
  const [liveConnected, setLiveConnected] = useState(false);
  const [text, setText] = useState('');
  const [matchTag, setMatchTag] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  const loadChat = async (ch = channel) => {
    try {
      const res = await api(`/api/v1/community/chat?channel=${ch}`);
      setMessages(res.messages || []);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    loadChat(channel);
    let es = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource(`/api/v1/community/chat/stream?channel=${encodeURIComponent(channel)}`);
      es.addEventListener('connected', (e) => {
        setLiveConnected(true);
        try {
          const d = JSON.parse(e.data);
          if (d.onlineCount) setOnlineCount(d.onlineCount);
        } catch { /* ignore */ }
      });
      es.addEventListener('presence', (e) => {
        try {
          const d = JSON.parse(e.data);
          if (d.onlineCount !== undefined) setOnlineCount(Math.max(1, d.onlineCount));
        } catch { /* ignore */ }
      });
      es.addEventListener('message', (e) => {
        try {
          const { message } = JSON.parse(e.data);
          if (!message) return;
          setMessages((prev) => (prev.some((m) => Number(m.id) === Number(message.id)) ? prev : [...prev, message]));
        } catch { /* ignore */ }
      });
      es.addEventListener('delete', (e) => {
        try {
          const { id } = JSON.parse(e.data);
          setMessages((prev) => prev.filter((m) => Number(m.id) !== Number(id)));
        } catch { /* ignore */ }
      });
      es.onerror = () => setLiveConnected(false);
    }
    const fallback = setInterval(() => {
      if (!es || es.readyState !== 1) loadChat(channel);
    }, 10_000);
    return () => {
      clearInterval(fallback);
      es?.close();
      setLiveConnected(false);
    };
  }, [channel]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, channel]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!me) {
      addToast('Sign in to chat and find matches!', 'info');
      navigate('/login');
      return;
    }
    const clean = text.trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      const res = await api('/api/v1/community/chat', {
        method: 'POST',
        body: { channel, body: clean, matchTag }
      });
      setMessages((prev) => (prev.some((m) => Number(m.id) === Number(res.message.id)) ? prev : [...prev, res.message]));
      setText('');
      setMatchTag('');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  const removeMsg = async (id) => {
    try {
      await api(`/api/v1/community/chat/${id}`, { method: 'DELETE' });
      setMessages((prev) => prev.filter((m) => m.id !== id));
    } catch (err) { addToast(err.message, 'error'); }
  };

  const activeChannel = CHANNELS.find((c) => c.id === channel) || CHANNELS[0];

  return (
    <div className="grid lg:grid-cols-12 gap-5 items-stretch">
      {/* Left Channel Rail */}
      <aside className="lg:col-span-3 p-4 rounded-3xl bg-[#0b1325] border border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-emerald-400">{t('Live Chat Rooms')}</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> LIVE
          </span>
        </div>

        <div className="space-y-1.5">
          {CHANNELS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setChannel(c.id)}
              className={`w-full text-left p-3 rounded-2xl border transition ${
                channel === c.id
                  ? 'bg-emerald-500/15 border-emerald-400/60 text-white'
                  : 'bg-[#0f192d] border-slate-800/80 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="font-extrabold text-sm flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-emerald-400" /> {c.label}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">{c.desc}</div>
            </button>
          ))}
        </div>

        <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 space-y-2 text-xs">
          <div className="font-extrabold text-indigo-300">{t('Ready to kick off?')}</div>
          <p className="text-slate-400 text-[11px]">Found an opponent or squad in chat? Lock your 9v9 pitch right away.</p>
          <Link to="/stadium" className="block text-center py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs">
            {t('Book 9v9 Stadium →')}
          </Link>
        </div>
      </aside>

      {/* Main Live Chat Stream */}
      <div className="lg:col-span-9 rounded-3xl bg-[#0b1325] border border-slate-800 flex flex-col h-[560px] overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 bg-[#080f1e] border-b border-slate-800 flex items-center justify-between gap-2">
          <div>
            <div className="font-black text-base text-white flex items-center gap-1.5">
              <Hash className="w-4 h-4 text-emerald-400" /> {activeChannel.label}
            </div>
            <div className="text-xs text-slate-400">{activeChannel.desc}</div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
            <span className={`w-2 h-2 rounded-full ${liveConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            {liveConnected ? `Real-Time · ${onlineCount} online` : 'Syncing…'} · {messages.length} msgs
          </span>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {messages.length === 0 ? (
            <div className="h-full grid place-items-center text-center text-slate-400 text-sm">
              <div>
                <div className="text-3xl mb-1">💬</div>
                No messages in #{activeChannel.label} yet — say hi or post a match invite!
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const mine = me && Number(m.userId) === Number(me.id);
              const canDel = mine || isStaff;
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-4 py-2.5 space-y-1 border ${
                    mine
                      ? 'bg-emerald-500/18 border-emerald-400/40 text-white'
                      : 'bg-[#121e36] border-slate-800 text-slate-100'
                  }`}>
                    <div className="flex items-center justify-between gap-3 text-[11px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <strong className={mine ? 'text-emerald-300' : 'text-sky-300'}>{m.authorName}</strong>
                        {m.matchTag && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 text-[10px] font-black">
                            ⚽ {m.matchTag}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-500">
                        <span>{relTime(m.createdAt)}</span>
                        {canDel && (
                          <button type="button" onClick={() => removeMsg(m.id)} className="hover:text-red-400" title="Delete message">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{m.body}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quick Match Tag Pills + Send Input */}
        <div className="p-3.5 bg-[#080f1e] border-t border-slate-800 space-y-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase text-slate-500">{t('Quick Tag:')}</span>
            {QUICK_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setMatchTag((prev) => (prev === tag ? '' : tag))}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition ${
                  matchTag === tag
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-amber-400/50'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <form onSubmit={sendMessage} className="flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={me ? `Message #${activeChannel.label}…` : 'Sign in to join the live chat…'}
              className="flex-1 rounded-full bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={sending}
              className="px-5 py-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 disabled:opacity-50 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-glow transition"
            >
              <Send className="w-3.5 h-3.5" /> {t('Send')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
