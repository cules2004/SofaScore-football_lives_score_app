import { Link } from 'react-router-dom';
import { formatPercent } from './lib/format.js';

export const Card = ({ title, children, className = '' }) => (
  <section className={`card ${className}`}>
    {title && <h2>{title}</h2>}
    {children}
  </section>
);

// Chỗ dành sẵn cho phần chưa làm, để không phải bịa số liệu
export const Placeholder = ({ children }) => <div className="placeholder">{children}</div>;

export const Notice = ({ children }) => <p className="muted" role="status">{children}</p>;

export const Logo = ({ src, large }) => (
  <span className={large ? 'logo large' : 'logo'}>
    {src && <img src={src} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} />}
  </span>
);

export const Tabs = ({ label, options, value, onChange }) => (
  <div className="tabs" role="group" aria-label={label}>
    {options.map((o) => (
      <button key={o.value} type="button" disabled={o.disabled}
        aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
        {o.label}
      </button>
    ))}
  </div>
);

const RESULT_NAMES = { T: 'Thắng', H: 'Hòa', B: 'Thua' };

export const Form = ({ items }) => (items.length === 0 ? <span className="muted">Chưa có trận</span> : (
  <span className="form">
    {items.map(({ id, result }) => (
      <Link key={id} to={`/tran/${id}`} className={`result-${result}`} aria-label={RESULT_NAMES[result]}>{result}</Link>
    ))}
  </span>
));

// Thanh chia ba: đội nhà thắng, hòa, đội khách thắng
export const ProbBar = ({ probs, digits, large }) => (
  <span className={large ? 'prob-bar large' : 'prob-bar'} role="img"
    aria-label={`Đội nhà thắng ${formatPercent(probs[0], digits)}, hòa ${formatPercent(probs[1], digits)}, đội khách thắng ${formatPercent(probs[2], digits)}`}>
    {probs.map((p, i) => <span key={i} style={{ flexGrow: p }}>{formatPercent(p, digits)}</span>)}
  </span>
);

export const Bar = ({ label, percent, digits = 1 }) => (
  <div className="bar">
    <span>{label}</span>
    <span className="track"><span style={{ width: `${percent}%` }} /></span>
    <span className="num">{percent.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}%</span>
  </div>
);

export const Stat = ({ label, value, note }) => (
  <section className="card">
    <div className="muted">{label}</div>
    <div className="big">{value}</div>
    <div className="muted">{note}</div>
  </section>
);
