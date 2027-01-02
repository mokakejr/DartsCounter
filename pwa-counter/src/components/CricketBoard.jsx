import { Fragment } from 'react';
import Fit from '../../../shared/ui/Fit.jsx';
import { pseudo } from '../names.js';
import CricketMark from '../../../shared/ui/CricketMark.jsx';
import './CricketBoard.css';

const FIRST_SPECIAL = 7; // Super Cricket : DOUBLE, TRIPLE et BED suivent BULL

/* Tableau de Cricket et de Super Cricket, partagé par la partie et les gradins.
   Il se cale sur la hauteur de son conteneur : c'est l'écran qui la fixe.
   onTap(joueur, ligne) : toutes les colonnes sont touchables. Sans onTap,
   lecture seule. heads : ce qui remplace les noms (2 contre 2). */
export default function CricketBoard({ labels, players, marks, points, current, onTap, heads, className = '' }) {
  return (
    <div
      className={`ckb ${className}`}
      style={{ ...(heads && { '--head': '104px' }), '--rows': labels.length, '--players': players.length }}
    >
      <table className="ckb__table">
        <thead>
          <tr>
            <th className="ckb__corner" rowSpan="2" />
            {players.map((name, i) => (
              <th key={name} className={`ckb__name${i === current ? ' ckb__name--active' : ''}`}>
                {heads ? heads[i] : <Fit>{pseudo(name)}</Fit>}
              </th>
            ))}
          </tr>
          <tr>
            {players.map((name, i) => (
              <td key={name} className={`ckb__pts${i === current ? ' ckb__pts--active' : ''}`}>{points[i]}</td>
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
                  <th className={`ckb__label${t >= FIRST_SPECIAL - 1 ? ' ckb__label--word' : ''}`}>{label}</th>
                  {players.map((name, p) => {
                    const tappable = onTap && !closed;
                    return (
                      <td
                        key={name}
                        className={[
                          'ckb__cell',
                          p === current ? 'ckb__cell--active' : '',
                          tappable ? 'ckb__cell--tappable' : '',
                        ].filter(Boolean).join(' ')}
                        onClick={tappable ? () => onTap(p, t) : undefined}
                      >
                        <CricketMark marks={marks[p]?.[t]} />
                      </td>
                    );
                  })}
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
