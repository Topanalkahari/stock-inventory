import type { SVGProps } from "react";

export type IconName =
  | "ringkasan"
  | "produk"
  | "mutasi"
  | "laporan"
  | "kategori"
  | "tim"
  | "search"
  | "plus"
  | "chevronDown"
  | "chevronRight"
  | "chevronLeft"
  | "close"
  | "menu"
  | "logout"
  | "check"
  | "alert"
  | "info"
  | "arrowUpRight"
  | "edit"
  | "archive"
  | "restore"
  | "eye"
  | "eyeOff"
  | "lock"
  | "sort"
  | "spark"
  | "stockIn"
  | "stockOut"
  | "download"
  | "box";

interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
  size?: number;
}

const paths: Record<IconName, React.ReactNode> = {
  ringkasan: (
    <>
      <rect x="2.5" y="2.5" width="5" height="5" rx="1" />
      <rect x="10.5" y="2.5" width="5" height="5" rx="1" />
      <rect x="2.5" y="10.5" width="5" height="5" rx="1" />
      <rect x="10.5" y="10.5" width="5" height="5" rx="1" />
    </>
  ),
  produk: (
    <>
      <path d="m3 6 6-3 6 3v7l-6 3-6-3V6Z" />
      <path d="m3 6 6 3 6-3M9 9v7" />
    </>
  ),
  mutasi: (
    <>
      <path d="M2.8 6.3h10.4M10.7 3.8l2.5 2.5-2.5 2.5" />
      <path d="M15.2 11.7H4.8M7.3 9.2 4.8 11.7l2.5 2.5" />
    </>
  ),
  laporan: (
    <>
      <path d="M4 2.8h7l3 3v9.4H4V2.8Z" />
      <path d="M11 2.8v3h3" />
      <path d="M6.3 12.2V9.9M8.8 12.2V7.7M11.3 12.2v-1.7" />
    </>
  ),
  kategori: (
    <>
      <path d="M3.5 3.5h4.2v4.2H3.5zM10.3 3.5h4.2v4.2h-4.2zM3.5 10.3h4.2v4.2H3.5z" />
      <path d="M12.4 10.3v4.2M10.3 12.4h4.2" />
    </>
  ),
  tim: (
    <>
      <circle cx="7" cy="6" r="2.4" />
      <path d="M2.8 14.3c.3-2.1 1.8-3.5 4.2-3.5s3.9 1.4 4.2 3.5" />
      <path d="M11.2 4.2a2.1 2.1 0 0 1 0 3.9M12.2 10.9c1.7.4 2.8 1.6 3 3.4" />
    </>
  ),
  search: (
    <>
      <circle cx="8.3" cy="8.3" r="4.8" />
      <path d="m12 12 3 3" />
    </>
  ),
  plus: <path d="M9 3.5v11M3.5 9h11" />,
  chevronDown: <path d="m5 7 4 4 4-4" />,
  chevronRight: <path d="m7 4.5 4.5 4.5L7 13.5" />,
  chevronLeft: <path d="M11 4.5 6.5 9l4.5 4.5" />,
  close: <path d="m4 4 10 10M14 4 4 14" />,
  menu: <path d="M3.5 5h11M3.5 9h11M3.5 13h11" />,
  logout: (
    <>
      <path d="M7 3.5H4.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1H7" />
      <path d="M10 12.5 13.5 9 10 5.5M6 9h7.3" />
    </>
  ),
  check: <path d="m3.8 9.2 3.1 3.1 6.4-6.5" />,
  alert: (
    <>
      <path d="M9 2.8 16 15H2L9 2.8Z" />
      <path d="M9 6.5v4M9 13.1v.1" />
    </>
  ),
  info: (
    <>
      <circle cx="9" cy="9" r="6.3" />
      <path d="M9 8.1v4M9 5.8v.1" />
    </>
  ),
  arrowUpRight: <path d="M5 13 13 5M6.5 5H13v6.5" />,
  edit: (
    <>
      <path d="M10.7 3.2 14.8 7.3 7 15H3v-4l7.7-7.8Z" />
      <path d="m9.5 4.4 4.1 4.1" />
    </>
  ),
  archive: (
    <>
      <path d="M2.8 5.2h12.4v2.2H2.8zM3.8 7.4v6.4h10.4V7.4M7 10.2h4" />
    </>
  ),
  restore: (
    <>
      <path d="M3.3 8.2A6 6 0 1 1 4.6 13" />
      <path d="M3.2 3.7v4.8h4.7" />
    </>
  ),
  eye: (
    <>
      <path d="M2.2 9s2.5-4.2 6.8-4.2S15.8 9 15.8 9 13.3 13.2 9 13.2 2.2 9 2.2 9Z" />
      <circle cx="9" cy="9" r="1.9" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3.2 3.2l11.6 11.6" />
      <path d="M7.1 5.2c.6-.2 1.2-.3 1.9-.3 4.3 0 6.8 4.1 6.8 4.1a10 10 0 0 1-2.3 2.7M4.9 6.6A10.4 10.4 0 0 0 2.2 9s2.5 4.2 6.8 4.2c.9 0 1.6-.2 2.3-.4" />
    </>
  ),
  lock: (
    <>
      <rect x="3.4" y="7.6" width="11.2" height="7.2" rx="1.4" />
      <path d="M5.7 7.6V6a3.3 3.3 0 0 1 6.6 0v1.6M9 10.6v1.4" />
    </>
  ),
  sort: <path d="M5 3.5v11M2.5 12l2.5 2.5L7.5 12M12 14.5v-11M9.5 6l2.5-2.5L14.5 6" />,
  spark: (
    <>
      <path d="M9 2.5v3M9 12.5v3M2.5 9h3M12.5 9h3M4.4 4.4l2.1 2.1M11.5 11.5l2.1 2.1M13.6 4.4l-2.1 2.1M6.5 11.5l-2.1 2.1" />
    </>
  ),
  stockIn: (
    <>
      <path d="M9 2.6v6.8M6.1 6.5 9 9.4l2.9-2.9" />
      <path d="M3.4 12.1v2.1a1.2 1.2 0 0 0 1.2 1.2h8.8a1.2 1.2 0 0 0 1.2-1.2v-2.1" />
    </>
  ),
  stockOut: (
    <>
      <path d="M9 9.4V2.6M6.1 5.5 9 2.6l2.9 2.9" />
      <path d="M3.4 12.1v2.1a1.2 1.2 0 0 0 1.2 1.2h8.8a1.2 1.2 0 0 0 1.2-1.2v-2.1" />
    </>
  ),
  download: (
    <>
      <path d="M9 2.6v7.2M6.1 6.9 9 9.8l2.9-2.9" />
      <path d="M3.4 12.1v2.1a1.2 1.2 0 0 0 1.2 1.2h8.8a1.2 1.2 0 0 0 1.2-1.2v-2.1" />
    </>
  ),
  box: (
    <>
      <path d="M2.8 5.4 9 2.3l6.2 3.1v7.2L9 15.7l-6.2-3.1V5.4Z" />
      <path d="M2.8 5.4 9 8.5l6.2-3.1M9 8.5v7.2" />
    </>
  ),
};

export function Icon({ name, size = 16, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}

export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 7.2 12 3l8 4.2v9.4L12 21l-8-4.4V7.2Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="m4 7.2 8 4.3 8-4.3M12 11.5V21"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M8 5.1 16 9.4v4.4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity=".48"
      />
    </svg>
  );
}
