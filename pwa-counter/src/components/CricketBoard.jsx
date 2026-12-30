import { Fragment } from 'react';
import { censorName } from '../censor.js';
import CricketMark from './CricketMark.jsx';
import './CricketBoard.css';

const FIRST_SPECIAL = 7; // Super Cricket : DOUBLE, TRIPLE et BED suivent BULL

/* Tableau de Cricket et de Super Cricket, partagé par la partie et les gradins.
   Il se cale sur la hauteur de son conteneur : c'est l'écran qui la fixe.
   Sans onTap, il est en lecture seule. */
export default function CricketBoard({ labels, players, marks, points, current, onTap, className = '' }) {
  return (
    <div
      className={`ckb ${className}`}
      style={{ '--rows': labels.length, '--players': players.length }}
    >
      <table className="ckb__table">
        <thead>
          <tr>
            <th className="ckb__corner" />
            {players.map((name, i) => (
              <th key={name} className={`ckb__name${i === current ? ' ckb__name--active' : ''}`}>
                <span>{censorName(name)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, t) => {
            const closed = players.every((_, p) => (marks[p]?.[t] ?? 0) >= 3);
            return (
              <Fragment key={label}>
                {t === FIRST_SPECIAL && (
                  <tr className="ckb__divider"><td colSpan={players.length + 1} /></tr>
                )}
                <tr
                  className={closed ? 'ckb__row--closed' : ''}
                  style={{ '--row-color': `var(--ck-${t + 1})` }}
                >
                  <td className={`ckb__label${t >= FIRST_SPECIAL - 1 ? ' ckb__label--word' : ''}`}>{label}</td>
                  {players.map((name, p) => {
                    const tappable = onTap && p === current && !closed;
                    return (
                      <td
                        key={name}
                        className={[
                          'ckb__cell',
                          p === current ? 'ckb__cell--active' : '',
                          tappable ? 'ckb__cell--tappable' : '',
                        ].filter(Boolean).join(' ')}
                        onClick={tappable ? () => onTap(t) : undefined}
                      >
                        <CricketMark marks={marks[p]?.[t]} />
                      </td>
                    );
                  })}
                </tr>
              </Fragment>
            );
          })}
          <tr className="ckb__points">
            <td className="ckb__label">PTS</td>
            {players.map((name, p) => (
              <td key={name} className={`ckb__pts${p === current ? ' ckb__pts--active' : ''}`}>{points[p]}</td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
