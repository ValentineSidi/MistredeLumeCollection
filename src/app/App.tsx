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
    <div className="auth-overlay" style={{ position: "fixed", inset: 0, zIndex: 500, background: "rgba(0,0,0,0.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }} onClick={onClose}>
      <div className="auth-panel" style={{ background: "#fff", width: "100%", maxWidth: "420px", padding: "36px 32px" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "28px" }}>
          <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: "22px", color: "#0A0A0A", margin: 0, letterSpacing: "0.06em", textTransform: "uppercase" }}>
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
            fontFamily: "'DM Sans', sans-serif", fontSize: "13px", fontWeight: 600, color: "#333",
          }}
        >
          <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20H24v8h11.3C33.6 33.1 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 8 2.9l5.7-5.7C34.1 6.5 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-4z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.1 18.9 12 24 12c3.1 0 5.8 1.1 8 2.9l5.7-5.7C34.1 6.5 29.3 4 24 4 16.3 4 9.7 8.4 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-1.9 13.5-5l-6.2-5.2C29.4 35.5 26.8 36 24 36c-5.3 0-9.7-3-11.3-7.3l-6.6 5.1C9.6 39.5 16.3 44 24 44z"/><path fill="#1976D2" d="M43.6 20H24v8h11.3c-.9 2.4-2.5 4.4-4.5 5.8l6.2 5.2C40.9 35.6 44 30.2 44 24c0-1.3-.1-2.7-.4-4z"/></svg>
          Continue with Google
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px" }}>
          <div style={{ flex: 1, height: "1px", background: "#E8E8E8" }} />
          <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", color: "#bbb", letterSpacing: "0.1em" }}>OR</span>
          <div style={{ flex: 1, height: "1px", background: "#E8E8E8" }} />
        </div>

        <div style={{ display: "flex", borderBottom: "2px solid #E8E8E8", marginBottom: "24px" }}>
          {([["in", "Sign In"], ["up", "Create Account"]] as const).map(([id, label]) => (
            <button key={id} onClick={() => { setTab(id); setErr(""); setStatus("idle"); }} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", padding: "10px 20px", background: "none", border: "none", cursor: "pointer", color: tab === id ? BRAND : "#777", borderBottom: tab === id ? `2px solid ${BRAND}` : "2px solid transparent", marginBottom: "-2px", textTransform: "uppercase" }}>{label}</button>
          ))}
        </div>

        {status === "done" ? (
          <div style={{ background: "#F0FFF4", borderLeft: `3px solid #2e7d32`, padding: "16px 18px" }}>
            <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#2e7d32", margin: 0, fontWeight: 600 }}>Account created. Check your email to confirm, then sign in.</p>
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
            {err && <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#c00", margin: 0 }}>{err}</p>}
            <Btn onClick={submit} disabled={status === "loading"} style={{ width: "100%", justifyContent: "center", padding: "14px" }}>
              {status === "loading" ? "..." : tab === "in" ? "SIGN IN" : "CREATE ACCOUNT"}
            </Btn>
            {tab === "in" && (
              <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#999", margin: 0, textAlign: "center" }}>
                No account yet?{" "}
                <button onClick={() => setTab("up")} style={{ background: "none", border: "none", cursor: "pointer", color: BRAND, fontWeight: 700, fontFamily: "'DM Sans', sans-serif", fontSize: "12px", padding: 0 }}>Create one</button>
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
    <button disabled={disabled} onClick={onClick} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", cursor: disabled ? "not-allowed" : "pointer", padding: "11px 22px", display: "inline-flex", alignItems: "center", gap: "6px", opacity: disabled ? 0.5 : 1, transition: "opacity 0.2s", ...v[variant], ...style }}
      onMouseEnter={e => { if (!disabled) e.currentTarget.style.opacity = "0.82"; }}
      onMouseLeave={e => { e.currentTarget.style.opacity = disabled ? "0.5" : "1"; }}
    >{children}</button>
  );
}

const field: React.CSSProperties = { fontFamily: "'DM Sans', sans-serif", fontSize: "13px", padding: "10px 14px", border: "1px solid #D0D0D0", outline: "none", width: "100%", color: "#0A0A0A", background: "#fff" };
const lbl: React.CSSProperties = { fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.16em", color: "#555", textTransform: "uppercase" as const, marginBottom: "6px", display: "block" };

function SectionLabel({ label }: { label: string }) {
  return <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.26em", color: BRAND, margin: "0 0 10px", textTransform: "uppercase" }}>{label}</p>;
}
function Heading({ children, light, style }: { children: React.ReactNode; light?: boolean; style?: React.CSSProperties }) {
  return <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: "clamp(28px, 4.5vw, 56px)", color: light ? "#fff" : "#0A0A0A", margin: "0 0 8px", letterSpacing: "0.04em", textTransform: "uppercase", lineHeight: 1, ...style }}>{children}</h2>;
}

// ─── HERO SLIDESHOW ───────────────────────────────────────────────────────────
function HeroSlideshow({ products, heroPhotos, categories, setPage, onCategoryClick }: { products: Product[]; heroPhotos: HeroPhoto[]; categories: string[]; setPage: (p: Page) => void; onCategoryClick: (category: string) => void }) {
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
    <section className="hero-slideshow" style={{ position: "relative", width: "100%", height: "calc(100svh + 38px)", minHeight: "min(743px, calc(100svh + 38px))", paddingBottom: "103px", boxSizing: "border-box", display: "flex", flexDirection: "column", justifyContent: "center", overflow: "hidden" }}>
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
      <div className="hero-copy" style={{ position: "relative", zIndex: 1, maxWidth: "1320px", margin: "0 auto", padding: "clamp(32px, 7vh, 64px) 24px 64px", width: "100%", transition: "opacity 0.6s", opacity: idx === 0 ? 1 : 0, pointerEvents: idx === 0 ? "auto" : "none" }}>
        <div className="hero-eyebrow" style={{ display: "inline-block", background: "rgba(139,0,0,0.9)", padding: "6px 14px", marginBottom: "28px" }}>
          <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 600, letterSpacing: "0.18em", color: "#fff", textTransform: "uppercase" }}>Welcome to MistredeLume</span>
        </div>
        <h1 className="hero-headline" style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: "clamp(16px, 3vw, 38px)", color: "#fff", margin: "0 0 20px", letterSpacing: "0.05em", maxWidth: "620px", lineHeight: 1.25, textTransform: "uppercase" }}>
          Street style that does not ask you to break the bank.
        </h1>
        <div className="hero-brand-lines" style={{ marginBottom: "36px", lineHeight: 0.88 }}>
          {["Rare.", "Vibrant.", "Yours."].map((word, wi) => (
            <div className="hero-brand-word" key={word} style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 300, fontSize: "clamp(56px, 9vh, 112px)", letterSpacing: "-0.01em", color: wi === 1 ? BRAND : "#fff" }}>{word}</div>
          ))}
        </div>
        <p className="hero-description" style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", lineHeight: 1.75, color: "rgba(255,255,255,0.68)", maxWidth: "400px", margin: "0 0 36px" }}>
          Clothing made for you. Quality you can feel. Prices that make sense for where you are right now.
        </p>
        <div className="hero-actions" style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
          <Btn onClick={() => nav("collections")} style={{ padding: "15px 36px", fontSize: "12px" }}>SHOP NOW <ArrowRight size={14} strokeWidth={2.5} /></Btn>
        </div>
      </div>

      {/* Product / photo teaser overlay */}
      {cur.type !== "hero" && (
        <div style={{ position: "absolute", zIndex: 2, bottom: "190px", left: "50%", transform: "translateX(-50%)", textAlign: "center", transition: "opacity 0.6s", opacity: idx !== 0 ? 1 : 0, pointerEvents: "none", width: "90%", maxWidth: "600px" }}>
          {cur.type === "product" ? (
            <>
              <div style={{ display: "inline-block", background: "rgba(139,0,0,0.9)", padding: "4px 14px", marginBottom: "10px" }}>
                <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.2em", color: "#fff" }}>{cur.data.code}</span>
              </div>
              <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "clamp(20px, 3vw, 32px)", color: "#fff", margin: "0 0 4px", letterSpacing: "0.06em", textTransform: "uppercase" }}>{cur.data.name}</p>
              <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "20px", color: BRAND, margin: "0 0 16px" }}>{cur.data.price}</p>
              <Btn onClick={() => nav("collections")} style={{ fontSize: "11px", pointerEvents: "auto" }}>SHOP NOW</Btn>
            </>
          ) : (
            cur.data.caption && (
              <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "clamp(16px, 2.5vw, 26px)", color: "#fff", margin: 0, letterSpacing: "0.06em", textShadow: "0 2px 12px rgba(0,0,0,0.7)" }}>{cur.data.caption}</p>
            )
          )}
        </div>
      )}

      {/* Dots */}
      <div style={{ position: "absolute", bottom: "145px", left: "50%", transform: "translateX(-50%)", zIndex: 2, display: "flex", gap: "8px" }}>
        {slides.map((_, i) => (
          <button key={i} onClick={() => setIdx(i)} style={{ width: i === idx ? "24px" : "8px", height: "8px", borderRadius: "4px", background: i === idx ? BRAND : "rgba(255,255,255,0.4)", border: "none", cursor: "pointer", padding: 0, transition: "all 0.3s" }} />
        ))}
      </div>

      {/* Stats bar — sits below the slides, no overlap */}
      <div className="hero-stats" style={{ position: "absolute", zIndex: 2, left: 0, right: 0, bottom: "45px", borderTop: "1px solid rgba(255,255,255,0.1)", padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", background: "rgba(0,0,0,0.55)", backdropFilter: "blur(8px)" }}>
        {[{ val: "300+", label: "Pieces Available" }, { val: "Est. 2026", label: "Born in Kenya" }, { val: "Countrywide", label: "Delivery" }].map((s, i) => (
          <div className="hero-stat-item" key={i} style={{ display: "flex", alignItems: "center" }}>
            <div className="hero-stat-copy" style={{ padding: "0 28px", paddingLeft: i === 0 ? "16px" : "28px", display: "flex", alignItems: "baseline", gap: "8px" }}>
              <span className="hero-stat-value" style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "clamp(18px, 2.5vw, 28px)", color: "#fff" }}>{s.val}</span>
              <span className="hero-stat-label" style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", color: "rgba(255,255,255,0.6)", letterSpacing: "0.1em", textTransform: "uppercase" }}>{s.label}</span>
            </div>
            {i < 2 && <div className="hero-stat-divider" style={{ width: "1px", height: "24px", background: "rgba(255,255,255,0.2)" }} />}
          </div>
        ))}
      </div>
      <Marquee categories={categories} onCategoryClick={category => category ? onCategoryClick(category) : nav("collections")} />
    </section>
  );
}

