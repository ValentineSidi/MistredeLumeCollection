import { useState, useEffect, useCallback, useRef } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { ShoppingBag, ShoppingCart, Phone, Menu, X, ArrowRight, ChevronRight, Trash2, Plus, Search, Check, Upload, User, Facebook, Instagram, LayoutGrid, Grid2x2, Grid3x3 } from "lucide-react";
import { projectId } from "../../utils/supabase/info";
import { supabase } from "../lib/supabase";
import { uploadToCloudinary } from "../lib/cloudinary";
import { toast, Toaster } from "sonner";

// ─── CONFIG ───────────────────────────────────────────────────────────────────
const BRAND = "#8B0000";
const PHONE = "+254 768 240 074";
const WA = "254768240074";
const API = `https://${projectId}.supabase.co/functions/v1/make-server-ba0a1e7c`;

// ─── TYPES ────────────────────────────────────────────────────────────────────
type Page = "home" | "collections" | "new-in" | "our-story" | "help" | "admin" | "privacy" | "returns" | "account" | "all-reviews";
interface Product {
  id: string; code: string; name: string; category: string;
  price: string; tag: string; description: string;
  frontImage: string; backImage: string;
  isSold: boolean; isNewIn: boolean; showInSlideshow: boolean; createdAt: string;
}
interface Announcement { id: string; title: string; body: string; createdAt: string; }
interface HeroPhoto { id: string; imageUrl: string; mediaType?: "image" | "video"; caption: string; order: number; createdAt: string; }
interface Review { id: string; name: string; text: string; rating: number; approved: boolean; createdAt: string; }
interface Order {
  id: string; productId: string; productCode: string; productName: string;
  productPrice: string; customerName: string; customerPhone: string;
  note: string; status: string; createdAt: string;
}
interface CartItem extends Product { cartKey: string; }

// No demo products. Real products come from your Supabase backend.
// Deploy the edge function first, then add products via Admin panel.
const DEMO: Product[] = [];

const TAG_STYLE: Record<string, { bg: string; color: string }> = {
  "New In": { bg: BRAND, color: "#fff" },
  "Bestseller": { bg: "#0A0A0A", color: "#fff" },
  "Limited": { bg: "#8B6000", color: "#fff" },
  "Sale": { bg: "#2e7d32", color: "#fff" },
};

// ─── API ──────────────────────────────────────────────────────────────────────
async function api<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { "Content-Type": "application/json" }, ...opts });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

// ─── HOOKS ────────────────────────────────────────────────────────────────────
function useScrollY() {
  const [y, setY] = useState(0);
  useEffect(() => {
    const fn = () => setY(window.scrollY);
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);
  return y;
}

function useProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiReady, setApiReady] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const data = await api<Product[]>("/products");
      setProducts(data);
      setApiReady(true);
    } catch {
      // Edge function not deployed yet — products stay empty until backend is live
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  return { products, loading, apiReady, refresh };
}

function useCategories() {
  const [categories, setCategories] = useState(["Hoodies", "Sweatpants", "Dresses"]);
  useEffect(() => { api<string[]>("/categories").then(setCategories).catch(() => {}); }, []);
  return { categories, setCategories };
}

// ─── AUTH ─────────────────────────────────────────────────────────────────────
interface AuthUser { id: string; email: string; name: string; phone: string; }

function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const map = (u: any): AuthUser | null => u ? ({
    id: u.id, email: u.email ?? "",
    name: u.user_metadata?.name ?? "", phone: u.user_metadata?.phone ?? "",
  }) : null;

  useEffect(() => {
    (supabase as any).auth.getSession().then(({ data: { session } }: any) => {
      setUser(map(session?.user ?? null));
      setAuthLoading(false);
    });
    const { data: { subscription } } = (supabase as any).auth.onAuthStateChange((_: any, session: any) => {
      setUser(map(session?.user ?? null));
    });
    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, name: string, phone: string) => {
    const { error } = await (supabase as any).auth.signUp({ email, password, options: { data: { name, phone } } });
    if (error) throw new Error(error.message);
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await (supabase as any).auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  };

  const signOut = async () => { await (supabase as any).auth.signOut(); };

  const getToken = async (): Promise<string | null> => {
    const { data: { session } } = await (supabase as any).auth.getSession();
    return session?.access_token ?? null;
  };

  return { user, authLoading, signUp, signIn, signOut, getToken };
}

// ─── AUTH MODAL ───────────────────────────────────────────────────────────────
function AuthModal({ onClose, auth }: { onClose: () => void; auth: ReturnType<typeof useAuth> }) {
  const [tab, setTab] = useState<"in" | "up">("in");
  const [form, setForm] = useState({ email: "", password: "", name: "", phone: "" });
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [err, setErr] = useState("");

  useEffect(() => { document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);

  const submit = async () => {
    setStatus("loading"); setErr("");
    try {
      if (tab === "in") {
        await auth.signIn(form.email, form.password);
        onClose();
      } else {
        if (!form.name.trim()) { setErr("Please enter your name."); setStatus("idle"); return; }
        await auth.signUp(form.email, form.password, form.name, form.phone);
        setStatus("done");
      }
    } catch (e: any) { setErr(e.message); setStatus("idle"); }
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 500, background: "rgba(0,0,0,0.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }} onClick={onClose}>
      <div style={{ background: "#fff", width: "100%", maxWidth: "420px", padding: "36px 32px" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "28px" }}>
          <h2 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 700, fontSize: "22px", color: "#0A0A0A", margin: 0, letterSpacing: "0.06em", textTransform: "uppercase" }}>
            {tab === "in" ? "Sign In" : "Create Account"}
          </h2>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#999" }}><X size={20} strokeWidth={1.8} /></button>
        </div>

        {/* Google sign-in */}
        <button
          onClick={() => {
            (supabase as any).auth.signInWithOAuth({
              provider: "google",
              options: { redirectTo: window.location.origin },
            });
          }}
          style={{
            width: "100%", padding: "12px 16px", marginBottom: "20px",
            display: "flex", alignItems: "center", justifyContent: "center", gap: "10px",
            border: "1px solid #D0D0D0", background: "#fff", cursor: "pointer",
            fontFamily: "'Inter', sans-serif", fontSize: "13px", fontWeight: 600, color: "#333",
          }}
        >
          <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20H24v8h11.3C33.6 33.1 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 8 2.9l5.7-5.7C34.1 6.5 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-4z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.1 18.9 12 24 12c3.1 0 5.8 1.1 8 2.9l5.7-5.7C34.1 6.5 29.3 4 24 4 16.3 4 9.7 8.4 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-1.9 13.5-5l-6.2-5.2C29.4 35.5 26.8 36 24 36c-5.3 0-9.7-3-11.3-7.3l-6.6 5.1C9.6 39.5 16.3 44 24 44z"/><path fill="#1976D2" d="M43.6 20H24v8h11.3c-.9 2.4-2.5 4.4-4.5 5.8l6.2 5.2C40.9 35.6 44 30.2 44 24c0-1.3-.1-2.7-.4-4z"/></svg>
          Continue with Google
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px" }}>
          <div style={{ flex: 1, height: "1px", background: "#E8E8E8" }} />
          <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "#bbb", letterSpacing: "0.1em" }}>OR</span>
          <div style={{ flex: 1, height: "1px", background: "#E8E8E8" }} />
        </div>

        <div style={{ display: "flex", borderBottom: "2px solid #E8E8E8", marginBottom: "24px" }}>
          {([["in", "Sign In"], ["up", "Create Account"]] as const).map(([id, label]) => (
            <button key={id} onClick={() => { setTab(id); setErr(""); setStatus("idle"); }} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", padding: "10px 20px", background: "none", border: "none", cursor: "pointer", color: tab === id ? BRAND : "#777", borderBottom: tab === id ? `2px solid ${BRAND}` : "2px solid transparent", marginBottom: "-2px", textTransform: "uppercase" }}>{label}</button>
          ))}
        </div>

        {status === "done" ? (
          <div style={{ background: "#F0FFF4", borderLeft: `3px solid #2e7d32`, padding: "16px 18px" }}>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#2e7d32", margin: 0, fontWeight: 600 }}>Account created. Check your email to confirm, then sign in.</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {tab === "up" && (
              <>
                <div>
                  <label style={lbl}>Full Name</label>
                  <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Your full name" style={field} />
                </div>
                <div>
                  <label style={lbl}>Phone (optional)</label>
                  <input value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} placeholder="+254..." style={field} />
                </div>
              </>
            )}
            <div>
              <label style={lbl}>Email</label>
              <input type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} placeholder="your@email.com" style={field} />
            </div>
            <div>
              <label style={lbl}>Password</label>
              <input type="password" value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} onKeyDown={e => e.key === "Enter" && submit()} placeholder="Min 6 characters" style={field} />
            </div>
            {err && <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#c00", margin: 0 }}>{err}</p>}
            <Btn onClick={submit} disabled={status === "loading"} style={{ width: "100%", justifyContent: "center", padding: "14px" }}>
              {status === "loading" ? "..." : tab === "in" ? "SIGN IN" : "CREATE ACCOUNT"}
            </Btn>
            {tab === "in" && (
              <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#999", margin: 0, textAlign: "center" }}>
                No account yet?{" "}
                <button onClick={() => setTab("up")} style={{ background: "none", border: "none", cursor: "pointer", color: BRAND, fontWeight: 700, fontFamily: "'Inter', sans-serif", fontSize: "12px", padding: 0 }}>Create one</button>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── SHARED COMPONENTS ────────────────────────────────────────────────────────
function Btn({ children, onClick, style, variant = "solid", disabled }: {
  children: React.ReactNode; onClick?: () => void; style?: React.CSSProperties;
  variant?: "solid" | "outline" | "ghost" | "green"; disabled?: boolean;
}) {
  const v: Record<string, React.CSSProperties> = {
    solid: { background: BRAND, color: "#fff", border: "none" },
    outline: { background: "transparent", color: "#0A0A0A", border: "1.5px solid #0A0A0A" },
    ghost: { background: "rgba(255,255,255,0.1)", color: "#fff", border: "1px solid rgba(255,255,255,0.25)" },
    green: { background: "#25D366", color: "#fff", border: "none" },
  };
  return (
    <button disabled={disabled} onClick={onClick} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", cursor: disabled ? "not-allowed" : "pointer", padding: "11px 22px", display: "inline-flex", alignItems: "center", gap: "6px", opacity: disabled ? 0.5 : 1, transition: "opacity 0.2s", ...v[variant], ...style }}
      onMouseEnter={e => { if (!disabled) e.currentTarget.style.opacity = "0.82"; }}
      onMouseLeave={e => { e.currentTarget.style.opacity = disabled ? "0.5" : "1"; }}
    >{children}</button>
  );
}

const field: React.CSSProperties = { fontFamily: "'Inter', sans-serif", fontSize: "13px", padding: "10px 14px", border: "1px solid #D0D0D0", outline: "none", width: "100%", color: "#0A0A0A", background: "#fff" };
const lbl: React.CSSProperties = { fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.16em", color: "#555", textTransform: "uppercase" as const, marginBottom: "6px", display: "block" };

function SectionLabel({ label }: { label: string }) {
  return <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.26em", color: BRAND, margin: "0 0 10px", textTransform: "uppercase" }}>{label}</p>;
}
function Heading({ children, light, style }: { children: React.ReactNode; light?: boolean; style?: React.CSSProperties }) {
  return <h2 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 700, fontSize: "clamp(28px, 4.5vw, 56px)", color: light ? "#fff" : "#0A0A0A", margin: "0 0 8px", letterSpacing: "0.04em", textTransform: "uppercase", lineHeight: 1, ...style }}>{children}</h2>;
}

// ─── HERO SLIDESHOW ───────────────────────────────────────────────────────────
function HeroSlideshow({ products, heroPhotos, setPage }: { products: Product[]; heroPhotos: HeroPhoto[]; setPage: (p: Page) => void }) {
  // Products marked for slideshow + custom uploaded hero photos
  const productSlides = products.filter(p => !p.isSold && p.frontImage && p.showInSlideshow);
  // Interleave: main hero first, then mix products and hero photos
  type Slide = { type: "hero" } | { type: "product"; data: Product } | { type: "photo"; data: HeroPhoto };
  const slides: Slide[] = [
    { type: "hero" },
    ...productSlides.map(p => ({ type: "product" as const, data: p })),
    ...heroPhotos.map(p => ({ type: "photo" as const, data: p })),
  ];
  const [idx, setIdx] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const dur = idx === 0 ? 7000 : 3000;
    timerRef.current = setTimeout(() => setIdx(i => (i + 1) % slides.length), dur);
    return () => clearTimeout(timerRef.current);
  }, [idx, slides.length]);

  const nav = (p: Page) => { setPage(p); window.scrollTo(0, 0); };
  const cur = slides[idx];

  return (
    <section style={{ position: "relative", width: "100%", minHeight: "92vh", display: "flex", flexDirection: "column", justifyContent: "center", overflow: "hidden" }}>
      {/* Background layers */}
      {slides.map((slide, i) => {
        const imgSrc = slide.type === "hero"
          ? "https://images.unsplash.com/photo-1770283554092-27e1b0b03f82?w=1600&h=1000&fit=crop&auto=format"
          : slide.type === "product" ? slide.data.frontImage
          : slide.data.imageUrl;
        const isVideo = slide.type === "photo" && slide.data.mediaType === "video";
        const isHero = slide.type === "hero";
        return (
          <div key={i} style={{ position: "absolute", inset: 0, transition: "opacity 1.2s ease", opacity: idx === i ? 1 : 0, pointerEvents: "none" }}>
            {isVideo ? (
  <video src={imgSrc} autoPlay muted loop playsInline style={{ width: "100%", height: "100%", objectFit: "cover", filter: "brightness(0.45)" }} />
) : (
  <img src={imgSrc} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: isHero ? "center top" : "center", filter: isHero ? "brightness(0.38)" : "brightness(0.45)" }} />
)}
            <div style={{ position: "absolute", inset: 0, background: isHero ? "linear-gradient(to right, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.3) 60%, rgba(0,0,0,0.6) 100%)" : "linear-gradient(to bottom, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0.75) 100%)" }} />
          </div>
        );
      })}

      {/* Main hero content */}
      <div style={{ position: "relative", zIndex: 1, maxWidth: "1320px", margin: "0 auto", padding: "80px 24px 40px", width: "100%", transition: "opacity 0.6s", opacity: idx === 0 ? 1 : 0, pointerEvents: idx === 0 ? "auto" : "none" }}>
        <div style={{ display: "inline-block", background: "rgba(139,0,0,0.9)", padding: "6px 14px", marginBottom: "28px" }}>
          <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 600, letterSpacing: "0.18em", color: "#fff", textTransform: "uppercase" }}>Welcome to MistredeLume</span>
        </div>
        <h1 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 700, fontSize: "clamp(16px, 3vw, 38px)", color: "#fff", margin: "0 0 20px", letterSpacing: "0.05em", maxWidth: "620px", lineHeight: 1.25, textTransform: "uppercase" }}>
          Street style that does not ask you to break the bank.
        </h1>
        <div style={{ marginBottom: "36px", lineHeight: 0.88 }}>
          {["Rare.", "Vibrant.", "Yours."].map((word, wi) => (
            <div key={word} style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 300, fontSize: "clamp(56px, 11vw, 140px)", letterSpacing: "-0.01em", color: wi === 1 ? BRAND : "#fff" }}>{word}</div>
          ))}
        </div>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", lineHeight: 1.75, color: "rgba(255,255,255,0.68)", maxWidth: "400px", margin: "0 0 36px" }}>
          Clothing made for you. Quality you can feel. Prices that make sense for where you are right now.
        </p>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
          <Btn onClick={() => nav("collections")} style={{ padding: "15px 36px", fontSize: "12px" }}>SHOP NOW <ArrowRight size={14} strokeWidth={2.5} /></Btn>
          {["Hoodies", "Sweatpants", "Dresses"].map(cat => (
            <button key={cat} onClick={() => nav("collections")} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 600, letterSpacing: "0.14em", background: "rgba(255,255,255,0.1)", color: "#fff", padding: "9px 16px", border: "1px solid rgba(255,255,255,0.2)", cursor: "pointer" }}>{cat}</button>
          ))}
        </div>
      </div>

      {/* Product / photo teaser overlay */}
      {cur.type !== "hero" && (
        <div style={{ position: "absolute", zIndex: 2, bottom: "80px", left: "50%", transform: "translateX(-50%)", textAlign: "center", transition: "opacity 0.6s", opacity: idx !== 0 ? 1 : 0, pointerEvents: idx !== 0 ? "auto" : "none", width: "90%", maxWidth: "600px" }}>
          {cur.type === "product" ? (
            <>
              <div style={{ display: "inline-block", background: "rgba(139,0,0,0.9)", padding: "4px 14px", marginBottom: "10px" }}>
                <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.2em", color: "#fff" }}>{cur.data.code}</span>
              </div>
              <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "clamp(20px, 3vw, 32px)", color: "#fff", margin: "0 0 4px", letterSpacing: "0.06em", textTransform: "uppercase" }}>{cur.data.name}</p>
              <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "20px", color: BRAND, margin: "0 0 16px" }}>{cur.data.price}</p>
              <Btn onClick={() => nav("collections")} style={{ fontSize: "11px" }}>SHOP NOW</Btn>
            </>
          ) : (
            cur.data.caption && (
              <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "clamp(16px, 2.5vw, 26px)", color: "#fff", margin: 0, letterSpacing: "0.06em", textShadow: "0 2px 12px rgba(0,0,0,0.7)" }}>{cur.data.caption}</p>
            )
          )}
        </div>
      )}

      {/* Dots */}
      <div style={{ position: "absolute", bottom: "28px", left: "50%", transform: "translateX(-50%)", zIndex: 2, display: "flex", gap: "8px" }}>
        {slides.map((_, i) => (
          <button key={i} onClick={() => setIdx(i)} style={{ width: i === idx ? "24px" : "8px", height: "8px", borderRadius: "4px", background: i === idx ? BRAND : "rgba(255,255,255,0.4)", border: "none", cursor: "pointer", padding: 0, transition: "all 0.3s" }} />
        ))}
      </div>

      {/* Stats bar — sits below the slides, no overlap */}
      <div style={{ position: "relative", zIndex: 2, borderTop: "1px solid rgba(255,255,255,0.1)", padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", background: "rgba(0,0,0,0.55)", backdropFilter: "blur(8px)" }}>
        {[{ val: "300+", label: "Pieces Available" }, { val: "Est. 2026", label: "Born in Kenya" }, { val: "Countrywide", label: "Delivery" }].map((s, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center" }}>
            <div style={{ padding: "0 28px", paddingLeft: i === 0 ? "16px" : "28px", display: "flex", alignItems: "baseline", gap: "8px" }}>
              <span style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "clamp(18px, 2.5vw, 28px)", color: "#fff" }}>{s.val}</span>
              <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", color: "rgba(255,255,255,0.5)", letterSpacing: "0.14em", textTransform: "uppercase" }}>{s.label}</span>
            </div>
            {i < 2 && <div style={{ width: "1px", height: "20px", background: "rgba(255,255,255,0.18)" }} />}
          </div>
        ))}
      </div>
    </section>
  );
}

