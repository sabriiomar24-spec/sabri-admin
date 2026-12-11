
"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const ADMIN_UID = "24d13186-c33e-416d-8e34-837705ac66a3";

const emptyForm = {
  name: "",
  country: "",
  category: "",
  logo: "",
  stream_url: "",
  user_agent: ""
};

export default function Home() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [channels, setChannels] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user || null);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setUser(session?.user || null);

        if (event === "PASSWORD_RECOVERY") {
          setRecoveryMode(true);
          setMessage("أدخل كلمة المرور الجديدة.");
        }
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (user?.id === ADMIN_UID && !recoveryMode) {
      loadChannels();
    }
  }, [user, recoveryMode]);

  async function login(e) {
    e.preventDefault();
    setBusy(true);
    setMessage("");

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) {
      setMessage("تعذر تسجيل الدخول: " + error.message);
    } else if (data.user.id !== ADMIN_UID) {
      await supabase.auth.signOut();
      setMessage("هذا الحساب ليس حساب المدير.");
    } else {
      setMessage("تم تسجيل الدخول بنجاح.");
    }

    setBusy(false);
  }

  async function changePassword(e) {
    e.preventDefault();

    if (newPassword.length < 6) {
      setMessage("يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setMessage("كلمتا المرور غير متطابقتين.");
      return;
    }

    setBusy(true);
    setMessage("");

    const { error } = await supabase.auth.updateUser({
      password: newPassword
    });

    if (error) {
      setMessage("تعذر تغيير كلمة المرور: " + error.message);
    } else {
      setRecoveryMode(false);
      setNewPassword("");
      setConfirmPassword("");
      setMessage("تم تغيير كلمة المرور بنجاح. يمكنك الآن استخدام كلمة المرور الجديدة.");
    }

    setBusy(false);
  }

  async function loadChannels() {
    setBusy(true);

    const { data, error } = await supabase
      .from("channels")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("خطأ في تحميل القنوات: " + error.message);
    } else {
      setChannels(data || []);
    }

    setBusy(false);
  }

  async function saveChannel(e) {
    e.preventDefault();

    if (user?.id !== ADMIN_UID) return;

    setBusy(true);
    setMessage("");

    const payload = {
      ...form,
      name: form.name.trim(),
      stream_url: form.stream_url.trim(),
      is_active: true
    };

    const result = editingId
      ? await supabase.from("channels").update(payload).eq("id", editingId)
      : await supabase.from("channels").insert([payload]);

    if (result.error) {
      setMessage("تعذر حفظ القناة: " + result.error.message);
    } else {
      setMessage(editingId ? "تم تعديل القناة." : "تمت إضافة القناة.");
      setForm(emptyForm);
      setEditingId(null);
      await loadChannels();
    }

    setBusy(false);
  }

  function editChannel(channel) {
    setForm({
      name: channel.name || "",
      country: channel.country || "",
      category: channel.category || "",
      logo: channel.logo || "",
      stream_url: channel.stream_url || "",
      user_agent: channel.user_agent || ""
    });

    setEditingId(channel.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteChannel(id) {
    if (user?.id !== ADMIN_UID) return;
    if (!window.confirm("هل تريد حذف هذه القناة؟")) return;

    setBusy(true);

    const { error } = await supabase
      .from("channels")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage("تعذر حذف القناة: " + error.message);
    } else {
      setMessage("تم حذف القناة.");
      await loadChannels();
    }

    setBusy(false);
  }

  async function logout() {
    await supabase.auth.signOut();
    setChannels([]);
    setMessage("");
  }

  if (loading) {
    return <main style={styles.page}>جارٍ التحميل...</main>;
  }

  if (recoveryMode) {
    return (
      <main style={styles.page}>
        <section style={styles.login}>
          <h1 style={styles.logo}>SABRI ADMIN</h1>
          <p>إعادة تعيين كلمة المرور</p>

          <form onSubmit={changePassword}>
            <input
              style={styles.input}
              type="password"
              placeholder="كلمة المرور الجديدة"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              required
              minLength={6}
            />

            <input
              style={styles.input}
              type="password"
              placeholder="تأكيد كلمة المرور الجديدة"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              required
              minLength={6}
            />

            <button style={styles.primary} disabled={busy}>
              {busy ? "جارٍ الحفظ..." : "حفظ كلمة المرور الجديدة"}
            </button>
          </form>

          <p>{message}</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <main style={styles.page}>
        <section style={styles.login}>
          <h1 style={styles.logo}>SABRI ADMIN</h1>
          <p>تسجيل دخول المدير</p>

          <form onSubmit={login}>
            <input
              style={styles.input}
              type="email"
              placeholder="البريد الإلكتروني"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />

            <input
              style={styles.input}
              type="password"
              placeholder="كلمة المرور"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />

            <button style={styles.primary} disabled={busy}>
              {busy ? "جارٍ الدخول..." : "تسجيل الدخول"}
            </button>
          </form>

          <p>{message}</p>
        </section>
      </main>
    );
  }

  if (user.id !== ADMIN_UID) {
    return (
      <main style={styles.page}>
        <h2>ليس لديك صلاحية الإدارة.</h2>
        <button style={styles.primary} onClick={logout}>
          تسجيل الخروج
        </button>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.logo}>SABRI ADMIN</h1>
          <p>لوحة إدارة القنوات</p>
        </div>

        <button style={styles.secondary} onClick={logout}>
          خروج
        </button>
      </header>

      <section style={styles.panel}>
        <h2>{editingId ? "تعديل قناة" : "إضافة قناة جديدة"}</h2>

        <form onSubmit={saveChannel}>
          <input
            style={styles.input}
            placeholder="اسم القناة"
            value={form.name}
            onChange={e => setForm({...form, name: e.target.value})}
            required
          />

          <input
            style={styles.input}
            placeholder="الدولة"
            value={form.country}
            onChange={e => setForm({...form, country: e.target.value})}
          />

          <input
            style={styles.input}
            placeholder="التصنيف"
            value={form.category}
            onChange={e => setForm({...form, category: e.target.value})}
          />

          <input
            style={styles.input}
            placeholder="رابط شعار القناة"
            value={form.logo}
            onChange={e => setForm({...form, logo: e.target.value})}
          />

          <input
            style={styles.input}
            placeholder="رابط البث HTTP أو HTTPS"
            value={form.stream_url}
            onChange={e => setForm({...form, stream_url: e.target.value})}
            required
          />

          <input
            style={styles.input}
            placeholder="User Agent (اختياري)"
            value={form.user_agent}
            onChange={e => setForm({...form, user_agent: e.target.value})}
          />

          <button style={styles.primary} disabled={busy}>
            {busy ? "جارٍ الحفظ..." : editingId ? "حفظ التعديلات" : "إضافة القناة"}
          </button>

          {editingId && (
            <button
              type="button"
              style={styles.secondary}
              onClick={() => {
                setForm(emptyForm);
                setEditingId(null);
              }}
            >
              إلغاء التعديل
            </button>
          )}
        </form>
      </section>

      <section style={styles.panel}>
        <div style={styles.header}>
          <h2>القنوات ({channels.length})</h2>
          <button style={styles.secondary} onClick={loadChannels}>
            تحديث
          </button>
        </div>

        {channels.length === 0 && <p>لا توجد قنوات مسجلة حالياً.</p>}

        {channels.map(channel => (
          <article key={channel.id} style={styles.channel}>
            <div>
              <strong>{channel.name}</strong>
              <p>{channel.country} · {channel.category}</p>
            </div>

            <div style={styles.actions}>
              <button
                style={styles.secondary}
                onClick={() => editChannel(channel)}
              >
                تعديل
              </button>

              <button
                style={styles.danger}
                onClick={() => deleteChannel(channel.id)}
              >
                حذف
              </button>
            </div>
          </article>
        ))}
      </section>

      <p style={{ color: "#38bdf8" }}>{message}</p>
    </main>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#0b1020",
    color: "white",
    padding: "22px",
    fontFamily: "Arial, sans-serif"
  },
  login: {
    maxWidth: "420px",
    margin: "70px auto",
    background: "#172033",
    padding: "25px",
    borderRadius: "14px"
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap"
  },
  logo: { color: "#38bdf8" },
  panel: {
    background: "#172033",
    padding: "20px",
    borderRadius: "14px",
    marginTop: "24px"
  },
  input: {
    display: "block",
    width: "100%",
    boxSizing: "border-box",
    padding: "13px",
    margin: "12px 0",
    borderRadius: "8px",
    border: "1px solid #334155",
    background: "#0b1020",
    color: "white"
  },
  primary: {
    background: "#0284c7",
    color: "white",
    border: 0,
    borderRadius: "8px",
    padding: "13px 18px",
    margin: "8px 4px 8px 0",
    cursor: "pointer"
  },
  secondary: {
    background: "#334155",
    color: "white",
    border: 0,
    borderRadius: "8px",
    padding: "10px 14px",
    cursor: "pointer"
  },
  danger: {
    background: "#b91c1c",
    color: "white",
    border: 0,
    borderRadius: "8px",
    padding: "10px 14px",
    cursor: "pointer"
  },
  channel: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
    borderBottom: "1px solid #334155",
    padding: "14px 0"
  },
  actions: { display: "flex", gap: "8px" }
};