// ─── SEARCH MODAL ─────────────────────────────────────────────────────────────
function SearchModal({ products, categories, onClose, onView, onCategoryClick }: { products: Product[]; categories: string[]; onClose: () => void; onView: (p: Product) => void; onCategoryClick: (category: string) => void }) {
  const [q, setQ] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);

  const results = q.trim() ? products.filter(p =>
    p.name.toLowerCase().includes(q.trim().toLowerCase()) ||
    p.category.toLowerCase().includes(q.trim().toLowerCase())
  ) : [];

  return (
    <div className="search-overlay" style={{ position: "fixed", inset: 0, zIndex: 400, background: "rgba(0,0,0,0.7)", display: "flex", flexDirection: "column", alignItems: "center", padding: "80px 16px 32px" }} onClick={onClose}>
      <div className="search-panel" style={{ background: "#fff", width: "100%", maxWidth: "680px", maxHeight: "100%", display: "flex", flexDirection: "column", overflow: "hidden" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", borderBottom: "2px solid #0A0A0A", padding: "0 16px" }}>
          <Search size={18} strokeWidth={1.8} style={{ color: "#999", flexShrink: 0 }} />
          <input ref={ref} value={q} onChange={e => setQ(e.target.value)} placeholder="Search products..." style={{ flex: 1, border: "none", outline: "none", padding: "18px 14px", fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#0A0A0A", background: "transparent" }} />
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#999" }}><X size={18} /></button>
        </div>

        {q.trim() && results.length === 0 && (
          <div style={{ padding: "24px 20px", textAlign: "center" }}>
            <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#999", margin: 0 }}>No results for "{q}". Try another search.</p>
          </div>
        )}

        {results.length > 0 && (
          <div style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto" }}>
            {results.map(p => (
              <div key={p.id} onClick={() => { onView(p); onClose(); }} style={{ display: "flex", gap: "14px", alignItems: "center", padding: "14px 20px", borderBottom: "1px solid rgba(0,0,0,0.06)", cursor: "pointer" }}
                onMouseEnter={e => (e.currentTarget.style.background = "#F7F7F7")}
                onMouseLeave={e => (e.currentTarget.style.background = "#fff")}
              >
                <img src={p.frontImage} alt={p.name} style={{ width: "52px", height: "65px", objectFit: "cover", background: "#F2F2F2", flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "3px" }}>
                    {p.isSold && <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "9px", fontWeight: 700, background: "#555", color: "#fff", padding: "2px 6px" }}>SOLD</span>}
                  </div>
                  <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "16px", color: "#0A0A0A", margin: "0 0 2px" }}>{p.name}</p>
                  <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#777", margin: 0 }}>{p.category} — {p.price}</p>
                </div>
                <ChevronRight size={16} strokeWidth={1.8} style={{ color: "#ccc" }} />
              </div>
            ))}
          </div>
        )}

        <div className="search-categories">
          <p>Browse categories</p>
          <div className="search-category-grid">
            {categories.filter(category => {
              const normalizedCategory = category.toLowerCase().replace(/s$/, "");
              return products.some(product => product.category.toLowerCase().replace(/s$/, "") === normalizedCategory);
            }).map(category => {
              const normalizedCategory = category.toLowerCase().replace(/s$/, "");
              const image = products.find(product => product.frontImage && product.category.toLowerCase().replace(/s$/, "") === normalizedCategory)?.frontImage
                ?? "/images/mistredelume-roses.png";
              return (
                <button key={category} className="search-category-card" onClick={() => { onCategoryClick(category); onClose(); }} aria-label={`Browse ${category}`}>
                  {image && <img src={image} alt="" />}
                  <span>{category}</span>
                </button>
              );
            })}
          </div>
        </div>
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
        <button onClick={() => nav("home")} style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "22px", letterSpacing: "0.1em", color: BRAND, background: "none", border: "none", cursor: "pointer", padding: 0, flex: "0 0 auto" }}>MistredeLume</button>

        <div className="nav-links" style={{ display: "flex", gap: "30px", alignItems: "center" }}>
          {links.map(l => (
            <button key={l.page} onClick={() => nav(l.page)} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", fontWeight: 500, color: page === l.page ? BRAND : "#333", background: "none", border: "none", cursor: "pointer", padding: "0 0 2px", letterSpacing: "0.02em", borderBottom: page === l.page ? `2px solid ${BRAND}` : "2px solid transparent", transition: "color 0.2s" }}
              onMouseEnter={e => (e.currentTarget.style.color = BRAND)}
              onMouseLeave={e => { if (page !== l.page) e.currentTarget.style.color = "#333"; }}
            >{l.label}</button>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px", flex: "0 0 auto" }}>
          <span className="nav-phone" style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", fontWeight: 600, color: BRAND, display: "flex", alignItems: "center", gap: "6px" }}>
            <Phone size={13} strokeWidth={2} />{PHONE}
          </span>
          <button className="nav-action-button" onClick={onSearchClick} style={{ background: "none", border: "none", cursor: "pointer", color: "#0A0A0A", padding: "4px", display: "flex" }} aria-label="Search"><Search size={19} strokeWidth={1.8} /></button>
          {/* Profile icon — always visible, opens auth or account */}
          <button
            className="nav-action-button"
            onClick={user ? () => setPage("account" as Page) : onAuthClick}
            style={{ background: "none", border: "none", cursor: "pointer", padding: "4px", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}
            aria-label={user ? "My account" : "Sign in"}
            title={user ? `Signed in as ${user.name || user.email}` : "Sign in or create account"}
          >
            {user ? (
              <span style={{ width: "19px", height: "19px", borderRadius: "50%", background: BRAND, color: "#fff", fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }}>{profileInitial}</span>
            ) : (
              <User size={19} strokeWidth={1.8} style={{ color: "#0A0A0A" }} />
            )}
          </button>
          <button className="nav-action-button" onClick={onCartClick} style={{ background: "none", border: "none", cursor: "pointer", color: "#0A0A0A", position: "relative", padding: "4px", display: "flex" }} aria-label="Cart">
            <ShoppingCart size={19} strokeWidth={1.8} />
            {cartCount > 0 && <span style={{ position: "absolute", top: "-2px", right: "-2px", width: "16px", height: "16px", background: BRAND, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'DM Sans', sans-serif", fontSize: "9px", fontWeight: 700, color: "#fff" }}>{cartCount}</span>}
          </button>
          <button className="nav-hamburger" onClick={() => setMenuOpen(!menuOpen)} style={{ background: "none", border: "none", cursor: "pointer", color: "#0A0A0A", display: "none", padding: "4px" }}>
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div style={{ background: "#fff", borderTop: "1px solid rgba(0,0,0,0.07)", padding: "20px 24px 28px", display: "flex", flexDirection: "column", gap: "16px" }}>
          {links.map(l => (
            <button key={l.page} onClick={() => nav(l.page)} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "15px", fontWeight: 500, color: page === l.page ? BRAND : "#0A0A0A", background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left" }}>{l.label}</button>
          ))}
          <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", fontWeight: 600, color: BRAND, display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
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
              fontFamily: "'DM Sans', sans-serif",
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
function Marquee({ categories, onCategoryClick }: { categories: string[]; onCategoryClick: (category: string) => void }) {
  const items = ["All", ...categories];
  const duration = `${Math.max(48, items.length * 12)}s`;
  return (
    <div className="category-marquee" style={{ position: "absolute", zIndex: 2, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.55)", backdropFilter: "blur(8px)", overflow: "hidden", borderBottom: "3px solid #8B0000" }}>
      <div className="marquee-track" role="group" aria-label="Shop by category" style={{ display: "flex", width: "max-content", animation: `marquee ${duration} linear infinite`, whiteSpace: "nowrap" }}>
        {[0, 1, 2].flatMap(copy => items.map(item => (
            <button
              key={`${copy}-${item}`}
              onClick={() => item === "All" ? onCategoryClick("") : onCategoryClick(item)}
              style={{ display: "inline-flex", alignItems: "center", gap: "10px", minHeight: "42px", margin: "0 22px", padding: 0, border: "none", background: "transparent", color: "#B8B8B8", fontFamily: "'Barlow Condensed', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", cursor: "pointer" }}
            >
              {item}
              <span aria-hidden="true" style={{ color: "#8B0000", fontSize: "16px" }}>/</span>
            </button>
        )))}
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
          <span style={{ background: product.isSold ? "#555" : tag.bg, color: "#fff", fontFamily: "'DM Sans', sans-serif", fontSize: "9px", fontWeight: 700, letterSpacing: "0.14em", padding: "3px 8px" }}>{product.isSold ? "SOLD" : product.tag}</span>
          <span style={{ background: "rgba(0,0,0,0.6)", color: "#fff", fontFamily: "'DM Sans', sans-serif", fontSize: "9px", fontWeight: 700, letterSpacing: "0.14em", padding: "3px 8px" }}>{product.code}</span>
        </div>

        {product.isSold && (
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.52)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: "36px", color: "#fff", letterSpacing: "0.12em", border: "3px solid #fff", padding: "6px 18px", transform: "rotate(-8deg)", display: "block" }}>SOLD</span>
          </div>
        )}
        {!product.isSold && hov && (
          <>
            <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.32)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ background: "#fff", color: "#0A0A0A", fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", padding: "10px 22px" }}>QUICK VIEW</div>
            </div>
            {product.backImage && <div style={{ position: "absolute", bottom: "10px", left: "50%", transform: "translateX(-50%)", background: "rgba(0,0,0,0.72)", color: "#fff", fontFamily: "'DM Sans', sans-serif", fontSize: "9px", fontWeight: 600, letterSpacing: "0.14em", padding: "5px 12px", whiteSpace: "nowrap" }}>BACK VIEW</div>}
          </>
        )}
      </div>

      <div style={{ padding: "14px 14px 16px" }}>
        <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "9px", fontWeight: 600, letterSpacing: "0.18em", color: "#999", margin: "0 0 3px", textTransform: "uppercase" }}>{product.category}</p>
        <h3 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "17px", color: product.isSold ? "#aaa" : "#0A0A0A", margin: "0 0 3px", letterSpacing: "0.04em" }}>{product.name}</h3>
        <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", color: "#888", margin: "0 0 10px", lineHeight: 1.5 }}>{product.description}</p>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "17px", color: product.isSold ? "#bbb" : BRAND, textDecoration: product.isSold ? "line-through" : "none" }}>{product.price}</span>
          {!product.isSold && <Btn onClick={onView} style={{ padding: "7px 14px", fontSize: "10px" }}>VIEW <ChevronRight size={11} /></Btn>}
        </div>
      </div>
    </div>
  );
}