// ─── SEARCH MODAL ─────────────────────────────────────────────────────────────
function SearchModal({ products, onClose, onView }: { products: Product[]; onClose: () => void; onView: (p: Product) => void }) {
  const [q, setQ] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);

  const results = q.trim() ? products.filter(p =>
    p.code.toLowerCase() === q.trim().toLowerCase() ||
    p.name.toLowerCase().includes(q.toLowerCase()) ||
    p.category.toLowerCase().includes(q.toLowerCase())
  ) : [];

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 400, background: "rgba(0,0,0,0.7)", display: "flex", flexDirection: "column", alignItems: "center", padding: "80px 16px 32px" }} onClick={onClose}>
      <div style={{ background: "#fff", width: "100%", maxWidth: "600px", overflow: "hidden" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", borderBottom: "2px solid #0A0A0A", padding: "0 16px" }}>
          <Search size={18} strokeWidth={1.8} style={{ color: "#999", flexShrink: 0 }} />
          <input ref={ref} value={q} onChange={e => setQ(e.target.value)} placeholder="Search by code (M1, M2...) or name..." style={{ flex: 1, border: "none", outline: "none", padding: "18px 14px", fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#0A0A0A", background: "transparent" }} />
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#999" }}><X size={18} /></button>
        </div>

        {q.trim() && results.length === 0 && (
          <div style={{ padding: "32px 20px", textAlign: "center" }}>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#999", margin: 0 }}>No results for "{q}". Try the product code like M1 or M3.</p>
          </div>
        )}

        {results.length > 0 && (
          <div style={{ maxHeight: "380px", overflowY: "auto" }}>
            {results.map(p => (
              <div key={p.id} onClick={() => { onView(p); onClose(); }} style={{ display: "flex", gap: "14px", alignItems: "center", padding: "14px 20px", borderBottom: "1px solid rgba(0,0,0,0.06)", cursor: "pointer" }}
                onMouseEnter={e => (e.currentTarget.style.background = "#F7F7F7")}
                onMouseLeave={e => (e.currentTarget.style.background = "#fff")}
              >
                <img src={p.frontImage} alt={p.name} style={{ width: "52px", height: "65px", objectFit: "cover", background: "#F2F2F2", flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "3px" }}>
                    <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, color: BRAND, letterSpacing: "0.14em" }}>{p.code}</span>
                    {p.isSold && <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "9px", fontWeight: 700, background: "#555", color: "#fff", padding: "2px 6px" }}>SOLD</span>}
                  </div>
                  <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "16px", color: "#0A0A0A", margin: "0 0 2px" }}>{p.name}</p>
                  <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#777", margin: 0 }}>{p.category} — {p.price}</p>
                </div>
                <ChevronRight size={16} strokeWidth={1.8} style={{ color: "#ccc" }} />
              </div>
            ))}
          </div>
        )}

        {!q.trim() && (
          <div style={{ padding: "24px 20px" }}>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#999", margin: "0 0 12px" }}>Saw something in our socials? Type it here.</p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {products.filter(p => !p.isSold).slice(0, 6).map(p => (
                <button key={p.id} onClick={() => setQ(p.code)} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, padding: "6px 12px", background: "#F2F2F2", border: "none", cursor: "pointer", color: "#0A0A0A", letterSpacing: "0.1em" }}>{p.code}</button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── NAVBAR ───────────────────────────────────────────────────────────────────
function Navbar({ cartCount, onCartClick, onSearchClick, onAuthClick, page, setPage, user, onSignOut }: {
  cartCount: number; onCartClick: () => void; onSearchClick: () => void;
  onAuthClick: () => void; page: Page; setPage: (p: Page) => void;
  user: AuthUser | null; onSignOut: () => void;
}) {
  const scrollY = useScrollY();
  const [menuOpen, setMenuOpen] = useState(false);
  const links: { label: string; page: Page }[] = [
    { label: "Collections", page: "collections" },
    { label: "New In", page: "new-in" },
    { label: "Our Story", page: "our-story" },
    { label: "Help", page: "help" },
  ];
 const nav = (p: Page) => { setPage(p); setMenuOpen(false); window.scrollTo(0, 0); };
  const profileLabel = user ? ((user.name || "").trim() || user.email || "").trim() : "";
  const profileInitial = (profileLabel || "U").charAt(0).toUpperCase();
  return (
    <nav style={{ position: "sticky", top: 0, zIndex: 100, background: "rgba(255,255,255,0.97)", backdropFilter: "blur(14px)", borderBottom: "1px solid rgba(0,0,0,0.08)", boxShadow: scrollY > 50 ? "0 2px 20px rgba(0,0,0,0.07)" : "none", transition: "box-shadow 0.3s" }}>
      <div style={{ maxWidth: "1320px", margin: "0 auto", padding: "0 24px", height: "64px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px" }}>
        <button onClick={() => nav("home")} style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "22px", letterSpacing: "0.1em", color: BRAND, background: "none", border: "none", cursor: "pointer", padding: 0, flex: "0 0 auto" }}>MistredeLume</button>

        <div className="nav-links" style={{ display: "flex", gap: "30px", alignItems: "center" }}>
          {links.map(l => (
            <button key={l.page} onClick={() => nav(l.page)} style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", fontWeight: 500, color: page === l.page ? BRAND : "#333", background: "none", border: "none", cursor: "pointer", padding: "0 0 2px", letterSpacing: "0.02em", borderBottom: page === l.page ? `2px solid ${BRAND}` : "2px solid transparent", transition: "color 0.2s" }}
              onMouseEnter={e => (e.currentTarget.style.color = BRAND)}
              onMouseLeave={e => { if (page !== l.page) e.currentTarget.style.color = "#333"; }}
            >{l.label}</button>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px", flex: "0 0 auto" }}>
          <span className="nav-phone" style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", fontWeight: 600, color: BRAND, display: "flex", alignItems: "center", gap: "6px" }}>
            <Phone size={13} strokeWidth={2} />{PHONE}
          </span>
          <button onClick={onSearchClick} style={{ background: "none", border: "none", cursor: "pointer", color: "#0A0A0A", padding: "4px", display: "flex" }} aria-label="Search"><Search size={19} strokeWidth={1.8} /></button>
          {/* Profile icon — always visible, opens auth or account */}
          <button
            onClick={user ? () => setPage("account" as Page) : onAuthClick}
            style={{ background: "none", border: "none", cursor: "pointer", padding: "4px", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}
            aria-label={user ? "My account" : "Sign in"}
            title={user ? `Signed in as ${user.name || user.email}` : "Sign in or create account"}
          >
            {user ? (
              <span style={{ width: "19px", height: "19px", borderRadius: "50%", background: BRAND, color: "#fff", fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }}>{profileInitial}</span>
            ) : (
              <User size={19} strokeWidth={1.8} style={{ color: "#0A0A0A" }} />
            )}
          </button>
          <button onClick={onCartClick} style={{ background: "none", border: "none", cursor: "pointer", color: "#0A0A0A", position: "relative", padding: "4px", display: "flex" }} aria-label="Cart">
            <ShoppingCart size={19} strokeWidth={1.8} />
            {cartCount > 0 && <span style={{ position: "absolute", top: "-2px", right: "-2px", width: "16px", height: "16px", background: BRAND, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter', sans-serif", fontSize: "9px", fontWeight: 700, color: "#fff" }}>{cartCount}</span>}
          </button>
          <button className="nav-hamburger" onClick={() => setMenuOpen(!menuOpen)} style={{ background: "none", border: "none", cursor: "pointer", color: "#0A0A0A", display: "none", padding: "4px" }}>
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div style={{ background: "#fff", borderTop: "1px solid rgba(0,0,0,0.07)", padding: "20px 24px 28px", display: "flex", flexDirection: "column", gap: "16px" }}>
          {links.map(l => (
            <button key={l.page} onClick={() => nav(l.page)} style={{ fontFamily: "'Inter', sans-serif", fontSize: "15px", fontWeight: 500, color: page === l.page ? BRAND : "#0A0A0A", background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left" }}>{l.label}</button>
          ))}
          <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", fontWeight: 600, color: BRAND, display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
            <Phone size={14} />{PHONE}
          </span>
        </div>
      )}
    </nav>
  );
}

// ─── ANNOUNCEMENT TICKER ─────────────────────────────────────────────────────
function AnnouncementTicker({ announcements }: { announcements: Announcement[] }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed || announcements.length === 0) return null;

  // Repeat items so scroll looks continuous
  const items = [...announcements, ...announcements, ...announcements];

  return (
    <div style={{ background: BRAND, overflow: "hidden", position: "relative", display: "flex", alignItems: "center" }}>
      <div style={{ flex: 1, overflow: "hidden", padding: "10px 0" }}>
        <div style={{
          display: "flex",
          whiteSpace: "nowrap",
          animation: `ticker ${Math.max(announcements.length * 10, 18)}s linear infinite`,
        }}>
          {items.map((a, i) => (
            <span key={i} style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: "12px",
              fontWeight: 600,
              letterSpacing: "0.08em",
              color: "#fff",
              padding: "0 48px",
              display: "inline-flex",
              alignItems: "center",
              gap: "12px",
            }}>
              <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "rgba(255,255,255,0.6)", display: "inline-block", flexShrink: 0 }} />
              {a.title}
              {a.body ? <span style={{ opacity: 0.75, fontWeight: 400 }}>— {a.body}</span> : null}
            </span>
          ))}
        </div>
      </div>
      <button
        onClick={() => setDismissed(true)}
        style={{ background: "none", border: "none", cursor: "pointer", color: "rgba(255,255,255,0.7)", padding: "10px 14px", flexShrink: 0, display: "flex", alignItems: "center" }}
        aria-label="Dismiss announcement"
      >
        <X size={14} strokeWidth={2} />
      </button>
      <style>{`
        @keyframes ticker {
          from { transform: translateX(0); }
          to { transform: translateX(-33.333%); }
        }
      `}</style>
    </div>
  );
}

