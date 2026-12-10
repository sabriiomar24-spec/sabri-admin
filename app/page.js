
"use client";

import { useState } from "react";

export default function Home() {
  const [active, setActive] = useState("dashboard");

  return (
    <main style={{ minHeight: "100vh", background: "#0b1020", color: "white", padding: 20 }}>
      <h1 style={{ color: "#38bdf8" }}>SABRI ADMIN</h1>
      <p>لوحة التحكم الرئيسية</p>

      <nav style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button onClick={() => setActive("dashboard")}>الرئيسية</button>
        <button onClick={() => setActive("channels")}>القنوات</button>
        <button onClick={() => setActive("categories")}>التصنيفات</button>
        <button onClick={() => setActive("matches")}>المباريات</button>
      </nav>

      <section style={{ marginTop: 30, padding: 20, background: "#172033", borderRadius: 12 }}>
        {active === "dashboard" && <h2>مرحباً بك في SABRI Admin</h2>}
        {active === "channels" && <h2>إدارة القنوات</h2>}
        {active === "categories" && <h2>إدارة التصنيفات</h2>}
        {active === "matches" && <h2>جدول المباريات</h2>}
      </section>
    </main>
  );
}