function TreeHero({ products, onView }: { products: Product[]; onView: (product: Product) => void }) {
  const availableProducts = products.filter(product => !product.isSold && product.frontImage);
  const fruits = [
    ...availableProducts.filter(product => product.category.toLowerCase().includes("hoodie")).slice(0, 2),
    ...availableProducts.filter(product => product.category.toLowerCase().includes("pajama")).slice(0, 3),
    ...availableProducts.filter(product => product.category.toLowerCase().includes("sweatpant")).slice(0, 2),
  ];
  const magazineWords = ["RARE", "VIBRANT", "MADE FOR YOU", "STREET NOTES", "MISTREDELUME", "YOURS", "GOOD FINDS"];
  return (
    <section className="tree-hero" data-scroll-reveal aria-label="Explore the collection on our MistredeLume tree">
      <div className="tree-canopy-photo" aria-hidden="true" />
      <div className="tree-hero-heading">
        <span>GROWN WITH CHARACTER</span>
        <h2>Find your next favourite.</h2>
        <p>Rare pieces, picked for you.</p>
      </div>
      <div className="tree-fruit-canopy">
        {fruits.map((product, index) => (
          <button
            type="button"
            key={product.id}
            className={`tree-fruit tree-fruit-${index + 1}`}
            onClick={() => onView(product)}
            aria-label={`View ${product.name}, ${product.price}`}
          >
            <span className="tree-fruit-stem" aria-hidden="true" />
            <span className={`tree-fruit-cube tree-fruit-colour-${index % 4}`}>
              <span className="tree-cube-face tree-cube-front">
                <small className="tree-cube-kicker">MISTREDELUME / EDITION</small>
                <strong>{magazineWords[index]}</strong>
                <span>{product.category || product.name}</span>
                <small className="tree-cube-price">{product.price}</small>
              </span>
              <span className="tree-cube-face tree-cube-side" aria-hidden="true">ML</span>
              <span className="tree-cube-face tree-cube-top" aria-hidden="true">RARE · VIBRANT</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function DeliveryTitle() {
  const phrase = "DELIVERY, MADE EASY.";
  const [typedLength, setTypedLength] = useState(0);

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionPreference.matches) {
      setTypedLength(phrase.length);
      return;
    }

    let position = 0;
    let deleting = false;
    let timer = 0;
    const animate = () => {
      if (deleting) {
        position -= 1;
        setTypedLength(position);
        if (position <= 0) {
          deleting = false;
          timer = window.setTimeout(animate, 600);
        } else {
          timer = window.setTimeout(animate, 42);
        }
        return;
      }

      position += 1;
      setTypedLength(position);
      if (position >= phrase.length) {
        deleting = true;
        timer = window.setTimeout(animate, 1500);
      } else {
        timer = window.setTimeout(animate, 90);
      }
    };
    const handleMotionChange = (event: MediaQueryListEvent) => {
      window.clearTimeout(timer);
      if (event.matches) {
        setTypedLength(phrase.length);
      } else {
        position = 0;
        deleting = false;
        setTypedLength(0);
        timer = window.setTimeout(animate, 300);
      }
    };

    timer = window.setTimeout(animate, 300);
    motionPreference.addEventListener("change", handleMotionChange);
    return () => {
      window.clearTimeout(timer);
      motionPreference.removeEventListener("change", handleMotionChange);
    };
  }, []);

  const firstLine = phrase.slice(0, Math.min(typedLength, 9));
  const secondLine = typedLength > 10 ? phrase.slice(10, typedLength) : "";

  return (
    <h2 className="delivery-title" aria-label={phrase}>
      <span aria-hidden="true">{firstLine}{typedLength <= 10 && <i className="delivery-caret" />}</span>
      <span aria-hidden="true">{secondLine}{typedLength > 10 && <i className="delivery-caret" />}</span>
    </h2>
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
                <button key={s} onClick={() => setActiveImg(s)} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "9px", fontWeight: 700, letterSpacing: "0.14em", padding: "6px 14px", border: "none", cursor: "pointer", background: activeImg === s ? BRAND : "rgba(255,255,255,0.9)", color: activeImg === s ? "#fff" : "#333", textTransform: "uppercase" }}>{s}</button>
              ))}
            </div>
          )}
        </div>
        <div style={{ padding: "32px 28px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
              <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.18em", color: BRAND }}>{product.code}</span>
              <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#999" }}><X size={20} strokeWidth={1.8} /></button>
            </div>
            <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.2em", color: "#999", margin: "0 0 6px", textTransform: "uppercase" }}>{product.category}</p>
            <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "26px", color: "#0A0A0A", margin: "0 0 4px", letterSpacing: "0.04em", textTransform: "uppercase" }}>{product.name}</h2>
            <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "24px", color: BRAND, margin: "0 0 16px" }}>{product.price}</p>
            <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", lineHeight: 1.75, color: "#555", margin: "0 0 20px" }}>{product.description}</p>
            <div style={{ background: "#F7F7F7", padding: "14px 16px", borderLeft: `3px solid ${BRAND}`, marginBottom: "20px" }}>
              <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", lineHeight: 1.65, color: "#444", margin: 0 }}>
                Call or WhatsApp <strong style={{ color: BRAND }}>{PHONE}</strong> to order. We deliver countrywide via Pick Up Mtaani.
              </p>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <Btn onClick={() => { onAddToCart(product); onClose(); toast.success(`${product.name} added to cart`); }} style={{ width: "100%", justifyContent: "center", padding: "15px" }}>ADD TO CART</Btn>
            <a href={`https://wa.me/${WA}?text=${waMsg}`} target="_blank" rel="noreferrer" onClick={recordOrder} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", fontWeight: 700, letterSpacing: "0.14em", background: "#25D366", color: "#fff", padding: "15px", textDecoration: "none", display: "block", textAlign: "center" }}>ORDER VIA WHATSAPP</a>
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
    <div className="cart-overlay" style={{ position: "fixed", inset: 0, zIndex: 300, display: "flex", justifyContent: "flex-end" }} onClick={onClose}>
      <div className="cart-backdrop" style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
      <div className="cart-panel" style={{ position: "relative", background: "#fff", width: "100%", maxWidth: "400px", height: "100%", display: "flex", flexDirection: "column" }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: "20px 24px", borderBottom: "1px solid rgba(0,0,0,0.08)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "20px", color: "#0A0A0A", margin: 0, letterSpacing: "0.08em", textTransform: "uppercase" }}>Cart ({items.length})</h2>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#666" }}><X size={20} strokeWidth={1.8} /></button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 24px" }}>
          {items.length === 0 ? (
            <div style={{ textAlign: "center", padding: "60px 0" }}>
              <ShoppingCart size={40} strokeWidth={1.2} style={{ color: "#ccc", display: "block", margin: "0 auto 12px" }} />
              <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#999", margin: 0 }}>Your cart is empty.</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {items.map(item => (
                <div key={item.cartKey} style={{ display: "flex", gap: "14px", alignItems: "flex-start", paddingBottom: "16px", borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                  <img src={item.frontImage} alt={item.name} style={{ width: "72px", height: "90px", objectFit: "cover", background: "#F2F2F2", flexShrink: 0 }} />
                  <div style={{ flex: 1 }}>
                    <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "9px", fontWeight: 700, letterSpacing: "0.14em", color: BRAND, margin: "0 0 2px" }}>{item.code}</p>
                    <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "15px", color: "#0A0A0A", margin: "0 0 3px" }}>{item.name}</p>
                    <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "16px", color: BRAND, margin: 0 }}>{item.price}</p>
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
              <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", lineHeight: 1.6, color: "#555", margin: 0 }}>Tap below to send your cart to us on WhatsApp. We confirm and sort delivery.</p>
            </div>
            <a href={`https://wa.me/${WA}?text=${waMsg}`} target="_blank" rel="noreferrer" onClick={recordOrders} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", fontWeight: 700, letterSpacing: "0.14em", background: "#25D366", color: "#fff", padding: "15px", textDecoration: "none", display: "block", textAlign: "center" }}>SEND ORDER VIA WHATSAPP</a>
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
    <div data-scroll-reveal style={{ background: "#FAFAFA", padding: "80px 24px", borderTop: "1px solid rgba(0,0,0,0.06)" }}>
      <div style={{ maxWidth: "1320px", margin: "0 auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "64px", alignItems: "flex-start" }} className="delivery-grid">
          {/* Left: existing reviews */}
          <div>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "32px", flexWrap: "wrap", gap: "12px" }}>
              <div><SectionLabel label="What People Say" /><Heading style={{ marginBottom: 0 }}>Reviews</Heading></div>
              {reviews.length > 3 && (
                <button onClick={() => { setPage("all-reviews" as Page); window.scrollTo(0, 0); }} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.16em", color: BRAND, background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", borderBottom: `1px solid ${BRAND}`, paddingBottom: "2px" }}>VIEW ALL <ArrowRight size={11} /></button>
              )}
            </div>
            {reviews.length === 0 ? (
              <div style={{ padding: "40px 32px", border: "1px dashed #D8D8D8", textAlign: "center" }}>
                <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#bbb", margin: 0 }}>No reviews yet. Be the first one.</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                {reviews.slice(0, 6).map(r => (
                  <div key={r.id} style={{ background: "#fff", padding: "20px 22px", borderLeft: `3px solid ${BRAND}` }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px", flexWrap: "wrap" }}>
                      <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "15px", color: "#0A0A0A", letterSpacing: "0.04em" }}>{r.name}</span>
                      <span style={{ color: BRAND, fontSize: "13px", letterSpacing: "2px" }}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                      <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", color: "#bbb", marginLeft: "auto" }}>{new Date(r.createdAt).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}</span>
                    </div>
                    <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", lineHeight: 1.75, color: "#555", margin: 0 }}>{r.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: submit a review */}
          <div>
            <SectionLabel label="Leave a Review" />
            <Heading style={{ marginBottom: "24px" }}>Share Your Experience</Heading>
            <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#777", lineHeight: 1.7, margin: "0 0 24px" }}>
              Ordered from us? Tell others what you think. Reviews are approved before going live.
            </p>

            {status === "done" ? (
              <div style={{ background: "#F0FFF4", borderLeft: `3px solid #2e7d32`, padding: "16px 20px" }}>
                <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#2e7d32", margin: 0, fontWeight: 600 }}>Thank you. Your review is waiting for approval and will go live soon.</p>
              </div>
            ) : !user ? (
              <div style={{ background: "#F7F7F7", padding: "20px 22px" }}>
                <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", fontStyle: "italic", color: "#333", margin: "0 0 14px", lineHeight: 1.7 }}>
                  You need an account to leave a review. This keeps reviews real and tied to actual buyers.
                </p>
                <Btn onClick={onAuthClick} style={{ background: "#183A18" }}>SIGN IN OR CREATE ACCOUNT</Btn>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ background: "#FFF8F8", borderLeft: `3px solid #8B0000`, padding: "10px 14px" }}>
                  <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#333", margin: 0 }}>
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
                {err && <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#c00", margin: 0 }}>{err}</p>}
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
      <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#666", margin: "0 0 40px", lineHeight: 1.6 }}>
        {reviews.length} {reviews.length === 1 ? "review" : "reviews"} from real customers.
      </p>
      {reviews.length === 0 ? (
        <div style={{ padding: "60px 32px", border: "1px dashed #D8D8D8", textAlign: "center" }}>
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#bbb", margin: 0 }}>No reviews yet. Be the first one.</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {reviews.map(r => (
            <div key={r.id} style={{ background: "#fff", padding: "24px 26px", borderLeft: `3px solid ${BRAND}`, border: "1px solid rgba(0,0,0,0.06)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px", flexWrap: "wrap" }}>
                <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "16px", color: "#0A0A0A", letterSpacing: "0.04em" }}>{r.name}</span>
                <span style={{ color: BRAND, fontSize: "14px", letterSpacing: "2px" }}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", color: "#bbb", marginLeft: "auto" }}>{new Date(r.createdAt).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}</span>
              </div>
              <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", lineHeight: 1.8, color: "#555", margin: 0 }}>{r.text}</p>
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
    <div data-scroll-reveal style={{ background: "#0A0A0A", padding: "72px 24px" }}>
      <div style={{ maxWidth: "620px", margin: "0 auto", textAlign: "center" }}>
        <SectionLabel label="Stay In The Loop" />
        <Heading light style={{ marginBottom: "12px" }}>Be First To Know Every Drop</Heading>
        <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", lineHeight: 1.75, color: "rgba(255,255,255,0.5)", margin: "0 0 28px" }}>New pieces drop without warning. Put your email in and be the first to know before it sells out.</p>
        {status === "done" ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", color: "#8B0000", fontFamily: "'DM Sans', sans-serif", fontSize: "14px", fontWeight: 600 }}>
            <Check size={18} strokeWidth={2.5} /> You are in. Watch your inbox.
          </div>
        ) : (
          <div style={{ display: "flex" }}>
            <input type="email" placeholder="your@email.com" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()} style={{ flex: 1, background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)", borderRight: "none", outline: "none", padding: "14px 18px", fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#fff" }} />
            <Btn onClick={submit} disabled={status === "loading"} style={{ padding: "14px 24px" }}>{status === "loading" ? "..." : "JOIN"}</Btn>
          </div>
        )}
        {status === "error" && <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#f88", margin: "8px 0 0" }}>Could not save your email right now. The backend is not live yet. Once the Supabase edge function is deployed this will work.</p>}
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
        animation: `dropsScroll ${products.length * 8}s linear infinite`,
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
        .drops-track { align-items: stretch; padding: 8px 2px 12px; }
        .drops-card { overflow: hidden; border-radius: 10px; box-shadow: 0 12px 26px rgba(0,0,0,0.26); transition: transform 220ms ease, box-shadow 220ms ease; }
        .drops-card:hover { transform: translateY(-5px); box-shadow: 0 18px 34px rgba(0,0,0,0.38); }
        @media (prefers-reduced-motion: reduce) {
          .drops-track, .drops-card { animation: none !important; transition: none !important; }
        }
      `}</style>
    </div>
  );
}
// ─── HOME PAGE ────────────────────────────────────────────────────────────────
function HomePage({ products, heroPhotos, reviews, categories, setPage, onCategoryClick, onView, user, getToken, onAuthClick }: {
  products: Product[]; heroPhotos: HeroPhoto[]; reviews: Review[]; categories: string[];
  setPage: (p: Page) => void; onCategoryClick: (category: string) => void; onView: (p: Product) => void;
  user: AuthUser | null; getToken: () => Promise<string | null>; onAuthClick: () => void;
}) {
  const nav = (p: Page) => { setPage(p); window.scrollTo(0, 0); };
  const featured = products
    .filter(p => !p.isSold)
    .sort((first, second) => {
      const firstNumber = Number(first.code.match(/\d+/)?.[0] ?? Number.MAX_SAFE_INTEGER);
      const secondNumber = Number(second.code.match(/\d+/)?.[0] ?? Number.MAX_SAFE_INTEGER);
      return firstNumber - secondNumber || first.code.localeCompare(second.code);
    });
  return (
    <>
      <HeroSlideshow products={products} heroPhotos={heroPhotos} categories={categories} setPage={setPage} onCategoryClick={onCategoryClick} />

      <TreeHero products={products} onView={onView} />

      <section className="latest-drops-section" data-scroll-reveal style={{ padding: "72px 24px" }}>
        <div style={{ maxWidth: "1320px", margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: "24px", flexWrap: "wrap", gap: "16px" }}>
          <div><Heading style={{ color: "#83A36D", marginBottom: 0 }}>Latest Drops</Heading></div>
          <button className="latest-drops-link" onClick={() => nav("collections")}>VIEW ALL PIECES <ArrowRight size={13} /></button>
        </div>
        {featured.length > 0 ? (
          <LatestDropsCarousel products={featured} onView={onView} />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "20px" }} className="preview-grid">
            {[1, 2, 3].map(i => (
              <div key={i} style={{ aspectRatio: "3/4", background: "#F5F5F5", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "12px", border: "1px dashed #D8D8D8" }}>
                <div style={{ width: "48px", height: "48px", borderRadius: "50%", background: "#EBEBEB" }} />
                <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: "14px", color: "#C0C0C0", letterSpacing: "0.12em", margin: 0, textTransform: "uppercase" }}>Coming Soon</p>
              </div>
            ))}
          </div>
        )}
        </div>
      </section>

      <section className="delivery-section" data-scroll-reveal>
        <div className="delivery-panel delivery-grid">
          <div className="delivery-copy">
            <p className="delivery-eyebrow">Getting your order</p>
            <DeliveryTitle />
            <p className="delivery-description">Wherever you are in Kenya, your order gets to you. Browse the collection, pick what you want, and send it to us on WhatsApp.</p>
            <Btn onClick={() => { setPage("collections"); window.scrollTo(0, 0); }} style={{ fontSize: "12px", padding: "14px 28px", background: "#183A18" }}>
              SHOP NOW <ArrowRight size={14} strokeWidth={2.5} />
            </Btn>
          </div>
          <div className="delivery-options">
            {[{ title: "Pick Up Mtaani", desc: "Choose from over 3,000 collection points across Kenya. We will text you when your parcel is ready to collect.", color: "cherry" }, { title: "Countrywide delivery", desc: "From Mombasa to Kisumu to Eldoret. We pack your order with care and send it your way.", color: "green" }].map(card => (
              <article key={card.title} className={`delivery-option delivery-option-${card.color}`}>
                <span className="delivery-option-mark" aria-hidden="true">ML</span>
                <p className="delivery-option-title">{card.title}</p>
                <p className="delivery-option-description">{card.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <ReviewsSection reviews={reviews} user={user} getToken={getToken} onAuthClick={onAuthClick} setPage={setPage} />
      <EmailSignup />

      <div data-scroll-reveal style={{ position: "relative", background: "#E7DFC0", padding: "40px 24px 36px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: "24px", textAlign: "center" }}>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "5px", background: "linear-gradient(90deg, #731E1C 0 20%, #D83A3F 20% 40%, #E7DFC0 40% 60%, #83A36D 60% 80%, #183A18 80% 100%)" }} />
        <div>
          <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "clamp(18px, 3vw, 26px)", color: "#731E1C", margin: "0 0 4px", letterSpacing: "0.06em", textTransform: "uppercase" }}>Got questions? We are one call away.</p>
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#183A18", margin: 0 }}>Monday to Saturday, 8AM to 9PM</p>
        </div>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center" }}>
          <a href={`https://wa.me/${WA}?text=Hi! I would like to order from MistredeLume`} target="_blank" rel="noreferrer" style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", fontWeight: 700, letterSpacing: "0.12em", background: "#183A18", color: "#fff", padding: "13px 28px", textDecoration: "none" }}>WHATSAPP US</a>
        </div>
      </div>
    </>
  );
}

