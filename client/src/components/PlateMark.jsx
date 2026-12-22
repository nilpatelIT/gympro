// Front view of a weight plate. Used as the logo (small) and the login artwork (large).
export default function PlateMark({ size = 28, engraved = false, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
      <circle cx="100" cy="100" r="98" fill="#0E2520" />
      <circle cx="100" cy="100" r="88" fill="none" stroke="#2C5B4F" strokeWidth="3" />
      <circle cx="100" cy="100" r="62" fill="#1B4238" stroke="#2C5B4F" strokeWidth="2" />
      <circle cx="100" cy="100" r="22" fill="#F2B134" />
      <circle cx="100" cy="100" r="9" fill="#0E2520" />
      {engraved && (
        <>
          <text x="100" y="52" textAnchor="middle" fontFamily="Barlow Condensed, Arial Narrow, sans-serif" fontWeight="700" fontSize="26" fill="#3E7A6B">
            20
          </text>
          <text x="100" y="172" textAnchor="middle" fontFamily="Barlow Condensed, Arial Narrow, sans-serif" fontWeight="700" fontSize="18" fill="#3E7A6B">
            KG
          </text>
        </>
      )}
    </svg>
  );
}
