import React from 'react';
import { TournamentBracket } from '../components/TournamentBracket.jsx';
import { useApp } from '../context/AppContext.jsx';

export function TournamentPage() {
  const { t } = useApp();
  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          {t('Tournament')} · Knockout Stage
        </span>
        <h1 className="text-3xl sm:text-4xl font-black mt-2">{t('Tournament Bracket Map')}</h1>
        <p className="text-slate-400 text-base">Follow the Round of 16, Quarter-Finals, Semi-Finals, Third Place, and Final live.</p>
      </div>
      <TournamentBracket />
    </div>
  );
}