// ─── MARQUEE ─────────────────────────────────────────────────────────────────
function Marquee() {
  const items = ["SWEATPANTS", "HOODIES", "DRESSES", "PAJAMAS", "MADE FOR YOU", "STUDENT BRAND", "PICK UP MTAANI", "RARE. VIBRANT. YOURS.", "SWEATPANTS", "HOODIES", "DRESSES", "MADE FOR YOU", "STUDENT BRAND", "PICK UP MTAANI", "RARE. VIBRANT. YOURS."];
  return (
    <div style={{ background: "#0A0A0A", overflow: "hidden", padding: "12px 0", borderBottom: `3px solid ${BRAND}` }}>
      <div style={{ display: "flex", animation: "marquee 28s linear infinite", whiteSpace: "nowrap" }}>
        {items.map((item, i) => (
          <span key={i} style={{ fontFamily: "'Oswald', sans-serif", fontSize: "13px", fontWeight: 500, letterSpacing: "0.22em", color: "rgba(255,255,255,0.72)", padding: "0 32px" }}>
            {item}<span style={{ color: BRAND, margin: "0 32px 0 0" }}> /</span>
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── PRODUCT CARD ─────────────────────────────────────────────────────────────
function ProductCard({ product, onView }: { product: Product; onView: () => void }) {
  const [hov, setHov] = useState(false);
  const tag = TAG_STYLE[product.tag] ?? { bg: "#333", color: "#fff" };

  return (
    <div style={{ background: "#fff", border: "1px solid rgba(0,0,0,0.07)", overflow: "hidden" }} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}>
      <div style={{ position: "relative", aspectRatio: "3/4", overflow: "hidden", background: "#F2F2F2", cursor: product.isSold ? "default" : "pointer" }} onClick={product.isSold ? undefined : onView}>
        <img src={product.frontImage} alt={`${product.name} front`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transition: "opacity 0.45s ease, transform 0.5s ease", opacity: hov && !product.isSold ? 0 : 1, transform: hov && !product.isSold ? "scale(1.05)" : "scale(1)" }} />
        {product.backImage && <img src={product.backImage} alt={`${product.name} back`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transition: "opacity 0.45s ease, transform 0.5s ease", opacity: hov && !product.isSold ? 1 : 0, transform: hov && !product.isSold ? "scale(1)" : "scale(1.05)" }} />}

        <div style={{ position: "absolute", top: "10px", left: "10px", display: "flex", gap: "6px" }}>
          <span style={{ background: product.isSold ? "#555" : tag.bg, color: "#fff", fontFamily: "'Inter', sans-serif", fontSize: "9px", fontWeight: 700, letterSpacing: "0.14em", padding: "3px 8px" }}>{product.isSold ? "SOLD" : product.tag}</span>
          <span style={{ background: "rgba(0,0,0,0.6)", color: "#fff", fontFamily: "'Inter', sans-serif", fontSize: "9px", fontWeight: 700, letterSpacing: "0.14em", padding: "3px 8px" }}>{product.code}</span>
        </div>

        {product.isSold && (
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.52)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 700, fontSize: "36px", color: "#fff", letterSpacing: "0.12em", border: "3px solid #fff", padding: "6px 18px", transform: "rotate(-8deg)", display: "block" }}>SOLD</span>
          </div>
        )}
        {!product.isSold && hov && (
          <>
            <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.32)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ background: "#fff", color: "#0A0A0A", fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", padding: "10px 22px" }}>QUICK VIEW</div>
            </div>
            {product.backImage && <div style={{ position: "absolute", bottom: "10px", left: "50%", transform: "translateX(-50%)", background: "rgba(0,0,0,0.72)", color: "#fff", fontFamily: "'Inter', sans-serif", fontSize: "9px", fontWeight: 600, letterSpacing: "0.14em", padding: "5px 12px", whiteSpace: "nowrap" }}>BACK VIEW</div>}
          </>
        )}
      </div>

      <div style={{ padding: "14px 14px 16px" }}>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "9px", fontWeight: 600, letterSpacing: "0.18em", color: "#999", margin: "0 0 3px", textTransform: "uppercase" }}>{product.category}</p>
        <h3 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "17px", color: product.isSold ? "#aaa" : "#0A0A0A", margin: "0 0 3px", letterSpacing: "0.04em" }}>{product.name}</h3>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "#888", margin: "0 0 10px", lineHeight: 1.5 }}>{product.description}</p>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "17px", color: product.isSold ? "#bbb" : BRAND, textDecoration: product.isSold ? "line-through" : "none" }}>{product.price}</span>
          {!product.isSold && <Btn onClick={onView} style={{ padding: "7px 14px", fontSize: "10px" }}>VIEW <ChevronRight size={11} /></Btn>}
        </div>
      </div>
    </div>
  );
}

// ─── PRODUCT MODAL ────────────────────────────────────────────────────────────
function ProductModal({ product, onClose, onAddToCart }: {
  product: Product | null; onClose: () => void; onAddToCart: (p: Product) => void;
}) {
  const [activeImg, setActiveImg] = useState<"front" | "back">("front");
  useEffect(() => { if (product) setActiveImg("front"); }, [product]);
  useEffect(() => {
    document.body.style.overflow = product ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [product]);

  if (!product) return null;

  const recordOrder = () => api("/orders", { method: "POST", body: JSON.stringify({ productId: product.id, productCode: product.code, productName: product.name, productPrice: product.price }) }).catch(() => {});
  const waMsg = encodeURIComponent(`Hi! I want to order ${product.code} - ${product.name} (${product.price})`);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(0,0,0,0.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }} onClick={onClose}>
      <div style={{ background: "#fff", maxWidth: "860px", width: "100%", display: "grid", gridTemplateColumns: "1fr 1fr", overflow: "hidden", maxHeight: "90svh", overflowY: "auto" }} onClick={e => e.stopPropagation()} className="modal-grid">
        <div style={{ background: "#F2F2F2", position: "relative" }}>
          <img src={activeImg === "front" ? product.frontImage : product.backImage} alt={product.name} style={{ width: "100%", aspectRatio: "3/4", objectFit: "cover", display: "block" }} />
          {product.backImage && (
            <div style={{ position: "absolute", bottom: "12px", left: "50%", transform: "translateX(-50%)", display: "flex", gap: "6px" }}>
              {(["front", "back"] as const).map(s => (
                <button key={s} onClick={() => setActiveImg(s)} style={{ fontFamily: "'Inter', sans-serif", fontSize: "9px", fontWeight: 700, letterSpacing: "0.14em", padding: "6px 14px", border: "none", cursor: "pointer", background: activeImg === s ? BRAND : "rgba(255,255,255,0.9)", color: activeImg === s ? "#fff" : "#333", textTransform: "uppercase" }}>{s}</button>
              ))}
            </div>
          )}
        </div>
        <div style={{ padding: "32px 28px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
              <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.18em", color: BRAND }}>{product.code}</span>
              <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#999" }}><X size={20} strokeWidth={1.8} /></button>
            </div>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.2em", color: "#999", margin: "0 0 6px", textTransform: "uppercase" }}>{product.category}</p>
            <h2 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "26px", color: "#0A0A0A", margin: "0 0 4px", letterSpacing: "0.04em", textTransform: "uppercase" }}>{product.name}</h2>
            <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "24px", color: BRAND, margin: "0 0 16px" }}>{product.price}</p>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", lineHeight: 1.75, color: "#555", margin: "0 0 20px" }}>{product.description}</p>
            <div style={{ background: "#F7F7F7", padding: "14px 16px", borderLeft: `3px solid ${BRAND}`, marginBottom: "20px" }}>
              <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", lineHeight: 1.65, color: "#444", margin: 0 }}>
                Call or WhatsApp <strong style={{ color: BRAND }}>{PHONE}</strong> to order. We deliver countrywide via Pick Up Mtaani.
              </p>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <Btn onClick={() => { onAddToCart(product); onClose(); toast.success(`${product.name} added to cart`); }} style={{ width: "100%", justifyContent: "center", padding: "15px" }}>ADD TO CART</Btn>
            <a href={`https://wa.me/${WA}?text=${waMsg}`} target="_blank" rel="noreferrer" onClick={recordOrder} style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", fontWeight: 700, letterSpacing: "0.14em", background: "#25D366", color: "#fff", padding: "15px", textDecoration: "none", display: "block", textAlign: "center" }}>ORDER VIA WHATSAPP</a>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── CART DRAWER ─────────────────────────────────────────────────────────────
