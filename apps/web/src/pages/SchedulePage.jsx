import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  QrCode, Share2, AlertTriangle, Calendar, Clock, Users, MapPin, Search, X
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api, money, hourLabel, fmtDate } from '../lib/api.js';
import { MiniPitch, CountdownTimer } from '../components/MiniPitch.jsx';
import { FriendlyResultsSection } from '../components/FriendlyResultsSection.jsx';
import { PaginatedSection } from '../components/Pagination.jsx';

function statusMeta(status) {
  const s = String(status || '').toUpperCase();
  if (['CHECKED_IN', 'CONFIRMED', 'SCHEDULED', 'IN_PROGRESS'].includes(s)) {
    return {
      pill: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
      bar: 'from-emerald-500 to-teal-400',
      group: 'confirmed'
    };
  }
  if (['PENDING', 'PENDING_PAYMENT', 'HELD', 'CHECK-IN_OPEN', 'DRAFT'].includes(s)) {
    return {
      pill: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
      bar: 'from-amber-500 to-orange-500',
      group: 'pending'
    };
  }
  if (['CANCELLED', 'WEATHER_CANCELLED', 'NO_SHOW', 'DISPUTED'].includes(s)) {
    return {
      pill: 'bg-red-500/20 text-red-300 border-red-400/40',
      bar: 'from-red-500 to-rose-500',
      group: 'cancelled'
    };
  }
  return {
    pill: 'bg-slate-700/60 text-slate-300 border-slate-600',
    bar: 'from-slate-500 to-slate-400',
    group: 'completed'
  };
}

