export function TutorialFigure({ step }: { step: number }) {
  return (
    <svg className="tt-figure" viewBox="0 0 260 144" aria-hidden="true" fill="none">
      <rect
        x="3"
        y="3"
        width="254"
        height="138"
        rx="20"
        fill="#72b67e"
        stroke="#25573b"
        strokeWidth="5"
      />
      {[44, 104, 164, 224].map((x) => (
        <path key={x} d={'M' + x + ' 7v130'} stroke="#327450" strokeWidth="26" opacity=".16" />
      ))}
      {step === 0 ? (
        <g>
          <path
            d="M58 104H206"
            stroke="#f0f5dc"
            strokeWidth="15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M64 49H191M177 37L191 49L177 61"
            stroke="#fff"
            strokeWidth="4"
            strokeDasharray="4 5"
          />
          <path d="M58 104H156" stroke="#105d47" strokeLinecap="round" strokeWidth="12" />
          <path d="M156 91v26" stroke="#f8bf48" strokeWidth="6" strokeLinecap="round" />
          <circle cx="207" cy="49" r="11" fill="#172e2b" stroke="white" strokeWidth="2" />
        </g>
      ) : step === 1 ? (
        <g>
          <rect
            x="67"
            y="18"
            width="108"
            height="16"
            fill="#d5ad7a"
            stroke="#705030"
            rx="4"
            strokeWidth="2"
          />
          <rect x="135" y="86" width="81" height="38" rx="10" fill="#e8c778" />
          <path d="M48 111L115 43L178 106" stroke="white" strokeDasharray="4 5" strokeWidth="4" />
        </g>
      ) : (
        <g>
          <circle cx="192" cy="80" r="14" fill="#182d2e" stroke="white" strokeWidth="3" />
          <path d="M192 80V22" stroke="white" strokeWidth="3" />
          <path d="M192 22L228 33L192 47Z" fill="#c7473e" stroke="white" strokeWidth="2" />
          <path d="M70 80H172" stroke="white" strokeWidth="4" strokeDasharray="4 5" />
        </g>
      )}
      <circle
        cx={[49, 48, 60][step]}
        cy={[49, 111, 80][step]}
        r="9"
        fill="white"
        stroke="#334933"
        strokeWidth="2"
      />
    </svg>
  );
}
