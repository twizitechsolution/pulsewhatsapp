export function BrandLogo({
  size = 'md',
  inverted = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}) {
  const heightClass =
    size === 'sm' ? 'h-9' : size === 'lg' ? 'h-14' : 'h-11';

  const pulseTextFill = inverted ? '#FFFFFF' : 'var(--pw-ink)';
  const waTextFill = inverted ? '#25D366' : '#128C7E';
  const strokeAccent = inverted ? '#25D366' : '#25D366';

  return (
    <div className="inline-flex items-center select-none" aria-label="Pulse WhatsApp">
      <svg
        viewBox="0 0 380 86"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${heightClass} w-auto`}
      >
        <defs>
          <linearGradient id={`waBubble-${inverted ? 'inv' : 'std'}`} x1="8" y1="6" x2="74" y2="78" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#25D366" />
            <stop offset="55%" stopColor="#1DC05D" />
            <stop offset="100%" stopColor="#128C7E" />
          </linearGradient>
          <linearGradient id={`waText-${inverted ? 'inv' : 'std'}`} x1="92" y1="44" x2="295" y2="72" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={inverted ? '#4FF288' : '#25D366'} />
            <stop offset="100%" stopColor={waTextFill} />
          </linearGradient>
          <filter id={`waDrop-${inverted ? 'inv' : 'std'}`} x="-15%" y="-15%" width="140%" height="145%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#075E54" floodOpacity={inverted ? 0.5 : 0.28} />
          </filter>
        </defs>

        {/* Solid vibrant WhatsApp Green speech bubble (larger & unmistakable on any bg) */}
        <path
          d="M42 7C21.56 7 5 23.33 5 43.47c0 7 2.01 13.55 5.49 19.09L6 80l18.69-4.18A37.3 37.3 0 0 0 42 79.93c20.44 0 37-16.33 37-36.46C79 23.33 62.44 7 42 7Z"
          fill={`url(#waBubble-${inverted ? 'inv' : 'std'})`}
          filter={`url(#waDrop-${inverted ? 'inv' : 'std'})`}
        />

        {/* Subtle crisp rim for dark & light surface separation */}
        <path
          d="M42 10.2C23.33 10.2 8.2 25.09 8.2 43.47c0 6.53 1.91 12.62 5.23 17.76L10.1 74.9l14.43-3.23A34.1 34.1 0 0 0 42 76.73c18.67 0 33.8-14.89 33.8-33.26C75.8 25.09 60.67 10.2 42 10.2Z"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.32"
          strokeWidth="1.8"
        />

        {/* Bold pure white ECG heartbeat pulse line running inside the WhatsApp bubble */}
        <path
          d="M15 44H25.2L30.8 31L37.5 58.5L44.5 26.5L50.8 52L55.5 39.5L59.5 44H69"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Stylish integrated wordmark — single unified logo lockup */}
        <text
          x="93"
          y="40"
          fill={pulseTextFill}
          fontFamily="Manrope, Inter, system-ui, sans-serif"
          fontSize="35"
          fontWeight="800"
          letterSpacing="-1.2"
        >
          Pulse
        </text>

        {/* Decorative mini pulse accent line beside Pulse */}
        <path
          d="M192 31H205L209 22L214 39L219 19L223 34L227 31H242"
          fill="none"
          stroke={strokeAccent}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <text
          x="93"
          y="71"
          fill={`url(#waText-${inverted ? 'inv' : 'std'})`}
          fontFamily="Manrope, Inter, system-ui, sans-serif"
          fontSize="28"
          fontWeight="800"
          letterSpacing="-0.5"
        >
          WhatsApp
        </text>
      </svg>
    </div>
  );
}