export function SchedulePage() {
  const { me, addToast, t, promptDialog, heroCoverUrl } = useApp();
  const [matches, setMatches] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [detail, setDetail] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const load = async () => {
    const [mRes, bRes] = await Promise.all([
      api('/api/v1/matches').catch(() => ({ matches: [] })),
      me ? api('/api/bookings').catch(() => ({ bookings: [] })) : Promise.resolve({ bookings: [] })
    ]);
    setMatches(mRes.matches || []);
    setBookings(bRes.bookings || []);
  };

  useEffect(() => { load(); }, [me]);

  const sendRsvp = async (matchId, status) => {
    if (!me) { addToast('Sign in to RSVP.', 'info'); return; }
    try {
      await api(`/api/v1/matches/${matchId}/rsvp`, { method: 'POST', body: { status } });
      addToast(`RSVP updated: ${status}`, 'success');
      load();
    } catch (err) { addToast(err.message, 'error'); }
  };

  const reportDispute = async (bookingId) => {
    if (!me) return;
    const summary = await promptDialog({
      title: 'Open Support Case',
      subtitle: 'Stadium 9v9 Support Team',
      message: 'Describe your issue (e.g. weather cancellation, pitch condition, missing drinks or rental gear).',
      placeholder: 'Tell us what happened…',
      confirmText: 'Submit Ticket',
      multiline: true
    });
    if (!summary || summary.trim().length < 5) return;
    try {
      await api('/api/v1/disputes', { method: 'POST', body: { bookingId, category: 'Stadium complaint', summary } });
      addToast('Support dispute opened and logged.', 'success');
    } catch (err) { addToast(err.message, 'error'); }
  };

  const q = query.trim().toLowerCase();
  const filteredMatches = matches.filter((m) => {
    const meta = statusMeta(m.status);
    if (filter !== 'all' && meta.group !== filter) return false;
    if (!q) return true;
    return [m.title, m.pitch_name, m.booking_code, m.status, m.date]
      .some((v) => String(v || '').toLowerCase().includes(q));
  });

  const counts = {
    all: matches.length,
    confirmed: matches.filter((m) => statusMeta(m.status).group === 'confirmed').length,
    pending: matches.filter((m) => statusMeta(m.status).group === 'pending').length,
    completed: matches.filter((m) => statusMeta(m.status).group === 'completed').length,
    cancelled: matches.filter((m) => statusMeta(m.status).group === 'cancelled').length
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">{t('Match Schedule & Hub')}</h1>
          <p className="text-slate-400 text-base mt-1">
            {t('Track 9v9 match lifecycle, QR check-in passes, player RSVPs, and invites.')}
          </p>
        </div>
        <Link
          to="/stadium"
          className="px-6 py-3 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 hover:brightness-110 text-slate-950 font-extrabold text-sm shadow-glow transition"
        >
          {t('+ Book 9v9 Pitch')}
        </Link>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#0d1526] border border-slate-800/90">
        <div className="flex items-center gap-2 flex-wrap">
          {[
            ['all', t('All'), counts.all],
            ['confirmed', t('Confirmed'), counts.confirmed],
            ['pending', t('Pending'), counts.pending],
            ['completed', t('Completed'), counts.completed],
            ['cancelled', 'Cancelled', counts.cancelled]
          ].map(([id, lbl, count]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition flex items-center gap-1.5 ${
                filter === id
                  ? 'bg-emerald-500 text-slate-950 shadow-glow'
                  : 'bg-slate-900/90 text-slate-300 border border-slate-700/80 hover:border-emerald-500/40'
              }`}
            >
              <span>{lbl}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] tabular ${filter === id ? 'bg-black/20 text-slate-950' : 'bg-white/10 text-slate-300'}`}>
                {count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search match, code, pitch…"
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-950/90 border border-slate-700/80 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Match Cards Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold">
            Scheduled Matches <span className="text-emerald-400">({filteredMatches.length})</span>
          </h2>
        </div>

        {!filteredMatches.length ? (
          <div className="p-10 rounded-3xl bg-[#0f192d] border border-slate-800 text-center space-y-3">
            <div className="text-4xl">⚽</div>
            <p className="font-extrabold text-lg">No matches found</p>
            <p className="text-sm text-slate-400">Book a pitch to generate your QR pass and invite your squad.</p>
            <Link to="/stadium" className="inline-block mt-1 px-5 py-2.5 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm">
              {t('+ Book 9v9 Pitch')}
            </Link>
          </div>
        ) : (
          <PaginatedSection items={filteredMatches} initialPageSize={8} resetKey={`${filter}|${query}`}>
            {(pageMatches) => (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
                {pageMatches.map((m) => {
              const accepted = (m.rsvps || []).filter((r) => r.status === 'ACCEPTED').length;
              const meta = statusMeta(m.status);
              return (
                <article
                  key={m.id}
                  className="group rounded-3xl bg-[#0d1629] border border-slate-800 hover:border-emerald-500/60 overflow-hidden shadow-xl hover:-translate-y-1 transition flex flex-col"
                >
                  {/* Top Stadium Banner Image */}
                  <div className="relative h-32 overflow-hidden bg-slate-900">
                    {heroCoverUrl && (
                      <img
                        src={heroCoverUrl}
                        alt=""
                        className="w-full h-full object-cover opacity-55 group-hover:scale-105 transition duration-500"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0d1629] via-[#0d1629]/55 to-black/35" />
                    <div className={`absolute top-0 inset-x-0 h-1 bg-gradient-to-r ${meta.bar}`} />

                    {/* Status + QR Code Pills */}
                    <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-black border backdrop-blur ${meta.pill}`}>
                        {m.status}
                      </span>
                      {m.booking_code && (
                        <span className="px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold bg-black/75 border border-amber-400/40 text-amber-300 backdrop-blur flex items-center gap-1">
                          <QrCode className="w-3 h-3" /> {m.booking_code}
                        </span>
                      )}
                    </div>

                    {/* Title & Pitch Bottom Overlay */}
                    <div className="absolute bottom-2.5 inset-x-4">
                      <h3 className="font-black text-lg text-white truncate">{m.title}</h3>
                      <div className="text-xs text-emerald-300 font-semibold flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 shrink-0" /> {m.pitch_name || 'Sunny Stadium 9v9'}
                      </div>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    {/* Match Info Chips */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/90 text-center">
                        <Calendar className="w-3.5 h-3.5 text-emerald-400 mx-auto mb-1" />
                        <div className="text-[11px] font-bold text-slate-200 truncate">{fmtDate(`${m.date}T00:00:00`)}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/90 text-center">
                        <Clock className="w-3.5 h-3.5 text-indigo-400 mx-auto mb-1" />
                        <div className="text-[11px] font-bold text-slate-200 tabular">{hourLabel(m.start_hour)} ({m.hours}h)</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/90 text-center">
                        <Users className="w-3.5 h-3.5 text-amber-400 mx-auto mb-1" />
                        <div className="text-[11px] font-bold text-slate-200 tabular">{accepted} Going</div>
                      </div>
                    </div>

                    {m.balance_due_cents > 0 && (
                      <div className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-bold flex items-center justify-between">
                        <span>Balance due at check-in</span>
                        <span className="tabular font-black">{money(m.balance_due_cents)}</span>
                      </div>
                    )}

                    {/* RSVP Quick Row */}
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => sendRsvp(m.id, 'ACCEPTED')}
                        className="py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/30 text-xs font-extrabold transition"
                      >
                        {t('✓ Going')}
                      </button>
                      <button
                        type="button"
                        onClick={() => sendRsvp(m.id, 'LATE')}
                        className="py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/30 text-xs font-extrabold transition"
                      >
                        {t('⏱ Late')}
                      </button>
                      <button
                        type="button"
                        onClick={() => sendRsvp(m.id, 'DECLINED')}
                        className="py-2 rounded-xl bg-red-500/15 hover:bg-red-500 text-red-300 hover:text-white border border-red-500/30 text-xs font-extrabold transition"
                      >
                        {t('✕ Decline')}
                      </button>
                    </div>

                    {/* Footer Actions */}
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(`${location.origin}/schedule?invite=${m.invite_code}`);
                          addToast(`Invite ${m.invite_code} copied!`, 'success');
                        }}
                        className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
                      >
                        <Share2 className="w-3.5 h-3.5" /> {t('Invite')}
                      </button>
                      {m.booking_id && (
                        <button
                          type="button"
                          onClick={() => reportDispute(m.booking_id)}
                          className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-300 text-xs font-bold flex items-center gap-1.5 transition"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> {t('Support')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetail(m)}
                        className="ml-auto px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-500 hover:brightness-110 text-white text-xs font-extrabold transition shadow"
                      >
                        {t('QR & Details')}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
              </div>
            )}
          </PaginatedSection>
        )}
      </section>

      {/* Friendly Match Results */}
      <div className="pt-2">
        <FriendlyResultsSection />
      </div>

      {/* My Booking History Cards */}
      {bookings.length > 0 && (
        <section className="space-y-3 pt-2">
          <h2 className="text-xl font-extrabold text-slate-200">
            My Booking History <span className="text-emerald-400">({bookings.length})</span>
          </h2>
          <PaginatedSection items={bookings} initialPageSize={8}>
            {(pageBookings) => (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
                {pageBookings.map((b) => {
                  const meta = statusMeta(b.status);
                  return (
                    <div key={b.id} className="p-4 rounded-2xl bg-[#0d1629] border border-slate-800 hover:border-emerald-500/40 transition space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-extrabold text-sm text-white truncate">{b.pitchName}</div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border capitalize ${meta.pill}`}>
                          {b.status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>{fmtDate(`${b.date}T00:00:00`)} · {hourLabel(b.startHour)} ({b.hours}h)</span>
                        <strong className="text-emerald-400 font-black tabular text-sm">{money(b.totalCents)}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </PaginatedSection>
        </section>
      )}

      {/* Match Detail & QR Pass Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm grid place-items-center p-4" onClick={() => setDetail(null)}>
          <div className="w-full max-w-xl rounded-3xl bg-[#0d172a] border border-emerald-500/40 p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-black">{detail.title}</h2>
                <p className="text-xs text-slate-400">{detail.pitch_name || 'Sunny Stadium 9v9'} · {fmtDate(`${detail.date}T00:00:00`)} · {hourLabel(detail.start_hour)}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-3 py-1 rounded-full text-xs font-bold border ${statusMeta(detail.status).pill}`}>{detail.status}</span>
                <button type="button" onClick={() => setDetail(null)} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {detail.booking_code && (
              <div className="p-3.5 rounded-2xl bg-white text-slate-950 flex items-center gap-4">
                <QrCode className="w-16 h-16 shrink-0" />
                <div>
                  <div className="text-[11px] uppercase font-bold text-slate-500">Check-In QR Pass</div>
                  <div className="font-mono font-black text-lg">{detail.booking_code}</div>
                  <div className="text-xs text-slate-600">Invite code: {detail.invite_code}</div>
                </div>
              </div>
            )}

            <CountdownTimer targetDate={`${detail.date}T${String(detail.start_hour).padStart(2, '0')}:00:00`} />
            <MiniPitch label={detail.pitch_name || 'Sunny Stadium 9v9'} />
            <div className="flex justify-end">
              <button onClick={() => setDetail(null)} className="px-5 py-2 rounded-full bg-slate-800 hover:bg-slate-700 text-xs font-bold">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
