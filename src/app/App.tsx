import { useState, useEffect, useCallback, useRef } from "react";
import { ShoppingBag, Phone, Menu, X, ArrowRight, ChevronRight, Trash2, Plus, Search, Check, Upload, User } from "lucide-react";
import { projectId } from "../../utils/supabase/info";
import { supabase } from "../lib/supabase";
import { uploadToCloudinary } from "../lib/cloudinary";
import { toast, Toaster } from "sonner";

// ─── CONFIG ───────────────────────────────────────────────────────────────────
const BRAND = "#8B0000";
const PHONE = "+254 768 240 074";
const WA = "254768240074";
const API = `https://${projectId}.supabase.co/functions/v1/make-server-ba0a1e7c`;

type Page = "home" | "collections" | "new-in" | "our-story" | "help" | "admin" | "privacy" | "returns" | "account";

// ... file unchanged above ...

function Footer({ setPage }: { setPage: (p: Page) => void }) {
  const nav = (p: Page) => { setPage(p); window.scrollTo(0, 0); };
  return (
    <footer style={{ background: "#0A0A0A", padding: "60px 24px 32px" }}>
      <div style={{ maxWidth: "1320px", margin: "0 auto", display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "48px", marginBottom: "48px" }}>
        <div style={{ maxWidth: "280px" }}>
          <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 700, fontSize: "26px", color: "#8B0000", margin: "0 0 8px", letterSpacing: "0.1em" }}>MistredeLume</p>
          <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", lineHeight: 1.7, color: "rgba(255,255,255,0.4)", margin: "0 0 16px" }}>A student brand. Built for you. Worn everywhere.</p>
          <a href={`tel:${WA}`} style={{ fontFamily: "'Inter', sans-serif", fontSize: "13px", fontWeight: 600, color: "#8B0000", textDecoration: "none", display: "flex", alignItems: "center", gap: "8px" }}><Phone size={13} />{PHONE}</a>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "48px" }}>
          {[
            { head: "Shop", items: [{ l: "Collections", p: "collections" as Page }, { l: "New In", p: "new-in" as Page }] },
            { head: "Brand", items: [{ l: "Our Story", p: "our-story" as Page }, { l: "Help", p: "help" as Page }, { l: "My Account", p: "account" as Page }] },
            { head: "Policies", items: [{ l: "Privacy Policy", p: "privacy" as Page }, { l: "Returns Policy", p: "returns" as Page }] },
          ].map(col => (
            <div key={col.head}>
              <p style={{ fontFamily: "'Oswald', sans-serif", fontWeight: 600, fontSize: "13px", letterSpacing: "0.18em", color: "#fff", margin: "0 0 16px", textTransform: "uppercase" }}>{col.head}</p>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {col.items.map(item => (
                  item.p === "privacy" ? (
                    <a
                      key={item.l}
                      href="#privacy"
                      style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "rgba(255,255,255,0.4)", textDecoration: "none", transition: "color 0.2s" }}
                      onMouseEnter={e => (e.currentTarget.style.color = "#fff")}
                      onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.4)")}
                    >
                      {item.l}
                    </a>
                  ) : (
                    <button key={item.l} onClick={() => nav(item.p)} style={{ fontFamily: "'Inter', sans-serif", fontSize: "12px", color: "rgba(255,255,255,0.4)", background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left", transition: "color 0.2s" }} onMouseEnter={e => (e.currentTarget.style.color = "#fff")} onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.4)")}>{item.l}</button>
                  )
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ maxWidth: "1320px", margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: "24px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "rgba(255,255,255,0.22)", margin: 0 }}>
          2026 <span style={{ color: BRAND }}>MistredeLume</span>. All rights reserved. mistredelume.co.ke
        </p>
        <p style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "rgba(255,255,255,0.22)", margin: 0 }}>Made with love. Built in Kenya.</p>
      </div>
    </footer>
  );
}

function useSiteHead() {
  useEffect(() => {
    document.title = "MistredeLume - Rare. Vibrant. Yours.";
  }, []);
}

export default function App() {
  useSiteHead();
  const [page, setPage] = useState<Page>("home");
  const [cart, setCart] = useState<any[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [heroPhotos, setHeroPhotos] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const { products, refresh } = useProducts();
  const { categories, setCategories } = useCategories();
  const auth = useAuth();

  useEffect(() => {
    const checkContentHash = () => {
      if (window.location.hash === "#privacy") {
        setPage("privacy");
        window.scrollTo(0, 0);
        return true;
      }
      if (window.location.hash === "#returns") {
        setPage("returns");
        window.scrollTo(0, 0);
        return true;
      }
      return false;
    };

    const checkHash = () => {
      if (checkContentHash()) return;
      if (window.location.hash === "#ml-admin") {
        setPage("admin");
        window.history.replaceState(null, "", window.location.pathname);
      }
    };
    checkHash();
    window.addEventListener("hashchange", checkHash);
    return () => window.removeEventListener("hashchange", checkHash);
  }, []);

  useEffect(() => {
    if (page === "privacy") {
      if (window.location.hash !== "#privacy") window.location.hash = "privacy";
    } else if (page === "returns") {
      if (window.location.hash !== "#returns") window.location.hash = "returns";
    }
  }, [page]);

  const nav = (p: Page) => {
    setPage(p);
    window.scrollTo(0, 0);
    if (p !== "privacy" && p !== "returns" && (window.location.hash === "#privacy" || window.location.hash === "#returns")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };

  return <div />;
}