function CartDrawer({ items, onClose, onRemove }: { items: CartItem[]; onClose: () => void; onRemove: (k: string) => void }) {
  useEffect(() => { document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);
  const recordOrders = () => items.forEach(i => api("/orders", { method: "POST", body: JSON.stringify({ productId: i.id, productCode: i.code, productName: i.name, productPrice: i.price }) }).catch(() => {}));
  const waMsg = encodeURIComponent(`Hi! I want to order from MistredeLume:\n${items.map(i => `- ${i.code} ${i.name} (${i.price})`).join("\n")}`);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 300, display: "flex", justifyContent: "flex-end" }} onClick={onClose}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
      <div style={{ position: "relative", background: "#fff", width: "100%", maxWidth: "400px", height: "100%", display: "flex", flexDirection: "column" }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: "20px 24px", borderBottom: "1px solid rgba(0,0,0,0.08)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "20px", color: "#0A0A0A", margin: 0, letterSpacing: "0.08em", textTransform: "uppercase" }}>Cart ({items.length})</h2>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#666" }}><X size={20} strokeWidth={1.8} /></button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 24px" }}>
          {items.length === 0 ? (
            <div style={{ textAlign: "center", padding: "60px 0" }}>
              <ShoppingCart size={40} strokeWidth={1.2} style={{ color: "#ccc", display: "block", margin: "0 auto 12px" }} />
              <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#999", margin: 0 }}>Your cart is empty.</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {items.map(item => (
                <div key={item.cartKey} style={{ display: "flex", gap: "14px", alignItems: "flex-start", paddingBottom: "16px", borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                  <img src={item.frontImage} alt={item.name} style={{ width: "72px", height: "90px", objectFit: "cover", background: "#F2F2F2", flexShrink: 0 }} />
                  <div style={{ flex: 1 }}>
                    <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "9px", fontWeight: 700, letterSpacing: "0.14em", color: BRAND, margin: "0 0 2px" }}>{item.code}</p>
                    <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "15px", color: "#0A0A0A", margin: "0 0 3px" }}>{item.name}</p>
                    <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "16px", color: BRAND, margin: 0 }}>{item.price}</p>
                  </div>
                  <button onClick={() => onRemove(item.cartKey)} style={{ background: "none", border: "none", cursor: "pointer", color: "#ccc", transition: "color 0.2s" }} onMouseEnter={e => (e.currentTarget.style.color = BRAND)} onMouseLeave={e => (e.currentTarget.style.color = "#ccc")}><Trash2 size={16} strokeWidth={1.8} /></button>
                </div>
              ))}
            </div>
          )}
        </div>
        {items.length > 0 && (
          <div style={{ padding: "20px 24px", borderTop: "1px solid rgba(0,0,0,0.08)" }}>
            <div style={{ background: "#F7F7F7", borderLeft: `3px solid ${BRAND}`, padding: "12px 14px", marginBottom: "14px" }}>
              <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", lineHeight: 1.6, color: "#555", margin: 0 }}>Tap below to send your cart to us on WhatsApp. We confirm and sort delivery.</p>
            </div>
            <a href={`https://wa.me/${WA}?text=${waMsg}`} target="_blank" rel="noreferrer" onClick={recordOrders} style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", fontWeight: 700, letterSpacing: "0.14em", background: "#25D366", color: "#fff", padding: "15px", textDecoration: "none", display: "block", textAlign: "center" }}>SEND ORDER VIA WHATSAPP</a>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── REVIEWS ─────────────────────────────────────────────────────────────────
function ReviewsSection({ reviews, user, getToken, onAuthClick, setPage }: {
  reviews: Review[]; user: AuthUser | null;
  getToken: () => Promise<string | null>; onAuthClick: () => void; setPage: (p: Page) => void;
}) {
  const [form, setForm] = useState({ text: "", rating: 5 });
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [err, setErr] = useState("");

  const submit = async () => {
    if (!form.text.trim() || !user) return;
    setStatus("loading"); setErr("");
    try {
      const token = await getToken();
      await api("/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(form),
      } as any);
      setStatus("done");
    } catch (e: any) { setErr(e.message); setStatus("error"); }
  };

  return (
    <div style={{ background: "#FAFAFA", padding: "80px 24px", borderTop: "1px solid rgba(0,0,0,0.06)" }}>
      <div style={{ maxWidth: "1320px", margin: "0 auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "64px", alignItems: "flex-start" }} className="delivery-grid">
          {/* Left: existing reviews */}
          <div>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "32px", flexWrap: "wrap", gap: "12px" }}>
              <div><SectionLabel label="What People Say" /><Heading style={{ marginBottom: 0 }}>Reviews</Heading></div>
              {reviews.length > 3 && (
                <button onClick={() => { setPage("all-reviews" as Page); window.scrollTo(0, 0); }} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.16em", color: BRAND, background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", borderBottom: `1px solid ${BRAND}`, paddingBottom: "2px" }}>VIEW ALL <ArrowRight size={11} /></button>
              )}
            </div>
            {reviews.length === 0 ? (
              <div style={{ padding: "40px 32px", border: "1px dashed #D8D8D8", textAlign: "center" }}>
                <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#bbb", margin: 0 }}>No reviews yet. Be the first one.</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                {reviews.slice(0, 6).map(r => (
                  <div key={r.id} style={{ background: "#fff", padding: "20px 22px", borderLeft: `3px solid ${BRAND}` }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px", flexWrap: "wrap" }}>
                      <span style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "15px", color: "#0A0A0A", letterSpacing: "0.04em" }}>{r.name}</span>
                      <span style={{ color: BRAND, fontSize: "13px", letterSpacing: "2px" }}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                      <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "#bbb", marginLeft: "auto" }}>{new Date(r.createdAt).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}</span>
                    </div>
                    <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", lineHeight: 1.75, color: "#555", margin: 0 }}>{r.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: submit a review */}
          <div>
            <SectionLabel label="Leave a Review" />
            <Heading style={{ marginBottom: "24px" }}>Share Your Experience</Heading>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#777", lineHeight: 1.7, margin: "0 0 24px" }}>
              Ordered from us? Tell others what you think. Reviews are approved before going live.
            </p>

            {status === "done" ? (
              <div style={{ background: "#F0FFF4", borderLeft: `3px solid #2e7d32`, padding: "16px 20px" }}>
                <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#2e7d32", margin: 0, fontWeight: 600 }}>Thank you. Your review is waiting for approval and will go live soon.</p>
              </div>
            ) : !user ? (
              <div style={{ background: "#F7F7F7", borderLeft: `3px solid ${BRAND}`, padding: "20px 22px" }}>
                <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#333", margin: "0 0 14px", lineHeight: 1.7 }}>
                  You need an account to leave a review. This keeps reviews real and tied to actual buyers.
                </p>
                <Btn onClick={onAuthClick}>SIGN IN OR CREATE ACCOUNT</Btn>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ background: "#FFF8F8", borderLeft: `3px solid #8B0000`, padding: "10px 14px" }}>
                  <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#333", margin: 0 }}>
                    Reviewing as <strong>{user.name || user.email}</strong>
                  </p>
                </div>
                <div>
                  <label style={lbl}>Rating</label>
                  <div style={{ display: "flex", gap: "6px" }}>
                    {[1,2,3,4,5].map(n => (
                      <button key={n} onClick={() => setForm(p => ({ ...p, rating: n }))} style={{ fontSize: "22px", background: "none", border: "none", cursor: "pointer", color: n <= form.rating ? BRAND : "#D0D0D0", padding: "2px" }}>★</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label style={lbl}>Your Review</label>
                  <textarea value={form.text} onChange={e => setForm(p => ({ ...p, text: e.target.value }))} placeholder="Tell us about your experience — the quality, the fit, the delivery..." style={{ ...field, minHeight: "100px", resize: "vertical" }} />
                </div>
                {err && <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#c00", margin: 0 }}>{err}</p>}
                <Btn onClick={submit} disabled={status === "loading" || !form.text.trim()}>
                  {status === "loading" ? "Submitting..." : "SUBMIT REVIEW"}
                </Btn>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
// ─── ALL REVIEWS PAGE ────────────────────────────────────────────────────────
function AllReviewsPage({ reviews }: { reviews: Review[] }) {
  return (
    <div style={{ padding: "60px 24px 80px", maxWidth: "900px", margin: "0 auto" }}>
      <SectionLabel label="What People Say" />
      <Heading style={{ marginBottom: "12px" }}>All Reviews</Heading>
      <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#666", margin: "0 0 40px", lineHeight: 1.6 }}>
        {reviews.length} {reviews.length === 1 ? "review" : "reviews"} from real customers.
      </p>
      {reviews.length === 0 ? (
        <div style={{ padding: "60px 32px", border: "1px dashed #D8D8D8", textAlign: "center" }}>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#bbb", margin: 0 }}>No reviews yet. Be the first one.</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {reviews.map(r => (
            <div key={r.id} style={{ background: "#fff", padding: "24px 26px", borderLeft: `3px solid ${BRAND}`, border: "1px solid rgba(0,0,0,0.06)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px", flexWrap: "wrap" }}>
                <span style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "16px", color: "#0A0A0A", letterSpacing: "0.04em" }}>{r.name}</span>
                <span style={{ color: BRAND, fontSize: "14px", letterSpacing: "2px" }}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "#bbb", marginLeft: "auto" }}>{new Date(r.createdAt).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}</span>
              </div>
              <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", lineHeight: 1.8, color: "#555", margin: 0 }}>{r.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
// ─── EMAIL SIGNUP ─────────────────────────────────────────────────────────────
function EmailSignup() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const submit = async () => {
    if (!email.includes("@")) return;
    setStatus("loading");
    try { await api("/subscribers", { method: "POST", body: JSON.stringify({ email }) }); setStatus("done"); }
    catch { setStatus("error"); }
  };
  return (
    <div style={{ background: "#0A0A0A", padding: "72px 24px" }}>
      <div style={{ maxWidth: "620px", margin: "0 auto", textAlign: "center" }}>
        <SectionLabel label="Stay In The Loop" />
        <Heading light style={{ marginBottom: "12px" }}>Be First To Know Every Drop</Heading>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", lineHeight: 1.75, color: "rgba(255,255,255,0.5)", margin: "0 0 28px" }}>New pieces drop without warning. Put your email in and be the first to know before it sells out.</p>
        {status === "done" ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", color: "#8B0000", fontFamily: "'Inter', sans-serif", fontSize: "14px", fontWeight: 600 }}>
            <Check size={18} strokeWidth={2.5} /> You are in. Watch your inbox.
          </div>
        ) : (
          <div style={{ display: "flex" }}>
            <input type="email" placeholder="your@email.com" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()} style={{ flex: 1, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)", borderRight: "none", outline: "none", padding: "14px 18px", fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#fff" }} />
            <Btn onClick={submit} disabled={status === "loading"} style={{ padding: "14px 24px" }}>{status === "loading" ? "..." : "JOIN"}</Btn>
          </div>
        )}
        {status === "error" && <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#f88", margin: "8px 0 0" }}>Could not save your email right now. The backend is not live yet. Once the Supabase edge function is deployed this will work.</p>}
      </div>
    </div>
  );
}
// ─── LATEST DROPS CAROUSEL (infinite loop) ─────────────────────────────────────
function LatestDropsCarousel({ products, onView }: { products: Product[]; onView: (p: Product) => void }) {
  const [paused, setPaused] = useState(false);
  if (products.length === 0) return null;

  // Duplicate the list so the loop feels seamless, no snap-back moment
  const loop = [...products, ...products];

  return (
    <div style={{ overflow: "hidden", position: "relative" }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="drops-track" style={{
        display: "flex", gap: "20px", width: "max-content",
        animation: `dropsScroll ${products.length * 4}s linear infinite`,
        animationPlayState: paused ? "paused" : "running",
      }}>
        {loop.map((p, i) => (
          <div key={`${p.id}-${i}`} className="drops-card" style={{ flex: "0 0 280px" }}>
            <ProductCard product={p} onView={() => onView(p)} />
          </div>
        ))}
      </div>

      <style>{`
        @keyframes dropsScroll {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        @media (max-width: 700px) {
          .drops-card { flex: 0 0 220px !important; }
        }
      `}</style>
    </div>
  );
}
// ─── HOME PAGE ────────────────────────────────────────────────────────────────
function HomePage({ products, heroPhotos, reviews, setPage, onView, user, getToken, onAuthClick }: {
  products: Product[]; heroPhotos: HeroPhoto[]; reviews: Review[];
  setPage: (p: Page) => void; onView: (p: Product) => void;
  user: AuthUser | null; getToken: () => Promise<string | null>; onAuthClick: () => void;
}) {
  const nav = (p: Page) => { setPage(p); window.scrollTo(0, 0); };
  const featured = products.filter(p => !p.isSold).slice(0, 16);

  return (
    <>
      <HeroSlideshow products={products} heroPhotos={heroPhotos} setPage={setPage} />
      <Marquee />

      <section style={{ padding: "80px 24px", maxWidth: "1320px", margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "36px", flexWrap: "wrap", gap: "16px" }}>
          <div><SectionLabel label="Featured" /><Heading>Latest Drops</Heading></div>
          <button onClick={() => nav("collections")} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.16em", color: BRAND, background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", borderBottom: `1px solid ${BRAND}`, paddingBottom: "2px" }}>VIEW ALL <ArrowRight size={11} /></button>
        </div>
        {featured.length > 0 ? (
          <LatestDropsCarousel products={featured} onView={onView} />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "20px" }} className="preview-grid">
            {[1, 2, 3].map(i => (
              <div key={i} style={{ aspectRatio: "3/4", background: "#F5F5F5", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "12px", border: "1px dashed #D8D8D8" }}>
                <div style={{ width: "48px", height: "48px", borderRadius: "50%", background: "#EBEBEB" }} />
                <p style={{ fontFamily: "'Oswald', sans-serif", fontSize: "14px", color: "#C0C0C0", letterSpacing: "0.12em", margin: 0, textTransform: "uppercase" }}>Coming Soon</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section style={{ background: "#0A0A0A", padding: "80px 24px", position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", top: "-80px", left: "-60px", width: "360px", height: "360px", background: "radial-gradient(ellipse, rgba(139,0,0,0.38) 0%, transparent 70%)", filter: "blur(40px)", pointerEvents: "none" }} />
        <div style={{ maxWidth: "1320px", margin: "0 auto", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "60px", alignItems: "center" }} className="delivery-grid">
          <div>
            <SectionLabel label="Getting Your Order" />
            <h2 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 700, fontSize: "clamp(36px, 6vw, 80px)", color: "#fff", margin: "0 0 20px", letterSpacing: "0.03em", textTransform: "uppercase", lineHeight: 0.95 }}>DELIVERY<br />MADE EASY</h2>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "15px", lineHeight: 1.78, color: "rgba(255,255,255,0.6)", margin: "0 0 30px", maxWidth: "400px" }}>Wherever you are in Kenya, your order gets to you. Browse the collection, pick what you want, and send it to us on WhatsApp.</p>
            <Btn onClick={() => { setPage("collections"); window.scrollTo(0, 0); }} style={{ fontSize: "12px", padding: "14px 28px" }}>
              SHOP NOW <ArrowRight size={14} strokeWidth={2.5} />
            </Btn>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {[{ title: "Pick Up Mtaani", desc: "Over 3,000 collection points across Kenya. You get an SMS when your package is ready. Pick up at any agent using the code sent to you." }, { title: "Countrywide Delivery", desc: "From Mombasa to Kisumu to Eldoret. Your order is packed carefully and gets to you." }].map(card => (
              <div key={card.title} style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)", padding: "22px 24px", borderLeft: `3px solid ${BRAND}` }}>
                <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "16px", color: "#fff", margin: "0 0 8px", letterSpacing: "0.06em", textTransform: "uppercase" }}>{card.title}</p>
                <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", lineHeight: 1.7, color: "rgba(255,255,255,0.52)", margin: 0 }}>{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ReviewsSection reviews={reviews} user={user} getToken={getToken} onAuthClick={onAuthClick} setPage={setPage} />
      <EmailSignup />

      <div style={{ background: BRAND, padding: "36px 24px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: "24px", textAlign: "center" }}>
        <div>
          <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "clamp(18px, 3vw, 26px)", color: "#fff", margin: "0 0 4px", letterSpacing: "0.06em", textTransform: "uppercase" }}>Got questions? We are one call away.</p>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "rgba(255,255,255,0.65)", margin: 0 }}>Monday to Saturday, 8AM to 9PM</p>
        </div>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center" }}>
          <a href={`https://wa.me/${WA}?text=Hi! I would like to order from MistredeLume`} target="_blank" rel="noreferrer" style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", fontWeight: 700, letterSpacing: "0.12em", background: "#25D366", color: "#fff", padding: "13px 28px", textDecoration: "none" }}>WHATSAPP US</a>
        </div>
      </div>
    </>
  );
}

// ─── COLLECTIONS PAGE ─────────────────────────────────────────────────────────
function CollectionsPage({ products, categories, onView }: { products: Product[]; categories: string[]; onView: (p: Product) => void }) {
  const [cat, setCat] = useState("All");
  const [density, setDensity] = useState<"large" | "standard" | "compact">("standard");
  const colWidths = { large: "minmax(320px, 1fr)", standard: "minmax(260px, 1fr)", compact: "minmax(180px, 1fr)" };

  const saleItems = products.filter(p => p.tag === "Sale" && !p.isSold);
  const nonSale = cat === "All" ? products.filter(p => p.tag !== "Sale") : products.filter(p => p.category === cat && p.tag !== "Sale");
  const available = nonSale.filter(p => !p.isSold);
  const sold = nonSale.filter(p => p.isSold);

  return (
    <div style={{ padding: "60px 24px 80px", maxWidth: "1320px", margin: "0 auto" }}>
      <SectionLabel label="MistredeLume" /><Heading>Collections</Heading>
      <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#666", margin: "0 0 32px", lineHeight: 1.6 }}>Everything we have got. Pick what speaks to you.</p>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "40px" }}>
  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
    {["All", ...categories].map(c => (
      <button key={c} onClick={() => setCat(c)} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", padding: "9px 20px", border: `1.5px solid ${cat === c ? BRAND : "#D0D0D0"}`, background: cat === c ? BRAND : "#fff", color: cat === c ? "#fff" : "#444", cursor: "pointer", transition: "all 0.2s", textTransform: "uppercase" }}>{c}</button>
    ))}
  </div>
        
  <div style={{ display: "flex", gap: "6px" }}>
    {([["large", Grid2x2], ["standard", LayoutGrid], ["compact", Grid3x3]] as const).map(([d, Icon]) => (
      <button key={d} onClick={() => setDensity(d)} title={d} style={{ background: density === d ? BRAND : "#F2F2F2", border: `1px solid ${density === d ? BRAND : "#D0D0D0"}`, cursor: "pointer", padding: "8px", display: "flex", color: density === d ? "#fff" : "#666" }}>
        <Icon size={16} strokeWidth={1.8} />
      </button>
    ))}
  </div>
</div>

      {available.length > 0 && <div className="product-grid" data-density={density} style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, ${colWidths[density]})`, gap: density === "compact" ? "12px" : "20px" }}>{available.map(p => <ProductCard key={p.id} product={p} onView={() => onView(p)} />)}</div>}
      {available.length === 0 && sold.length === 0 && saleItems.length === 0 && (
        <div style={{ textAlign: "center", padding: "80px 0" }}><p style={{ fontFamily: "'Inter', sans-serif", fontSize: "15px", color: "#999" }}>Nothing here yet. Check back soon.</p></div>
      )}

      {/* Sale section — pieces moved here from admin when you want to clear stock */}
      {saleItems.length > 0 && (
        <div style={{ paddingTop: "56px", marginTop: "56px", borderTop: `3px solid #2e7d32` }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px", marginBottom: "28px" }}>
            <div>
              <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.26em", color: "#2e7d32", margin: "0 0 6px", textTransform: "uppercase" }}>Reduced to Clear</p>
              <h2 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 700, fontSize: "clamp(24px, 3.5vw, 40px)", color: "#0A0A0A", margin: 0, letterSpacing: "0.04em", textTransform: "uppercase", lineHeight: 1 }}>Sale</h2>
            </div>
            <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, background: "#2e7d32", color: "#fff", padding: "5px 12px", letterSpacing: "0.12em" }}>LIMITED TIME</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, ${colWidths[density]})`, gap: density === "compact" ? "12px" : "20px" }}>
            {saleItems.map(p => <ProductCard key={p.id} product={p} onView={() => onView(p)} />)}
          </div>
        </div>
      )}
      {sold.length > 0 && (
        <div style={{ paddingTop: "48px", marginTop: "48px", borderTop: "1px solid rgba(0,0,0,0.08)" }}>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.22em", color: "#bbb", margin: "0 0 24px", textTransform: "uppercase" }}>Already Gone</p>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, ${colWidths[density]})`, gap: density === "compact" ? "12px" : "20px" }}>{sold.map(p => <ProductCard key={p.id} product={p} onView={() => {}} />)}</div>
        </div>
      )}
    </div>
  );
}

// ─── NEW IN PAGE ──────────────────────────────────────────────────────────────
function NewInPage({ products, announcements, onView }: { products: Product[]; announcements: Announcement[]; onView: (p: Product) => void }) {
  const newIn = products.filter(p => p.isNewIn && !p.isSold);
  return (
    <div style={{ padding: "60px 24px 80px", maxWidth: "1320px", margin: "0 auto" }}>
      <SectionLabel label="Fresh Drops" /><Heading>New In</Heading>
      <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#666", margin: "0 0 36px", lineHeight: 1.6 }}>The latest additions. Be quick before they go.</p>
      {announcements.length > 0 && (
        <div style={{ marginBottom: "40px", display: "flex", flexDirection: "column", gap: "12px" }}>
          {announcements.map(a => (
            <div key={a.id} style={{ background: "#FFF8F8", borderLeft: `3px solid ${BRAND}`, padding: "16px 20px" }}>
              <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "15px", color: BRAND, margin: "0 0 4px", letterSpacing: "0.06em", textTransform: "uppercase" }}>{a.title}</p>
              {a.body && <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#444", margin: 0, lineHeight: 1.65 }}>{a.body}</p>}
            </div>
          ))}
        </div>
      )}
      {newIn.length > 0 ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "20px" }}>{newIn.map(p => <ProductCard key={p.id} product={p} onView={() => onView(p)} />)}</div>
      ) : (
        <div style={{ textAlign: "center", padding: "80px 0" }}>
          <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "22px", color: "#ccc", margin: "0 0 8px", letterSpacing: "0.06em" }}>NOTHING NEW YET</p>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#999", margin: 0 }}>Sign up for drops below to be first when we post something.</p>
        </div>
      )}
    </div>
  );
}

