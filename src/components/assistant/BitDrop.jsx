// Mascota del asistente: gota con ojos, en los colores de Bit (degradado violeta → magenta).
let uid = 0;
export default function BitDrop({ size = 28, bare = false, animated = false, thinking = false, glow = false, className = '' }) {
  const id = `bd${(uid += 1)}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" style={glow ? { filter: 'drop-shadow(0 6px 12px rgba(133,0,255,0.55))' } : undefined} className={`${animated ? (thinking ? 'bit-think' : 'bit-alive') : ''} ${className}`} aria-hidden="true">
      {!bare && (
        <defs>
          <linearGradient id={id} x1="6" y1="6" x2="44" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#8500FF" />
            <stop offset="1" stopColor="#E000FF" />
          </linearGradient>
        </defs>
      )}
      <path d="M6 6 H26 A18 18 0 0 1 44 24 A18 18 0 0 1 26 42 A18 18 0 0 1 6 24 Z" fill={bare ? '#FBFAFF' : `url(#${id})`} />
      <g className="bit-eyes">
        <rect className="bit-eye" x="18" y="19" width="4.5" height="10" rx="2.25" fill={bare ? '#8500FF' : '#FBFAFF'} />
        <rect className="bit-eye" x="27.5" y="19" width="4.5" height="10" rx="2.25" fill={bare ? '#8500FF' : '#FBFAFF'} />
      </g>
    </svg>
  );
}
