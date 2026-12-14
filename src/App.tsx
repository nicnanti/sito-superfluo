import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/context/AuthContext";
import { useCartSync } from "@/hooks/useCartSync";
import CartSlide from "@/components/CartSlide";
import { useCartStore } from "@/stores/cartStore";
import Index from "./pages/Index.tsx";
import MapHome from "./pages/MapHome";
import MapInfo from "./pages/MapInfo";
import SiteTracker from "./components/SiteTracker";
import Shop from "./pages/Shop.tsx";
import Product from "./pages/Product.tsx";
import Manifesto from "./pages/Manifesto.tsx";
import FaqYou from "./pages/FaqYou.tsx";

import AdminPanel from "./pages/admin/AdminPanel";
import Checkout from "./pages/Checkout";
import CheckoutReturn from "./pages/CheckoutReturn";
import Login from "./pages/Login.tsx";
import Register from "./pages/Register.tsx";
import Profile from "./pages/Profile.tsx";
import Account from "./pages/Account.tsx";
import NotFound from "./pages/NotFound.tsx";

const queryClient = new QueryClient();

const CartSyncMount = () => {
  useCartSync();
  return null;
};

const GlobalCart = () => {
  const isOpen = useCartStore((s) => s.isOpen);
  const closeCart = useCartStore((s) => s.closeCart);
  return <CartSlide open={isOpen} onClose={closeCart} />;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <CartSyncMount />
          <GlobalCart />
          <SiteTracker />
          <Routes>
            <Route path="/" element={<MapHome />} />
            <Route path="/old-home" element={<Index />} />
            <Route path="/sizing" element={<MapInfo />} />
            <Route path="/privacy" element={<MapInfo privacy />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/product/:id" element={<Product />} />
            <Route path="/manifesto" element={<Manifesto />} />
            <Route path="/faqyou" element={<FaqYou />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/account" element={<Account />} />
            <Route path="/admin" element={<AdminPanel />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/checkout/return" element={<CheckoutReturn />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
