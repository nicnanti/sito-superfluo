import { Link } from "react-router-dom";
import { useCartStore } from "@/stores/cartStore";
import IdeeWidget from "@/components/IdeeWidget";
import FinanceColumn from "@/components/FinanceColumn";
import DinoGame from "@/components/DinoGame";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/context/AuthContext";
import { useState, useRef } from "react";

const TopRight = () => {
  const { user, profile } = useAuth();
  const count = useCartStore((s) => s.items.reduce((n, i) => n + i.quantity, 0));
  const openCart = useCartStore((s) => s.openCart);
  return (
    <div className="flex items-center gap-5">
      {user ? (
        <Link to="/account" className="text-sm tracking-wide text-foreground hover:text-accent transition-colors">
          {profile?.nickname ?? "account"}
        </Link>
      ) : (
        <Link to="/login" className="text-sm tracking-wide text-foreground hover:text-accent transition-colors">
          accedi
        </Link>
      )}
      <button
        onClick={openCart}
        className="text-sm tracking-wide text-foreground hover:text-accent transition-colors"
      >
        carrello ({count})
      </button>
    </div>
  );
};

const navLinks = ["shop", "sizing", "manifesto", "faqyou"];

const slides = [
  { key: "dino", label: "game" },
  { key: "ideas", label: "idee" },
  { key: "finance", label: "finance" },
];

const MobileHome = () => {
  const [current, setCurrent] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const startX = useRef(0);
  const isDragging = useRef(false);

  const goTo = (idx: number) => {
    setCurrent(Math.max(0, Math.min(slides.length - 1, idx)));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    startX.current = e.touches[0].clientX;
    isDragging.current = true;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!isDragging.current) return;
    isDragging.current = false;
    const diff = startX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) {
      goTo(current + (diff > 0 ? 1 : -1));
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Auth link top-right */}
      <div className="absolute top-6 right-6 z-40">
        <TopRight />
      </div>
      {/* Logo */}
      <header className="pt-8 pb-4 text-center">
        <h1 className="text-3xl tracking-tight font-normal text-foreground">
          superfluo
        </h1>
      </header>

      {/* Dots */}
      <div className="flex justify-center gap-2 pb-3">
        {slides.map((s, i) => (
          <button
            key={s.key}
            onClick={() => goTo(i)}
            className={`w-2 h-2 rounded-full transition-all ${
              i === current ? "bg-foreground scale-125" : "bg-foreground/25"
            }`}
          />
        ))}
      </div>

      {/* Slider */}
      <div
        className="flex-1 overflow-hidden relative px-5"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        ref={containerRef}
      >
        <div
          className="flex transition-transform duration-300 ease-out h-full"
          style={{ transform: `translateX(-${current * 100}%)` }}
        >
          {/* Slide 1: Dino */}
          <div className="w-full flex-shrink-0 flex flex-col border-t border-foreground/20" style={{ minHeight: 300 }}>
            <DinoGame isMobile />
          </div>
          {/* Slide 2: Idee di merda */}
          <div className="w-full flex-shrink-0 border-t border-foreground/20" style={{ minHeight: 340 }}>
            <IdeeWidget />
          </div>
          {/* Slide 3: Finance */}
          <div className="w-full flex-shrink-0 border-t border-foreground/20" style={{ minHeight: 340 }}>
            <FinanceColumn />
          </div>
        </div>
      </div>

      {/* Label */}
      <p className="text-center text-xs tracking-widest uppercase text-foreground/40 py-2">
        {slides[current].label}
      </p>

      {/* Footer Nav */}
      <footer className="pb-8 pt-2">
        <nav className="flex justify-center gap-8">
          {navLinks.map((link) => (
            <a
              key={link}
              href={`/${link}`}
              className="text-sm text-foreground hover:text-accent transition-colors tracking-wide"
            >
              {link.replace(/-/g, " ")}
            </a>
          ))}
        </nav>
      </footer>
    </div>
  );
};

const DesktopHome = () => (
  <div className="min-h-screen relative flex flex-col items-center justify-center bg-background">
    <div className="absolute top-8 right-8 z-40">
      <TopRight />
    </div>
    <header className="absolute top-[8%] left-1/2 -translate-x-1/2">
      <h1 className="text-3xl md:text-4xl tracking-tight font-normal text-foreground">
        superfluo
      </h1>
    </header>

    <main className="w-full max-w-5xl px-4">
      <div className="grid grid-cols-2 border-t border-foreground/20" style={{ minHeight: 340 }}>
        <div className="border-r border-foreground/20">
          <IdeeWidget />
        </div>
        <div>
          <FinanceColumn />
        </div>
      </div>
      <div className="border-t border-b border-foreground/20" style={{ minHeight: 130 }}>
        <DinoGame />
      </div>
    </main>

    <footer className="absolute bottom-[8%] left-1/2 -translate-x-1/2">
      <nav className="flex gap-16">
        {navLinks.map((link) => (
          <a
            key={link}
            href={`/${link}`}
            className="text-base text-foreground hover:text-accent transition-colors tracking-wide"
          >
            {link.replace(/-/g, " ")}
          </a>
        ))}
      </nav>
    </footer>
  </div>
);

const Index = () => {
  const isMobile = useIsMobile();
  return isMobile ? <MobileHome /> : <DesktopHome />;
};

export default Index;