// ─── COLLECTIONS PAGE ─────────────────────────────────────────────────────────
function CollectionsPage({ products, categories, onView, initialCategory = "All" }: { products: Product[]; categories: string[]; onView: (p: Product) => void; initialCategory?: string }) {
  const [cat, setCat] = useState(initialCategory);
  useEffect(() => { setCat(categories.includes(initialCategory) ? initialCategory : "All"); }, [categories, initialCategory]);
  const [density, setDensity] = useState<"large" | "standard" | "compact">("standard");
  const colWidths = { large: "minmax(320px, 1fr)", standard: "minmax(260px, 1fr)", compact: "minmax(180px, 1fr)" };

  const byOldestCode = (first: Product, second: Product) => {
    const firstNumber = Number(first.code.match(/\d+/)?.[0] ?? Number.MAX_SAFE_INTEGER);
    const secondNumber = Number(second.code.match(/\d+/)?.[0] ?? Number.MAX_SAFE_INTEGER);
    return firstNumber - secondNumber || first.code.localeCompare(second.code);
  };
  const saleItems = products.filter(p => p.tag === "Sale" && !p.isSold).sort(byOldestCode);
  const nonSale = cat === "All" ? products.filter(p => p.tag !== "Sale") : products.filter(p => p.category === cat && p.tag !== "Sale");
  const available = nonSale.filter(p => !p.isSold).sort(byOldestCode);
  const sold = nonSale.filter(p => p.isSold).sort(byOldestCode);

  return (
    <div className="collections-page">
      <header className="collections-hero">
        <div className="collections-hero-content">
          <span className="collections-brand">MistredeLume</span>
          <h1>Collections</h1>
          <p>Everything we have got. Pick what speaks to you.</p>
        </div>
        <div className="collections-cubes" aria-label="Featured categories">
          {["Pajama", "Hoodie", "Sweatpant"].map((category, index) => (
            <div className={`collections-board-wrap collections-board-wrap-${index + 1}`} key={category} aria-label={`${category} wooden hanging sign`}>
              <span className="collections-board-rope collections-board-rope-left" aria-hidden="true" />
              <span className="collections-board-rope collections-board-rope-right" aria-hidden="true" />
              <div className="collections-wood-board">
                <small>MISTREDELUME</small>
                <strong>{category}</strong>
                <span>RARE · VIBRANT</span>
              </div>
            </div>
          ))}
        </div>
      </header>
      <div className="collections-content">

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "40px" }}>
  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
    {["All", ...categories].map(c => (
      <button className={`collections-filter${cat === c ? " is-active" : ""}`} key={c} onClick={() => setCat(c)} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", padding: "9px 20px", border: `1.5px solid ${cat === c ? BRAND : "#D0D0D0"}`, background: cat === c ? BRAND : "#fff", color: cat === c ? "#fff" : "#444", cursor: "pointer", transition: "all 0.2s", textTransform: "uppercase" }}>{c}</button>
    ))}
  </div>
        
  <div style={{ display: "flex", gap: "6px" }}>
    {([["large", Grid2x2], ["standard", LayoutGrid], ["compact", Grid3x3]] as const).map(([d, Icon]) => (
      <button className={`collections-density${density === d ? " is-active" : ""}`} key={d} onClick={() => setDensity(d)} title={d} style={{ background: density === d ? BRAND : "#F2F2F2", border: `1px solid ${density === d ? BRAND : "#D0D0D0"}`, cursor: "pointer", padding: "8px", display: "flex", color: density === d ? "#fff" : "#666" }}>
        <Icon size={16} strokeWidth={1.8} />
      </button>
    ))}
  </div>
</div>

      {available.length > 0 && <div className="product-grid" data-density={density} style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, ${colWidths[density]})`, gap: density === "compact" ? "12px" : "20px" }}>{available.map(p => <ProductCard key={p.id} product={p} onView={() => onView(p)} />)}</div>}
      {available.length === 0 && sold.length === 0 && saleItems.length === 0 && (
        <div style={{ textAlign: "center", padding: "80px 0" }}><p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "15px", color: "#999" }}>Nothing here yet. Check back soon.</p></div>
      )}

      {/* Sale section — pieces moved here from admin when you want to clear stock */}
      {saleItems.length > 0 && (
        <div style={{ paddingTop: "56px", marginTop: "56px", borderTop: `3px solid #2e7d32` }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px", marginBottom: "28px" }}>
            <div>
              <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.26em", color: "#2e7d32", margin: "0 0 6px", textTransform: "uppercase" }}>Reduced to Clear</p>
              <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: "clamp(24px, 3.5vw, 40px)", color: "#0A0A0A", margin: 0, letterSpacing: "0.04em", textTransform: "uppercase", lineHeight: 1 }}>Sale</h2>
            </div>
            <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, background: "#2e7d32", color: "#fff", padding: "5px 12px", letterSpacing: "0.12em" }}>LIMITED TIME</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, ${colWidths[density]})`, gap: density === "compact" ? "12px" : "20px" }}>
            {saleItems.map(p => <ProductCard key={p.id} product={p} onView={() => onView(p)} />)}
          </div>
        </div>
      )}
      {sold.length > 0 && (
        <div style={{ paddingTop: "48px", marginTop: "48px", borderTop: "1px solid rgba(0,0,0,0.08)" }}>
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.22em", color: "#bbb", margin: "0 0 24px", textTransform: "uppercase" }}>Already Gone</p>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, ${colWidths[density]})`, gap: density === "compact" ? "12px" : "20px" }}>{sold.map(p => <ProductCard key={p.id} product={p} onView={() => {}} />)}</div>
        </div>
      )}
      </div>
    </div>
  );
}

