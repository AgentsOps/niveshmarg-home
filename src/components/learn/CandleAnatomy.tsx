import { TONES } from "@/components/learn/PatternDiagram";

const MONO = "'JetBrains Mono',ui-monospace,monospace";

type Part = { y: number; text: string; side: "left" | "right" };

function Candle({ x, up, parts, caption }: { x: number; up: boolean; parts: Part[]; caption: string }) {
  const color = up ? TONES.bull : TONES.bear;
  return (
    <g>
      <line x1={x} x2={x} y1={40} y2={250} stroke={color} strokeWidth={4} strokeLinecap="round" />
      <rect x={x - 26} y={85} width={52} height={110} rx={4} fill={color} />
      {parts.map((p) => {
        const right = p.side === "right";
        const x1 = right ? x + 32 : x - 32;
        const x2 = right ? x + 62 : x - 62;
        return (
          <g key={p.text}>
            <line x1={x1} x2={x2} y1={p.y} y2={p.y} stroke="#b9b8d3" strokeWidth={1.5} />
            <text
              x={right ? x2 + 6 : x2 - 6}
              y={p.y + 4.5}
              textAnchor={right ? "start" : "end"}
              fill="#16153b"
              style={{ font: `600 13px ${MONO}` }}
            >
              {p.text}
            </text>
          </g>
        );
      })}
      <text x={x} y={282} textAnchor="middle" fill={color} style={{ font: `600 13px ${MONO}` }}>
        {caption}
      </text>
    </g>
  );
}

/** A labelled green and red candle: open, high, low, close, body and wicks. */
export default function CandleAnatomy() {
  return (
    <svg
      viewBox="0 0 720 300"
      width="100%"
      role="img"
      aria-label="Two candles. On the green candle the open is at the bottom of the body and the close at the top; on the red candle the open is at the top and the close at the bottom. Thin wicks above and below the bodies reach the high and low."
      style={{ display: "block", height: "auto" }}
    >
      <Candle
        x={200}
        up
        caption="Green: close above open"
        parts={[
          { y: 40, text: "High", side: "right" },
          { y: 85, text: "Close", side: "right" },
          { y: 195, text: "Open", side: "right" },
          { y: 250, text: "Low", side: "right" },
          { y: 62, text: "Upper wick", side: "left" },
          { y: 140, text: "Body", side: "left" },
          { y: 222, text: "Lower wick", side: "left" },
        ]}
      />
      <Candle
        x={540}
        up={false}
        caption="Red: close below open"
        parts={[
          { y: 40, text: "High", side: "right" },
          { y: 85, text: "Open", side: "right" },
          { y: 195, text: "Close", side: "right" },
          { y: 250, text: "Low", side: "right" },
          { y: 62, text: "Upper wick", side: "left" },
          { y: 140, text: "Body", side: "left" },
          { y: 222, text: "Lower wick", side: "left" },
        ]}
      />
    </svg>
  );
}
