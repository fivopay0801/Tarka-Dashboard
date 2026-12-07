import Link from "next/link";

export function Header() {
  return (
    <header style={{ padding: "1rem 2rem", borderBottom: "1px solid #e5e7eb" }}>
      <nav style={{ display: "flex", gap: "1rem" }}>
        <Link href="/">Home</Link>
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/login">Login</Link>
      </nav>
    </header>
  );
}