// ─── OUR STORY PAGE ───────────────────────────────────────────────────────────
function OurStoryPage() {
  const foundationPillars = [
    {
      title: "The Environment",
      body: "We want to physically show up for the spaces we live in. Pick a place, get people together, clean it up. Not for clout. Just because it needs to be done and someone has to start. The foundation funds it. No speeches, no cameras required. Just the work.",
    },
    {
      title: "Mental Health",
      body: "Too many young people have been lost. People suffering quietly while life keeps moving around them. We are not therapists and we are not going to pretend we have all the answers. But we want to create spaces where the conversation is allowed. Where young people feel a little less alone. We believe showing up counts for something.",
    },
    {
      title: "The Society Around Us",
      body: "It is bigger than one cause. We want to keep showing up for the community, whatever it needs at the time. As the brand grows, so does the foundation's ability to respond. We are building this as we go, and we are being honest about that.",
    },
  ];

  return (
    <div>
      {/* Brand story split */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", minHeight: "620px" }} className="story-grid">
        {/* Left — camellia photo */}
        <div style={{ position: "relative", background: "#111", overflow: "hidden", minHeight: "500px" }}>
          <img
            src="https://images.unsplash.com/photo-1773898567897-b914fe7764a6?w=800&h=1000&fit=crop&auto=format"
            alt="The Middlemist Red camellia"
            style={{ width: "100%", height: "100%", objectFit: "cover", filter: "brightness(0.72) saturate(1.3)" }}
          />
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(0,0,0,0.88) 0%, transparent 50%)" }} />
          <div style={{ position: "absolute", bottom: "28px", left: "28px", right: "28px", borderLeft: `3px solid ${BRAND}`, paddingLeft: "16px" }}>
            <p style={{ fontFamily: "'Oswald', sans-serif", fontStyle: "italic", fontSize: "clamp(14px, 2vw, 20px)", color: "#fff", margin: "0 0 5px", letterSpacing: "0.06em" }}>Camellia middlemissii</p>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "8px", letterSpacing: "0.18em", color: "rgba(255,255,255,0.45)", margin: 0, textTransform: "uppercase" }}>Fewer than 3 known specimens anywhere on earth.</p>
          </div>
        </div>

        {/* Right — brand story */}
        <div style={{ padding: "72px 56px", background: "#FAFAFA", display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <SectionLabel label="Our Story" />
          <h1 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 700, fontSize: "clamp(26px, 3.5vw, 46px)", color: "#0A0A0A", margin: "0 0 28px", letterSpacing: "0.04em", textTransform: "uppercase", lineHeight: 1.05 }}>
            A student brand.<br />Built by a student.
          </h1>

          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13.5px", lineHeight: 1.85, color: "#555", margin: "0 0 20px" }}>
            MistredeLume started because the question kept coming up. Why is it so hard to find clothes that actually look good, feel like quality, and do not cost you three weeks of pocket money? As a student, waiting for someone else to solve that did not make sense anymore.
          </p>

          {/* Name breakdown */}
          <div style={{ borderLeft: `3px solid ${BRAND}`, paddingLeft: "20px", marginBottom: "20px" }}>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", fontWeight: 700, color: "#0A0A0A", margin: "0 0 8px", letterSpacing: "0.04em" }}>The name. Two parts.</p>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13.5px", lineHeight: 1.85, color: "#555", margin: "0 0 12px" }}>
              Mistrede comes from the Middlemist Red. A camellia so rare that fewer than three specimens exist anywhere on earth. We did not name the brand after it because our clothes are rare. We named it after the kind of person who wears them.
            </p>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13.5px", lineHeight: 1.85, color: "#555", margin: 0 }}>
              Lume comes from light. Luminous. That quiet glow a person carries when they actually care about the world around them. You have met someone like that. They are not the loudest in the room. They just have something about them. A presence. A warmth that stays after they leave.
            </p>
          </div>

          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13.5px", lineHeight: 1.85, color: "#555", margin: 0 }}>
            A MistredeLume person is rare and vibrant. Not because they are perfect, but because they think about more than just themselves. Clothes are the entry point. That culture is the actual point.
          </p>
        </div>
      </div>

      {/* Foundation section */}
      <div style={{ background: "#0A0A0A", padding: "80px 24px" }}>
        <div style={{ maxWidth: "960px", margin: "0 auto" }}>
          <SectionLabel label="Our Impact Goal" />
          <Heading light style={{ marginBottom: "16px" }}>The MistredeLume Foundation</Heading>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "15px", lineHeight: 1.85, color: "rgba(255,255,255,0.55)", margin: "0 0 52px", maxWidth: "640px" }}>
            We are not there fully yet. But we know what we want to build and we are being honest about where we are. Here is what the foundation is working toward.
          </p>

          {/* Three pillars */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "24px", marginBottom: "52px" }}>
            {foundationPillars.map((pillar, i) => (
              <div key={i} style={{ borderTop: `3px solid ${BRAND}`, paddingTop: "24px" }}>
                <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "16px", color: "#fff", margin: "0 0 14px", letterSpacing: "0.08em", textTransform: "uppercase" }}>{pillar.title}</p>
                <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13.5px", lineHeight: 1.85, color: "rgba(255,255,255,0.58)", margin: 0 }}>{pillar.body}</p>
              </div>
            ))}
          </div>

          {/* 3% commitment */}
          <div style={{ borderLeft: `3px solid ${BRAND}`, paddingLeft: "28px", marginBottom: "40px" }}>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "15px", lineHeight: 1.9, color: "rgba(255,255,255,0.7)", margin: 0 }}>
              3% of every sale goes into making this real. Not one day. Now, from the start, even when the numbers are small. As the brand grows the foundation grows with it. Every piece you buy is part of what we are building. You are not just buying a hoodie. You are buying into something that gives a damn.
            </p>
          </div>

          {/* Closing */}
          <div style={{ textAlign: "center", paddingTop: "24px", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
            <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 300, fontStyle: "italic", fontSize: "clamp(18px, 2.5vw, 28px)", color: "#fff", margin: "0 0 12px", letterSpacing: "0.04em" }}>
              To our beautiful people, with love from MistredeLume.
            </p>
            <div style={{ display: "flex", justifyContent: "center" }}>
              <div style={{ width: "40px", height: "2px", background: BRAND }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ACCOUNT PAGE ────────────────────────────────────────────────────────────
function AccountPage({ user, getToken, signOut, setPage }: {
  user: AuthUser; getToken: () => Promise<string | null>;
  signOut: () => void; setPage: (p: Page) => void;
}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const isRepeatBuyer = orders.filter(o => o.status === "fulfilled").length > 0;

  useEffect(() => {
    getToken().then(token => {
      if (!token) return;
      fetch(`${API}/my-orders`, { headers: { Authorization: `Bearer ${token}` } })
        .then(r => r.json()).then(setOrders).catch(() => {})
        .finally(() => setLoading(false));
    });
  }, []);

  return (
    <div style={{ padding: "60px 24px 80px", maxWidth: "860px", margin: "0 auto" }}>
      <SectionLabel label="My Account" />
      <Heading style={{ marginBottom: "8px" }}>Hello, {user.name || user.email.split("@")[0]}</Heading>
      <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#999", margin: "0 0 36px" }}>{user.email}</p>

      {isRepeatBuyer && (
        <div style={{ background: "#FFF8F0", borderLeft: `3px solid #E8A000`, padding: "16px 20px", marginBottom: "36px" }}>
          <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "14px", color: "#B07A00", margin: "0 0 4px", letterSpacing: "0.06em", textTransform: "uppercase" }}>Repeat Buyer Discount</p>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#555", margin: 0, lineHeight: 1.6 }}>
            You have ordered from us before. Mention this when you WhatsApp your next order and we will give you a discount. Thank you for coming back.
          </p>
        </div>
      )}

      <h2 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "18px", color: "#0A0A0A", margin: "0 0 20px", letterSpacing: "0.06em", textTransform: "uppercase", borderBottom: `2px solid ${BRAND}`, paddingBottom: "8px", display: "inline-block" }}>Order History</h2>

      {loading ? (
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#999" }}>Loading your orders...</p>
      ) : orders.length === 0 ? (
        <div style={{ padding: "40px 32px", border: "1px dashed #D8D8D8", textAlign: "center" }}>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#bbb", margin: "0 0 16px" }}>No orders yet. Start shopping.</p>
          <Btn onClick={() => setPage("collections")}>BROWSE COLLECTIONS</Btn>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {orders.map(o => (
            <div key={o.id} style={{ padding: "16px 20px", border: "1px solid rgba(0,0,0,0.08)", borderLeft: `3px solid ${o.status === "fulfilled" ? "#2e7d32" : o.status === "cancelled" ? "#c00" : BRAND}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "8px" }}>
                <div>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "4px" }}>
                    <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, color: BRAND, letterSpacing: "0.14em" }}>{o.productCode}</span>
                  </div>
                  <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "16px", color: "#0A0A0A", margin: "0 0 2px" }}>{o.productName}</p>
                  <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#777", margin: 0 }}>{o.productPrice} — {new Date(o.createdAt).toLocaleDateString("en-KE")}</p>
                </div>
                <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.12em", padding: "5px 10px", background: o.status === "fulfilled" ? "#E8F5E9" : o.status === "cancelled" ? "#FFF0F0" : "#FFF8F0", color: o.status === "fulfilled" ? "#2e7d32" : o.status === "cancelled" ? "#c00" : "#B07A00", textTransform: "uppercase" }}>
                  {o.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ marginTop: "48px", paddingTop: "24px", borderTop: "1px solid rgba(0,0,0,0.08)", display: "flex", gap: "12px" }}>
        <button onClick={signOut} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", background: "none", color: "#999", border: "1px solid #D0D0D0", padding: "10px 20px", cursor: "pointer" }}>SIGN OUT</button>
      </div>
    </div>
  );
}

// ─── HELP PAGE ────────────────────────────────────────────────────────────────
function HelpPage() {
  const sections = [
    { title: "How To Order via WhatsApp", items: ["Browse Collections and find what you want.", "Click on the item and tap ORDER VIA WHATSAPP.", "WhatsApp opens with your order pre-filled. Send it to us.", "We confirm and send you payment details.", "Once payment is confirmed, we dispatch your order.", "Pick Up Mtaani sends you an SMS when your package is at your nearest agent."] },
    { title: "Delivery Info", items: ["We use Pick Up Mtaani for all deliveries across Kenya.", "Pick Up Mtaani has over 3,000 collection points nationwide.", "A small fee is charged by Pick Up Mtaani. The amount depends on your location.", "You get an SMS or app notification when your order arrives.", "You collect using the code or ID sent to you."] },
    { title: "Returns Policy", items: ["We do not accept returns at this time.", "Please check product descriptions carefully before ordering.", "If you receive the wrong item, contact us immediately via WhatsApp or call.", "We handle genuine issues case by case."] },
    { title: "Contact Us", items: [`Call us: ${PHONE}`, `WhatsApp: ${PHONE} (we respond faster here)`, "Monday to Saturday, 8AM to 9PM."] },
  ];
  return (
    <div style={{ padding: "60px 24px 80px", maxWidth: "860px", margin: "0 auto" }}>
      <SectionLabel label="Support" /><Heading>Help</Heading>
      <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#666", margin: "0 0 48px", lineHeight: 1.6 }}>Everything you need to know about ordering, delivery, and getting in touch.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: "40px" }}>
        {sections.map(s => (
          <div key={s.title}>
            <h2 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "20px", color: "#0A0A0A", margin: "0 0 16px", letterSpacing: "0.06em", textTransform: "uppercase", borderBottom: `2px solid ${BRAND}`, paddingBottom: "8px", display: "inline-block" }}>{s.title}</h2>
            <ol style={{ margin: 0, padding: "0 0 0 18px", display: "flex", flexDirection: "column", gap: "10px" }}>{s.items.map((item, i) => <li key={i} style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", lineHeight: 1.75, color: "#444" }}>{item}</li>)}</ol>
          </div>
        ))}
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", paddingTop: "20px", borderTop: "1px solid rgba(0,0,0,0.08)" }}>
          <a href={`https://wa.me/${WA}?text=Hi! I need help from MistredeLume`} target="_blank" rel="noreferrer" style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", fontWeight: 700, letterSpacing: "0.12em", background: "#25D366", color: "#fff", padding: "13px 24px", textDecoration: "none" }}>WHATSAPP US</a>
        </div>
      </div>
    </div>
  );
}

// ─── PRIVACY POLICY PAGE ─────────────────────────────────────────────────────
function PrivacyPage() {
  const sections = [
    {
      title: "What We Collect",
      body: "When you create an account, we store your name, email address, and optionally your phone number. When you subscribe to drop notifications, we save your email. When you place an order, we record the product, price, and your account email so we can track fulfilment. That is all.",
    },
    {
      title: "Your Account",
      body: "You can sign in using Google or by creating an account with your email and password. Your account lets you view your order history, leave reviews, and get recognised as a returning buyer. We store your name and email. We do not store your Google password - Google handles that entirely on their side.",
    },
    {
      title: "Why We Collect It",
      body: "Your email is used to notify you when new products drop, and to match your orders to your account. Your name is shown on reviews you submit.",
    },
    {
      title: "Who Sees Your Data",
      body: "Only the MistredeLume team. We do not sell your data, share it with advertisers, or pass it to any third party outside what is needed to operate the store.",
    },
    {
      title: "Reviews",
      body: "When you submit a review, your display name (from your account) and your review text are stored. Reviews are approved before going public. If you want a review removed, contact us and we will delete it.",
    },
    {
      title: "Newsletter",
      body: "If you signed up for drop notifications, you will hear from us when new pieces are added. Every message includes an option to unsubscribe. You can also ask us directly via WhatsApp to remove you.",
    },
    {
      title: "Cookies and Tracking",
      body: "This website does not use advertising cookies or third-party analytics. We use a session cookie to keep you signed in. That is it.",
    },
    {
      title: "Your Rights",
      body: "You can ask us what data we hold about you, request that we delete your account and associated data, or opt out of any communication. Contact us on WhatsApp or call and we will handle it within 24 hours.",
    },
    {
      title: "Contact",
      body: `Questions about your data? Call or WhatsApp us on ${PHONE}. We give real answers.`,
    },
  ];
  return (
    <div style={{ padding: "60px 24px 80px", maxWidth: "760px", margin: "0 auto" }}>
      <SectionLabel label="Legal" /><Heading>Privacy Policy</Heading>
      <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#999", margin: "0 0 48px" }}>Last updated: June 2026</p>
      <div style={{ borderLeft: `3px solid ${BRAND}`, paddingLeft: "20px", marginBottom: "40px" }}>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "15px", lineHeight: 1.85, color: "#444", margin: 0 }}>We keep this simple. MistredeLume is a student-run brand and we only collect what we actually need to run the business.</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
        {sections.map(s => (
          <div key={s.title}>
            <h2 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "17px", color: "#0A0A0A", margin: "0 0 10px", letterSpacing: "0.06em", textTransform: "uppercase" }}>{s.title}</h2>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", lineHeight: 1.82, color: "#555", margin: 0 }}>{s.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── RETURNS POLICY PAGE ─────────────────────────────────────────────────────
function ReturnsPage() {
  return (
    <div style={{ padding: "60px 24px 80px", maxWidth: "760px", margin: "0 auto" }}>
      <SectionLabel label="Policy" /><Heading>Returns Policy</Heading>
      <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#999", margin: "0 0 48px" }}>Last updated: June 2026</p>
      <div style={{ borderLeft: `3px solid ${BRAND}`, paddingLeft: "24px", marginBottom: "40px" }}>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "15px", lineHeight: 1.85, color: "#444", margin: 0 }}>We do not accept returns or offer refunds as a standard policy.</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
        {[
          { title: "Before You Order", body: "Read the product description carefully. Check the price, category, and photos including the back view. If you have questions about sizing or the piece, WhatsApp us before ordering." },
          { title: "If Something Goes Wrong", body: "If you receive the wrong item, contact us immediately on WhatsApp. We will look into it and work with you. We are not going to ignore you." },
          { title: "What We Cannot Do", body: "We cannot accept returns for change of mind, wrong size chosen. Please order carefully." },
          { title: "How to Reach Us", body: `WhatsApp or call ${PHONE}. Monday to Saturday, 8AM to 9PM. Tell us within 24 hours of picking up your order.` },
        ].map(s => (
          <div key={s.title}>
            <h2 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "17px", color: "#0A0A0A", margin: "0 0 10px", letterSpacing: "0.06em", textTransform: "uppercase" }}>{s.title}</h2>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", lineHeight: 1.82, color: "#555", margin: 0 }}>{s.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
// ─── TERMS OF SERVICE PAGE ────────────────────────────────────────────────────
function TermsPage() {
  const sections = [
    {
      title: "Who We Are",
      body: "MistredeLume is a student run streetwear brand based in Kenya. By creating an account or placing an order with us, you are agreeing to these terms.",
    },
    {
      title: "Your Account",
      body: "You can sign in with Google or create an account using your email and password. You are responsible for keeping your login details safe. If you think someone else has access to your account, tell us right away on WhatsApp or by calling us.",
    },
    {
      title: "Orders",
      body: "All orders are placed and confirmed through WhatsApp or a phone call. Adding something to your cart or clicking order does not guarantee availability. We confirm stock and payment details directly with you before your order is final.",
    },
    {
      title: "Pricing",
      body: "Prices are listed in Kenyan Shillings and can change without notice. The price shown at the time you order is the price you pay, once confirmed with us.",
    },
    {
      title: "Delivery",
      body: "We use Pick Up Mtaani and countrywide delivery. Delivery times and fees depend on your location. See our Returns Policy page for what happens if something goes wrong with an order.",
    },
    {
      title: "Reviews",
      body: "If you leave a review, you are confirming it reflects your honest experience. We can remove any review that is false, abusive, or spam.",
    },
    {
      title: "What We Expect From You",
      body: "Do not use this site to do anything illegal, to harm the site, or to impersonate someone else. Do not try to access parts of the site that are not meant for you, including the admin area.",
    },
    {
      title: "Changes To These Terms",
      body: "We are a small, growing brand and these terms may be updated as we grow. If we make a real change, we will update the date below.",
    },
    {
      title: "Contact",
      body: `Questions about these terms? Call or WhatsApp us on ${PHONE}.`,
    },
  ];
  return (
    <div style={{ padding: "60px 24px 80px", maxWidth: "760px", margin: "0 auto" }}>
      <SectionLabel label="Legal" /><Heading>Terms of Service</Heading>
      <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#999", margin: "0 0 48px" }}>Last updated: July 2026</p>
      <div style={{ borderLeft: `3px solid ${BRAND}`, paddingLeft: "20px", marginBottom: "40px" }}>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "15px", lineHeight: 1.85, color: "#444", margin: 0 }}>We keep this simple too. Using this site or creating an account means you agree to the points below.</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
        {sections.map(s => (
          <div key={s.title}>
            <h2 style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "17px", color: "#0A0A0A", margin: "0 0 10px", letterSpacing: "0.06em", textTransform: "uppercase" }}>{s.title}</h2>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", lineHeight: 1.82, color: "#555", margin: 0 }}>{s.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
// ─── ADMIN PANEL ──────────────────────────────────────────────────────────────
function AdminPanel({ products, announcements, categories, refresh, authUser, getToken }: {
  products: Product[]; announcements: Announcement[]; categories: string[]; refresh: () => void;
  authUser: AuthUser | null; getToken: () => Promise<string | null>;
}) {
  const [pw, setPw] = useState("");
  const [authed, setAuthed] = useState(false);

  // Auto-authenticate if the signed-in user is in the admin_users table
  useEffect(() => {
    if (authed || !authUser) return;
    getToken().then(token => {
      if (!token) return;
      fetch(`${API}/admin/is-admin`, { headers: { Authorization: `Bearer ${token}` } })
        .then(r => r.json())
        .then(data => { if (data.isAdmin) setAuthed(true); })
        .catch(() => {});
    });
  }, [authUser]);
  const [tab, setTab] = useState<"products" | "add" | "categories" | "announcements" | "orders" | "hero-photos" | "reviews">("products");
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [form, setForm] = useState({ name: "", category: categories[0] ?? "Hoodies", price: "", tag: "New In", description: "", frontImage: "", backImage: "", isNewIn: true, showInSlideshow: false });
  const [uploadingFront, setUploadingFront] = useState(false);
  const [uploadingBack, setUploadingBack] = useState(false);
  const [localCats, setLocalCats] = useState(categories);
  const [newCat, setNewCat] = useState("");
  const [localHeroPhotos, setLocalHeroPhotos] = useState<HeroPhoto[]>([]);
  const [localReviews, setLocalReviews] = useState<Review[]>([]);
  const [heroPhotoUrl, setHeroPhotoUrl] = useState("");
  const [heroPhotoCaption, setHeroPhotoCaption] = useState("");
  const heroPhotoRef = useRef<HTMLInputElement>(null);
  const [annForm, setAnnForm] = useState({ title: "", body: "" });
  const frontRef = useRef<HTMLInputElement>(null);
  const backRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setLocalCats(categories); }, [categories]);

  // Verify password against the server — never checks the value client-side
  const tryPasswordLogin = async () => {
    if (!pw) return;
    try {
      // Try any admin-protected endpoint with the password — if it returns 200, password is correct
      await api("/categories", { method: "POST", body: JSON.stringify({ adminPassword: pw, name: "__probe__" }) });
      setAuthed(true);
    } catch (e: any) {
      if (e.message === "Already exists") {
        // "__probe__" already existed as a category — password was accepted
        setAuthed(true);
      } else if (e.message === "Unauthorized") {
        toast.error("Wrong password.");
      } else {
        // Edge function not deployed yet
        toast.error("Could not reach the backend. Make sure the edge function is deployed.");
      }
    }
  };

  const uploadImage = async (file: File, side: "front" | "back") => {
    if (side === "front") setUploadingFront(true); else setUploadingBack(true);
    try {
      const url = await uploadToCloudinary(file);
      setForm(prev => ({ ...prev, [side === "front" ? "frontImage" : "backImage"]: url }));
      toast.success(`${side} photo uploaded via Cloudinary`);
    } catch (e: any) { toast.error(e.message); }
    finally { if (side === "front") setUploadingFront(false); else setUploadingBack(false); }
  };

  const addProduct = async () => {
    if (!form.name || !form.price || !form.frontImage) { toast.error("Name, price and front image are required."); return; }
    setLoading(true);
    try {
      await api("/products", { method: "POST", body: JSON.stringify({ ...form, adminPassword: pw }) });
      setForm({ name: "", category: localCats[0] ?? "Hoodies", price: "", tag: "New In", description: "", frontImage: "", backImage: "", isNewIn: true, showInSlideshow: false });
      refresh(); setTab("products"); toast.success("Product added. Code assigned automatically.");
    } catch (e: any) { toast.error(e.message); } finally { setLoading(false); }
  };

  const toggleSold = async (product: Product) => {
    setLoading(true);
    try {
      await api(`/products/${product.id}`, { method: "PUT", body: JSON.stringify({ adminPassword: pw, isSold: !product.isSold }) });
      refresh(); toast.success(product.isSold ? "Marked as available" : "Marked as sold");
    } catch (e: any) { toast.error(e.message); } finally { setLoading(false); }
  };

  const deleteProduct = async (id: string) => {
    if (!confirm("Delete this product? This cannot be undone.")) return;
    setLoading(true);
    try {
      await api(`/products/${id}`, { method: "DELETE", body: JSON.stringify({ adminPassword: pw }) });
      refresh(); toast.success("Product deleted");
    } catch (e: any) { toast.error(e.message); } finally { setLoading(false); }
  };

  const addCategory = async () => {
    if (!newCat.trim()) return;
    try {
      const updated = await api<string[]>("/categories", { method: "POST", body: JSON.stringify({ adminPassword: pw, name: newCat.trim() }) });
      setLocalCats(updated); setNewCat(""); toast.success("Category added");
    } catch (e: any) { toast.error(e.message); }
  };

  const deleteCategory = async (name: string) => {
    try {
      const updated = await api<string[]>(`/categories/${encodeURIComponent(name)}`, { method: "DELETE", body: JSON.stringify({ adminPassword: pw }) });
      setLocalCats(updated); toast.success("Category removed");
    } catch (e: any) { toast.error(e.message); }
  };

  const addAnnouncement = async () => {
    if (!annForm.title) return;
    try { await api("/announcements", { method: "POST", body: JSON.stringify({ ...annForm, adminPassword: pw }) }); setAnnForm({ title: "", body: "" }); refresh(); toast.success("Announcement posted"); }
    catch (e: any) { toast.error(e.message); }
  };

  const deleteAnn = async (id: string) => {
    try { await api(`/announcements/${id}`, { method: "DELETE", body: JSON.stringify({ adminPassword: pw }) }); refresh(); toast.success("Removed"); }
    catch (e: any) { toast.error(e.message); }
  };

  const loadOrders = async () => {
    try { const data = await api<Order[]>(`/orders?pw=${pw}`); setOrders(data); }
    catch { toast.error("Could not load orders. Make sure edge function is deployed."); }
  };

  const loadHeroPhotos = async () => {
    try { const data = await api<HeroPhoto[]>("/hero-photos"); setLocalHeroPhotos(data); }
    catch { toast.error("Could not load hero photos."); }
  };

  const addHeroPhoto = async (imageUrl: string, mediaType: "image" | "video" = "image") => {
  if (!imageUrl) return;
  try {
    await api("/hero-photos", { method: "POST", body: JSON.stringify({ adminPassword: pw, imageUrl, mediaType, caption: heroPhotoCaption }) });
    setHeroPhotoUrl(""); setHeroPhotoCaption("");
    loadHeroPhotos(); refresh(); toast.success(mediaType === "video" ? "Video added to slideshow" : "Photo added to slideshow");
  } catch (e: any) { toast.error(e.message); }
};

  const uploadHeroPhoto = async (file: File) => {
  try {
    const mediaType = file.type.startsWith("video") ? "video" : "image";
    const url = await uploadToCloudinary(file, mediaType);
    addHeroPhoto(url, mediaType);
  } catch (e: any) { toast.error(e.message); }
};

  const deleteHeroPhoto = async (id: string) => {
    try {
      await api(`/hero-photos/${id}`, { method: "DELETE", body: JSON.stringify({ adminPassword: pw }) });
      loadHeroPhotos(); refresh(); toast.success("Photo removed");
    } catch (e: any) { toast.error(e.message); }
  };

  const loadReviews = async () => {
    try { const data = await api<Review[]>(`/reviews?admin=1&pw=${pw}`); setLocalReviews(data); }
    catch { toast.error("Could not load reviews."); }
  };

  const approveReview = async (id: string, approved: boolean) => {
    try {
      await api(`/reviews/${id}`, { method: "PUT", body: JSON.stringify({ adminPassword: pw, approved }) });
      loadReviews(); toast.success(approved ? "Review approved" : "Review hidden");
    } catch (e: any) { toast.error(e.message); }
  };

  const deleteReview = async (id: string) => {
    try {
      await api(`/reviews/${id}`, { method: "DELETE", body: JSON.stringify({ adminPassword: pw }) });
      loadReviews(); toast.success("Review deleted");
    } catch (e: any) { toast.error(e.message); }
  };

  const updateOrderStatus = async (id: string, status: string) => {
    try { await api(`/orders/${id}`, { method: "PUT", body: JSON.stringify({ adminPassword: pw, status }) }); loadOrders(); toast.success("Order updated"); }
    catch (e: any) { toast.error(e.message); }
  };

  const setupStorage = async () => {
    try { await api("/admin/setup", { method: "POST", body: JSON.stringify({ adminPassword: pw }) }); toast.success("Storage bucket ready. You can now upload photos."); }
    catch (e: any) { toast.error(e.message); }
  };

  if (!authed) {
    return (
      <div style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "60px 24px" }}>
        <div style={{ width: "100%", maxWidth: "380px" }}>
          <SectionLabel label="Admin" />
          <Heading style={{ marginBottom: "24px" }}>Sign In</Heading>
          <label style={lbl}>Password</label>
          <input type="password" value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => { if (e.key === "Enter") tryPasswordLogin(); }} placeholder="Admin password" style={{ ...field, marginBottom: "16px" }} />
          <Btn onClick={tryPasswordLogin} style={{ width: "100%", justifyContent: "center", padding: "14px" }}>SIGN IN</Btn>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "#bbb", marginTop: "14px", lineHeight: 1.6 }}>Karibu MistredeLume Admin.</p>
        </div>
      </div>
    );
  }

  const TABS = [
    { id: "products", label: "Products" },
    { id: "add", label: "Add New" },
    { id: "categories", label: "Categories" },
    { id: "announcements", label: "Announcements" },
    { id: "hero-photos", label: "Slideshow Photos" },
    { id: "reviews", label: "Reviews" },
    { id: "orders", label: "Orders" },
  ] as const;

  return (
    <div style={{ padding: "48px 24px 80px", maxWidth: "1100px", margin: "0 auto" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "32px", flexWrap: "wrap", gap: "16px" }}>
        <div><SectionLabel label="Admin" /><Heading>Dashboard</Heading></div>
        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <button onClick={setupStorage} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "#666", background: "none", border: "1px solid #D0D0D0", cursor: "pointer", padding: "7px 14px" }}>Setup Image Storage</button>
          <button onClick={() => { setAuthed(false); setPw(""); }} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "#999", background: "none", border: "none", cursor: "pointer" }}>Sign out</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: "0", borderBottom: "2px solid #E8E8E8", marginBottom: "36px", flexWrap: "wrap" }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => {
            setTab(t.id);
            if (t.id === "orders") loadOrders();
            if (t.id === "hero-photos") loadHeroPhotos();
            if (t.id === "reviews") loadReviews();
          }} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", padding: "12px 20px", background: "none", border: "none", cursor: "pointer", color: tab === t.id ? BRAND : "#777", borderBottom: tab === t.id ? `2px solid ${BRAND}` : "2px solid transparent", marginBottom: "-2px", textTransform: "uppercase" }}>{t.label}</button>
        ))}
      </div>

      {/* PRODUCTS */}
      {tab === "products" && (
        <div>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#999", marginBottom: "16px" }}>{products.filter(p => !p.isSold).length} available, {products.filter(p => p.isSold).length} sold</p>
          {products.length === 0 && <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#999" }}>No products yet. Go to Add New to upload your first piece.</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {products.map(p => (
              <div key={p.id} style={{ display: "flex", alignItems: "center", gap: "16px", padding: "14px 18px", border: "1px solid rgba(0,0,0,0.08)", background: p.isSold ? "#FFF8F8" : "#fff" }}>
                <img src={p.frontImage} alt={p.name} style={{ width: "52px", height: "65px", objectFit: "cover", background: "#F2F2F2", flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "2px" }}>
                    <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, color: BRAND, letterSpacing: "0.14em" }}>{p.code}</span>
                    <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", color: "#999" }}>{p.isSold ? "SOLD" : "Available"}</span>
                  </div>
                  <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "16px", color: "#0A0A0A", margin: "0 0 1px" }}>{p.name}</p>
                  <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "#999", margin: 0 }}>{p.category} — {p.price}</p>
                </div>
                <div style={{ display: "flex", gap: "8px", flexShrink: 0, flexWrap: "wrap" }}>
                  <button
                    onClick={async () => {
                      try {
                        await api(`/products/${p.id}`, { method: "PUT", body: JSON.stringify({ adminPassword: pw, showInSlideshow: !p.showInSlideshow }) });
                        refresh(); toast.success(p.showInSlideshow ? "Removed from slideshow" : "Added to slideshow");
                      } catch (e: any) { toast.error(e.message); }
                    }}
                    disabled={loading}
                    title="Toggle hero slideshow"
                    style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.08em", padding: "7px 12px", background: p.showInSlideshow ? "#EEF2FF" : "#F5F5F5", color: p.showInSlideshow ? "#3730a3" : "#888", border: `1px solid ${p.showInSlideshow ? "#3730a3" : "#D0D0D0"}`, cursor: "pointer", opacity: loading ? 0.5 : 1 }}>
                    {p.showInSlideshow ? "IN SLIDE" : "SLIDESHOW"}
                  </button>
                  {p.tag !== "Sale" && !p.isSold && (
                    <button
                      onClick={async () => {
                        const price = prompt(`New sale price for ${p.name} (current: ${p.price}):`, p.price);
                        if (!price) return;
                        try {
                          await api(`/products/${p.id}`, { method: "PUT", body: JSON.stringify({ adminPassword: pw, tag: "Sale", price }) });
                          refresh(); toast.success("Moved to Sale section");
                        } catch (e: any) { toast.error(e.message); }
                      }}
                      disabled={loading}
                      style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.08em", padding: "7px 12px", background: "#F0FFF4", color: "#2e7d32", border: "1px solid #2e7d32", cursor: "pointer", opacity: loading ? 0.5 : 1 }}>
                      MOVE TO SALE
                    </button>
                  )}
                  <button onClick={() => toggleSold(p)} disabled={loading} style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.1em", padding: "7px 14px", background: p.isSold ? "#E8F5E9" : "#FFF0F0", color: p.isSold ? "#2e7d32" : BRAND, border: `1px solid ${p.isSold ? "#2e7d32" : BRAND}`, cursor: "pointer", opacity: loading ? 0.5 : 1 }}>
                    {p.isSold ? "MARK AVAILABLE" : "MARK SOLD"}
                  </button>
                  <button onClick={() => deleteProduct(p.id)} disabled={loading} style={{ background: "none", border: "1px solid #E0E0E0", cursor: "pointer", padding: "7px 10px", color: "#ccc", transition: "color 0.2s", opacity: loading ? 0.5 : 1 }} onMouseEnter={e => (e.currentTarget.style.color = "#c00")} onMouseLeave={e => (e.currentTarget.style.color = "#ccc")}>
                    <Trash2 size={14} strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADD PRODUCT */}
      {tab === "add" && (
        <div style={{ maxWidth: "600px" }}>
          <div style={{ background: "#F7F7F7", borderLeft: `3px solid ${BRAND}`, padding: "14px 18px", marginBottom: "28px" }}>
            <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", lineHeight: 1.7, color: "#555", margin: 0 }}>After adding a product, it gets a code automatically starting from M1. Use that code when you post on TikTok or Instagram so people can find it by searching the code on the site.</p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            {[{ label: "Product Name", key: "name", placeholder: "e.g. Classic Street Hoodie" }, { label: "Price", key: "price", placeholder: "e.g. KES 2,800" }, { label: "Short Description", key: "description", placeholder: "One line about the piece" }].map(f => (
              <div key={f.key}>
                <label style={lbl}>{f.label}</label>
                <input value={(form as any)[f.key]} onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))} placeholder={f.placeholder} style={field} />
              </div>
            ))}

            {/* Front image */}
            <div>
              <label style={lbl}>Front Photo</label>
              <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <input value={form.frontImage} onChange={e => setForm(prev => ({ ...prev, frontImage: e.target.value }))} placeholder="Paste image URL, or upload a photo below" style={{ ...field, marginBottom: "8px" }} />
                  <input ref={frontRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) uploadImage(f, "front"); }} />
                  <button onClick={() => frontRef.current?.click()} disabled={uploadingFront} style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.14em", padding: "8px 14px", background: "#F2F2F2", border: "1px solid #D0D0D0", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", opacity: uploadingFront ? 0.5 : 1 }}>
                    <Upload size={12} /> {uploadingFront ? "Uploading..." : "Upload Photo"}
                  </button>
                </div>
                {form.frontImage && <img src={form.frontImage} alt="Front" style={{ width: "60px", height: "75px", objectFit: "cover", background: "#F2F2F2", flexShrink: 0 }} />}
              </div>
            </div>

            {/* Back image */}
            <div>
              <label style={lbl}>Back Photo (Recommended)</label>
              <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <input value={form.backImage} onChange={e => setForm(prev => ({ ...prev, backImage: e.target.value }))} placeholder="Paste image URL, or upload a photo below" style={{ ...field, marginBottom: "8px" }} />
                  <input ref={backRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) uploadImage(f, "back"); }} />
                  <button onClick={() => backRef.current?.click()} disabled={uploadingBack} style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.14em", padding: "8px 14px", background: "#F2F2F2", border: "1px solid #D0D0D0", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", opacity: uploadingBack ? 0.5 : 1 }}>
                    <Upload size={12} /> {uploadingBack ? "Uploading..." : "Upload Photo"}
                  </button>
                </div>
                {form.backImage && <img src={form.backImage} alt="Back" style={{ width: "60px", height: "75px", objectFit: "cover", background: "#F2F2F2", flexShrink: 0 }} />}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              <div>
                <label style={lbl}>Category</label>
                <select value={form.category} onChange={e => setForm(prev => ({ ...prev, category: e.target.value }))} style={field}>
                  {localCats.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label style={lbl}>Tag</label>
                <select value={form.tag} onChange={e => setForm(prev => ({ ...prev, tag: e.target.value }))} style={field}>
                  {["New In", "Bestseller", "Limited", "Sale"].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <input type="checkbox" id="isNewIn" checked={form.isNewIn} onChange={e => setForm(prev => ({ ...prev, isNewIn: e.target.checked }))} style={{ width: "16px", height: "16px", accentColor: BRAND }} />
              <label htmlFor="isNewIn" style={{ ...lbl, margin: 0 }}>Show on New In page</label>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <input type="checkbox" id="showInSlideshow" checked={form.showInSlideshow} onChange={e => setForm(prev => ({ ...prev, showInSlideshow: e.target.checked }))} style={{ width: "16px", height: "16px", accentColor: "#3730a3" }} />
              <label htmlFor="showInSlideshow" style={{ ...lbl, margin: 0 }}>Show in hero slideshow</label>
            </div>

            <Btn onClick={addProduct} disabled={loading} style={{ alignSelf: "flex-start", padding: "14px 32px" }}>
              <Plus size={14} /> {loading ? "Adding..." : "ADD PRODUCT"}
            </Btn>
          </div>
        </div>
      )}

      {/* CATEGORIES */}
      {tab === "categories" && (
        <div style={{ maxWidth: "480px" }}>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#666", marginBottom: "24px", lineHeight: 1.7 }}>Add or remove categories. These appear in the Collections filter. Default categories are Hoodies, Sweatpants, and Dresses. Add more whenever you expand.</p>
          <div style={{ display: "flex", gap: "10px", marginBottom: "24px" }}>
            <input value={newCat} onChange={e => setNewCat(e.target.value)} onKeyDown={e => e.key === "Enter" && addCategory()} placeholder="New category, e.g. Jackets" style={{ ...field, flex: 1 }} />
            <Btn onClick={addCategory}><Plus size={14} /> ADD</Btn>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {localCats.map(cat => (
              <div key={cat} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", border: "1px solid rgba(0,0,0,0.08)" }}>
                <span style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "15px", color: "#0A0A0A", letterSpacing: "0.04em" }}>{cat}</span>
                <button onClick={() => deleteCategory(cat)} style={{ background: "none", border: "none", cursor: "pointer", color: "#ccc" }} onMouseEnter={e => (e.currentTarget.style.color = "#c00")} onMouseLeave={e => (e.currentTarget.style.color = "#ccc")}><Trash2 size={14} strokeWidth={1.8} /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ANNOUNCEMENTS */}
      {tab === "announcements" && (
        <div>
          <div style={{ maxWidth: "520px", marginBottom: "32px" }}>
            <label style={lbl}>Title</label>
            <input value={annForm.title} onChange={e => setAnnForm(prev => ({ ...prev, title: e.target.value }))} placeholder="e.g. New hoodies just dropped!" style={{ ...field, marginBottom: "12px" }} />
            <label style={lbl}>Details (optional)</label>
            <textarea value={annForm.body} onChange={e => setAnnForm(prev => ({ ...prev, body: e.target.value }))} placeholder="More info about the drop..." style={{ ...field, minHeight: "80px", resize: "vertical" }} />
            <Btn onClick={addAnnouncement} style={{ marginTop: "14px" }}><Plus size={14} /> POST</Btn>
          </div>
          {announcements.length === 0 && <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#999" }}>No announcements yet.</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {announcements.map(a => (
              <div key={a.id} style={{ display: "flex", gap: "16px", alignItems: "flex-start", padding: "14px 18px", border: "1px solid rgba(0,0,0,0.08)", borderLeft: `3px solid ${BRAND}` }}>
                <div style={{ flex: 1 }}>
                  <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "15px", color: "#0A0A0A", margin: "0 0 2px" }}>{a.title}</p>
                  {a.body && <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#777", margin: 0 }}>{a.body}</p>}
                  <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", color: "#bbb", margin: "4px 0 0" }}>{new Date(a.createdAt).toLocaleDateString()}</p>
                </div>
                <button onClick={() => deleteAnn(a.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "#ccc" }} onMouseEnter={e => (e.currentTarget.style.color = "#c00")} onMouseLeave={e => (e.currentTarget.style.color = "#ccc")}><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ORDERS */}
      {tab === "orders" && (
        <div>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#666", marginBottom: "20px", lineHeight: 1.7 }}>Orders appear here when someone taps ORDER VIA WHATSAPP or sends their cart. Mark as fulfilled once dispatched. Mark as sold the product separately in the Products tab.</p>
          {orders.length === 0 && <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#999" }}>No orders yet.</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {orders.map(o => (
              <div key={o.id} style={{ padding: "16px 18px", border: "1px solid rgba(0,0,0,0.08)", display: "flex", gap: "20px", flexWrap: "wrap", alignItems: "center", borderLeft: `3px solid ${o.status === "fulfilled" ? "#2e7d32" : o.status === "cancelled" ? "#c00" : BRAND}` }}>
                <div style={{ flex: 1, minWidth: "180px" }}>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "4px" }}>
                    <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, color: BRAND, letterSpacing: "0.14em" }}>{o.productCode}</span>
                  </div>
                  <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 500, fontSize: "16px", color: "#0A0A0A", margin: "0 0 2px" }}>{o.productName}</p>
                  <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#777", margin: 0 }}>{o.productPrice} — {new Date(o.createdAt).toLocaleDateString("en-KE")}</p>
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.12em", padding: "5px 10px", background: o.status === "fulfilled" ? "#E8F5E9" : o.status === "cancelled" ? "#FFF0F0" : "#FFF8F0", color: o.status === "fulfilled" ? "#2e7d32" : o.status === "cancelled" ? "#c00" : "#B07A00", textTransform: "uppercase" }}>{o.status}</span>
                  {o.status === "pending" && (
                    <>
                      <button onClick={() => updateOrderStatus(o.id, "fulfilled")} style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, padding: "6px 12px", background: "#E8F5E9", color: "#2e7d32", border: "1px solid #2e7d32", cursor: "pointer" }}>MARK FULFILLED</button>
                      <button onClick={() => updateOrderStatus(o.id, "cancelled")} style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, padding: "6px 12px", background: "#FFF0F0", color: "#c00", border: "1px solid #c00", cursor: "pointer" }}>CANCEL</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* HERO PHOTOS */}
      {tab === "hero-photos" && (
        <div>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#666", marginBottom: "24px", lineHeight: 1.7 }}>
            Upload any photos you want to appear in the home page slideshow - group photos, children home visits, behind the scenes. They rotate alongside product teasers.
          </p>
          <div style={{ maxWidth: "520px", marginBottom: "32px" }}>
            <label style={lbl}>Upload a Photo</label>
            <input ref={heroPhotoRef} type="file" accept="image/*,video/*" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) uploadHeroPhoto(f); }} />
            <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
              <button onClick={() => heroPhotoRef.current?.click()} style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", padding: "10px 18px", background: "#F2F2F2", border: "1px solid #D0D0D0", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                <Upload size={13} /> Upload Photo
              </button>
              <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "#999", alignSelf: "center" }}>or paste a URL below</span>
            </div>
            <input value={heroPhotoUrl} onChange={e => setHeroPhotoUrl(e.target.value)} placeholder="https://... image URL" style={{ ...field, marginBottom: "10px" }} />
            <label style={{ ...lbl, marginTop: "6px" }}>Caption (optional)</label>
            <input value={heroPhotoCaption} onChange={e => setHeroPhotoCaption(e.target.value)} placeholder="e.g. Our visit to Kibera children home" style={{ ...field, marginBottom: "14px" }} />
            <Btn onClick={() => addHeroPhoto(heroPhotoUrl)} disabled={!heroPhotoUrl}><Plus size={13} /> ADD TO SLIDESHOW</Btn>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "12px" }}>
            {localHeroPhotos.length === 0 && <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#999", gridColumn: "1/-1" }}>No slideshow photos yet.</p>}
            {localHeroPhotos.map(photo => (
              <div key={photo.id} style={{ position: "relative", border: "1px solid rgba(0,0,0,0.08)", overflow: "hidden" }}>
                <img src={photo.imageUrl} alt={photo.caption} style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", display: "block" }} />
                {photo.caption && <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "#555", padding: "8px 10px", margin: 0, background: "#FAFAFA" }}>{photo.caption}</p>}
                <button onClick={() => deleteHeroPhoto(photo.id)} style={{ position: "absolute", top: "6px", right: "6px", background: "rgba(0,0,0,0.65)", border: "none", cursor: "pointer", color: "#fff", padding: "5px", display: "flex", borderRadius: "2px" }}><Trash2 size={13} strokeWidth={1.8} /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REVIEWS */}
      {tab === "reviews" && (
        <div>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#666", marginBottom: "20px", lineHeight: 1.7 }}>
            Reviews submitted by customers. Approve before they go live on the site. Delete anything that is spam or inappropriate.
          </p>
          {localReviews.length === 0 && <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "14px", color: "#999" }}>No reviews yet.</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {localReviews.map(r => (
              <div key={r.id} style={{ padding: "16px 18px", border: "1px solid rgba(0,0,0,0.08)", display: "flex", gap: "16px", alignItems: "flex-start", borderLeft: `3px solid ${r.approved ? "#2e7d32" : "#D0D0D0"}` }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "4px" }}>
                    <span style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "15px", color: "#0A0A0A" }}>{r.name}</span>
                    <span style={{ color: BRAND, fontSize: "13px" }}>{"★".repeat(r.rating)}</span>
                    <span style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, padding: "3px 8px", background: r.approved ? "#E8F5E9" : "#F5F5F5", color: r.approved ? "#2e7d32" : "#999", letterSpacing: "0.1em" }}>{r.approved ? "LIVE" : "PENDING"}</span>
                  </div>
                  <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", color: "#555", margin: "0 0 4px", lineHeight: 1.6 }}>{r.text}</p>
                  <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", color: "#bbb", margin: 0 }}>{new Date(r.createdAt).toLocaleDateString()}</p>
                </div>
                <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                  <button onClick={() => approveReview(r.id, !r.approved)} style={{ fontFamily: "'Inter', sans-serif", fontSize: "10px", fontWeight: 700, padding: "6px 12px", background: r.approved ? "#F5F5F5" : "#E8F5E9", color: r.approved ? "#999" : "#2e7d32", border: `1px solid ${r.approved ? "#D0D0D0" : "#2e7d32"}`, cursor: "pointer" }}>
                    {r.approved ? "HIDE" : "APPROVE"}
                  </button>
                  <button onClick={() => deleteReview(r.id)} style={{ background: "none", border: "1px solid #E0E0E0", cursor: "pointer", padding: "6px 8px", color: "#ccc" }} onMouseEnter={e => (e.currentTarget.style.color = "#c00")} onMouseLeave={e => (e.currentTarget.style.color = "#ccc")}>
                    <Trash2 size={13} strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── FOOTER ───────────────────────────────────────────────────────────────────
