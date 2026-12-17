import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap" style={{ padding: "5rem 0", textAlign: "center" }}>
      <h1 className="display" style={{ fontSize: "2.4rem" }}>
        That page isn&apos;t here
      </h1>
      <p style={{ color: "var(--ink-2)" }}>It may have moved. Every tool is listed on the home page.</p>
      <p>
        <Link className="btn btn-primary" href="/">
          See all tools
        </Link>
      </p>
    </div>
  );
}