// ─── NEW IN PAGE ──────────────────────────────────────────────────────────────
function NewInPage({ products, announcements, categories, onView }: { products: Product[]; announcements: Announcement[]; categories: string[]; onView: (p: Product) => void }) {
  const [cat, setCat] = useState("All");
  const [density, setDensity] = useState<"large" | "standard" | "compact">("standard");
  const colWidths = { large: "minmax(320px, 1fr)", standard: "minmax(260px, 1fr)", compact: "minmax(180px, 1fr)" };
  const newIn = products
    .filter(p => p.isNewIn && !p.isSold && (cat === "All" || p.category === cat))
    .sort((first, second) => {
      const firstNumber = Number(first.code.match(/\d+/)?.[0] ?? Number.MAX_SAFE_INTEGER);
      const secondNumber = Number(second.code.match(/\d+/)?.[0] ?? Number.MAX_SAFE_INTEGER);
      return firstNumber - secondNumber || first.code.localeCompare(second.code);
    });
  return (
    <div className="collections-page new-in-page">
      <header className="collections-hero">
        <div className="collections-hero-content">
          <span className="collections-brand">MistredeLume</span>
          <h1>New In</h1>
          <p>The latest additions. Be quick before they go.</p>
        </div>
        <div className="collections-cubes" aria-label="Featured categories">
          {["Pajama", "Hoodie", "Sweatpant"].map((category, index) => (
            <div className={`collections-board-wrap collections-board-wrap-${index + 1}`} key={category} aria-label={`${category} wooden hanging sign`}>
              <span className="collections-board-rope collections-board-rope-left" aria-hidden="true" />
              <span className="collections-board-rope collections-board-rope-right" aria-hidden="true" />
              <div className="collections-wood-board">
                <small>MISTREDELUME</small>
                <strong>{category}</strong>
                <span>RARE · VIBRANT</span>
              </div>
            </div>
          ))}
        </div>
      </header>
      <div className="collections-content new-in-content">
      <div className="new-in-toolbar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "40px" }}>
        <div className="new-in-categories" aria-label="Filter new arrivals by category">
        {["All", ...categories].map(category => (
          <button
            className={`collections-filter${cat === category ? " is-active" : ""}`}
            key={category}
            type="button"
            aria-pressed={cat === category}
            onClick={() => setCat(category)}
            style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", padding: "9px 20px", border: `1.5px solid ${cat === category ? BRAND : "#D0D0D0"}`, background: cat === category ? BRAND : "#fff", color: cat === category ? "#fff" : "#444", cursor: "pointer", transition: "all 0.2s", textTransform: "uppercase" }}
          >
            {category}
          </button>
        ))}
        </div>
        <div style={{ display: "flex", gap: "6px" }} aria-label="Product grid density">
          {([["large", Grid2x2], ["standard", LayoutGrid], ["compact", Grid3x3]] as const).map(([size, Icon]) => (
            <button
              className={`collections-density${density === size ? " is-active" : ""}`}
              key={size}
              type="button"
              onClick={() => setDensity(size)}
              title={`${size} grid`}
              aria-label={`${size} grid`}
              aria-pressed={density === size}
              style={{ background: density === size ? BRAND : "#F2F2F2", border: `1px solid ${density === size ? BRAND : "#D0D0D0"}`, cursor: "pointer", padding: "8px", display: "flex", color: density === size ? "#fff" : "#666" }}
            >
              <Icon size={16} strokeWidth={1.8} />
            </button>
          ))}
        </div>
      </div>
      {announcements.length > 0 && (
        <div style={{ marginBottom: "40px", display: "flex", flexDirection: "column", gap: "12px" }}>
          {announcements.map(a => (
            <div key={a.id} className="new-in-announcement" style={{ background: "#FFF8F8", borderLeft: `3px solid ${BRAND}`, padding: "16px 20px" }}>
              <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "15px", color: BRAND, margin: "0 0 4px", letterSpacing: "0.06em", textTransform: "uppercase" }}>{a.title}</p>
              {a.body && <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#444", margin: 0, lineHeight: 1.65 }}>{a.body}</p>}
            </div>
          ))}
        </div>
      )}
      {newIn.length > 0 ? (
        <div className="product-grid" data-density={density} style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, ${colWidths[density]})`, gap: density === "compact" ? "12px" : "20px" }}>{newIn.map(p => <ProductCard key={p.id} product={p} onView={() => onView(p)} />)}</div>
      ) : (
        <div style={{ textAlign: "center", padding: "80px 0" }}>
          <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "22px", color: "#ccc", margin: "0 0 8px", letterSpacing: "0.06em" }}>NOTHING NEW YET</p>
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#999", margin: 0 }}>Sign up for drops below to be first when we post something.</p>
        </div>
      )}
      </div>
    </div>
  );
}

// ─── OUR STORY PAGE ───────────────────────────────────────────────────────────
function OurStoryPage() {
  return (
    <div className="our-story-page">
      <header className="collections-hero story-hero">
        <div className="collections-hero-content">
          <span className="collections-brand">MistredeLume</span>
          <h1>Our Story</h1>
          <p>Where the name, the flower, and the founder meet.</p>
        </div>
        <div className="collections-cubes" aria-label="Our story and founder">
          {["Story", "Founder"].map((label, index) => (
            <div className={`collections-board-wrap collections-board-wrap-${index + 1}`} key={label} aria-label={`${label} wooden hanging sign`}>
              <span className="collections-board-rope collections-board-rope-left" aria-hidden="true" />
              <span className="collections-board-rope collections-board-rope-right" aria-hidden="true" />
              <div className="collections-wood-board">
                <small>MISTREDELUME</small>
                <strong>{label}</strong>
                <span>RARE · VIBRANT</span>
              </div>
            </div>
          ))}
        </div>
      </header>
      <div className="story-grid">
        <div className="story-flower">
          <div className="story-flower-frame">
            <img
              src="/images/mistredelume-roses.png"
              alt="A vivid garden filled with deep red roses"
            />
            <div className="story-flower-caption">
              <p>Rare. Vibrant. Yours.</p>
              <span>Find something that feels like you</span>
            </div>
          </div>
        </div>
        <div className="story-copy">
          <h1>A thrift store<br />for rare finds.</h1>
          <p className="story-opening">MistredeLume is an online thrift store for pre-loved clothes and pieces with character. Find something rare, make it yours. Rare. Vibrant. Yours.</p>
          <p className="story-flower-note">Mistrede takes inspiration from flowers that feel rare, vivid, and full of character.</p>
        </div>
      </div>
      <section className="founder-section">
        <div className="founder-portrait-wrap">
          <img src="/images/valentine-sidi.png" alt="Valentine Sidi, founder of MistredeLume" className="founder-portrait" />
        </div>
        <div className="founder-copy">
          <SectionLabel label="The Founder" />
          <h2>Valentine Sidi</h2>
          <p className="founder-role">Computer science student, currently undertaking software engineering studies at Moringa School</p>
          <p>I started MistredeLume while helping my mother find a way to sell her clothes online. In my first year studying computer science, I built this website. It was my first website build, and I learned a lot by working through each new challenge.</p>
          <p>Now MistredeLume is an online thrift store for rare finds that let people express themselves. I am still learning as I build, and I am proud this first project grew into something that can help my mother and bring great pieces to others.</p>
        </div>
      </section>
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
      <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#999", margin: "0 0 36px" }}>{user.email}</p>

      {isRepeatBuyer && (
        <div style={{ background: "#FFF8F0", borderLeft: `3px solid #E8A000`, padding: "16px 20px", marginBottom: "36px" }}>
          <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "14px", color: "#B07A00", margin: "0 0 4px", letterSpacing: "0.06em", textTransform: "uppercase" }}>Repeat Buyer Discount</p>
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#555", margin: 0, lineHeight: 1.6 }}>
            You have ordered from us before. Mention this when you WhatsApp your next order and we will give you a discount. Thank you for coming back.
          </p>
        </div>
      )}

      <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "18px", color: "#0A0A0A", margin: "0 0 20px", letterSpacing: "0.06em", textTransform: "uppercase", borderBottom: `2px solid ${BRAND}`, paddingBottom: "8px", display: "inline-block" }}>Order History</h2>

      {loading ? (
        <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#999" }}>Loading your orders...</p>
      ) : orders.length === 0 ? (
        <div style={{ padding: "40px 32px", border: "1px dashed #D8D8D8", textAlign: "center" }}>
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#bbb", margin: "0 0 16px" }}>No orders yet. Start shopping.</p>
          <Btn onClick={() => setPage("collections")}>BROWSE COLLECTIONS</Btn>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {orders.map(o => (
            <div key={o.id} style={{ padding: "16px 20px", border: "1px solid rgba(0,0,0,0.08)", borderLeft: `3px solid ${o.status === "fulfilled" ? "#2e7d32" : o.status === "cancelled" ? "#c00" : BRAND}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "8px" }}>
                <div>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "4px" }}>
                    <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, color: BRAND, letterSpacing: "0.14em" }}>{o.productCode}</span>
                  </div>
                  <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "16px", color: "#0A0A0A", margin: "0 0 2px" }}>{o.productName}</p>
                  <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#777", margin: 0 }}>{o.productPrice} — {new Date(o.createdAt).toLocaleDateString("en-KE")}</p>
                </div>
                <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.12em", padding: "5px 10px", background: o.status === "fulfilled" ? "#E8F5E9" : o.status === "cancelled" ? "#FFF0F0" : "#FFF8F0", color: o.status === "fulfilled" ? "#2e7d32" : o.status === "cancelled" ? "#c00" : "#B07A00", textTransform: "uppercase" }}>
                  {o.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ marginTop: "48px", paddingTop: "24px", borderTop: "1px solid rgba(0,0,0,0.08)", display: "flex", gap: "12px" }}>
        <button onClick={signOut} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", background: "none", color: "#999", border: "1px solid #D0D0D0", padding: "10px 20px", cursor: "pointer" }}>SIGN OUT</button>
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
      <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#666", margin: "0 0 48px", lineHeight: 1.6 }}>Everything you need to know about ordering, delivery, and getting in touch.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: "40px" }}>
        {sections.map(s => (
          <div key={s.title}>
            <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "20px", color: "#0A0A0A", margin: "0 0 16px", letterSpacing: "0.06em", textTransform: "uppercase", borderBottom: `2px solid ${BRAND}`, paddingBottom: "8px", display: "inline-block" }}>{s.title}</h2>
            <ol style={{ margin: 0, padding: "0 0 0 18px", display: "flex", flexDirection: "column", gap: "10px" }}>{s.items.map((item, i) => <li key={i} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", lineHeight: 1.75, color: "#444" }}>{item}</li>)}</ol>
          </div>
        ))}
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", paddingTop: "20px", borderTop: "1px solid rgba(0,0,0,0.08)" }}>
          <a href={`https://wa.me/${WA}?text=Hi! I need help from MistredeLume`} target="_blank" rel="noreferrer" style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", fontWeight: 700, letterSpacing: "0.12em", background: "#25D366", color: "#fff", padding: "13px 24px", textDecoration: "none" }}>WHATSAPP US</a>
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
      <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#999", margin: "0 0 48px" }}>Last updated: June 2026</p>
      <div style={{ borderLeft: `3px solid ${BRAND}`, paddingLeft: "20px", marginBottom: "40px" }}>
        <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "15px", lineHeight: 1.85, color: "#444", margin: 0 }}>We keep this simple. MistredeLume is a student-run brand and we only collect what we actually need to run the business.</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
        {sections.map(s => (
          <div key={s.title}>
            <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "17px", color: "#0A0A0A", margin: "0 0 10px", letterSpacing: "0.06em", textTransform: "uppercase" }}>{s.title}</h2>
            <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", lineHeight: 1.82, color: "#555", margin: 0 }}>{s.body}</p>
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
      <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#999", margin: "0 0 48px" }}>Last updated: June 2026</p>
      <div style={{ borderLeft: `3px solid ${BRAND}`, paddingLeft: "24px", marginBottom: "40px" }}>
        <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "15px", lineHeight: 1.85, color: "#444", margin: 0 }}>We do not accept returns or offer refunds as a standard policy.</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
        {[
          { title: "Before You Order", body: "Read the product description carefully. Check the price, category, and photos including the back view. If you have questions about sizing or the piece, WhatsApp us before ordering." },
          { title: "If Something Goes Wrong", body: "If you receive the wrong item, contact us immediately on WhatsApp. We will look into it and work with you. We are not going to ignore you." },
          { title: "What We Cannot Do", body: "We cannot accept returns for change of mind, wrong size chosen. Please order carefully." },
          { title: "How to Reach Us", body: `WhatsApp or call ${PHONE}. Monday to Saturday, 8AM to 9PM. Tell us within 24 hours of picking up your order.` },
        ].map(s => (
          <div key={s.title}>
            <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "17px", color: "#0A0A0A", margin: "0 0 10px", letterSpacing: "0.06em", textTransform: "uppercase" }}>{s.title}</h2>
            <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", lineHeight: 1.82, color: "#555", margin: 0 }}>{s.body}</p>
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
      <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#999", margin: "0 0 48px" }}>Last updated: July 2026</p>
      <div style={{ borderLeft: `3px solid ${BRAND}`, paddingLeft: "20px", marginBottom: "40px" }}>
        <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "15px", lineHeight: 1.85, color: "#444", margin: 0 }}>We keep this simple too. Using this site or creating an account means you agree to the points below.</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
        {sections.map(s => (
          <div key={s.title}>
            <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "17px", color: "#0A0A0A", margin: "0 0 10px", letterSpacing: "0.06em", textTransform: "uppercase" }}>{s.title}</h2>
            <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", lineHeight: 1.82, color: "#555", margin: 0 }}>{s.body}</p>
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
      await api("/admin/verify", { method: "POST", body: JSON.stringify({ adminPassword: pw }) });
      setAuthed(true);
    } catch (e: any) {
      if (e.message === "Unauthorized") {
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
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", color: "#bbb", marginTop: "14px", lineHeight: 1.6 }}>Karibu MistredeLume Admin.</p>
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
          <button onClick={setupStorage} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", color: "#666", background: "none", border: "1px solid #D0D0D0", cursor: "pointer", padding: "7px 14px" }}>Setup Image Storage</button>
          <button onClick={() => { setAuthed(false); setPw(""); }} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", color: "#999", background: "none", border: "none", cursor: "pointer" }}>Sign out</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: "0", borderBottom: "2px solid #E8E8E8", marginBottom: "36px", flexWrap: "wrap" }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => {
            setTab(t.id);
            if (t.id === "orders") loadOrders();
            if (t.id === "hero-photos") loadHeroPhotos();
            if (t.id === "reviews") loadReviews();
          }} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", padding: "12px 20px", background: "none", border: "none", cursor: "pointer", color: tab === t.id ? BRAND : "#777", borderBottom: tab === t.id ? `2px solid ${BRAND}` : "2px solid transparent", marginBottom: "-2px", textTransform: "uppercase" }}>{t.label}</button>
        ))}
      </div>

      {/* PRODUCTS */}
      {tab === "products" && (
        <div>
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#999", marginBottom: "16px" }}>{products.filter(p => !p.isSold).length} available, {products.filter(p => p.isSold).length} sold</p>
          {products.length === 0 && <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#999" }}>No products yet. Go to Add New to upload your first piece.</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {products.map(p => (
              <div key={p.id} style={{ display: "flex", alignItems: "center", gap: "16px", padding: "14px 18px", border: "1px solid rgba(0,0,0,0.08)", background: p.isSold ? "#FFF8F8" : "#fff" }}>
                <img src={p.frontImage} alt={p.name} style={{ width: "52px", height: "65px", objectFit: "cover", background: "#F2F2F2", flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "2px" }}>
                    <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, color: BRAND, letterSpacing: "0.14em" }}>{p.code}</span>
                    <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", color: "#999" }}>{p.isSold ? "SOLD" : "Available"}</span>
                  </div>
                  <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "16px", color: "#0A0A0A", margin: "0 0 1px" }}>{p.name}</p>
                  <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", color: "#999", margin: 0 }}>{p.category} — {p.price}</p>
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
                    style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.08em", padding: "7px 12px", background: p.showInSlideshow ? "#EEF2FF" : "#F5F5F5", color: p.showInSlideshow ? "#3730a3" : "#888", border: `1px solid ${p.showInSlideshow ? "#3730a3" : "#D0D0D0"}`, cursor: "pointer", opacity: loading ? 0.5 : 1 }}>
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
                      style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.08em", padding: "7px 12px", background: "#F0FFF4", color: "#2e7d32", border: "1px solid #2e7d32", cursor: "pointer", opacity: loading ? 0.5 : 1 }}>
                      MOVE TO SALE
                    </button>
                  )}
                  <button onClick={() => toggleSold(p)} disabled={loading} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.1em", padding: "7px 14px", background: p.isSold ? "#E8F5E9" : "#FFF0F0", color: p.isSold ? "#2e7d32" : BRAND, border: `1px solid ${p.isSold ? "#2e7d32" : BRAND}`, cursor: "pointer", opacity: loading ? 0.5 : 1 }}>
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
            <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", lineHeight: 1.7, color: "#555", margin: 0 }}>After adding a product, it gets a code automatically starting from M1. Use that code when you post on TikTok or Instagram so people can find it by searching the code on the site.</p>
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
                  <button onClick={() => frontRef.current?.click()} disabled={uploadingFront} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.14em", padding: "8px 14px", background: "#F2F2F2", border: "1px solid #D0D0D0", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", opacity: uploadingFront ? 0.5 : 1 }}>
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
                  <button onClick={() => backRef.current?.click()} disabled={uploadingBack} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.14em", padding: "8px 14px", background: "#F2F2F2", border: "1px solid #D0D0D0", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", opacity: uploadingBack ? 0.5 : 1 }}>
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
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#666", marginBottom: "24px", lineHeight: 1.7 }}>Add or remove categories. These appear in the Collections filter. Default categories are Hoodies, Sweatpants, and Dresses. Add more whenever you expand.</p>
          <div style={{ display: "flex", gap: "10px", marginBottom: "24px" }}>
            <input value={newCat} onChange={e => setNewCat(e.target.value)} onKeyDown={e => e.key === "Enter" && addCategory()} placeholder="New category, e.g. Jackets" style={{ ...field, flex: 1 }} />
            <Btn onClick={addCategory}><Plus size={14} /> ADD</Btn>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {localCats.map(cat => (
              <div key={cat} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", border: "1px solid rgba(0,0,0,0.08)" }}>
                <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "15px", color: "#0A0A0A", letterSpacing: "0.04em" }}>{cat}</span>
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
          {announcements.length === 0 && <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#999" }}>No announcements yet.</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {announcements.map(a => (
              <div key={a.id} style={{ display: "flex", gap: "16px", alignItems: "flex-start", padding: "14px 18px", border: "1px solid rgba(0,0,0,0.08)", borderLeft: `3px solid ${BRAND}` }}>
                <div style={{ flex: 1 }}>
                  <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "15px", color: "#0A0A0A", margin: "0 0 2px" }}>{a.title}</p>
                  {a.body && <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#777", margin: 0 }}>{a.body}</p>}
                  <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", color: "#bbb", margin: "4px 0 0" }}>{new Date(a.createdAt).toLocaleDateString()}</p>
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
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#666", marginBottom: "20px", lineHeight: 1.7 }}>Orders appear here when someone taps ORDER VIA WHATSAPP or sends their cart. Mark as fulfilled once dispatched. Mark as sold the product separately in the Products tab.</p>
          {orders.length === 0 && <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#999" }}>No orders yet.</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {orders.map(o => (
              <div key={o.id} style={{ padding: "16px 18px", border: "1px solid rgba(0,0,0,0.08)", display: "flex", gap: "20px", flexWrap: "wrap", alignItems: "center", borderLeft: `3px solid ${o.status === "fulfilled" ? "#2e7d32" : o.status === "cancelled" ? "#c00" : BRAND}` }}>
                <div style={{ flex: 1, minWidth: "180px" }}>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "4px" }}>
                    <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, color: BRAND, letterSpacing: "0.14em" }}>{o.productCode}</span>
                  </div>
                  <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 500, fontSize: "16px", color: "#0A0A0A", margin: "0 0 2px" }}>{o.productName}</p>
                  <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#777", margin: 0 }}>{o.productPrice} — {new Date(o.createdAt).toLocaleDateString("en-KE")}</p>
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, letterSpacing: "0.12em", padding: "5px 10px", background: o.status === "fulfilled" ? "#E8F5E9" : o.status === "cancelled" ? "#FFF0F0" : "#FFF8F0", color: o.status === "fulfilled" ? "#2e7d32" : o.status === "cancelled" ? "#c00" : "#B07A00", textTransform: "uppercase" }}>{o.status}</span>
                  {o.status === "pending" && (
                    <>
                      <button onClick={() => updateOrderStatus(o.id, "fulfilled")} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, padding: "6px 12px", background: "#E8F5E9", color: "#2e7d32", border: "1px solid #2e7d32", cursor: "pointer" }}>MARK FULFILLED</button>
                      <button onClick={() => updateOrderStatus(o.id, "cancelled")} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, padding: "6px 12px", background: "#FFF0F0", color: "#c00", border: "1px solid #c00", cursor: "pointer" }}>CANCEL</button>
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
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#666", marginBottom: "24px", lineHeight: 1.7 }}>
            Upload any photos you want to appear in the home page slideshow - group photos, children home visits, behind the scenes. They rotate alongside product teasers.
          </p>
          <div style={{ maxWidth: "520px", marginBottom: "32px" }}>
            <label style={lbl}>Upload a Photo</label>
            <input ref={heroPhotoRef} type="file" accept="image/*,video/*" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) uploadHeroPhoto(f); }} />
            <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
              <button onClick={() => heroPhotoRef.current?.click()} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", fontWeight: 700, letterSpacing: "0.14em", padding: "10px 18px", background: "#F2F2F2", border: "1px solid #D0D0D0", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                <Upload size={13} /> Upload Photo
              </button>
              <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "#999", alignSelf: "center" }}>or paste a URL below</span>
            </div>
            <input value={heroPhotoUrl} onChange={e => setHeroPhotoUrl(e.target.value)} placeholder="https://... image URL" style={{ ...field, marginBottom: "10px" }} />
            <label style={{ ...lbl, marginTop: "6px" }}>Caption (optional)</label>
            <input value={heroPhotoCaption} onChange={e => setHeroPhotoCaption(e.target.value)} placeholder="e.g. Our visit to Kibera children home" style={{ ...field, marginBottom: "14px" }} />
            <Btn onClick={() => addHeroPhoto(heroPhotoUrl)} disabled={!heroPhotoUrl}><Plus size={13} /> ADD TO SLIDESHOW</Btn>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "12px" }}>
            {localHeroPhotos.length === 0 && <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#999", gridColumn: "1/-1" }}>No slideshow photos yet.</p>}
            {localHeroPhotos.map(photo => (
              <div key={photo.id} style={{ position: "relative", border: "1px solid rgba(0,0,0,0.08)", overflow: "hidden" }}>
                <img src={photo.imageUrl} alt={photo.caption} style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", display: "block" }} />
                {photo.caption && <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", color: "#555", padding: "8px 10px", margin: 0, background: "#FAFAFA" }}>{photo.caption}</p>}
                <button onClick={() => deleteHeroPhoto(photo.id)} style={{ position: "absolute", top: "6px", right: "6px", background: "rgba(0,0,0,0.65)", border: "none", cursor: "pointer", color: "#fff", padding: "5px", display: "flex", borderRadius: "2px" }}><Trash2 size={13} strokeWidth={1.8} /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REVIEWS */}
      {tab === "reviews" && (
        <div>
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#666", marginBottom: "20px", lineHeight: 1.7 }}>
            Reviews submitted by customers. Approve before they go live on the site. Delete anything that is spam or inappropriate.
          </p>
          {localReviews.length === 0 && <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "14px", color: "#999" }}>No reviews yet.</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {localReviews.map(r => (
              <div key={r.id} style={{ padding: "16px 18px", border: "1px solid rgba(0,0,0,0.08)", display: "flex", gap: "16px", alignItems: "flex-start", borderLeft: `3px solid ${r.approved ? "#2e7d32" : "#D0D0D0"}` }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "4px" }}>
                    <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "15px", color: "#0A0A0A" }}>{r.name}</span>
                    <span style={{ color: BRAND, fontSize: "13px" }}>{"★".repeat(r.rating)}</span>
                    <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, padding: "3px 8px", background: r.approved ? "#E8F5E9" : "#F5F5F5", color: r.approved ? "#2e7d32" : "#999", letterSpacing: "0.1em" }}>{r.approved ? "LIVE" : "PENDING"}</span>
                  </div>
                  <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", color: "#555", margin: "0 0 4px", lineHeight: 1.6 }}>{r.text}</p>
                  <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", color: "#bbb", margin: 0 }}>{new Date(r.createdAt).toLocaleDateString()}</p>
                </div>
                <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                  <button onClick={() => approveReview(r.id, !r.approved)} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "10px", fontWeight: 700, padding: "6px 12px", background: r.approved ? "#F5F5F5" : "#E8F5E9", color: r.approved ? "#999" : "#2e7d32", border: `1px solid ${r.approved ? "#D0D0D0" : "#2e7d32"}`, cursor: "pointer" }}>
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
          <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: "26px", color: "#fff", margin: "0 0 8px", letterSpacing: "0.1em" }}>MistredeLume</p>
          <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", lineHeight: 1.7, color: "rgba(255,255,255,0.4)", margin: "0 0 16px" }}>An online thrift store. Rare finds. Rare. Vibrant. Yours.</p>
          <a href={`tel:${WA}`} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "13px", fontWeight: 600, color: "rgba(255,255,255,0.22)", textDecoration: "none", display: "flex", alignItems: "center", gap: "8px" }}><Phone size={13} />{PHONE}</a>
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
              <p style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "13px", letterSpacing: "0.18em", color: "#fff", margin: "0 0 16px", textTransform: "uppercase" }}>{col.head}</p>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
               {col.items.map(item => (
                  <button key={item.l} onClick={() => nav(item.p)} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "rgba(255,255,255,0.4)", background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left", transition: "color 0.2s" }} onMouseEnter={e => (e.currentTarget.style.color = "#fff")} onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.4)")}>{item.l}</button>
               ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ maxWidth: "1320px", margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: "24px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
        <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", color: "rgba(255,255,255,0.22)", margin: 0 }}>
          © 2026 <span style={{ color: "rgba(255,255,255,0.22)" }}>MistredeLume</span>. All rights reserved. mistredelume.co.ke
        </p>
        <p style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "11px", color: "rgba(255,255,255,0.22)", margin: 0 }}>Made with love. Built in Kenya.</p>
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
  const goToCategory = (category: string) => {
    navigate(`/collections?category=${encodeURIComponent(category)}`);
    window.scrollTo(0, 0);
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

  useEffect(() => {
    const revealTargets = document.querySelectorAll<HTMLElement>("[data-scroll-reveal]");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || !("IntersectionObserver" in window)) {
      revealTargets.forEach(target => target.dataset.revealed = "true");
      return;
    }

    document.documentElement.classList.add("scroll-reveal-ready");
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          (entry.target as HTMLElement).dataset.revealed = "true";
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -36px 0px" });

    revealTargets.forEach(target => observer.observe(target));
    return () => {
      observer.disconnect();
      document.documentElement.classList.remove("scroll-reveal-ready");
    };
  }, [page]);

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
        @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@300;400;500;600;700&family=DM+Sans:wght@300;400;500;600;700&family=UnifrakturCook:wght@700&display=swap');
        html { scroll-behavior: smooth; scrollbar-color: #a0a0a0 #242424; scrollbar-width: thin; }
        * { box-sizing: border-box; }
        .nav-action-button { transition: color 180ms ease, transform 180ms ease; }
        .nav-action-button:hover { color: #8B0000 !important; transform: translateY(-2px) scale(1.08); }
        .nav-action-button:active { transform: scale(0.92); }
        .nav-action-button:focus-visible { outline: 2px solid #8B0000; outline-offset: 3px; }
        .search-overlay, .auth-overlay { animation: modal-backdrop-in 220ms ease both; }
        .search-panel, .auth-panel { animation: modal-panel-in 260ms cubic-bezier(0.2, 0.75, 0.25, 1) both; }
        .cart-backdrop { animation: modal-backdrop-in 220ms ease both; }
        .cart-panel { animation: cart-panel-in 280ms cubic-bezier(0.2, 0.75, 0.25, 1) both; }
        .search-categories { flex: 0 0 auto; padding: 14px 18px 18px; border-top: 1px solid rgba(0,0,0,0.08); background: #fff; }
        .search-categories > p { margin: 0 0 10px; color: #777; font-family: 'DM Sans', sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
        .search-category-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; max-height: 210px; overflow-y: auto; }
        .search-category-card { position: relative; min-width: 0; aspect-ratio: 1.65; overflow: hidden; padding: 0; border: 0; background: #183A18; color: #fff; cursor: pointer; text-align: left; }
        .search-category-card img { width: 100%; height: 100%; display: block; object-fit: cover; transition: transform 280ms ease; }
        .search-category-card::after { position: absolute; inset: 0; content: ""; background: linear-gradient(0deg, rgba(0,0,0,0.72), rgba(0,0,0,0.04) 85%); }
        .search-category-card span { position: absolute; z-index: 1; right: 7px; bottom: 7px; left: 7px; overflow: hidden; font-family: 'DM Sans', sans-serif; font-size: 10px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
        .search-category-card:hover img { transform: scale(1.08); }
        .search-category-card:focus-visible { outline: 2px solid #8B0000; outline-offset: 2px; }
        @keyframes modal-backdrop-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes modal-panel-in { from { opacity: 0; transform: translateY(-12px) scale(0.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes cart-panel-in { from { transform: translateX(100%); } to { transform: translateX(0); } }
        @media (prefers-reduced-motion: reduce) {
          .nav-action-button, .search-category-card img { transition: none !important; }
          .search-overlay, .auth-overlay, .search-panel, .auth-panel, .cart-backdrop, .cart-panel { animation: none !important; }
        }
        ::placeholder { color: #aaa; }
        ::-webkit-scrollbar { width: 14px; }
        ::-webkit-scrollbar-track { background: #242424; }
        ::-webkit-scrollbar-thumb { background: #a0a0a0; border: 3px solid #242424; border-radius: 999px; }
        ::-webkit-scrollbar-thumb:hover { background: #b8b8b8; }
        html.scroll-reveal-ready [data-scroll-reveal]:not([data-revealed="true"]) { opacity: 0; transform: translateY(28px); }
        [data-scroll-reveal] { transition: opacity 650ms ease, transform 650ms cubic-bezier(0.2, 0.7, 0.2, 1); }
        [data-scroll-reveal][data-revealed="true"] { opacity: 1; transform: translateY(0); }
        @media (prefers-reduced-motion: reduce) { [data-scroll-reveal] { transition: none !important; opacity: 1 !important; transform: none !important; } }
        .tree-hero { position: relative; min-height: 540px; overflow: hidden; isolation: isolate; background: #102612; color: #fff; }
        .tree-canopy-photo { position: absolute; z-index: -1; inset: 0; background-image: linear-gradient(180deg, rgba(5,18,7,0.32), rgba(4,16,6,0.12) 42%, rgba(3,14,7,0.58)), url("https://images.unsplash.com/photo-1781946343291-f535e804afea?w=1800&h=1000&fit=crop&auto=format"); background-size: cover; background-position: center 51%; }
        .tree-hero-heading { position: relative; z-index: 1; padding: 42px 24px 0; text-align: center; text-shadow: 0 2px 12px rgba(0,0,0,0.7); }
        .tree-hero-heading > span { font-family: 'DM Sans', sans-serif; font-size: 10px; font-weight: 700; letter-spacing: 0.28em; color: #E7DFC0; }
        .tree-hero-heading h2 { margin: 8px 0 3px; color: #fff; font-family: Georgia, serif; font-size: clamp(28px, 4vw, 46px); font-weight: 700; line-height: 1; }
        .tree-hero-heading p { margin: 0; color: rgba(255,255,255,0.82); font-family: 'DM Sans', sans-serif; font-size: 13px; }
        .tree-fruit-canopy { position: absolute; z-index: 2; inset: 0; perspective: 1200px; pointer-events: none; }
        .tree-fruit { position: absolute; top: 42%; display: flex; flex-direction: column; align-items: center; width: clamp(104px, 11vw, 138px); padding: 0; border: 0; background: none; color: #fff; cursor: pointer; pointer-events: auto; transform: translateX(-50%); transform-origin: 50% -24px; transform-style: preserve-3d; animation: fruit-breeze 5.8s ease-in-out infinite; }
        .tree-fruit-2, .tree-fruit-6 { animation-delay: -1.7s; }
        .tree-fruit-3, .tree-fruit-7 { animation-delay: -3.1s; }
        .tree-fruit-4 { animation-delay: -4.4s; }
        .tree-fruit-1 { left: 8%; top: 43%; }
        .tree-fruit-2 { left: 22%; top: 52%; }
        .tree-fruit-3 { left: 36%; top: 41%; }
        .tree-fruit-4 { left: 50%; top: 51%; }
        .tree-fruit-5 { left: 64%; top: 40%; }
        .tree-fruit-6 { left: 78%; top: 51%; }
        .tree-fruit-7 { left: 92%; top: 42%; }
        .tree-fruit-stem { position: absolute; top: -27px; left: 50%; width: 3px; height: 30px; border-radius: 4px; background: linear-gradient(90deg, #332113, #c0a276 45%, #46301c); box-shadow: 1px 2px 3px rgba(0,0,0,0.4); transform: translateX(-50%); }
        .tree-fruit-cube { --cube-depth: 15px; position: relative; display: block; width: 100%; height: 124px; transform: rotateY(-16deg) rotateX(5deg); transform-style: preserve-3d; transition: transform 350ms ease; filter: drop-shadow(8px 14px 8px rgba(0,0,0,0.38)); }
        .tree-cube-face { position: absolute; display: flex; box-sizing: border-box; backface-visibility: hidden; }
        .tree-cube-front { inset: 0; z-index: 2; flex-direction: column; justify-content: space-between; padding: 10px 9px; overflow: hidden; border: 1px solid rgba(255,255,255,0.32); background-image: linear-gradient(145deg, rgba(255,255,255,0.16), transparent 38%, rgba(0,0,0,0.2)); text-align: left; box-shadow: inset 0 0 0 1px rgba(0,0,0,0.14); transform: translateZ(var(--cube-depth)); }
        .tree-cube-front strong { font-family: Georgia, serif; font-size: clamp(14px, 1.6vw, 20px); line-height: 0.95; letter-spacing: -0.035em; text-transform: uppercase; overflow-wrap: anywhere; }
        .tree-cube-front > span { max-width: 100%; overflow: hidden; font-family: 'Barlow Condensed', sans-serif; font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-overflow: ellipsis; text-transform: uppercase; white-space: nowrap; }
        .tree-cube-kicker { font-family: 'DM Sans', sans-serif; font-size: 6px; font-weight: 700; letter-spacing: 0.12em; white-space: nowrap; }
        .tree-cube-price { align-self: flex-end; font-family: 'DM Sans', sans-serif; font-size: 9px; font-weight: 700; }
        .tree-cube-side { top: 0; left: calc(100% - var(--cube-depth)); width: calc(var(--cube-depth) * 2); height: 100%; align-items: center; justify-content: center; background: linear-gradient(90deg, rgba(0,0,0,0.35), rgba(255,255,255,0.1)); color: rgba(255,255,255,0.72); font-family: Georgia, serif; font-size: 11px; font-weight: 700; writing-mode: vertical-rl; transform: rotateY(90deg) translateZ(var(--cube-depth)); }
        .tree-cube-top { top: calc(var(--cube-depth) * -1); left: 0; width: 100%; height: calc(var(--cube-depth) * 2); align-items: center; justify-content: center; background: linear-gradient(90deg, rgba(255,255,255,0.2), rgba(0,0,0,0.2)); color: rgba(255,255,255,0.8); font-family: 'DM Sans', sans-serif; font-size: 6px; font-weight: 700; letter-spacing: 0.16em; transform: rotateX(90deg) translateZ(var(--cube-depth)); }
        .tree-fruit-colour-0 .tree-cube-front, .tree-fruit-colour-0 .tree-cube-top { background-color: #C41E3A; }
        .tree-fruit-colour-1 .tree-cube-front, .tree-fruit-colour-1 .tree-cube-top { background-color: #7A0D1A; }
        .tree-fruit-colour-2 .tree-cube-front, .tree-fruit-colour-2 .tree-cube-top { background-color: #4A8F2C; }
        .tree-fruit-colour-3 .tree-cube-front, .tree-fruit-colour-3 .tree-cube-top { background-color: #1E3B16; }
        .tree-fruit:hover, .tree-fruit:focus-visible { z-index: 5; animation: fruit-swing 750ms ease-in-out; }
        .tree-fruit:hover .tree-fruit-cube, .tree-fruit:focus-visible .tree-fruit-cube { animation: cube-turn 850ms ease-in-out; }
        .tree-fruit:focus-visible { outline: 2px solid #E7DFC0; outline-offset: 4px; }
        @keyframes fruit-breeze { 0%, 100% { transform: translateX(-50%) rotate(-0.8deg); } 50% { transform: translateX(-50%) rotate(0.8deg); } }
        @keyframes fruit-swing { 0%, 100% { transform: translateX(-50%) rotate(0); } 25% { transform: translateX(-50%) rotate(8deg); } 55% { transform: translateX(-50%) rotate(-6deg); } 78% { transform: translateX(-50%) rotate(3deg); } }
        @keyframes cube-turn { 0% { transform: rotateY(-16deg) rotateX(5deg); } 45% { transform: rotateY(168deg) rotateX(5deg); } 100% { transform: rotateY(344deg) rotateX(5deg); } }
        @media (prefers-reduced-motion: reduce) { .tree-fruit, .tree-fruit-cube { animation: none !important; transition: none !important; } }
        .latest-drops-section { position: relative; overflow: hidden; color: #F7F1DE; background: radial-gradient(ellipse at 12% 18%, rgba(74,143,44,0.2), transparent 34%), radial-gradient(ellipse at 88% 82%, rgba(122,13,26,0.24), transparent 38%), linear-gradient(125deg, #171A18 0%, #202421 52%, #171817 100%); }
        .latest-drops-section > div { position: relative; z-index: 1; }
        .latest-drops-section::before { position: absolute; inset: 0; content: ""; pointer-events: none; opacity: 0.13; background: linear-gradient(115deg, transparent 0 42%, rgba(231,223,192,0.14) 42.1%, transparent 42.5% 67%, rgba(196,30,58,0.18) 67.1%, transparent 67.4%); }
        .latest-drops-link { display: inline-flex; align-items: center; gap: 8px; padding: 8px 0; border: 0; background: none; color: #C9D8B3; font-family: 'DM Sans', sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; cursor: pointer; transition: color 180ms ease, gap 180ms ease; }
        .latest-drops-link:hover { gap: 12px; color: #fff; }
        .latest-drops-link:focus-visible { outline: 2px solid #83A36D; outline-offset: 4px; }
        .collections-page { position: relative; isolation: isolate; overflow: hidden; padding-bottom: 80px; color: #F7F1DE; background: radial-gradient(ellipse at 12% 18%, rgba(74,143,44,0.2), transparent 34%), radial-gradient(ellipse at 88% 82%, rgba(122,13,26,0.24), transparent 38%), linear-gradient(125deg, #171A18 0%, #202421 52%, #171817 100%); }
        .collections-page::before { position: absolute; z-index: -1; inset: 270px 0 0; content: ""; pointer-events: none; opacity: 0.13; background: linear-gradient(115deg, transparent 0 42%, rgba(231,223,192,0.14) 42.1%, transparent 42.5% 67%, rgba(196,30,58,0.18) 67.1%, transparent 67.4%); }
        .collections-hero { position: relative; display: flex; min-height: 270px; align-items: center; overflow: hidden; isolation: isolate; padding: 48px max(24px, calc((100vw - 1320px) / 2)); background: #102612; color: #fff; }
        .collections-hero::before { position: absolute; z-index: -1; inset: 0; content: ""; background: linear-gradient(90deg, rgba(4,17,7,0.82), rgba(4,17,7,0.42) 58%, rgba(4,17,7,0.54)), url("https://images.unsplash.com/photo-1781946343291-f535e804afea?w=1800&h=1000&fit=crop&auto=format") center 51% / cover no-repeat; }
        .collections-hero-content { position: relative; z-index: 1; }
        .collections-brand { display: inline-block; margin-bottom: 12px; padding: 5px 10px; border-radius: 2px; background: rgba(231,223,192,0.92); color: #183A18; font-family: 'DM Sans', sans-serif; font-size: 9px; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; }
        .collections-hero h1 { margin: 0; color: #fff; font-family: 'UnifrakturCook', 'Old English Text MT', serif; font-size: clamp(48px, 7vw, 82px); font-weight: 700; letter-spacing: 0; line-height: 1; text-shadow: 0 1px 3px rgba(0,0,0,0.28); }
        .collections-hero p { margin: 12px 0 0; color: rgba(255,255,255,0.86); font-family: 'DM Sans', sans-serif; font-size: 13px; line-height: 1.6; }
        .collections-cubes { position: absolute; right: max(24px, calc((100vw - 1320px) / 2)); bottom: 24px; display: flex; align-items: flex-start; gap: 14px; perspective: 900px; }
        .collections-board-wrap { position: relative; width: clamp(86px, 8.5vw, 112px); height: 150px; transform-origin: 50% 0; animation: collections-cube-breeze 5.8s ease-in-out infinite; }
        .collections-board-wrap-2 { animation-delay: -1.7s; }
        .collections-board-wrap-3 { animation-delay: -3.1s; }
        .collections-board-rope { position: absolute; top: 0; height: 75px; width: 2px; border-radius: 2px; background: linear-gradient(90deg, #261b12, #8b6a42 48%, #392719); box-shadow: 1px 1px 2px rgba(0,0,0,0.55); }
        .collections-board-rope-left { left: 23%; transform: rotate(5deg); }
        .collections-board-rope-right { right: 23%; transform: rotate(-5deg); }
        .collections-wood-board { position: absolute; top: 69px; left: 0; display: flex; width: 100%; height: 72px; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; border: 1px solid rgba(47,30,16,0.78); border-radius: 3px; background: repeating-linear-gradient(3deg, transparent 0 11px, rgba(61,37,18,0.13) 12px, transparent 13px), linear-gradient(115deg, #c49a62, #a97a47 48%, #c39a63); box-shadow: inset 0 0 0 3px rgba(68,43,23,0.28), inset 0 0 10px rgba(39,23,12,0.32), 0 9px 13px rgba(0,0,0,0.4); color: #20170f; text-align: center; text-shadow: none; transform: rotateY(-7deg) rotateX(2deg); }
        .collections-wood-board::after { position: absolute; inset: 5px; border: 1px solid rgba(41,26,15,0.34); content: ""; pointer-events: none; }
        .collections-wood-board small { position: relative; z-index: 1; margin-bottom: 4px; font-family: 'DM Sans', sans-serif; font-size: 6px; font-weight: 700; letter-spacing: 0.16em; }
        .collections-wood-board strong { position: relative; z-index: 1; font-family: 'Barlow Condensed', sans-serif; font-size: clamp(15px, 1.6vw, 19px); font-weight: 700; letter-spacing: 0.035em; line-height: 1; text-transform: uppercase; }
        .collections-wood-board > span { position: relative; z-index: 1; margin-top: 5px; font-family: 'DM Sans', sans-serif; font-size: 5px; font-weight: 700; letter-spacing: 0.15em; }
        .collections-board-wrap:hover { z-index: 5; animation: collections-cube-swing 750ms ease-in-out; }
        .collections-content { position: relative; z-index: 0; max-width: 1320px; margin: 0 auto; padding: 44px 24px 0; }
        .new-in-categories { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 0; }
        .collections-filter { border-color: rgba(247,241,222,0.25) !important; background: rgba(255,255,255,0.07) !important; color: rgba(247,241,222,0.82) !important; }
        .collections-filter.is-active { border-color: #8B0000 !important; background: #8B0000 !important; color: #fff !important; }
        .collections-density { border-color: rgba(247,241,222,0.18) !important; background: rgba(255,255,255,0.08) !important; color: rgba(247,241,222,0.72) !important; }
        .collections-density.is-active { border-color: #8B0000 !important; background: #8B0000 !important; color: #fff !important; }
        .collections-content > div[style*="text-align: center"] p { color: rgba(247,241,222,0.65) !important; }
        .new-in-announcement { background: rgba(255,255,255,0.08) !important; border-left-color: #8B0000 !important; }
        .new-in-announcement > p:first-child { color: #C9D8B3 !important; }
        .new-in-announcement > p + p { color: rgba(247,241,222,0.78) !important; }
        .story-hero { min-height: 270px; }
        .story-hero .collections-cubes { right: max(24px, calc((100vw - 1320px) / 2)); bottom: 24px; }
        .story-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); min-height: 700px; background: #FAFAFA; }
        .story-flower { display: flex; min-height: 620px; align-items: center; justify-content: center; padding: 40px; background: #F3F0E7; }
        .story-flower-frame { position: relative; width: min(100%, 560px); aspect-ratio: 1; overflow: hidden; border: 8px solid #fff; border-radius: 50%; background: #172016; box-shadow: 0 18px 48px rgba(24,58,24,0.2); }
        .story-flower-frame img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 45%; filter: brightness(1.02) saturate(1.25); }
        .story-flower-caption { position: absolute; right: 0; bottom: 0; left: 0; padding: 50px 20px 24px; background: linear-gradient(transparent, rgba(0,0,0,0.72)); color: #fff; text-align: center; }
        .story-flower-caption p { margin: 0 0 5px; font-family: 'Barlow Condensed', sans-serif; font-size: clamp(17px, 2vw, 23px); font-style: italic; letter-spacing: 0.04em; }
        .story-flower-caption span { font-family: 'DM Sans', sans-serif; font-size: 9px; font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; }
        .story-copy { display: flex; flex-direction: column; align-items: flex-start; justify-content: flex-start; padding: clamp(42px, 5vw, 72px) clamp(28px, 5vw, 68px) 48px; background: #FAFAFA; }
        .story-copy h1 { margin: 0 0 18px; color: #0A0A0A; font-family: 'UnifrakturCook', 'Old English Text MT', serif; font-size: clamp(34px, 4vw, 56px); font-weight: 700; line-height: 1.08; letter-spacing: 0; }
        .story-copy .story-opening { margin: 0 0 18px; color: #4B4B45; font-family: 'DM Sans', sans-serif; font-size: 15px; line-height: 1.8; }
        .story-copy .story-flower-note { margin: 0; color: #555; font-family: 'DM Sans', sans-serif; font-size: 13.5px; font-style: italic; line-height: 1.85; }
        .story-copy > div { width: 100%; }
        .story-copy > p { font-family: 'DM Sans', sans-serif !important; font-size: 13.5px !important; line-height: 1.8 !important; }
        .founder-section { display: flex; align-items: center; justify-content: center; gap: clamp(32px, 7vw, 90px); padding: clamp(56px, 8vw, 100px) 24px; background: #F3F0E7; }
        .founder-portrait-wrap { width: clamp(170px, 22vw, 260px); height: clamp(170px, 22vw, 260px); flex: 0 0 auto; padding: 8px; border: 1px solid rgba(139,0,0,0.42); border-radius: 50%; background: #fff; box-shadow: 0 16px 42px rgba(24,58,24,0.14); }
        .founder-portrait { display: block; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; object-position: center 38%; }
        .founder-copy { max-width: 620px; }
        .founder-copy h2 { margin: 10px 0 6px; color: #0A0A0A; font-family: 'Barlow Condensed', sans-serif; font-size: clamp(32px, 4vw, 48px); font-weight: 700; letter-spacing: 0.025em; text-transform: uppercase; }
        .founder-copy p { margin: 0 0 14px; color: #4B4B45; font-family: 'DM Sans', sans-serif; font-size: 14px; line-height: 1.85; }
        .founder-copy .founder-role { margin-bottom: 20px; color: #183A18; font-size: 12px; font-weight: 700; letter-spacing: 0.045em; }
        @keyframes collections-cube-breeze { 0%, 100% { transform: rotate(-1deg); } 50% { transform: rotate(1deg); } }
        @keyframes collections-cube-swing { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(7deg); } 55% { transform: rotate(-5deg); } 78% { transform: rotate(2deg); } }
        @media (prefers-reduced-motion: reduce) { .collections-board-wrap { animation: none !important; } }
        .delivery-section { position: relative; isolation: isolate; overflow: hidden; padding: 76px 24px; background: #10130F; }
        .delivery-section::before { position: absolute; z-index: -1; inset: 0; content: ""; background: linear-gradient(180deg, rgba(8,10,9,0.88) 0%, rgba(8,10,9,0.8) 78%, rgba(8,10,9,0.45) 100%), url("https://images.unsplash.com/photo-1781946343291-f535e804afea?w=1800&h=1000&fit=crop&auto=format") center 68% / cover no-repeat; }
        .delivery-section::after { position: absolute; right: 0; bottom: 0; left: 0; height: 3px; content: ""; background: #8B0000; }
        .delivery-panel { position: relative; max-width: 1180px; margin: 0 auto; display: grid; grid-template-columns: 1fr 0.9fr; gap: clamp(32px, 6vw, 78px); align-items: center; overflow: hidden; padding: clamp(30px, 6vw, 72px); border-radius: 10px; background: #fff; box-shadow: 0 24px 70px rgba(0,0,0,0.24); }
        .delivery-panel::before { position: absolute; top: 0; left: 0; right: 0; height: 6px; content: ""; background: linear-gradient(90deg, #731E1C 0 24%, #C41E3A 24% 43%, #E7DFC0 43% 58%, #83A36D 58% 76%, #183A18 76% 100%); }
        .delivery-copy { position: relative; z-index: 1; }
        .delivery-eyebrow { margin: 0 0 14px; color: #56724B; font-family: 'DM Sans', sans-serif; font-size: 10px; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; }
        .delivery-title { margin: 0 0 18px; color: #0A0A0A; font-family: 'Barlow Condensed', sans-serif; font-size: clamp(46px, 7vw, 84px); font-weight: 700; line-height: 0.84; letter-spacing: -0.02em; }
        .delivery-title span { display: block; min-height: 0.84em; }
        .delivery-title span + span { margin-top: 8px; color: #0A0A0A; }
        .delivery-title i { color: inherit; font-style: normal; }
        .delivery-caret { display: inline-block; height: 0.78em; margin-left: 0.06em; border-right: 3px solid #8B0000; vertical-align: -0.02em; animation: delivery-caret-blink 850ms steps(2, start) infinite; }
        @keyframes delivery-caret-blink { to { visibility: hidden; } }
        .delivery-description { max-width: 420px; margin: 0 0 28px; color: #3D4838; font-family: 'DM Sans', sans-serif; font-size: 14px; line-height: 1.8; }
        .delivery-options { width: min(100%, 350px); display: grid; justify-self: end; align-self: end; gap: 8px; }
        .delivery-option { position: relative; min-height: 100px; overflow: hidden; padding: 14px 17px; border-radius: 8px; }
        .delivery-option-cherry { background: linear-gradient(125deg, #E2EBDD, #D2E0CB); color: #0A0A0A; }
        .delivery-option-green { background: linear-gradient(125deg, #E2EBDD, #D2E0CB); color: #0A0A0A; }
        .delivery-option-mark { position: absolute; top: -14px; right: 12px; color: rgba(0,0,0,0.08); font-family: Georgia, serif; font-size: 72px; font-weight: 700; line-height: 1; letter-spacing: -0.12em; }
        .delivery-option-title { position: relative; margin: 0 0 5px; font-family: 'Barlow Condensed', sans-serif; font-size: 20px; font-weight: 600; letter-spacing: 0.02em; }
        .delivery-option-description { position: relative; max-width: 420px; margin: 0; color: #252525; font-family: 'DM Sans', sans-serif; font-size: 11px; line-height: 1.65; }
        @keyframes marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @media (prefers-reduced-motion: reduce) {
          .marquee-track { animation: none !important; }
          .delivery-caret { animation: none !important; }
        }
        @media (max-width: 900px) {
          .tree-hero { min-height: 500px; }
          .collections-hero { min-height: 250px; padding: 42px 28px; }
          .story-hero { min-height: 250px; }
          .collections-cubes { right: 28px; bottom: 20px; gap: 8px; }
          .story-hero .collections-cubes { right: 28px; bottom: 20px; }
          .collections-board-wrap { width: 86px; height: 130px; }
          .collections-board-rope { height: 64px; }
          .collections-wood-board { top: 58px; height: 66px; }
          .collections-content { padding-top: 36px; }
          .tree-fruit { width: clamp(96px, 13vw, 118px); }
          .tree-fruit-1 { left: 10%; top: 44%; }
          .tree-fruit-2 { left: 30%; top: 54%; }
          .tree-fruit-3 { left: 50%; top: 43%; }
          .tree-fruit-4 { left: 70%; top: 54%; }
          .tree-fruit-5 { left: 90%; top: 44%; }
          .tree-fruit-6, .tree-fruit-7 { display: none; }
          .nav-links { display: none !important; }
          .nav-phone { display: none !important; }
          .nav-hamburger { display: flex !important; }
          .story-grid { grid-template-columns: 1fr !important; }
          .story-flower { min-height: 0; padding: 42px 32px; }
          .story-flower-frame { width: min(100%, 520px); }
          .story-copy { padding: 48px 32px !important; }
          .founder-section { flex-direction: column; text-align: center; }
          .founder-copy { max-width: 640px; }
          .delivery-grid { grid-template-columns: 1fr !important; gap: 40px !important; }
          .delivery-panel { gap: 32px !important; padding: 38px !important; }
          .delivery-options { width: min(100%, 350px); }
          .modal-grid { grid-template-columns: 1fr !important; }
          .preview-grid { grid-template-columns: 1fr 1fr !important; }
          .product-grid[data-density="compact"] { grid-template-columns: repeat(3, 1fr) !important; gap: 8px !important; }
          .product-grid[data-density="standard"] { grid-template-columns: repeat(2, 1fr) !important; gap: 12px !important; }
          .product-grid[data-density="large"] { grid-template-columns: repeat(1, 1fr) !important; gap: 16px !important; }
        }
        @media (max-width: 500px) {
          .search-overlay { padding: 68px 10px 12px !important; }
          .search-category-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; max-height: 190px; }
          .search-category-card { aspect-ratio: 1.35; }
          .search-category-card span { font-size: 9px; }
          .search-categories { padding: 12px; }
          .tree-hero { min-height: 500px; }
          .collections-hero { min-height: 250px; align-items: flex-start; padding: 42px 22px; }
          .story-hero { align-items: center; padding: 34px 22px; }
          .story-hero p { max-width: 220px; }
          .collections-hero p { max-width: 230px; }
          .collections-cubes { right: 16px; bottom: 15px; gap: 4px; }
          .story-hero .collections-cubes { right: 12px; bottom: 14px; gap: 2px; }
          .collections-board-wrap { width: 70px; height: 108px; }
          .collections-board-rope { height: 50px; }
          .collections-wood-board { top: 46px; height: 56px; }
          .collections-wood-board small { font-size: 5px; }
          .collections-wood-board strong { font-size: 13px; }
          .collections-wood-board > span { font-size: 4px; }
          .collections-content { padding: 30px 16px 0; }
          .new-in-categories { gap: 6px; }
          .new-in-categories .collections-filter { padding: 8px 12px !important; font-size: 10px !important; }
          .story-flower { padding: 32px 22px; }
          .story-flower-frame { width: min(100%, 400px); border-width: 6px; }
          .story-copy { padding: 42px 22px !important; }
          .story-copy h1 { font-size: clamp(32px, 8.5vw, 44px); }
          .founder-section { padding: 56px 22px; }
          .tree-hero-heading { padding-top: 34px; }
          .tree-hero-heading h2 { font-size: 28px; }
          .tree-fruit { width: clamp(70px, 21vw, 88px); }
          .tree-fruit-1 { left: 14%; top: 46%; }
          .tree-fruit-2 { left: 38%; top: 58%; }
          .tree-fruit-3 { left: 62%; top: 46%; }
          .tree-fruit-4 { left: 86%; top: 58%; }
          .tree-fruit-5, .tree-fruit-6, .tree-fruit-7 { display: none; }
          .tree-fruit-stem { top: -20px; height: 23px; }
          .tree-fruit-cube { --cube-depth: 11px; height: 98px; }
          .tree-cube-front { padding: 7px 6px; }
          .tree-cube-front strong { font-size: 13px; }
          .tree-cube-front > span { font-size: 10px; }
          .tree-cube-kicker { font-size: 5px; }
          .tree-cube-price { font-size: 8px; }
          .preview-grid { grid-template-columns: 1fr !important; }
          .delivery-section { padding: 44px 16px; }
          .delivery-panel { padding: 30px 22px !important; }
          .delivery-options { width: 100%; justify-self: stretch; }
          .delivery-option { min-height: 0; padding: 16px 18px; }
        }
        @media (max-height: 560px) {
          .hero-slideshow { height: calc(100svh + 38px); min-height: 0 !important; }
          .hero-copy { padding: 16px 24px 54px !important; }
          .hero-eyebrow { padding: 5px 12px !important; margin-bottom: 8px !important; }
          .hero-headline { font-size: clamp(16px, 2.8vw, 24px) !important; line-height: 1.15 !important; margin-bottom: 8px !important; }
          .hero-brand-lines { display: flex; align-items: baseline; gap: 12px; margin-bottom: 12px !important; line-height: 1 !important; }
          .hero-brand-word { font-size: clamp(34px, 6.2vw, 56px) !important; }
          .hero-description { display: none; }
          .hero-actions { gap: 8px !important; }
          .hero-actions > button:not(:first-child) { padding: 6px 10px !important; font-size: 9px !important; }
        }
        .hero-stats { position: absolute !important; left: 0; right: 0; bottom: 45px !important; padding: 12px 24px !important; }
        .hero-stats > div > .hero-stat-copy { padding: 0 16px !important; }
        @media (max-width: 760px) {
          .hero-stats { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; padding: 10px 8px !important; }
          .hero-stat-item { min-width: 0; justify-content: center; }
          .hero-stats > div > .hero-stat-copy { min-width: 0; padding: 0 !important; flex-direction: column; align-items: center !important; gap: 2px !important; text-align: center; }
          .hero-stat-value { font-size: clamp(14px, 2.4vw, 20px) !important; }
          .hero-stat-label { font-size: clamp(7px, 1.25vw, 9px) !important; letter-spacing: 0.06em !important; white-space: nowrap; }
          .hero-stat-divider { display: none; }
        }
        @media (max-height: 560px) {
          .hero-stats { padding: 8px 12px !important; }
        }
        @media (max-height: 560px) and (max-width: 760px) {
          .hero-stats { padding: 8px !important; }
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

      {page === "home" && <HomePage products={products} heroPhotos={heroPhotos} reviews={reviews} categories={categories} setPage={nav} onCategoryClick={goToCategory} onView={setSelectedProduct} user={auth.user} getToken={auth.getToken} onAuthClick={() => setAuthOpen(true)} />}
      {page === "collections" && <CollectionsPage products={products} categories={categories} onView={setSelectedProduct} initialCategory={new URLSearchParams(location.search).get("category") ?? "All"} />}
      {page === "new-in" && <NewInPage products={products} announcements={announcements} categories={categories} onView={setSelectedProduct} />}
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
            <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 600, fontSize: "18px", color: BRAND, letterSpacing: "0.1em" }}>MistredeLume Admin</span>
            <button onClick={() => nav("home")} style={{ fontFamily: "'DM Sans', sans-serif", fontSize: "12px", color: "rgba(255,255,255,0.5)", background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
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
      {searchOpen && <SearchModal products={products} categories={categories} onClose={() => setSearchOpen(false)} onView={p => { setSelectedProduct(p); setSearchOpen(false); }} onCategoryClick={goToCategory} />}
    </div>
  );
}
