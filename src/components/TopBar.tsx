import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useCartStore } from "@/stores/cartStore";
import { useAuth } from "@/context/AuthContext";

const TopBar = () => {
  const navigate = useNavigate();
  const count = useCartStore((s) => s.items.reduce((n, i) => n + i.quantity, 0));
  const openCart = useCartStore((s) => s.openCart);
  const { user, profile } = useAuth();

  return (
    <div className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-6 pt-10">
      <button
        onClick={() => navigate(-1)}
        className="text-foreground hover:text-accent transition-colors"
        aria-label="Indietro"
      >
        <ArrowLeft size={18} strokeWidth={1.5} />
      </button>

      <div className="flex items-center gap-5">
        {user ? (
          <Link
            to="/account"
            className="text-sm md:text-base tracking-wide text-foreground hover:text-accent transition-colors"
          >
            {profile?.nickname ?? "account"}
          </Link>
        ) : (
          <Link
            to="/login"
            className="text-sm md:text-base tracking-wide text-foreground hover:text-accent transition-colors"
          >
            accedi
          </Link>
        )}
        <button
          onClick={openCart}
          className="text-sm md:text-base tracking-wide text-foreground hover:text-accent transition-colors"
        >
          carrello ({count})
        </button>
      </div>
    </div>
  );
};

export default TopBar;