function Footer({ setPage }: { setPage: (p: Page) => void }) {
  const nav = (p: Page) => { setPage(p); window.scrollTo(0, 0); };
  return (
    <footer style={{ background: "#0A0A0A", padding: "60px 24px 32px" }}>
      <div style={{ maxWidth: "1320px", margin: "0 auto", display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "48px", marginBottom: "48px" }}>
        <div style={{ maxWidth: "280px" }}>
          <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 700, fontSize: "26px", color: "#fff", margin: "0 0 8px", letterSpacing: "0.1em" }}>MistredeLume</p>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", lineHeight: 1.7, color: "rgba(255,255,255,0.4)", margin: "0 0 16px" }}>A student brand. Built for you. Worn everywhere.</p>
          <a href={`tel:${WA}`} style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", fontWeight: 600, color: "rgba(255,255,255,0.22)", textDecoration: "none", display: "flex", alignItems: "center", gap: "8px" }}><Phone size={13} />{PHONE}</a>
        <div style={{ display: "flex", gap: "16px", marginTop: "18px" }}>
          <a href="https://instagram.com/mistredelume" target="_blank" rel="noreferrer" style={{ color: "rgba(255,255,255,0.5)", transition: "color 0.2s" }} onMouseEnter={e => (e.currentTarget.style.color = "#fff")} onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.5)")}><Instagram size={18} strokeWidth={1.6} /></a>
          <a href="https://facebook.com/MistredeLumeCollections" target="_blank" rel="noreferrer" style={{ color: "rgba(255,255,255,0.5)", transition: "color 0.2s" }} onMouseEnter={e => (e.currentTarget.style.color = "#fff")} onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.5)")}><Facebook size={18} strokeWidth={1.6} /></a>
          <a href="https://tiktok.com/@mistredelume" target="_blank" rel="noreferrer" style={{ color: "rgba(255,255,255,0.5)", transition: "color 0.2s" }} onMouseEnter={e => (e.currentTarget.style.color = "#fff")} onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.5)")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 5.82s.51.5 0 0A4.278 4.278 0 0 1 15.54 3h-3.09v12.4a2.592 2.592 0 0 1-2.59 2.5c-1.43 0-2.6-1.16-2.6-2.6c0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64c0 3.33 2.76 5.7 5.69 5.7c3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.31 1.38V7.3s-1.88.09-3.25-1.48z"/></svg>
          </a>
        </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "48px" }}>
          {[
            { head: "Shop", items: [{ l: "Collections", p: "collections" as Page }, { l: "New In", p: "new-in" as Page }] },
            { head: "Brand", items: [{ l: "Our Story", p: "our-story" as Page }, { l: "Help", p: "help" as Page }, { l: "My Account", p: "account" as Page }] },
            { head: "Policies", items: [{ l: "Privacy Policy", p: "privacy" as Page }, { l: "Returns Policy", p: "returns" as Page }, { l: "Terms of Service", p: "terms" as Page }] },
          ].map(col => (
            <div key={col.head}>
              <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "13px", letterSpacing: "0.18em", color: "#fff", margin: "0 0 16px", textTransform: "uppercase" }}>{col.head}</p>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
               {col.items.map(item => (
                  <button key={item.l} onClick={() => nav(item.p)} style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "rgba(255,255,255,0.4)", background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left", transition: "color 0.2s" }} onMouseEnter={e => (e.currentTarget.style.color = "#fff")} onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.4)")}>{item.l}</button>
               ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ maxWidth: "1320px", margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: "24px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "rgba(255,255,255,0.22)", margin: 0 }}>
          2026 <span style={{ color: "rgba(255,255,255,0.22)" }}>MistredeLume</span>. All rights reserved. mistredelume.co.ke
        </p>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "rgba(255,255,255,0.22)", margin: 0 }}>Made with love. Built in Kenya.</p>
      </div>
    </footer>
  );
}

