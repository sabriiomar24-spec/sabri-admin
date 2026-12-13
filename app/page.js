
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

const emptyMatchForm = {
  team1_name: "",
  team1_logo: "",
  team2_name: "",
  team2_logo: "",
  competition: "",
  match_date: "",
  match_time: "",
  channel_id: ""
};

function normalizeName(name) {
  return (name || "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();
}

function parseM3U(content) {
  const lines = content
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  const result = [];
  let current = null;

  for (const line of lines) {
    if (line.startsWith("#EXTINF:")) {
      const comma = line.indexOf(",");
      const info = comma >= 0 ? line.slice(0, comma) : line;
      const name = comma >= 0 ? line.slice(comma + 1).trim() : "";

      const getAttr = key => {
        const match = info.match(
          new RegExp(key + '="([^"]*)"', "i")
        );
        return match ? match[1].trim() : "";
      };

      current = {
        name,
        country: getAttr("tvg-country"),
        category: getAttr("group-title"),
        logo: getAttr("tvg-logo"),
        stream_url: "",
        user_agent: ""
      };
    } else if (
      current &&
      !line.startsWith("#") &&
      /^https?:\/\//i.test(line)
    ) {
      current.stream_url = line;

      if (current.name && current.stream_url) {
        result.push(current);
      }

      current = null;
    }
  }

  return result;
}

function getErrorDetails(error) {
  if (!error) return "خطأ غير معروف";

  return [
    error.message,
    error.code ? "Code: " + error.code : "",
    error.details ? "Details: " + error.details : "",
    error.hint ? "Hint: " + error.hint : ""
  ].filter(Boolean).join(" | ");
}

export default function Home() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [channels, setChannels] = useState([]);
  const [matches, setMatches] = useState([]);

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  const [matchForm, setMatchForm] = useState(emptyMatchForm);
  const [editingMatchId, setEditingMatchId] = useState(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [message, setMessage] = useState("");
  const [m3uUrl, setM3uUrl] = useState("");

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;

      if (error) {
        setMessage("تعذر التحقق من الجلسة: " + error.message);
      }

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

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (user?.id === ADMIN_UID && !recoveryMode) {
      loadChannels();
      loadMatches();
    }
  }, [user, recoveryMode]);

  async function login(e) {
    e.preventDefault();
    setBusy(true);
    setMessage("");

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });

      if (error) throw error;

      if (data.user.id !== ADMIN_UID) {
        await supabase.auth.signOut();
        setMessage("هذا الحساب ليس حساب المدير.");
      } else {
        setMessage("تم تسجيل الدخول بنجاح.");
      }
    } catch (error) {
      setMessage("تعذر تسجيل الدخول: " + error.message);
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e) {
    e.preventDefault();

    if (newPassword.length < 6) {
      setMessage("كلمة المرور يجب أن تتكون من 6 أحرف على الأقل.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setMessage("كلمتا المرور غير متطابقتين.");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) throw error;

      setRecoveryMode(false);
      setNewPassword("");
      setConfirmPassword("");
      setMessage("تم تغيير كلمة المرور بنجاح.");
    } catch (error) {
      setMessage("تعذر تغيير كلمة المرور: " + error.message);
    } finally {
      setBusy(false);
    }
  }

  async function loadChannels() {
    const { data, error } = await supabase
      .from("channels")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("خطأ في تحميل القنوات: " + error.message);
    } else {
      setChannels(data || []);
    }
  }

  async function loadMatches() {
    const { data, error } = await supabase
      .from("matches")
      .select("*")
      .order("match_date", { ascending: true })
      .order("match_time", { ascending: true });

    if (error) {
      setMessage("خطأ في تحميل المباريات: " + error.message);
    } else {
      setMatches(data || []);
    }
  }

  async function saveChannel(e) {
    e.preventDefault();

    if (user?.id !== ADMIN_UID) return;

    setBusy(true);
    setMessage("");

    try {
      const payload = {
        ...form,
        name: form.name.trim().replace(/\s+/g, " "),
        country: form.country.trim(),
        category: form.category.trim(),
        logo: form.logo.trim(),
        stream_url: form.stream_url.trim(),
        user_agent: form.user_agent.trim(),
        is_active: true
      };

      if (!payload.name || !payload.stream_url) {
        setMessage("اسم القناة ورابط البث مطلوبان.");
        return;
      }

      const { data: existing, error: searchError } = await supabase
        .from("channels")
        .select("id, name");

      if (searchError) throw searchError;

      const duplicate = (existing || []).find(channel =>
        normalizeName(channel.name) === normalizeName(payload.name) &&
        channel.id !== editingId
      );

      if (editingId && duplicate) {
        setMessage("هذا الاسم مستخدم في قناة أخرى.");
        return;
      }

      let result;

      if (duplicate) {
        result = await supabase
          .from("channels")
          .update({ stream_url: payload.stream_url })
          .eq("id", duplicate.id);
      } else if (editingId) {
        result = await supabase
          .from("channels")
          .update(payload)
          .eq("id", editingId);
      } else {
        result = await supabase
          .from("channels")
          .insert([payload]);
      }

      if (result.error) throw result.error;

      setMessage(
        duplicate
          ? "تم تحديث رابط البث مع الاحتفاظ بالشعار والبيانات القديمة."
          : editingId
            ? "تم تعديل القناة بنجاح."
            : "تمت إضافة القناة بنجاح."
      );

      setForm(emptyForm);
      setEditingId(null);
      await loadChannels();
    } catch (error) {
      setMessage("تعذر حفظ القناة: " + getErrorDetails(error));
    } finally {
      setBusy(false);
    }
  }

  async function importM3U(content) {
    if (user?.id !== ADMIN_UID) return;

    const parsed = parseM3U(content);

    if (parsed.length === 0) {
      setMessage("لم يتم العثور على قنوات صالحة في ملف M3U.");
      return;
    }

    setBusy(true);
    setMessage("جارٍ استيراد " + parsed.length + " قناة...");

    let added = 0;
    let replaced = 0;
    let failed = 0;

    try {
      const { data: existing, error } = await supabase
        .from("channels")
        .select("id, name");

      if (error) throw error;

      const channelMap = new Map();

      (existing || []).forEach(channel => {
        const key = normalizeName(channel.name);
        if (key && !channelMap.has(key)) {
          channelMap.set(key, channel.id);
        }
      });

      for (const channel of parsed) {
        const payload = {
          ...emptyForm,
          ...channel,
          name: channel.name.trim().replace(/\s+/g, " "),
          is_active: true
        };

        const key = normalizeName(payload.name);
        const existingId = channelMap.get(key);

        let result;

        if (existingId) {
          result = await supabase
            .from("channels")
            .update({ stream_url: payload.stream_url })
            .eq("id", existingId);

          if (!result.error) replaced++;
        } else {
          result = await supabase
            .from("channels")
            .insert([payload])
            .select("id")
            .single();

          if (!result.error) {
            added++;
            if (result.data?.id) {
              channelMap.set(key, result.data.id);
            }
          }
        }

        if (result.error) failed++;
      }

      await loadChannels();

      setMessage(
        "انتهى الاستيراد: تمت إضافة " + added +
        " قناة، وتحديث رابط " + replaced +
        " قناة مع الاحتفاظ بشعاراتها، وتعذر حفظ " + failed + " قناة."
      );
    } catch (error) {
      setMessage("فشل الاستيراد: " + getErrorDetails(error));
    } finally {
      setBusy(false);
    }
  }

  async function importM3UFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const content = await file.text();
      await importM3U(content);
    } catch (error) {
      setMessage("تعذر قراءة الملف: " + error.message);
    }

    e.target.value = "";
  }

  async function importM3UUrl(e) {
    e.preventDefault();

    if (!m3uUrl.trim()) {
      setMessage("أدخل رابط قائمة M3U.");
      return;
    }

    setBusy(true);
    setMessage("جارٍ تحميل القائمة...");

    try {
      const response = await fetch(m3uUrl.trim());

      if (!response.ok) {
        throw new Error("تعذر تحميل القائمة. رمز الاستجابة: " + response.status);
      }

      const content = await response.text();

      if (!content.includes("#EXTM3U") && !content.includes("#EXTINF")) {
        throw new Error("الرابط لا يحتوي على قائمة M3U صالحة.");
      }

      setBusy(false);
      await importM3U(content);
      setM3uUrl("");
    } catch (error) {
      setBusy(false);
      setMessage(
        "تعذر تحميل الرابط: " + error.message +
        ". قد يمنع الخادم الوصول من المتصفح (CORS). جرّب رفع ملف M3U."
      );
    }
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

    try {
      const { error } = await supabase
        .from("channels")
        .delete()
        .eq("id", id);

      if (error) throw error;

      setMessage("تم حذف القناة.");
      await loadChannels();
    } catch (error) {
      setMessage(
        error.code === "23503"
          ? "لا يمكن حذف هذه القناة لأنها مرتبطة بمباراة. احذف المباراة أو غيّر قناتها أولاً."
          : "تعذر حذف القناة: " + getErrorDetails(error)
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveMatch(e) {
    e.preventDefault();

    if (busy) return;

    setBusy(true);
    setMessage("جارٍ التحقق من حساب المدير...");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const currentUser = authData.user;

      if (!currentUser) {
        throw new Error("لا توجد جلسة تسجيل دخول فعالة.");
      }

      if (currentUser.id !== ADMIN_UID) {
        throw new Error(
          "معرّف الحساب الحالي لا يطابق معرّف المدير: " +
          currentUser.id
        );
      }

      if (channels.length === 0) {
        throw new Error("لا توجد قنوات لاختيارها.");
      }

      const channelId = Number(matchForm.channel_id);

      const selectedChannel = channels.find(
        channel => Number(channel.id) === channelId
      );

      if (!Number.isInteger(channelId) || !selectedChannel) {
        throw new Error("يرجى اختيار قناة ناقلة صحيحة.");
      }

      const payload = {
        team1_name: matchForm.team1_name.trim(),
        team1_logo: matchForm.team1_logo.trim() || null,
        team2_name: matchForm.team2_name.trim(),
        team2_logo: matchForm.team2_logo.trim() || null,
        competition: matchForm.competition.trim() || null,
        match_date: matchForm.match_date,
        match_time: matchForm.match_time,
        channel_id: channelId
      };

      if (
        !payload.team1_name ||
        !payload.team2_name ||
        !payload.match_date ||
        !payload.match_time
      ) {
        throw new Error("يرجى إكمال أسماء الفريقين والتاريخ والتوقيت.");
      }

      setMessage("جارٍ إرسال المباراة إلى قاعدة البيانات...");

      const wasEditing = Boolean(editingMatchId);

      let result;

      if (wasEditing) {
        result = await supabase
          .from("matches")
          .update(payload)
          .eq("id", editingMatchId)
          .select()
          .single();
      } else {
        result = await supabase
          .from("matches")
          .insert([payload])
          .select()
          .single();
      }

      if (result.error) {
        throw result.error;
      }

      if (!result.data) {
        throw new Error("لم يتم استلام بيانات المباراة بعد الحفظ.");
      }

      if (wasEditing) {
        setMatches(previous =>
          previous.map(match =>
            String(match.id) === String(result.data.id)
              ? result.data
              : match
          )
        );
      } else {
        setMatches(previous => [result.data, ...previous]);
      }

      setMatchForm(emptyMatchForm);
      setEditingMatchId(null);

      setMessage(
        wasEditing
          ? "تم تعديل المباراة بنجاح."
          : "تمت إضافة المباراة بنجاح."
      );

    } catch (error) {
      console.error("SABRI MATCH ERROR:", error);

      setMessage(
        "فشل حفظ المباراة: " + getErrorDetails(error)
      );

    } finally {
      setBusy(false);
    }
  }

  function editMatch(match) {
    setMatchForm({
      team1_name: match.team1_name || "",
      team1_logo: match.team1_logo || "",
      team2_name: match.team2_name || "",
      team2_logo: match.team2_logo || "",
      competition: match.competition || "",
      match_date: match.match_date || "",
      match_time: match.match_time
        ? match.match_time.slice(0, 5)
        : "",
      channel_id: String(match.channel_id || "")
    });

    setEditingMatchId(match.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteMatch(id) {
    if (user?.id !== ADMIN_UID) return;
    if (!window.confirm("هل تريد حذف هذه المباراة؟")) return;

    setBusy(true);

    try {
      const { error } = await supabase
        .from("matches")
        .delete()
        .eq("id", id);

      if (error) throw error;

      setMatches(previous =>
        previous.filter(match => String(match.id) !== String(id))
      );

      setMessage("تم حذف المباراة.");
    } catch (error) {
      setMessage("تعذر حذف المباراة: " + getErrorDetails(error));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    setChannels([]);
    setMatches([]);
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
              placeholder="تأكيد كلمة المرور"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              required
              minLength={6}
            />

            <button style={styles.primary} disabled={busy}>
              حفظ كلمة المرور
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
          <p>لوحة إدارة القنوات والمباريات</p>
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
        <h2>استيراد قوائم M3U</h2>

        <p style={styles.hint}>
          يمكنك رفع ملف M3U من هاتفك واستخراج القنوات تلقائياً.
          إذا كان اسم القناة موجوداً، سيتم تحديث رابط البث فقط
          مع الاحتفاظ بالشعار والبيانات القديمة.
        </p>

        <label style={styles.fileLabel}>
          اختيار ملف M3U
          <input
            type="file"
            accept=".m3u,.m3u8,.txt"
            onChange={importM3UFile}
            disabled={busy}
            style={{display: "block", marginTop: "12px"}}
          />
        </label>

        <div style={styles.divider}></div>

        <h3>استيراد بواسطة رابط</h3>

        <form onSubmit={importM3UUrl}>
          <input
            style={styles.input}
            type="url"
            placeholder="ضع رابط قائمة M3U هنا"
            value={m3uUrl}
            onChange={e => setM3uUrl(e.target.value)}
          />

          <button style={styles.primary} disabled={busy}>
            {busy ? "جارٍ الاستيراد..." : "استيراد من الرابط"}
          </button>
        </form>
      </section>

      <section style={styles.panel}>
        <h2>{editingMatchId ? "تعديل المباراة" : "إضافة مباراة جديدة"}</h2>

        <p style={styles.hint}>
          أدخل بيانات الفريقين، ثم اختر القناة الناقلة من القنوات الموجودة في SABRI TV.
        </p>

        <form onSubmit={saveMatch}>
          <h3>الفريق الأول</h3>

          <input
            style={styles.input}
            placeholder="اسم الفريق الأول"
            value={matchForm.team1_name}
            onChange={e => setMatchForm({
              ...matchForm,
              team1_name: e.target.value
            })}
            required
          />

          <input
            style={styles.input}
            placeholder="رابط شعار الفريق الأول"
            type="url"
            value={matchForm.team1_logo}
            onChange={e => setMatchForm({
              ...matchForm,
              team1_logo: e.target.value
            })}
          />

          <div style={styles.divider}></div>

          <h3>الفريق الثاني</h3>

          <input
            style={styles.input}
            placeholder="اسم الفريق الثاني"
            value={matchForm.team2_name}
            onChange={e => setMatchForm({
              ...matchForm,
              team2_name: e.target.value
            })}
            required
          />

          <input
            style={styles.input}
            placeholder="رابط شعار الفريق الثاني"
            type="url"
            value={matchForm.team2_logo}
            onChange={e => setMatchForm({
              ...matchForm,
              team2_logo: e.target.value
            })}
          />

          <div style={styles.divider}></div>

          <h3>معلومات المباراة</h3>

          <input
            style={styles.input}
            placeholder="اسم البطولة"
            value={matchForm.competition}
            onChange={e => setMatchForm({
              ...matchForm,
              competition: e.target.value
            })}
          />

          <label style={styles.fieldLabel}>تاريخ المباراة</label>
          <input
            style={styles.input}
            type="date"
            value={matchForm.match_date}
            onChange={e => setMatchForm({
              ...matchForm,
              match_date: e.target.value
            })}
            required
          />

          <label style={styles.fieldLabel}>توقيت المباراة</label>
          <input
            style={styles.input}
            type="time"
            value={matchForm.match_time}
            onChange={e => setMatchForm({
              ...matchForm,
              match_time: e.target.value
            })}
            required
          />

          <label style={styles.fieldLabel}>القناة الناقلة</label>

          <select
            style={styles.input}
            value={matchForm.channel_id}
            onChange={e => setMatchForm({
              ...matchForm,
              channel_id: e.target.value
            })}
            required
          >
            <option value="">اختر القناة الناقلة</option>

            {channels.map(channel => (
              <option key={channel.id} value={String(channel.id)}>
                {channel.name}
              </option>
            ))}
          </select>

          {channels.length === 0 && (
            <p style={styles.warning}>
              لا توجد قنوات حالياً. أضف قناة أولاً حتى تتمكن من ربط المباراة بها.
            </p>
          )}

          <button
            type="submit"
            style={styles.primary}
            disabled={busy || channels.length === 0}
          >
            {busy
              ? "جارٍ الحفظ..."
              : editingMatchId
                ? "حفظ تعديلات المباراة"
                : "إضافة المباراة"}
          </button>

          {editingMatchId && (
            <button
              type="button"
              style={styles.secondary}
              onClick={() => {
                setMatchForm(emptyMatchForm);
                setEditingMatchId(null);
              }}
            >
              إلغاء التعديل
            </button>
          )}
        </form>
      </section>

      <section style={styles.panel}>
        <div style={styles.header}>
          <h2>المباريات ({matches.length})</h2>

          <button
            style={styles.secondary}
            onClick={loadMatches}
            disabled={busy}
          >
            تحديث
          </button>
        </div>

        {matches.length === 0 && (
          <p>لا توجد مباريات مسجلة حالياً.</p>
        )}

        {matches.map(match => {
          const channel = channels.find(
            item => String(item.id) === String(match.channel_id)
          );

          return (
            <article key={match.id} style={styles.match}>
              <div style={styles.matchTeams}>
                {match.team1_logo && (
                  <img
                    src={match.team1_logo}
                    alt=""
                    style={styles.teamLogo}
                  />
                )}

                <strong>{match.team1_name}</strong>
                <span style={styles.vs}>VS</span>

                {match.team2_logo && (
                  <img
                    src={match.team2_logo}
                    alt=""
                    style={styles.teamLogo}
                  />
                )}

                <strong>{match.team2_name}</strong>
              </div>

              <p style={styles.matchDetails}>
                البطولة: {match.competition || "غير محددة"}
              </p>

              <p style={styles.matchDetails}>
                التاريخ: {match.match_date}
                {" · "}
                التوقيت: {match.match_time?.slice(0, 5)}
              </p>

              <p style={styles.matchDetails}>
                القناة الناقلة: {channel?.name || "القناة غير موجودة"}
              </p>

              <div style={styles.actions}>
                <button
                  style={styles.secondary}
                  onClick={() => editMatch(match)}
                  disabled={busy}
                >
                  تعديل
                </button>

                <button
                  style={styles.danger}
                  onClick={() => deleteMatch(match.id)}
                  disabled={busy}
                >
                  حذف
                </button>
              </div>
            </article>
          );
        })}
      </section>

      <section style={styles.panel}>
        <div style={styles.header}>
          <h2>القنوات ({channels.length})</h2>

          <button
            style={styles.secondary}
            onClick={loadChannels}
            disabled={busy}
          >
            تحديث
          </button>
        </div>

        {channels.length === 0 && (
          <p>لا توجد قنوات مسجلة حالياً.</p>
        )}

        {channels.map(channel => (
          <article key={channel.id} style={styles.channel}>
            <div style={styles.channelInfo}>
              {channel.logo && (
                <img
                  src={channel.logo}
                  alt=""
                  style={styles.channelLogo}
                  onError={e => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              )}

              <div>
                <strong>{channel.name}</strong>
                <p>
                  {channel.country || "غير محدد"} ·
                  {" "}{channel.category || "بدون تصنيف"}
                </p>
              </div>
            </div>

            <div style={styles.actions}>
              <button
                style={styles.secondary}
                onClick={() => editChannel(channel)}
                disabled={busy}
              >
                تعديل
              </button>

              <button
                style={styles.danger}
                onClick={() => deleteChannel(channel.id)}
                disabled={busy}
              >
                حذف
              </button>
            </div>
          </article>
        ))}
      </section>

      <p style={styles.message}>{message}</p>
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
  logo: {
    color: "#38bdf8"
  },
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
  fileLabel: {
    display: "block",
    background: "#0b1020",
    border: "1px solid #334155",
    borderRadius: "8px",
    padding: "15px",
    marginTop: "15px"
  },
  hint: {
    color: "#cbd5e1",
    lineHeight: "1.7"
  },
  divider: {
    borderTop: "1px solid #334155",
    margin: "22px 0"
  },
  fieldLabel: {
    display: "block",
    color: "#cbd5e1",
    marginTop: "14px"
  },
  warning: {
    color: "#fbbf24",
    lineHeight: "1.7"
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
  channelInfo: {
    display: "flex",
    alignItems: "center",
    gap: "12px"
  },
  channelLogo: {
    width: "45px",
    height: "45px",
    objectFit: "contain",
    borderRadius: "6px",
    background: "#0b1020"
  },
  actions: {
    display: "flex",
    gap: "8px",
    flexWrap: "wrap"
  },
  match: {
    borderBottom: "1px solid #334155",
    padding: "18px 0"
  },
  matchTeams: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    flexWrap: "wrap",
    marginBottom: "12px"
  },
  teamLogo: {
    width: "38px",
    height: "38px",
    objectFit: "contain",
    borderRadius: "6px",
    background: "#0b1020"
  },
  vs: {
    color: "#38bdf8",
    fontWeight: "bold",
    padding: "0 5px"
  },
  matchDetails: {
    color: "#cbd5e1",
    lineHeight: "1.5",
    margin: "6px 0"
  },
  message: {
    color: "#38bdf8",
    marginTop: "20px",
    lineHeight: "1.7",
    overflowWrap: "anywhere"
  }
};
