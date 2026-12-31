export function SmartCartLogo({size = 44}: {size?: number}) {
  const iconSize = Math.round(size * 0.6);
  return (
    <div
      className="rounded-2xl bg-primary flex items-center justify-center shadow-sm shrink-0"
      style={{width: size, height: size}}
    >
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M12 2C7.58 2 4 5.58 4 10C4 15.25 12 22 12 22C12 22 20 15.25 20 10C20 5.58 16.42 2 12 2Z"
          fill="#FFFFFF"
        />
        <circle cx="12" cy="9.5" r="4" fill="#F59E0B" />
        <path
          d="M12 5.5C13.2 4.2 14.8 4.2 15.5 5C14.5 5.8 13.1 6 12 5.5Z"
          fill="#16A34A"
        />
      </svg>
    </div>
  );
}
