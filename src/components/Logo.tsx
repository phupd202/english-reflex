/**
 * Icon app (render bằng next/og → PNG).
 * Nền gradient tím → xanh ngọc, bong bóng chat trắng chứa "Aa", tia sét nhỏ = "phản xạ".
 * iOS tự bo góc icon, nên nền vẽ phủ kín hình vuông.
 */
export function Logo({ size, padded = false }: { size: number; padded?: boolean }) {
  // padded = vùng an toàn cho icon "maskable" của Android
  const s = padded ? size * 0.8 : size;
  const u = s / 100;
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(145deg, #6d5dfc 0%, #4f46e5 45%, #0ea5a4 100%)",
      }}
    >
      <div style={{ position: "relative", width: s, height: s, display: "flex" }}>
        {/* vầng sáng mềm phía trên */}
        <div
          style={{
            position: "absolute", left: -20 * u, top: -30 * u, width: 90 * u, height: 70 * u,
            borderRadius: 999, background: "rgba(255,255,255,0.14)",
          }}
        />
        {/* bong bóng chat */}
        <svg
          width={s} height={s} viewBox="0 0 100 100"
          style={{ position: "absolute", left: 0, top: 0 }}
        >
          <path
            d="M24 22 H76 A12 12 0 0 1 88 34 V60 A12 12 0 0 1 76 72 H46 L30 84 L33 72 H24 A12 12 0 0 1 12 60 V34 A12 12 0 0 1 24 22 Z"
            fill="#ffffff"
          />
          {/* tia sét */}
          <path d="M80 6 L68 26 H77 L71 42 L88 18 H78 L84 6 Z" fill="#fde047" stroke="#4f46e5" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
        <div
          style={{
            position: "absolute", left: 12 * u, top: 22 * u, width: 76 * u, height: 50 * u,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 34 * u, fontWeight: 800, color: "#4338ca", letterSpacing: -1.5 * u,
          }}
        >
          Aa
        </div>
      </div>
    </div>
  );
}