// ─── ROOT ─────────────────────────────────────────────────────────────────────
function useSiteHead() {
  useEffect(() => {
    document.title = "MistredeLume - Rare. Vibrant. Yours.";

    const setLink = (rel: string, type: string, href: string) => {
      let el = document.querySelector(`link[rel='${rel}']`) as HTMLLinkElement;
      if (!el) { el = document.createElement("link") as HTMLLinkElement; document.head.appendChild(el); }
      el.rel = rel; el.type = type; (el as any).href = href;
    };
    setLink("icon", "image/svg+xml", "/favicon.svg");
    setLink("apple-touch-icon", "image/svg+xml", "/favicon.svg");

    let manifest = document.querySelector("link[rel='manifest']") as HTMLLinkElement;
    if (!manifest) { manifest = document.createElement("link") as HTMLLinkElement; document.head.appendChild(manifest); }
    manifest.rel = "manifest"; (manifest as any).href = "/site.webmanifest";

    let meta = document.querySelector("meta[name='theme-color']") as HTMLMetaElement;
    if (!meta) { meta = document.createElement("meta") as HTMLMetaElement; document.head.appendChild(meta); }
    meta.name = "theme-color"; meta.content = "#8B0000";
  }, []);
}

export default function App() {
  useSiteHead();
  const navigate = useNavigate();
  const location = useLocation();

  // Maps a URL path to your existing Page type, so all your components
  // (which expect a "page" string) keep working without changes.
  const pathToPage = (pathname: string): Page => {
    const map: Record<string, Page> = {
      "/": "home",
      "/collections": "collections",
      "/new-in": "new-in",
      "/our-story": "our-story",
      "/help": "help",
      "/page/privacy-policy": "privacy",
      "/page/return-policy": "returns",
      "/account": "account",
      "/all-reviews": "all-reviews",
      "/page/terms-of-service": "terms",
      "/ml-admin": "admin",
    };
    return map[pathname] ?? "home";
  };

  const pageToPath: Record<Page, string> = {
    "home": "/",
    "collections": "/collections",
    "new-in": "/new-in",
    "our-story": "/our-story",
    "help": "/help",
    "privacy": "/page/privacy-policy",
    "returns": "/page/return-policy",
    "account": "/account",
    "all-reviews": "/all-reviews",
    "terms": "/page/terms-of-service",
    "admin": "/ml-admin",
  };

  const page = pathToPage(location.pathname);

  // This replaces your old setPage — it now changes the real URL,
  // and the URL change causes the page to update automatically.
  const setPage = (p: Page) => {
    navigate(pageToPath[p]);
  };
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [heroPhotos, setHeroPhotos] = useState<HeroPhoto[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const { products, refresh } = useProducts();
  const { categories, setCategories } = useCategories();
  const auth = useAuth();

  // Admin: HIDDEN. Access via URL hash #ml-admin or keyboard shortcut Ctrl+Shift+A
  // Do NOT link to this anywhere on the public site.
  

  useEffect(() => {
    api<Announcement[]>("/announcements").then(setAnnouncements).catch(() => {});
    api<HeroPhoto[]>("/hero-photos").then(setHeroPhotos).catch(() => {});
    api<Review[]>("/reviews").then(setReviews).catch(() => {});
  }, []);

  const refreshAll = () => {
    refresh();
    api<Announcement[]>("/announcements").then(setAnnouncements).catch(() => {});
    api<string[]>("/categories").then(setCategories).catch(() => {});
    api<HeroPhoto[]>("/hero-photos").then(setHeroPhotos).catch(() => {});
    api<Review[]>("/reviews").then(setReviews).catch(() => {});
  };

  const nav = (p: Page) => { setPage(p); window.scrollTo(0, 0); };

  return (
    <div style={{ background: "#fff", color: "#0A0A0A", minHeight: "100vh", overflowX: "hidden" }}>
      <Toaster position="top-right" richColors />
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Oswald:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600;700&display=swap');
        html { scroll-behavior: smooth; }
        * { box-sizing: border-box; }
        ::placeholder { color: #aaa; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #8B0000; border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(0,0,0,0.25); }
        @keyframes marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @media (max-width: 900px) {
          .nav-links { display: none !important; }
          .nav-phone { display: none !important; }
          .nav-hamburger { display: flex !important; }
          .story-grid { grid-template-columns: 1fr !important; }
          .delivery-grid { grid-template-columns: 1fr !important; gap: 40px !important; }
          .modal-grid { grid-template-columns: 1fr !important; }
          .preview-grid { grid-template-columns: 1fr 1fr !important; }
          .product-grid[data-density="compact"] { grid-template-columns: repeat(3, 1fr) !important; gap: 8px !important; }
          .product-grid[data-density="standard"] { grid-template-columns: repeat(2, 1fr) !important; gap: 12px !important; }
          .product-grid[data-density="large"] { grid-template-columns: repeat(1, 1fr) !important; gap: 16px !important; }
        }
        @media (max-width: 500px) {
          .preview-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>

      {page !== "admin" && (
        <>
          <Navbar
            cartCount={cart.length}
            onCartClick={() => setCartOpen(true)}
            onSearchClick={() => setSearchOpen(true)}
            onAuthClick={() => setAuthOpen(true)}
            page={page} setPage={nav}
            user={auth.user}
            onSignOut={() => { auth.signOut(); nav("home"); }}
          />
          <AnnouncementTicker announcements={announcements} />
        </>
      )}

      {page === "home" && <HomePage products={products} heroPhotos={heroPhotos} reviews={reviews} setPage={nav} onView={setSelectedProduct} user={auth.user} getToken={auth.getToken} onAuthClick={() => setAuthOpen(true)} />}
      {page === "collections" && <CollectionsPage products={products} categories={categories} onView={setSelectedProduct} />}
      {page === "new-in" && <NewInPage products={products} announcements={announcements} onView={setSelectedProduct} />}
      {page === "our-story" && <OurStoryPage />}
      {page === "help" && <HelpPage />}
      {page === "privacy" && <PrivacyPage />}
      {page === "returns" && <ReturnsPage />}
      {page === "all-reviews" && <AllReviewsPage reviews={reviews} />}
      {page === "terms" && <TermsPage />}
      {page === "account" && auth.user && (
        <AccountPage user={auth.user} getToken={auth.getToken} signOut={() => { auth.signOut(); nav("home"); }} setPage={nav} />
      )}
      {page === "account" && !auth.user && (() => { setAuthOpen(true); nav("home"); return null; })()}
      {page === "admin" && (
        <div>
          <div style={{ background: "#0A0A0A", padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "18px", color: BRAND, letterSpacing: "0.1em" }}>MistredeLume Admin</span>
            <button onClick={() => nav("home")} style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "rgba(255,255,255,0.5)", background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
              Back to site
            </button>
          </div>
          <AdminPanel products={products} announcements={announcements} categories={categories} refresh={refreshAll} authUser={auth.user} getToken={auth.getToken} />
        </div>
      )}

      {page !== "admin" && <Footer setPage={nav} />}

      <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} onAddToCart={p => { setCart(prev => [...prev, { ...p, cartKey: `${p.id}-${Date.now()}` }]); }} />
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} auth={auth} />}
      {cartOpen && <CartDrawer items={cart} onClose={() => setCartOpen(false)} onRemove={k => setCart(prev => prev.filter(i => i.cartKey !== k))} />}
      {searchOpen && <SearchModal products={products} onClose={() => setSearchOpen(false)} onView={p => { setSelectedProduct(p); setSearchOpen(false); }} />}
    </div>
  );
}
