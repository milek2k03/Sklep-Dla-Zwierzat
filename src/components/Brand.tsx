import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" className="signature">
      <svg aria-hidden="true" viewBox="0 0 64 64" width="52" height="52">
        <path
          fill="currentColor"
          d="M31 34C25 28 12 25 12 15 12 4 25 1 32 11 39 0 52 4 52 14 52 22 42 25 38 31 39 24 46 20 46 14 46 8 38 7 32 20 26 8 18 8 18 15 18 22 30 25 31 34Z"
        />
        <path
          fill="currentColor"
          d="M4 35Q3 33 6 33H58Q61 33 60 35C58 46 50 53 40 56L42 59Q43 61 40 61H24Q21 61 22 59L24 56C14 53 6 46 4 35Z"
        />
      </svg>
      <span>
        Szczypta Ciepła<span className="brand-dot">.</span>
      </span>
    </Link>
  );
}
