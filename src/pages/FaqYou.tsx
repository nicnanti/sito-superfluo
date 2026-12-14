import { Link } from "react-router-dom";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import TopBar from "@/components/TopBar";


const faqs = [
  {
    q: "cos'è superfluo?",
    a: "è un brand di cose che non ti servono",
  },
  {
    q: "come lavo la maglietta?",
    a: "a 30 gradi rovesciata se vuoi che duri oppure come ti pare tanto ne compri un'altra",
  },
  {
    q: "fate resi?",
    a: "sì ma solo se hai un motivo valido tipo che ti sta stretta non che hai cambiato idea e vuoi romperci le palle",
  },
  {
    q: "quanto ci mette a arrivare?",
    a: "3-5 giorni lavorativi se il corriere non si ferma al bar",
  },
  {
    q: "posso pagare alla consegna?",
    a: "no siamo nel 2026 usa la carta come tutti",
  },
  {
    q: "avete un negozio fisico?",
    a: "no superfluo vive su internet non ha bisogno di quattro mura",
  },
  {
    q: "perché si chiama faqyou?",
    a: "perché se hai troppe domande ti rispondiamo con 🖕🏻you, vai a comprare da un'altra parte",
  },
];

const FaqYou = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <TopBar />
      {/* Header */}
      <header className="pt-10 pb-8 flex justify-center shrink-0">
        <Link to="/">
          <h1 className="text-3xl md:text-4xl tracking-tight font-normal text-foreground">
            superfluo
          </h1>
        </Link>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-y-auto min-h-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] scrollbar-none">
        <div className="w-full max-w-2xl mx-auto px-6 py-8">
          <h2 className="text-xl md:text-2xl font-normal text-accent text-center mb-12 tracking-wide">
            faqyou
          </h2>
          <div className="border-t border-accent/30">
            {faqs.map((faq, i) => (
              <div key={i} className="border-b border-accent/30">
                <button
                  onClick={() => setOpenIndex(openIndex === i ? null : i)}
                  className="w-full flex items-center justify-between py-5 text-left group"
                >
                  <span className="text-sm md:text-base text-foreground tracking-wide">
                    {faq.q}
                  </span>
                  <ChevronDown
                    size={16}
                    strokeWidth={1.5}
                    className={`text-foreground/40 transition-transform duration-200 shrink-0 ml-4 ${
                      openIndex === i ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <div
                  className={`overflow-hidden transition-all duration-200 ${
                    openIndex === i ? "max-h-40 pb-5" : "max-h-0"
                  }`}
                >
                  <p className="text-sm text-foreground/60 leading-relaxed tracking-wide">
                    {faq.a}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Footer Nav */}
    </div>
  );
};

export default FaqYou;
